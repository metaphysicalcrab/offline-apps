import { WIND_NAMES } from './mahjongTiles.js';
import {
  MELD_TYPES, DRAW_TYPES, SEAT_COUNT, HANDS_PER_ROUND, MAHJONG_ACTIONS,
} from './mahjongState.js';

// How the engine's state is laid out on a table: where each seat sits from
// one player's point of view, which way called tiles turn, how discards fall
// into rows. Pure, so the table component only has to draw.

export const TABLE_POSITIONS = { SELF: 0, RIGHT: 1, ACROSS: 2, LEFT: 3 };
export const POND_ROW_LENGTH = 6;
export const POND_ROWS = 3;

// Play runs counter-clockwise: the next seat sits to the right.
export function tablePosition(seat, viewer) {
  return (seat - viewer + SEAT_COUNT) % SEAT_COUNT;
}

// A meld as it is laid down: the claimed tile turned sideways, in the place
// that points at the player it came from; a concealed kan with its ends
// face down. → [{ tile, sideways, back }]
export function meldLayout(meld, owner) {
  if (meld.type === MELD_TYPES.ANKAN) {
    return meld.tiles.map((tile, i) => ({ tile, sideways: false, back: i === 0 || i === meld.tiles.length - 1 }));
  }
  const called = meld.tiles.find((t) => t.id === meld.called);
  const added = meld.type === MELD_TYPES.KAKAN ? meld.tiles.find((t) => t.id === meld.added) : null;
  const upright = meld.tiles.filter((t) => t !== called && t !== added).map((tile) => ({ tile, sideways: false, back: false }));
  const turned = [called, added].filter(Boolean).map((tile) => ({ tile, sideways: true, back: false }));

  const from = tablePosition(meld.from, owner);
  let slot = 0; // from the left
  if (from === TABLE_POSITIONS.ACROSS) slot = 1;
  if (from === TABLE_POSITIONS.RIGHT) slot = upright.length;
  return [...upright.slice(0, slot), ...turned, ...upright.slice(slot)];
}

// A player's discards in rows of six; the last row takes whatever is left.
// Tiles another player claimed have left the pond.
export function pondRows(discards) {
  const shown = discards.filter((d) => d.calledBy === null);
  const rows = [];
  for (let row = 0; row < POND_ROWS; row++) {
    const start = row * POND_ROW_LENGTH;
    const end = row === POND_ROWS - 1 ? shown.length : start + POND_ROW_LENGTH;
    rows.push(shown.slice(start, end));
  }
  return rows;
}

// "East 1", "South 3"…
export function roundLabel(state) {
  const wind = WIND_NAMES[state.roundWind % WIND_NAMES.length];
  return `${wind} ${(state.roundNumber % HANDS_PER_ROUND) + 1}`;
}

const CALL_LABELS = {
  [MELD_TYPES.CHI]: 'Chi',
  [MELD_TYPES.PON]: 'Pon',
  [MELD_TYPES.MINKAN]: 'Kan',
  [MELD_TYPES.ANKAN]: 'Kan',
  [MELD_TYPES.KAKAN]: 'Kan',
  [MAHJONG_ACTIONS.RIICHI]: 'Riichi',
  [MAHJONG_ACTIONS.RON]: 'Ron',
  [MAHJONG_ACTIONS.TSUMO]: 'Tsumo',
};

// What a player says out loud for an announcement from the engine.
export function callLabel(type) {
  const label = CALL_LABELS[type];
  if (!label) throw new Error(`Unknown mahjong announcement: ${type}`);
  return label;
}

const DRAW_TITLES = {
  [DRAW_TYPES.EXHAUSTIVE]: { title: 'Drawn hand', detail: 'The wall ran out with nobody winning.' },
  [DRAW_TYPES.KYUUSHU]: { title: 'Nine terminals', detail: 'A hand of nine different terminals and honors was thrown in.' },
  [DRAW_TYPES.SUUFON]: { title: 'Four winds', detail: 'All four players discarded the same wind on the first turn.' },
  [DRAW_TYPES.SUUCHA]: { title: 'Four riichi', detail: 'All four players declared riichi.' },
  [DRAW_TYPES.SUUKAN]: { title: 'Four kans', detail: 'Four kans were declared by more than one player.' },
};

export function drawDescription(drawType) {
  const description = DRAW_TITLES[drawType];
  if (!description) throw new Error(`Unknown mahjong draw: ${drawType}`);
  return description;
}

// "3 han 40 fu", "Yakuman", "Double yakuman".
export function scoreLine(win) {
  if (win.yakuman > 0) {
    const multiples = ['', 'Yakuman', 'Double yakuman', 'Triple yakuman'];
    return multiples[win.yakuman] || `${win.yakuman}× yakuman`;
  }
  return `${win.han} han ${win.fu} fu`;
}

export function formatPoints(points) {
  return points.toLocaleString('en-US');
}

export function formatDelta(delta) {
  if (delta === 0) return '±0';
  return `${delta > 0 ? '+' : '−'}${formatPoints(Math.abs(delta))}`;
}

const PLACE_NAMES = ['1st', '2nd', '3rd', '4th'];
const PLACE_WORDS = ['first', 'second', 'third', 'fourth'];

export function placeName(place) {
  return PLACE_NAMES[place - 1];
}

export function placeWord(place) {
  return PLACE_WORDS[place - 1];
}

// "Games played: 5 · 1st ×2 · 2nd ×1 · 3rd ×1 · 4th ×1"
export function recordLine(record) {
  const places = record.places.map((count, i) => `${PLACE_NAMES[i]} ×${count}`).join(' · ');
  return `Games played: ${record.games} · ${places}`;
}

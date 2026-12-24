import {
  createAmericanTiles, suitKind, windKind, CRAK, BAM, DOT, FLOWER, JOKER,
} from '../americanMahjongTiles.js';
import { RED, GREEN, WHITE } from '../mahjongTiles.js';
import { createAmericanGame, startHand, DEALT_TILES, SEAT_COUNT } from '../americanMahjongState.js';
import { applyAction, getLegalActions, seatsToAct } from '../americanMahjong.js';
import { AMERICAN_ACTIONS as A } from '../americanMahjongState.js';

// Tile notation for tests: "1c 2b 3d" (Crak, Bam, Dot), winds "E S W N",
// dragons "R G Wh", "F" flower, "J" joker. "3b*4" is four of them.
const SUIT_LETTERS = { c: CRAK, b: BAM, d: DOT };
const WORDS = {
  E: windKind(0), S: windKind(1), W: windKind(2), N: windKind(3),
  R: RED, G: GREEN, Wh: WHITE, F: FLOWER, J: JOKER,
};

export function kindOf(code) {
  if (code in WORDS) return WORDS[code];
  const suit = SUIT_LETTERS[code[1]];
  const number = Number(code[0]);
  if (code.length !== 2 || suit === undefined || !(number >= 1 && number <= 9)) {
    throw new Error(`Unknown tile "${code}"`);
  }
  return suitKind(suit, number);
}

export function parseKinds(text) {
  return text.split(/\s+/).filter(Boolean).flatMap((token) => {
    const [code, times = '1'] = token.split('*');
    return new Array(Number(times)).fill(kindOf(code));
  });
}

// Hands out the 152 physical tiles, each once.
export class TilePool {
  constructor() {
    this.left = createAmericanTiles();
  }

  take(kind) {
    const index = this.left.findIndex((tile) => tile.kind === kind);
    if (index === -1) throw new Error(`No tile of kind ${kind} left`);
    return this.left.splice(index, 1)[0];
  }

  takeAll(text) {
    return parseKinds(text).map((kind) => this.take(kind));
  }

  // Tiles that can neither call nor win: all different, no joker, and none
  // of the kinds in `avoid`.
  junk(count, avoid = []) {
    const picked = [];
    for (const tile of [...this.left]) {
      if (picked.length === count) break;
      if (tile.kind === JOKER || avoid.includes(tile.kind)) continue;
      if (picked.some((other) => other.kind === tile.kind)) continue;
      picked.push(this.take(tile.kind));
    }
    if (picked.length !== count) throw new Error('Not enough different tiles left');
    return picked;
  }
}

// Loose tiles for the matcher: tiles('1c*3 J') — ids are not real.
export function tiles(text) {
  return parseKinds(text).map((kind, index) => ({ id: 1000 + index, kind }));
}

export function exposure(text) {
  const list = tiles(text);
  const natural = list.find((tile) => tile.kind !== JOKER);
  return { kind: natural.kind, tiles: list };
}

// A wall that deals the given hands (by seat; East holds fourteen) and then
// gives out `draws` in order. A missing or short hand is filled with junk:
// tiles of kinds the rig does not mention, so they match nothing in it.
export function rigWall({ hands = [], draws = '', dealer = 0 } = {}) {
  const pool = new TilePool();
  const dealt = [0, 1, 2, 3].map((seat) => pool.takeAll(hands[seat] ?? ''));
  const drawn = pool.takeAll(draws);
  const named = [...dealt.flat(), ...drawn].map((tile) => tile.kind);
  dealt.forEach((hand, seat) => {
    const size = DEALT_TILES + (seat === dealer ? 1 : 0);
    if (hand.length > size) throw new Error(`Seat ${seat} was given ${hand.length} tiles, not ${size}`);
    hand.push(...pool.junk(size - hand.length, named));
  });
  // Tiles come off the end: East's thirteen, then each seat after it, then
  // East's fourteenth, then the draws.
  const order = [];
  for (let step = 0; step < SEAT_COUNT; step++) {
    const seat = (dealer + step) % SEAT_COUNT;
    order.push(...dealt[seat].slice(0, DEALT_TILES));
  }
  order.push(dealt[dealer][DEALT_TILES], ...drawn);
  return [...pool.left, ...order.reverse()];
}

export function newGame({ dealer = 0, hands = 4, charleston = false } = {}) {
  const players = [0, 1, 2, 3].map((i) => ({ id: `p${i}`, name: `P${i}`, isNPC: i !== 0 }));
  return createAmericanGame({ players, dealer, hands, charleston });
}

// A dealt hand from a rigged wall. Without the Charleston, East is to discard.
export function deal(rig = {}, gameOptions = {}) {
  const dealer = gameOptions.dealer ?? rig.dealer ?? 0;
  return startHand(newGame({ ...gameOptions, dealer }), { tiles: rigWall({ ...rig, dealer }) });
}

export function act(state, seat, action) {
  return applyAction(state, seat, action);
}

export function findTile(state, seat, code) {
  const kind = kindOf(code);
  const tile = state.hands[seat].find((t) => t.kind === kind);
  if (!tile) throw new Error(`Seat ${seat} holds no ${code}`);
  return tile;
}

export function discard(state, seat, code) {
  return applyAction(state, seat, { type: A.DISCARD, tileId: findTile(state, seat, code).id });
}

// Everyone still asked about the discard lets it go.
export function passAll(state) {
  let next = state;
  while (next.pending) {
    const [seat] = seatsToAct(next);
    next = applyAction(next, seat, { type: A.PASS });
  }
  return next;
}

// Charleston: `seat` passes the tiles named.
export function passTiles(state, seat, text) {
  const ids = [];
  for (const kind of parseKinds(text)) {
    const tile = state.hands[seat].find((t) => t.kind === kind && !ids.includes(t.id));
    if (!tile) throw new Error(`Seat ${seat} cannot pass kind ${kind}`);
    ids.push(tile.id);
  }
  return applyAction(state, seat, { type: A.PASS_TILES, tileIds: ids });
}

export function actionTypes(state, seat) {
  return [...new Set(getLegalActions(state, seat).map((action) => action.type))];
}

export function kindsOf(list) {
  return list.map((tile) => tile.kind).sort((a, b) => a - b);
}

// `seat` throws a tile nobody can take, so play simply moves on.
export function throwAway(state, seat) {
  for (const tile of state.hands[seat]) {
    if (tile.id === state.drawn) continue;
    const next = applyAction(state, seat, { type: A.DISCARD, tileId: tile.id });
    if (!next.pending && !next.result) return next;
  }
  throw new Error(`Seat ${seat} has no tile to throw away quietly`);
}

// Charleston: every seat still to pass hands over its first tiles.
export function passAny(state, count = 3) {
  let next = state;
  for (const seat of seatsToAct(state)) {
    const [offer] = getLegalActions(next, seat);
    const size = Math.max(offer.min, Math.min(offer.max, count));
    next = applyAction(next, seat, { type: A.PASS_TILES, tileIds: offer.tileIds.slice(0, size) });
  }
  return next;
}

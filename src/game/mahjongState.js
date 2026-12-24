import {
  createShuffledTiles, countKinds, isTerminalOrHonor, TILE_COUNT, EAST, NORTH,
} from './mahjongTiles.js';
import { findWaits } from './mahjongHand.js';
import { evaluateWin } from './mahjongYaku.js';

// The shape of a riichi mahjong game and the questions the rest of the engine
// asks of it. State is plain JSON (it is saved to localStorage between
// visits). The turn flow lives in mahjong.js, the end of a hand in
// mahjongSettlement.js.

export const MAHJONG_PHASES = {
  READY: 'ready', // created, no hand dealt yet
  TURN: 'turn', // state.turn has drawn (or called) and must act
  CALLS: 'calls', // a discard or kan is waiting on other players' claims
  HAND_OVER: 'hand_over',
  GAME_OVER: 'game_over',
};

export const MAHJONG_ACTIONS = {
  DISCARD: 'discard',
  RIICHI: 'riichi', // declare riichi with this discard
  TSUMO: 'tsumo',
  ANKAN: 'ankan', // concealed kan from the hand
  KAKAN: 'kakan', // add the fourth tile to a pon
  KYUUSHU: 'kyuushu', // nine-terminals abortive draw
  RON: 'ron',
  PON: 'pon',
  CHI: 'chi',
  KAN: 'kan', // open kan on a discard
  PASS: 'pass',
};

export const MELD_TYPES = {
  CHI: 'chi',
  PON: 'pon',
  MINKAN: 'minkan',
  ANKAN: 'ankan',
  KAKAN: 'kakan',
};

export const DRAW_TYPES = {
  EXHAUSTIVE: 'exhaustive', // the wall ran out
  KYUUSHU: 'kyuushu', // nine different terminals and honors on the first draw
  SUUFON: 'suufon', // all four players discarded the same wind first
  SUUCHA: 'suucha', // all four players declared riichi
  SUUKAN: 'suukan', // four kans between two or more players
};

export const GAME_LENGTHS = {
  EAST: 'east', // one round (tonpuusen)
  SOUTH: 'south', // east and south rounds (hanchan)
};

export const SEAT_COUNT = 4;
export const MAX_KANS = 4;
export const HANDS_PER_ROUND = 4;
export const DEFAULT_STARTING_POINTS = 25000;
export const DEFAULT_TARGET_POINTS = 30000;
// Bumped when the saved shape changes, so an old save is dropped, not misread.
export const MAHJONG_STATE_VERSION = 1;

const HAND_SIZE = 13;
const RINSHAN_TILES = 4;
const INDICATOR_SLOTS = 5;
const KYUUSHU_KINDS = 9;

export function nextSeat(seat) {
  return (seat + 1) % SEAT_COUNT;
}

// Seats other than `seat`, in turn order starting with the player after it.
export function seatsAfter(seat) {
  return [1, 2, 3].map((step) => (seat + step) % SEAT_COUNT);
}

export function freshTurnFlags() {
  return { rinshan: false, afterCall: false, kuikae: [] };
}

export function createMahjongGame({
  players,
  length = GAME_LENGTHS.SOUTH,
  redFives = true,
  startingPoints = DEFAULT_STARTING_POINTS,
  targetPoints = DEFAULT_TARGET_POINTS,
  dealer = null,
} = {}) {
  if (!Array.isArray(players) || players.length !== SEAT_COUNT) {
    throw new Error('Mahjong needs exactly four players');
  }
  if (!Object.values(GAME_LENGTHS).includes(length)) {
    throw new Error(`Unknown mahjong game length: ${length}`);
  }
  const initialDealer = dealer ?? Math.floor(Math.random() * SEAT_COUNT);
  return {
    version: MAHJONG_STATE_VERSION,
    rules: { length, redFives, startingPoints, targetPoints },
    players: players.map((p) => ({
      id: p.id, name: p.name, isNPC: Boolean(p.isNPC), points: startingPoints,
    })),
    initialDealer,
    dealer: initialDealer,
    roundWind: 0, // 0 east, 1 south, 2 west (overtime)…
    roundNumber: 0, // 0–3: how many times the deal has passed this round
    honba: 0,
    riichiSticks: 0,
    handCount: 0,
    phase: MAHJONG_PHASES.READY,
    result: null,
    final: null,
  };
}

// Deals a new hand. `tiles` (tests only) fixes the order: the first four are
// the kan replacement tiles, the next five the dora indicators, the next five
// the ura indicators; hands and then draws come off the END of the array,
// dealer first.
export function startHand(game, { tiles = null } = {}) {
  if (game.phase !== MAHJONG_PHASES.READY && game.phase !== MAHJONG_PHASES.HAND_OVER) {
    throw new Error(`Cannot deal a mahjong hand during ${game.phase}`);
  }
  const wall = tiles ? tiles.map((t) => ({ ...t })) : createShuffledTiles({ redFives: game.rules.redFives });
  if (wall.length !== TILE_COUNT) throw new Error(`A mahjong wall has ${TILE_COUNT} tiles, got ${wall.length}`);

  const rinshan = wall.splice(0, RINSHAN_TILES);
  const doraIndicators = wall.splice(0, INDICATOR_SLOTS);
  const uraIndicators = wall.splice(0, INDICATOR_SLOTS);
  const hands = [[], [], [], []];
  for (let step = 0; step < SEAT_COUNT; step++) {
    const seat = (game.dealer + step) % SEAT_COUNT;
    for (let i = 0; i < HAND_SIZE; i++) hands[seat].push(wall.pop());
  }
  const firstDraw = wall.pop();
  hands[game.dealer].push(firstDraw);

  return {
    ...structuredClone(game),
    handCount: game.handCount + 1,
    phase: MAHJONG_PHASES.TURN,
    wall,
    rinshan,
    doraIndicators,
    uraIndicators,
    deadExtra: [], // tiles that left the live wall to keep the dead wall at 14
    doraRevealed: 1,
    pendingDora: 0, // open-kan indicators waiting for the next discard
    hands,
    melds: [[], [], [], []],
    discards: [[], [], [], []],
    riichi: [null, null, null, null],
    furiten: [0, 1, 2, 3].map(() => ({ temporary: false, permanent: false })),
    pao: [null, null, null, null],
    discardCount: 0, // numbers the hand's discards in the order they were made
    kanCount: 0,
    kansBy: [0, 0, 0, 0],
    callsMade: false,
    turn: game.dealer,
    drawn: firstDraw.id,
    turnFlags: freshTurnFlags(),
    pending: null,
    announcement: null,
    result: null,
    final: null,
  };
}

// --- Reading the state -------------------------------------------------------

// Seat winds follow the dealer: the dealer is east, the next seat south…
export function seatWindOf(state, seat) {
  return EAST + ((seat - state.dealer + SEAT_COUNT) % SEAT_COUNT);
}

export function roundWindOf(state) {
  return Math.min(EAST + state.roundWind, NORTH);
}

// A hand with only concealed kans is still closed.
export function isHandClosed(state, seat) {
  return state.melds[seat].every((m) => m.type === MELD_TYPES.ANKAN);
}

export function doraIndicatorKinds(state) {
  return state.doraIndicators.slice(0, state.doraRevealed).map((t) => t.kind);
}

export function uraIndicatorKinds(state) {
  return state.uraIndicators.slice(0, state.doraRevealed).map((t) => t.kind);
}

// True until the player's first discard, as long as nobody has called
// anything: the window for tenhou, chiihou, double riichi and kyuushu.
export function isFirstUninterruptedTurn(state, seat) {
  return !state.callsMade && state.discards[seat].length === 0;
}

export function canDeclareKan(state) {
  return state.wall.length > 0 && state.kanCount < MAX_KANS;
}

export function countTerminalHonorKinds(tiles) {
  return new Set(tiles.filter((t) => isTerminalOrHonor(t.kind)).map((t) => t.kind)).size;
}

export function hasNineTerminals(tiles) {
  return countTerminalHonorKinds(tiles) >= KYUUSHU_KINDS;
}

// The kinds that complete a 3n+1 hand. A wait whose four tiles all sit in
// the player's own hand and melds can never arrive, so it does not count.
export function liveWaits(state, seat, hand = state.hands[seat]) {
  const counts = countKinds(hand);
  const owned = countKinds([...hand, ...state.melds[seat].flatMap((m) => m.tiles)]);
  return findWaits(counts, state.melds[seat].length).filter((kind) => owned[kind] < 4);
}

export function isTenpai(state, seat) {
  return liveWaits(state, seat).length > 0;
}

// Furiten: a player may not win by ron while any tile they wait on is among
// their own discards, after letting a winning tile go this turn, or — once
// in riichi — after letting one go at all.
export function isFuriten(state, seat) {
  const flags = state.furiten[seat];
  if (flags.temporary || flags.permanent) return true;
  const waits = findWaits(countKinds(state.hands[seat]), state.melds[seat].length);
  if (waits.length === 0) return false;
  const discarded = new Set(state.discards[seat].map((d) => d.tile.kind));
  return waits.some((kind) => discarded.has(kind));
}

// Everything evaluateWin needs to know about a win by `seat`: by self-draw on
// the tile just drawn, or by ron on `tile`. `chankan` marks a ron on a tile
// being added to a kan.
export function buildWinContext(state, seat, { tile = null, chankan = false } = {}) {
  const tsumo = tile === null;
  const hand = tsumo ? state.hands[seat] : [...state.hands[seat], tile];
  const winTile = tsumo ? hand.find((t) => t.id === state.drawn) : tile;
  const riichi = state.riichi[seat];
  const firstTurn = tsumo && isFirstUninterruptedTurn(state, seat);
  const lastTile = state.wall.length === 0;
  return {
    hand,
    melds: state.melds[seat],
    winTile,
    tsumo,
    seatWind: seatWindOf(state, seat),
    roundWind: roundWindOf(state),
    riichi: Boolean(riichi) && !riichi.double,
    doubleRiichi: Boolean(riichi?.double),
    ippatsu: Boolean(riichi?.ippatsu),
    rinshan: tsumo && state.turnFlags.rinshan,
    chankan,
    haitei: tsumo && lastTile && !state.turnFlags.rinshan,
    houtei: !tsumo && !chankan && lastTile,
    tenhou: firstTurn && seat === state.dealer,
    chiihou: firstTurn && seat !== state.dealer,
    doraIndicators: doraIndicatorKinds(state),
    uraIndicators: uraIndicatorKinds(state),
  };
}

// How many tiles of each kind `seat` can see: their own hand, every meld and
// discard, and the revealed dora indicators.
export function visibleCounts(state, seat) {
  const seen = [...state.hands[seat], ...state.doraIndicators.slice(0, state.doraRevealed)];
  for (let s = 0; s < SEAT_COUNT; s++) {
    for (const meld of state.melds[s]) seen.push(...meld.tiles);
    // A called discard already sits in the caller's meld.
    for (const discard of state.discards[s]) if (discard.calledBy === null) seen.push(discard.tile);
  }
  return countKinds(seen);
}

// For the table's hints: each tile a 3n+1 hand waits on, how many of it the
// player has not seen, and whether a ron on it would have a yaku.
export function describeWaits(state, seat, hand = state.hands[seat]) {
  const seen = visibleCounts(state, seat);
  const probe = { ...state, hands: state.hands.map((h, s) => (s === seat ? hand : h)) };
  return liveWaits(state, seat, hand).map((kind) => ({
    kind,
    remaining: Math.max(0, 4 - seen[kind]),
    hasYaku: evaluateWin(buildWinContext(probe, seat, { tile: { id: -1, kind, red: false } })) !== null,
  }));
}

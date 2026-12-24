import {
  createShuffledAmericanTiles, countAmericanKinds, copiesOf,
  AMERICAN_TILE_COUNT, AMERICAN_KIND_COUNT, JOKER,
} from './americanMahjongTiles.js';

// The shape of an American Mah Jongg game and the questions the rest of the
// engine asks of it. State is plain JSON (it is saved to localStorage between
// visits). The Charleston and the turn flow live in americanMahjong.js.

export const AMERICAN_PHASES = {
  READY: 'ready', // created, no hand dealt yet
  CHARLESTON: 'charleston', // passing tiles before play
  TURN: 'turn', // state.turn holds a full hand and must act
  CALLS: 'calls', // a discard is waiting on other players' claims
  HAND_OVER: 'hand_over',
  GAME_OVER: 'game_over',
};

export const AMERICAN_ACTIONS = {
  PASS_TILES: 'pass_tiles', // Charleston: hand over the chosen tiles
  VOTE: 'vote', // Charleston: go round a second time, or stop
  OFFER: 'offer', // Charleston: how many tiles to swap with the player opposite
  DISCARD: 'discard',
  EXCHANGE: 'exchange', // swap a real tile for a joker in an exposure
  MAHJONG: 'mahjong',
  CALL: 'call', // take the discard for an exposure
  PASS: 'pass', // let the discard go
};

export const SEAT_COUNT = 4;
export const DEALT_TILES = 13;
export const PASS_SIZE = 3;
export const GAME_HANDS = { ROUND: 4, DOUBLE: 8 };
export const DEFAULT_GAME_HANDS = GAME_HANDS.ROUND;
// Bumped when the saved shape changes, so an old save is dropped, not misread.
export const AMERICAN_STATE_VERSION = 1;

// Where a seat's tiles go, as steps round the table. Play runs to the right.
export const PASS_TO = { RIGHT: 1, ACROSS: 2, LEFT: 3 };

export const CHARLESTON_KINDS = {
  PASS: 'pass', // everyone passes three tiles
  VOTE: 'vote', // everyone says whether to go round again
  OFFER: 'offer', // everyone names a number for the courtesy pass
  COURTESY: 'courtesy', // opposite players swap the number they agreed
};

// The Charleston, in order. On a `blind` pass a player may hand on, unseen,
// tiles coming to them in place of their own.
export const CHARLESTON_STEPS = [
  { id: 'first-right', kind: CHARLESTON_KINDS.PASS, to: PASS_TO.RIGHT, blind: false },
  { id: 'first-across', kind: CHARLESTON_KINDS.PASS, to: PASS_TO.ACROSS, blind: false },
  { id: 'first-left', kind: CHARLESTON_KINDS.PASS, to: PASS_TO.LEFT, blind: true },
  { id: 'vote', kind: CHARLESTON_KINDS.VOTE },
  { id: 'second-left', kind: CHARLESTON_KINDS.PASS, to: PASS_TO.LEFT, blind: false },
  { id: 'second-across', kind: CHARLESTON_KINDS.PASS, to: PASS_TO.ACROSS, blind: false },
  { id: 'second-right', kind: CHARLESTON_KINDS.PASS, to: PASS_TO.RIGHT, blind: true },
  { id: 'courtesy-offer', kind: CHARLESTON_KINDS.OFFER },
  { id: 'courtesy', kind: CHARLESTON_KINDS.COURTESY, to: PASS_TO.ACROSS },
];
export const VOTE_STEP = CHARLESTON_STEPS.findIndex((step) => step.kind === CHARLESTON_KINDS.VOTE);
export const OFFER_STEP = CHARLESTON_STEPS.findIndex((step) => step.kind === CHARLESTON_KINDS.OFFER);

const perSeat = (make) => Array.from({ length: SEAT_COUNT }, make);

export function nextSeat(seat) {
  return (seat + 1) % SEAT_COUNT;
}

// Seats other than `seat`, in turn order starting with the player after it.
export function seatsAfter(seat) {
  return [1, 2, 3].map((step) => (seat + step) % SEAT_COUNT);
}

export function freshCharleston() {
  return {
    step: 0,
    picks: perSeat(() => null), // the tile ids each seat has put up for this pass
    votes: perSeat(() => null),
    offers: perSeat(() => null),
    agreed: perSeat(() => 0), // courtesy pass: how many each seat swaps
    received: perSeat(() => []), // the tile ids each seat took in on the last pass
    stoppedBy: null, // the seats that voted against a second Charleston
  };
}

export function createAmericanGame({
  players,
  hands = DEFAULT_GAME_HANDS,
  charleston = true,
  dealer = null,
} = {}) {
  if (!Array.isArray(players) || players.length !== SEAT_COUNT) {
    throw new Error('Mah Jongg needs exactly four players');
  }
  if (!Object.values(GAME_HANDS).includes(hands)) {
    throw new Error(`Unknown Mah Jongg game length: ${hands}`);
  }
  const initialDealer = dealer ?? Math.floor(Math.random() * SEAT_COUNT);
  return {
    version: AMERICAN_STATE_VERSION,
    rules: { hands, charleston: Boolean(charleston) },
    players: players.map((p) => ({ id: p.id, name: p.name, isNPC: Boolean(p.isNPC), points: 0 })),
    initialDealer,
    dealer: initialDealer, // East
    handCount: 0,
    phase: AMERICAN_PHASES.READY,
    result: null,
    final: null,
  };
}

// Deals a new hand. `tiles` (tests only) fixes the order: hands and then
// draws come off the END of the array, East first.
export function startHand(game, { tiles = null } = {}) {
  if (game.phase !== AMERICAN_PHASES.READY && game.phase !== AMERICAN_PHASES.HAND_OVER) {
    throw new Error(`Cannot deal a Mah Jongg hand during ${game.phase}`);
  }
  const wall = tiles ? tiles.map((t) => ({ ...t })) : createShuffledAmericanTiles();
  if (wall.length !== AMERICAN_TILE_COUNT) {
    throw new Error(`A Mah Jongg wall has ${AMERICAN_TILE_COUNT} tiles, got ${wall.length}`);
  }
  const hands = perSeat(() => []);
  for (let step = 0; step < SEAT_COUNT; step++) {
    const seat = (game.dealer + step) % SEAT_COUNT;
    for (let i = 0; i < DEALT_TILES; i++) hands[seat].push(wall.pop());
  }
  // East starts with the extra tile and opens play with a discard.
  hands[game.dealer].push(wall.pop());

  return {
    ...structuredClone(game),
    handCount: game.handCount + 1,
    phase: game.rules.charleston ? AMERICAN_PHASES.CHARLESTON : AMERICAN_PHASES.TURN,
    wall,
    hands,
    exposures: perSeat(() => []), // per seat: [{ kind, tiles }]
    discards: [], // { tile, seat } in the order thrown; a called tile leaves the list
    charleston: game.rules.charleston ? freshCharleston() : null,
    turn: game.dealer,
    drawn: null, // the id of the tile just drawn from the wall
    pending: null, // the discard on offer: { tile, from, options, answers }
    announcement: null, // the last call, exchange or pass, for the table to show
    moveCount: 0, // goes up with every action: the name of the current decision
    result: null,
    final: null,
  };
}

// --- Reading the state -------------------------------------------------------

export const SEAT_WINDS = ['East', 'South', 'West', 'North'];

// Seat winds follow the dealer: the dealer is East, the next seat South…
export function seatWindOf(state, seat) {
  return (seat - state.dealer + SEAT_COUNT) % SEAT_COUNT;
}

export function charlestonStep(state) {
  return state.phase === AMERICAN_PHASES.CHARLESTON ? CHARLESTON_STEPS[state.charleston.step] : null;
}

// Tiles that may be passed in the Charleston: anything but a joker.
export function passableTiles(tiles) {
  return tiles.filter((tile) => tile.kind !== JOKER);
}

// How many of each kind `seat` cannot see: not in its own rack, not among the
// discards and not in anyone's exposure.
export function unseenCounts(state, seat) {
  const seen = countAmericanKinds(state.hands[seat]);
  for (const { tile } of state.discards) seen[tile.kind]++;
  if (state.pending) seen[state.pending.tile.kind]++;
  for (const exposures of state.exposures) {
    for (const exposure of exposures) {
      for (const tile of exposure.tiles) seen[tile.kind]++;
    }
  }
  return Array.from({ length: AMERICAN_KIND_COUNT }, (_, kind) => copiesOf(kind) - seen[kind]);
}

// The discard most recently thrown and still on the table.
export function lastDiscard(state) {
  if (state.pending) return { tile: state.pending.tile, seat: state.pending.from };
  return state.discards.length > 0 ? state.discards[state.discards.length - 1] : null;
}

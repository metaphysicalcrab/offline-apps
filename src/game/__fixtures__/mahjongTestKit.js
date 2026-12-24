import { createTiles, TILE_COUNT } from '../mahjongTiles.js';
import { createMahjongGame, startHand, MAHJONG_PHASES } from '../mahjongState.js';
import { applyAction, seatsToAct } from '../mahjong.js';

// Helpers for the mahjong tests: tile notation, rigged deals, and shorthand
// for playing actions.
//
// Notation: digits followed by a suit letter — m (characters), p (circles),
// s (bamboo), z (honors: 1–4 east/south/west/north, 5 white, 6 green, 7 red).
// 0 is a red five. '123m 0p 55z' is 1-2-3 of characters, the red five of
// circles and two white dragons.

const SUIT_OFFSETS = { m: 0, p: 9, s: 18, z: 27 };
const HAND_SIZE = 13;
const SEATS = 4;

export function parseKinds(spec) {
  const out = [];
  let digits = [];
  for (const ch of spec.replace(/\s+/g, '')) {
    if (ch >= '0' && ch <= '9') {
      digits.push(ch);
      continue;
    }
    if (!(ch in SUIT_OFFSETS)) throw new Error(`Bad tile notation: ${spec}`);
    for (const d of digits) {
      out.push(d === '0'
        ? { kind: SUIT_OFFSETS[ch] + 4, red: true }
        : { kind: SUIT_OFFSETS[ch] + Number(d) - 1, red: false });
    }
    digits = [];
  }
  if (digits.length > 0) throw new Error(`Tile notation ends without a suit: ${spec}`);
  return out;
}

export function kindOf(spec) {
  return parseKinds(spec)[0].kind;
}

// Hands out real tiles (with ids) so no tile is used twice.
export class TilePool {
  constructor({ redFives = true } = {}) {
    this.free = createTiles({ redFives });
  }

  take({ kind, red }) {
    const index = this.free.findIndex((t) => t.kind === kind && t.red === red);
    if (index < 0) throw new Error(`No ${red ? 'red ' : ''}tile of kind ${kind} left in the pool`);
    return this.free.splice(index, 1)[0];
  }

  takeAll(spec) {
    return parseKinds(spec).map((wanted) => this.take(wanted));
  }
}

// Tiles for a notation string, for tests that only evaluate a hand.
export function tiles(spec, pool = new TilePool()) {
  return pool.takeAll(spec);
}

// A full 136-tile wall for startHand({ tiles }). `hands` is indexed by seat;
// `draws` are the tiles drawn after the deal, in order, starting with the
// dealer's fourteenth tile. Anything left unspecified is filled from the
// remaining tiles.
export function rigWall({
  dealer = 0, hands = [], draws = '', rinshan = '', dora = '', ura = '', redFives = true,
} = {}) {
  const pool = new TilePool({ redFives });
  const dealt = [0, 1, 2, 3].map((seat) => (hands[seat] ? pool.takeAll(hands[seat]) : null));
  for (const hand of dealt) {
    if (hand && hand.length !== HAND_SIZE) throw new Error(`A dealt hand needs 13 tiles, got ${hand.length}`);
  }
  const drawTiles = pool.takeAll(draws);
  const rinshanTiles = pool.takeAll(rinshan);
  const doraTiles = pool.takeAll(dora);
  const uraTiles = pool.takeAll(ura);
  const fill = (list, size) => {
    while (list.length < size) list.push(pool.free.shift());
    return list;
  };
  for (let seat = 0; seat < SEATS; seat++) if (!dealt[seat]) dealt[seat] = fill([], HAND_SIZE);
  // Replacement tiles come off the end of their four; indicators flip in order.
  const dead = [...fill(rinshanTiles, 4).reverse(), ...fill(doraTiles, 5), ...fill(uraTiles, 5)];
  // Everything after the dead wall is taken from the END: hands (dealer
  // first), then the draws.
  const dealOrder = [];
  for (let step = 0; step < SEATS; step++) dealOrder.push(...dealt[(dealer + step) % SEATS]);
  const live = [...pool.free, ...[...dealOrder, ...drawTiles].reverse()];
  const wall = [...dead, ...live];
  if (wall.length !== TILE_COUNT) throw new Error(`Rigged wall has ${wall.length} tiles`);
  return wall;
}

export function newGame(options = {}) {
  return createMahjongGame({
    players: [0, 1, 2, 3].map((i) => ({ id: `p${i}`, name: `P${i}`, isNPC: i > 0 })),
    dealer: 0,
    ...options,
  });
}

// A game with a rigged first hand already dealt. `patch` overrides fields of
// the game before the deal (honba, riichiSticks, …).
export function deal(rig = {}, gameOptions = {}, patch = {}) {
  const game = { ...newGame(gameOptions), ...patch };
  return startHand(game, { tiles: rigWall({ dealer: game.dealer, redFives: game.rules.redFives, ...rig }) });
}

export function act(state, seat, type, extra = {}) {
  return applyAction(state, seat, { type, ...extra });
}

export function findTile(state, seat, spec) {
  const wanted = parseKinds(spec)[0];
  const tile = state.hands[seat].find((t) => t.kind === wanted.kind && t.red === wanted.red);
  if (!tile) throw new Error(`Seat ${seat} does not hold ${spec}`);
  return tile;
}

export function discard(state, seat, spec) {
  return act(state, seat, 'discard', { tile: findTile(state, seat, spec).id });
}

export function riichi(state, seat, spec) {
  return act(state, seat, 'riichi', { tile: findTile(state, seat, spec).id });
}

// Everyone still being asked about the current tile passes.
export function passAll(state) {
  let current = state;
  while (current.phase === MAHJONG_PHASES.CALLS) {
    current = act(current, seatsToAct(current)[0], 'pass');
  }
  return current;
}

// The seat to move discards the tile it just drew, and nobody claims it.
export function tsumogiri(state) {
  const seat = state.turn;
  return passAll(act(state, seat, 'discard', { tile: state.drawn }));
}

export function actionTypes(actions) {
  return [...new Set(actions.map((a) => a.type))].sort();
}

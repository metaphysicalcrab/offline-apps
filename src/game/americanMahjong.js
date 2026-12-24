import { JOKER } from './americanMahjongTiles.js';
import { cardSection } from './americanMahjongCard.js';
import { findWin, isJokerless, exposureSizes, exposureTiles } from './americanMahjongHand.js';
import {
  AMERICAN_PHASES as P, AMERICAN_ACTIONS as A, CHARLESTON_KINDS as K, CHARLESTON_STEPS,
  OFFER_STEP, SEAT_COUNT, PASS_SIZE, PASS_TO,
  nextSeat, seatsAfter, startHand, charlestonStep, passableTiles,
} from './americanMahjongState.js';

// The rules of play: the Charleston, turns, calls, joker exchanges, the end
// of a hand and the payments. One state in, one state out:
// getLegalActions says what a seat may do, applyAction does it.

const SEATS = [0, 1, 2, 3];
const sameAction = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// --- The Charleston ----------------------------------------------------------

// What a seat still has to do at this step of the Charleston, as offers. A
// PASS_TILES offer is a template: choose between `min` and `max` of `tileIds`.
function charlestonActions(state, seat) {
  const { charleston } = state;
  const step = charlestonStep(state);
  if (step.kind === K.VOTE) {
    if (charleston.votes[seat] !== null) return [];
    return [{ type: A.VOTE, again: true }, { type: A.VOTE, again: false }];
  }
  if (step.kind === K.OFFER) {
    if (charleston.offers[seat] !== null) return [];
    const most = Math.min(PASS_SIZE, passableTiles(state.hands[seat]).length);
    return Array.from({ length: most + 1 }, (_, count) => ({ type: A.OFFER, count }));
  }
  if (charleston.picks[seat] !== null) return [];
  const tileIds = passableTiles(state.hands[seat]).map((tile) => tile.id);
  if (step.kind === K.COURTESY) {
    const count = charleston.agreed[seat];
    return [{ type: A.PASS_TILES, min: count, max: count, tileIds }];
  }
  return [{ type: A.PASS_TILES, min: step.blind ? 0 : PASS_SIZE, max: PASS_SIZE, tileIds }];
}

function isLegalPass(offer, action) {
  const ids = action.tileIds;
  if (!Array.isArray(ids) || ids.length < offer.min || ids.length > offer.max) return false;
  return new Set(ids).size === ids.length && ids.every((id) => offer.tileIds.includes(id));
}

// Moves the tiles of one pass. Each seat's own tiles go to the seat `to`
// steps on. On a blind pass a seat that put up fewer than three makes up the
// rest from the tiles arriving, oldest first, without their entering its rack
// — so a tile can travel more than one seat, as it does on a real table. If
// nobody put up a tile of their own there is nothing to hand on.
function movePasses(state, picks, to, blind) {
  const target = (seat) => (seat + to) % SEAT_COUNT;
  const arriving = SEATS.map(() => []);
  const owed = SEATS.map((seat) => (blind ? PASS_SIZE - picks[seat].length : 0));
  for (const seat of SEATS) {
    for (const id of picks[seat]) {
      const index = state.hands[seat].findIndex((tile) => tile.id === id);
      arriving[target(seat)].push(...state.hands[seat].splice(index, 1));
    }
  }
  let moved = true;
  while (moved) {
    moved = false;
    for (const seat of SEATS) {
      while (owed[seat] > 0 && arriving[seat].length > 0) {
        arriving[target(seat)].push(arriving[seat].shift());
        owed[seat]--;
        moved = true;
      }
    }
  }
  for (const seat of SEATS) {
    state.charleston.received[seat] = arriving[seat].map((tile) => tile.id);
    state.hands[seat].push(...arriving[seat]);
  }
}

function beginPlay(state) {
  state.phase = P.TURN;
  state.turn = state.dealer;
  state.drawn = null;
}

function goToStep(state, index) {
  const { charleston } = state;
  charleston.step = index;
  charleston.picks = SEATS.map(() => null);
  if (index >= CHARLESTON_STEPS.length) {
    beginPlay(state);
    return;
  }
  if (CHARLESTON_STEPS[index].kind === K.COURTESY) {
    if (charleston.agreed.every((count) => count === 0)) {
      goToStep(state, index + 1);
      return;
    }
    // Nothing to choose for a pair that agreed on no tiles.
    charleston.picks = charleston.agreed.map((count) => (count === 0 ? [] : null));
  }
}

function applyCharleston(state, seat, action) {
  const { charleston } = state;
  const step = charlestonStep(state);
  if (action.type === A.VOTE) {
    charleston.votes[seat] = action.again;
    if (charleston.votes.some((vote) => vote === null)) return;
    const against = SEATS.filter((s) => !charleston.votes[s]);
    charleston.stoppedBy = against.length > 0 ? against : null;
    goToStep(state, against.length > 0 ? OFFER_STEP : charleston.step + 1);
    return;
  }
  if (action.type === A.OFFER) {
    charleston.offers[seat] = action.count;
    if (charleston.offers.some((offer) => offer === null)) return;
    charleston.agreed = SEATS.map((s) => (
      Math.min(charleston.offers[s], charleston.offers[(s + PASS_TO.ACROSS) % SEAT_COUNT])
    ));
    goToStep(state, charleston.step + 1);
    return;
  }
  charleston.picks[seat] = [...action.tileIds];
  if (charleston.picks.some((pick) => pick === null)) return;
  movePasses(state, charleston.picks, step.to, Boolean(step.blind));
  goToStep(state, charleston.step + 1);
}

// --- Turns -------------------------------------------------------------------

// The jokers `seat` could take: one offer for each exposed joker's kind that
// the rack holds as a real tile.
function exchangeActions(state, seat) {
  const actions = [];
  for (const owner of SEATS) {
    state.exposures[owner].forEach((exposure, index) => {
      if (!exposure.tiles.some((tile) => tile.kind === JOKER)) return;
      const natural = state.hands[seat].find((tile) => tile.kind === exposure.kind);
      if (natural) actions.push({ type: A.EXCHANGE, seat: owner, index, tileId: natural.id });
    });
  }
  return actions;
}

function turnActions(state, seat) {
  const actions = [];
  if (findWin(state.hands[seat], state.exposures[seat])) actions.push({ type: A.MAHJONG });
  actions.push(...exchangeActions(state, seat));
  for (const tile of state.hands[seat]) actions.push({ type: A.DISCARD, tileId: tile.id });
  return actions;
}

// What each other seat may do with a discard. A joker can never be called.
// Once the wall is empty, the discard can only be taken for Mah Jongg.
function claimOptions(state, from, tile) {
  const options = SEATS.map(() => null);
  if (tile.kind === JOKER) return options;
  for (const seat of seatsAfter(from)) {
    const hand = state.hands[seat];
    const exposures = state.exposures[seat];
    if (findWin([...hand, tile], exposures)) {
      options[seat] = [{ type: A.MAHJONG }, { type: A.PASS }];
    } else if (state.wall.length > 0) {
      const sizes = exposureSizes(hand, exposures, tile.kind);
      if (sizes.length > 0) {
        options[seat] = [...sizes.map((size) => ({ type: A.CALL, size })), { type: A.PASS }];
      }
    }
  }
  return options;
}

const CLAIM_RANK = { [A.PASS]: 0, [A.CALL]: 1, [A.MAHJONG]: 2 };

function settleWin(state, seat, { from, tile }) {
  const tiles = state.hands[seat];
  const variant = findWin(tiles, state.exposures[seat]);
  const { hand } = variant;
  const selfPicked = from === null;
  const jokerless = isJokerless(tiles, state.exposures[seat])
    && !cardSection(hand.section).noJokerlessBonus;
  const payments = SEATS.map((payer) => {
    if (payer === seat) return 0;
    const doubles = (selfPicked || payer === from ? 1 : 0) + (jokerless ? 1 : 0);
    return hand.value * 2 ** doubles;
  });
  const deltas = payments.map((amount) => -amount);
  deltas[seat] = payments.reduce((sum, amount) => sum + amount, 0);
  state.players.forEach((player, index) => { player.points += deltas[index]; });
  state.phase = P.HAND_OVER;
  state.pending = null;
  state.announcement = { seat, type: A.MAHJONG, at: state.moveCount };
  state.result = {
    type: 'win',
    seat,
    from,
    selfPicked,
    tileId: tile ? tile.id : state.drawn,
    handId: hand.id,
    groups: variant.groups,
    value: hand.value,
    jokerless,
    payments,
    deltas,
  };
}

function settleWallGame(state) {
  state.phase = P.HAND_OVER;
  state.pending = null;
  state.announcement = null;
  state.result = { type: 'wall', deltas: SEATS.map(() => 0) };
}

// The next player draws, or the hand is drawn when the wall has run out.
function passTurn(state, from) {
  state.pending = null;
  if (state.wall.length === 0) {
    settleWallGame(state);
    return;
  }
  const seat = nextSeat(from);
  const tile = state.wall.pop();
  state.hands[seat].push(tile);
  state.turn = seat;
  state.drawn = tile.id;
  state.phase = P.TURN;
}

function makeExposure(state, seat, size) {
  const { tile, from } = state.pending;
  const fromRack = exposureTiles(state.hands[seat], tile.kind, size);
  const ids = fromRack.map((t) => t.id);
  state.hands[seat] = state.hands[seat].filter((t) => !ids.includes(t.id));
  state.exposures[seat].push({ kind: tile.kind, tiles: [tile, ...fromRack] });
  state.announcement = { seat, type: A.CALL, size, kind: tile.kind, from, at: state.moveCount };
  state.pending = null;
  state.turn = seat;
  state.drawn = null;
  state.phase = P.TURN;
}

// Settles the claim window once nobody still to answer could outrank the best
// claim made: Mah Jongg beats an exposure, and between equal claims the seat
// next in turn after the discarder wins.
function resolveClaims(state) {
  const { tile, from, options, answers } = state.pending;
  const order = seatsAfter(from);
  let best = null;
  for (const seat of order) {
    const answer = answers[seat];
    if (!answer || answer.type === A.PASS) continue;
    if (!best || CLAIM_RANK[answer.type] > CLAIM_RANK[best.answer.type]) best = { seat, answer };
  }
  for (const seat of order) {
    if (!options[seat] || answers[seat]) continue;
    if (!best) return;
    const strongest = Math.max(...options[seat].map((option) => CLAIM_RANK[option.type]));
    const bestRank = CLAIM_RANK[best.answer.type];
    if (strongest > bestRank) return;
    if (strongest === bestRank && order.indexOf(seat) < order.indexOf(best.seat)) return;
  }
  if (!best) {
    state.discards.push({ tile, seat: from });
    passTurn(state, from);
  } else if (best.answer.type === A.MAHJONG) {
    state.hands[best.seat].push(tile);
    settleWin(state, best.seat, { from, tile });
  } else {
    makeExposure(state, best.seat, best.answer.size);
  }
}

function applyTurn(state, seat, action) {
  if (action.type === A.MAHJONG) {
    settleWin(state, seat, { from: null, tile: null });
    return;
  }
  const hand = state.hands[seat];
  const index = hand.findIndex((tile) => tile.id === action.tileId);
  const [tile] = hand.splice(index, 1);
  if (action.type === A.EXCHANGE) {
    const exposure = state.exposures[action.seat][action.index];
    const jokerAt = exposure.tiles.findIndex((t) => t.kind === JOKER);
    hand.push(exposure.tiles[jokerAt]);
    exposure.tiles[jokerAt] = tile;
    state.announcement = { seat, type: A.EXCHANGE, kind: tile.kind, from: action.seat, at: state.moveCount };
    return;
  }
  state.drawn = null;
  state.announcement = null;
  const options = claimOptions(state, seat, tile);
  if (options.every((option) => option === null)) {
    state.discards.push({ tile, seat });
    passTurn(state, seat);
    return;
  }
  state.phase = P.CALLS;
  state.pending = { tile, from: seat, options, answers: SEATS.map(() => null) };
}

// --- The interface -----------------------------------------------------------

export function getLegalActions(state, seat) {
  if (state.phase === P.CHARLESTON) return charlestonActions(state, seat);
  if (state.phase === P.TURN) return state.turn === seat ? turnActions(state, seat) : [];
  if (state.phase === P.CALLS) {
    const { options, answers } = state.pending;
    return options[seat] && !answers[seat] ? options[seat] : [];
  }
  return [];
}

export function isLegalAction(state, seat, action) {
  if (!action || typeof action !== 'object') return false;
  return getLegalActions(state, seat).some((offer) => (
    offer.type === A.PASS_TILES
      ? action.type === A.PASS_TILES && isLegalPass(offer, action)
      : sameAction(offer, action)
  ));
}

export function applyAction(game, seat, action) {
  if (!isLegalAction(game, seat, action)) {
    throw new Error(`Illegal Mah Jongg action for seat ${seat}: ${JSON.stringify(action)}`);
  }
  const state = structuredClone(game);
  state.moveCount++;
  if (state.phase === P.CHARLESTON) {
    applyCharleston(state, seat, action);
  } else if (state.phase === P.TURN) {
    applyTurn(state, seat, action);
  } else {
    state.pending.answers[seat] = action;
    resolveClaims(state);
  }
  return state;
}

// The seats the table is waiting on.
export function seatsToAct(state) {
  return SEATS.filter((seat) => getLegalActions(state, seat).length > 0);
}

// --- After the hand ----------------------------------------------------------

// Final places, best first. Equal scores share a place; among them the seat
// that was East earlier is listed first.
export function getStandings(state) {
  const order = (seat) => (seat - state.initialDealer + SEAT_COUNT) % SEAT_COUNT;
  const rows = state.players
    .map((player, seat) => ({ seat, name: player.name, points: player.points }))
    .sort((a, b) => b.points - a.points || order(a.seat) - order(b.seat));
  return rows.map((row) => ({ ...row, place: rows.findIndex((other) => other.points === row.points) + 1 }));
}

// From a finished hand to the next deal — East passes to the right after
// every hand — or to the final standings once the last hand has been played.
export function nextHand(game) {
  if (game.phase !== P.HAND_OVER) throw new Error(`Cannot move on from ${game.phase}`);
  if (game.handCount >= game.rules.hands) {
    return { ...structuredClone(game), phase: P.GAME_OVER, final: { standings: getStandings(game) } };
  }
  return startHand({ ...game, dealer: nextSeat(game.dealer) });
}

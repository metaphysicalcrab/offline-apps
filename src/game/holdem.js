import { createShuffledDeck } from './deck.js';
import { bestOfSeven } from './pokerEval.js';

export const HOLDEM_PHASES = {
  WAITING: 'waiting',
  PREFLOP: 'preflop',
  FLOP: 'flop',
  TURN: 'turn',
  RIVER: 'river',
  SHOWDOWN: 'showdown',
  HAND_OVER: 'hand_over',
};

export const HOLDEM_ACTIONS = {
  FOLD: 'fold',
  CHECK: 'check',
  CALL: 'call',
  BET: 'bet',
  RAISE: 'raise',
  ALL_IN: 'allin',
};

const BETTING_PHASES = [
  HOLDEM_PHASES.PREFLOP,
  HOLDEM_PHASES.FLOP,
  HOLDEM_PHASES.TURN,
  HOLDEM_PHASES.RIVER,
];

function canAct(player) {
  return !player.sittingOut && !player.folded && !player.allIn;
}

function inHand(player) {
  return !player.sittingOut && !player.folded;
}

// Next seat index after fromIndex (wrapping) matching predicate; fromIndex
// itself is considered last. Returns -1 if no seat matches.
function nextIndexWhere(players, fromIndex, predicate) {
  for (let step = 1; step <= players.length; step++) {
    const i = (fromIndex + step) % players.length;
    if (predicate(players[i])) return i;
  }
  return -1;
}

function totalPot(players) {
  return players.reduce((sum, p) => sum + p.totalCommitted, 0);
}

function cloneState(state) {
  return {
    ...state,
    deck: [...state.deck],
    community: [...state.community],
    players: state.players.map((p) => ({ ...p, hole: [...p.hole] })),
  };
}

// Moves up to `amount` chips from the stack into the street bet; marks
// all-in when the stack empties. Mutates the (already cloned) player.
function commitChips(player, amount) {
  const put = Math.min(amount, player.chips);
  player.chips -= put;
  player.betThisStreet += put;
  player.totalCommitted += put;
  if (player.chips === 0) player.allIn = true;
  return put;
}

// The betting round is closed when nobody with chips still owes action.
// hasActedThisStreet is false for blind posts and is reset for other players
// by any full bet/raise, which is what gives the BB its preflop option and
// makes a short all-in NOT reopen the betting.
function isRoundClosed(state) {
  const actors = state.players.filter(canAct);
  if (actors.length === 0) return true;
  if (actors.length === 1) {
    // Everyone else is folded or all-in: the lone actor only owes a decision
    // if they still have chips to match (their extra would be uncalled anyway).
    return actors[0].betThisStreet >= state.currentBet;
  }
  return actors.every((p) => p.hasActedThisStreet && p.betThisStreet === state.currentBet);
}

function resetStreetBets(state) {
  for (const p of state.players) {
    p.betThisStreet = 0;
    p.hasActedThisStreet = false;
  }
  state.currentBet = 0;
  state.minRaiseSize = state.bigBlind;
  state.lastAggressorIndex = null;
}

function resolveFoldWin(state) {
  const winnerIndex = state.players.findIndex(inHand);
  const pot = totalPot(state.players);
  state.players[winnerIndex].chips += pot;
  state.results = {
    winners: [winnerIndex],
    perPlayer: state.players.map((p, i) => ({
      index: i,
      net: (i === winnerIndex ? pot : 0) - p.totalCommitted,
      handName: null,
      payout: i === winnerIndex ? pot : 0,
    })),
    board: [...state.community],
  };
  state.pot = pot;
  state.phase = HOLDEM_PHASES.HAND_OVER;
  state.currentIndex = -1;
  return state;
}

function resolveShowdown(state) {
  const n = state.players.length;
  const evals = state.players.map((p) =>
    inHand(p) ? bestOfSeven([...p.hole, ...state.community]) : null
  );
  const contenders = state.players
    .map((p, i) => (inHand(p) ? i : -1))
    .filter((i) => i >= 0);

  // Classic side-pot construction: each distinct commitment level slices one
  // pot from every player's stake, contested by the non-folded players
  // committed at least that deep. A level with a single eligible player is an
  // uncalled bet flowing back to its owner.
  const levels = [...new Set(state.players.map((p) => p.totalCommitted).filter((v) => v > 0))]
    .sort((a, b) => a - b);
  const payouts = new Array(n).fill(0);
  const potWinners = new Set();
  const seatDistance = (i) => (i - state.buttonIndex - 1 + n) % n;

  let prev = 0;
  for (const level of levels) {
    let amount = 0;
    for (const p of state.players) {
      amount += Math.max(0, Math.min(p.totalCommitted, level) - prev);
    }
    const eligible = contenders.filter((i) => state.players[i].totalCommitted >= level);
    const group = eligible.length > 0 ? eligible : contenders;
    const bestScore = Math.max(...group.map((i) => evals[i].score));
    const winners = group
      .filter((i) => evals[i].score === bestScore)
      .sort((a, b) => seatDistance(a) - seatDistance(b));
    const share = Math.floor(amount / winners.length);
    let remainder = amount - share * winners.length;
    for (const i of winners) {
      payouts[i] += share;
      if (remainder > 0) {
        payouts[i] += 1;
        remainder -= 1;
      }
    }
    if (group.length >= 2) {
      for (const i of winners) potWinners.add(i);
    }
    prev = level;
  }

  for (let i = 0; i < n; i++) state.players[i].chips += payouts[i];
  state.results = {
    winners: [...potWinners].sort((a, b) => a - b),
    perPlayer: state.players.map((p, i) => ({
      index: i,
      net: payouts[i] - p.totalCommitted,
      handName: evals[i] ? evals[i].name : null,
      payout: payouts[i],
    })),
    board: [...state.community],
  };
  state.pot = totalPot(state.players);
  state.phase = HOLDEM_PHASES.HAND_OVER;
  state.currentIndex = -1;
  return state;
}

// Advances one or more streets from a closed betting round, auto-running the
// board out when fewer than two players can still act.
function advanceFromClosedRound(state) {
  for (;;) {
    if (state.phase === HOLDEM_PHASES.RIVER) return resolveShowdown(state);
    resetStreetBets(state);
    if (state.phase === HOLDEM_PHASES.PREFLOP) {
      state.phase = HOLDEM_PHASES.FLOP;
      state.community.push(state.deck.pop(), state.deck.pop(), state.deck.pop());
    } else if (state.phase === HOLDEM_PHASES.FLOP) {
      state.phase = HOLDEM_PHASES.TURN;
      state.community.push(state.deck.pop());
    } else {
      state.phase = HOLDEM_PHASES.RIVER;
      state.community.push(state.deck.pop());
    }
    if (state.players.filter(canAct).length >= 2) {
      state.currentIndex = nextIndexWhere(state.players, state.buttonIndex, canAct);
      return state;
    }
  }
}

export function createHoldemGame({ players, smallBlind = 5, bigBlind = 10, buttonIndex = 0 }) {
  if (!Array.isArray(players) || players.length < 2 || players.length > 6) {
    throw new Error('Hold\'em requires 2 to 6 players');
  }
  return {
    phase: HOLDEM_PHASES.WAITING,
    deck: [],
    community: [],
    pot: 0,
    smallBlind,
    bigBlind,
    buttonIndex,
    currentIndex: -1,
    currentBet: 0,
    minRaiseSize: bigBlind,
    lastAggressorIndex: null,
    players: players.map((p) => ({
      id: p.id,
      name: p.name,
      chips: p.chips,
      isNPC: !!p.isNPC,
      hole: [],
      folded: false,
      allIn: false,
      sittingOut: p.chips === 0,
      betThisStreet: 0,
      totalCommitted: 0,
      hasActedThisStreet: false,
    })),
    results: null,
  };
}

export function startHand(state) {
  const s = cloneState(state);
  s.players = s.players.map((p) => ({
    ...p,
    hole: [],
    folded: false,
    allIn: false,
    sittingOut: p.chips === 0,
    betThisStreet: 0,
    totalCommitted: 0,
    hasActedThisStreet: false,
  }));
  s.community = [];
  s.results = null;
  s.currentBet = 0;
  s.minRaiseSize = s.bigBlind;
  s.lastAggressorIndex = null;

  const activeCount = s.players.filter((p) => !p.sittingOut).length;
  if (activeCount < 2) {
    throw new Error('Need at least 2 players with chips to start a hand');
  }
  if (s.players[s.buttonIndex].sittingOut) {
    s.buttonIndex = nextIndexWhere(s.players, s.buttonIndex, (p) => !p.sittingOut);
  }

  s.deck = createShuffledDeck();
  // Two passes of one card each, starting left of the button.
  for (let pass = 0; pass < 2; pass++) {
    let i = s.buttonIndex;
    for (let dealt = 0; dealt < activeCount; dealt++) {
      i = nextIndexWhere(s.players, i, (p) => !p.sittingOut);
      s.players[i].hole.push(s.deck.pop());
    }
  }

  const headsUp = activeCount === 2;
  const sbIndex = headsUp
    ? s.buttonIndex
    : nextIndexWhere(s.players, s.buttonIndex, (p) => !p.sittingOut);
  const bbIndex = nextIndexWhere(s.players, sbIndex, (p) => !p.sittingOut);
  commitChips(s.players[sbIndex], s.smallBlind);
  commitChips(s.players[bbIndex], s.bigBlind);
  // Short blinds simply stand at their all-in amount; callers match what is
  // actually posted rather than the nominal blind.
  s.currentBet = Math.max(s.players[sbIndex].betThisStreet, s.players[bbIndex].betThisStreet);
  s.lastAggressorIndex = bbIndex;
  s.pot = totalPot(s.players);
  s.phase = HOLDEM_PHASES.PREFLOP;

  if (isRoundClosed(s)) return advanceFromClosedRound(s);
  // First to act preflop: next live seat after the BB — heads-up that wraps
  // to the button (which posted the SB).
  s.currentIndex = nextIndexWhere(s.players, bbIndex, canAct);
  return s;
}

export function getLegalActions(state) {
  if (!BETTING_PHASES.includes(state.phase) || state.currentIndex < 0) return [];
  const p = state.players[state.currentIndex];
  if (!canAct(p)) return [];

  const actions = [{ type: HOLDEM_ACTIONS.FOLD }];
  const toCall = state.currentBet - p.betThisStreet;
  const allInTotal = p.betThisStreet + p.chips;

  if (toCall <= 0) {
    actions.push({ type: HOLDEM_ACTIONS.CHECK });
  } else {
    actions.push({ type: HOLDEM_ACTIONS.CALL, amount: Math.min(toCall, p.chips) });
  }

  if (state.currentBet === 0 && p.chips > 0) {
    actions.push({
      type: HOLDEM_ACTIONS.BET,
      min: Math.min(state.bigBlind, allInTotal),
      max: allInTotal,
    });
  } else if (state.currentBet > 0 && allInTotal > state.currentBet && !p.hasActedThisStreet) {
    // hasActedThisStreet gates re-raising: a full raise resets the flag for
    // everyone else, a short all-in does not — so a player who already acted
    // cannot raise again over a short all-in (standard reopening rule).
    actions.push({
      type: HOLDEM_ACTIONS.RAISE,
      min: Math.min(state.currentBet + state.minRaiseSize, allInTotal),
      max: allInTotal,
    });
  }
  return actions;
}

export function applyAction(state, action) {
  const legal = getLegalActions(state);
  if (legal.length === 0) throw new Error('No legal actions in this state');
  if (!action || !action.type) throw new Error('Action must have a type');

  const s = cloneState(state);
  const idx = s.currentIndex;
  const p = s.players[idx];

  let type = action.type;
  let amount = action.amount;
  if (type === HOLDEM_ACTIONS.ALL_IN) {
    const bet = legal.find((a) => a.type === HOLDEM_ACTIONS.BET);
    const raise = legal.find((a) => a.type === HOLDEM_ACTIONS.RAISE);
    const call = legal.find((a) => a.type === HOLDEM_ACTIONS.CALL);
    if (bet) {
      type = HOLDEM_ACTIONS.BET;
      amount = bet.max;
    } else if (raise) {
      type = HOLDEM_ACTIONS.RAISE;
      amount = raise.max;
    } else if (call && call.amount === p.chips) {
      type = HOLDEM_ACTIONS.CALL;
    } else {
      throw new Error('All-in is not available');
    }
  }

  const entry = legal.find((a) => a.type === type);
  if (!entry) throw new Error(`Illegal action: ${type}`);

  switch (type) {
    case HOLDEM_ACTIONS.FOLD:
      p.folded = true;
      p.hasActedThisStreet = true;
      break;
    case HOLDEM_ACTIONS.CHECK:
      p.hasActedThisStreet = true;
      break;
    case HOLDEM_ACTIONS.CALL:
      commitChips(p, s.currentBet - p.betThisStreet);
      p.hasActedThisStreet = true;
      break;
    case HOLDEM_ACTIONS.BET:
    case HOLDEM_ACTIONS.RAISE: {
      if (!Number.isInteger(amount) || amount < entry.min || amount > entry.max) {
        throw new Error(`Illegal ${type} amount ${amount} (min ${entry.min}, max ${entry.max})`);
      }
      const prevBet = s.currentBet;
      commitChips(p, amount - p.betThisStreet);
      s.currentBet = p.betThisStreet;
      p.hasActedThisStreet = true;
      const raiseSize = amount - prevBet;
      if (raiseSize >= s.minRaiseSize) {
        // A full bet/raise reopens the action for everyone else.
        s.minRaiseSize = raiseSize;
        s.lastAggressorIndex = idx;
        for (const q of s.players) {
          if (q !== p && canAct(q)) q.hasActedThisStreet = false;
        }
      }
      break;
    }
    default:
      throw new Error(`Unknown action: ${type}`);
  }

  s.pot = totalPot(s.players);
  if (s.players.filter(inHand).length === 1) return resolveFoldWin(s);
  if (isRoundClosed(s)) return advanceFromClosedRound(s);
  s.currentIndex = nextIndexWhere(s.players, idx, canAct);
  return s;
}

const MAX_SEATS = 6;

function isBetweenHands(state) {
  return state.phase === HOLDEM_PHASES.WAITING || state.phase === HOLDEM_PHASES.HAND_OVER;
}

// Seat a new player between hands (a multiplayer guest who arrived late, or
// one coming back after being sat out). No-op mid-hand, when the table is
// full, or if that id is already seated.
export function seatPlayer(state, { id, name, chips, isNPC = false }) {
  if (!isBetweenHands(state)) return state;
  if (state.players.length >= MAX_SEATS) return state;
  if (state.players.some((p) => p.id === id)) return state;
  const s = cloneState(state);
  s.players.push({
    id,
    name,
    chips,
    isNPC: !!isNPC,
    hole: [],
    folded: false,
    allIn: false,
    sittingOut: chips === 0,
    betThisStreet: 0,
    totalCommitted: 0,
    hasActedThisStreet: false,
  });
  return s;
}

// Take a player's seat away between hands (they left, or are away). The
// button keeps pointing at the same person where possible. No-op mid-hand or
// for an unknown id.
export function unseatPlayer(state, id) {
  if (!isBetweenHands(state)) return state;
  const index = state.players.findIndex((p) => p.id === id);
  if (index === -1) return state;
  const s = cloneState(state);
  s.players.splice(index, 1);
  if (index < s.buttonIndex) s.buttonIndex -= 1;
  if (s.players.length > 0) s.buttonIndex %= s.players.length;
  else s.buttonIndex = 0;
  // Results index into the old seating; they don't survive a reseat.
  s.results = null;
  if (s.phase === HOLDEM_PHASES.HAND_OVER) {
    s.phase = HOLDEM_PHASES.WAITING;
    s.pot = 0;
    s.community = [];
    s.currentIndex = -1;
  }
  return s;
}

// Top up a seat's stack between hands (a rebuy). No-op mid-hand, for an
// unknown seat, or for a non-positive / fractional amount.
export function addChips(state, id, amount) {
  if (!isBetweenHands(state)) return state;
  if (!Number.isInteger(amount) || amount <= 0) return state;
  if (!state.players.some((p) => p.id === id)) return state;
  const s = cloneState(state);
  s.players = s.players.map((p) => (
    p.id === id ? { ...p, chips: p.chips + amount, sittingOut: false } : p
  ));
  return s;
}

export function nextHand(state) {
  const s = cloneState(state);
  const next = nextIndexWhere(s.players, s.buttonIndex, (p) => p.chips > 0);
  if (next >= 0) s.buttonIndex = next;
  s.phase = HOLDEM_PHASES.WAITING;
  s.deck = [];
  s.community = [];
  s.pot = 0;
  s.currentIndex = -1;
  s.currentBet = 0;
  s.minRaiseSize = s.bigBlind;
  s.lastAggressorIndex = null;
  s.results = null;
  s.players = s.players.map((p) => ({
    ...p,
    hole: [],
    folded: false,
    allIn: false,
    sittingOut: p.chips === 0,
    betThisStreet: 0,
    totalCommitted: 0,
    hasActedThisStreet: false,
  }));
  return s;
}

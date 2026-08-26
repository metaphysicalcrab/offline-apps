import { HOLDEM_ACTIONS, getLegalActions } from './holdem.js';
import { bestOfSeven, HAND_RANKS } from './pokerEval.js';

export const NPC_PERSONALITIES = ['tight', 'loose', 'aggressive'];

// Ace-high values for hole-card evaluation (pokerEval keeps its own copy
// private, and constants.js uses A=1).
const HOLE_VALUES = {
  2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 7, 8: 8,
  9: 9, 10: 10, J: 11, Q: 12, K: 13, A: 14,
};

const PROFILES = {
  tight: { playThreshold: 0.42, raiseThreshold: 0.78, raiseFreq: 0.55, bluffChance: 0.02 },
  loose: { playThreshold: 0.28, raiseThreshold: 0.72, raiseFreq: 0.5, bluffChance: 0.07 },
  aggressive: { playThreshold: 0.34, raiseThreshold: 0.62, raiseFreq: 0.85, bluffChance: 0.14 },
};

// Rough 0..1 bucket for two hole cards: pairs, big cards, suited, connectors.
function preflopStrength(hole) {
  const values = hole.map((c) => HOLE_VALUES[c.rank]).sort((a, b) => b - a);
  const [high, low] = values;
  const suited = hole[0].suit === hole[1].suit;
  if (high === low) {
    return high >= 10 ? 0.95 : high >= 7 ? 0.75 : 0.55;
  }
  let strength;
  if (high === 14 && low >= 10) strength = 0.85;
  else if (high >= 12 && low >= 10) strength = 0.7;
  else if (high === 14) strength = 0.48;
  else if (high - low <= 1 && low >= 5) strength = 0.45;
  else if (high >= 12) strength = 0.32;
  else strength = 0.2;
  return strength + (suited ? 0.05 : 0);
}

const POSTFLOP_STRENGTH = {
  [HAND_RANKS.HIGH_CARD]: 0.2,
  [HAND_RANKS.PAIR]: 0.5,
  [HAND_RANKS.TWO_PAIR]: 0.75,
  [HAND_RANKS.THREE_KIND]: 0.85,
  [HAND_RANKS.STRAIGHT]: 0.9,
  [HAND_RANKS.FLUSH]: 0.92,
  [HAND_RANKS.FULL_HOUSE]: 0.96,
  [HAND_RANKS.FOUR_KIND]: 0.99,
  [HAND_RANKS.STRAIGHT_FLUSH]: 1,
  [HAND_RANKS.ROYAL_FLUSH]: 1,
};

function handStrength(state, player) {
  if (state.community.length === 0) return preflopStrength(player.hole);
  const best = bestOfSeven([...player.hole, ...state.community]);
  return POSTFLOP_STRENGTH[best.rank];
}

function clampAmount(entry, target) {
  return Math.max(entry.min, Math.min(entry.max, Math.round(target)));
}

export function getHoldemNPCAction(state, personality = 'tight') {
  const legal = getLegalActions(state);
  if (legal.length === 0) return { type: HOLDEM_ACTIONS.FOLD };
  const find = (type) => legal.find((a) => a.type === type);
  const check = find(HOLDEM_ACTIONS.CHECK);
  const call = find(HOLDEM_ACTIONS.CALL);
  const aggressive = find(HOLDEM_ACTIONS.BET) || find(HOLDEM_ACTIONS.RAISE);

  const profile = PROFILES[personality] || PROFILES.tight;
  const player = state.players[state.currentIndex];
  const strength = handStrength(state, player) + (Math.random() * 0.1 - 0.05);
  const pot = Math.max(state.pot, state.bigBlind * 2);

  const wantsRaise = strength >= profile.raiseThreshold && Math.random() < profile.raiseFreq;
  const wantsBluff = !!check && Math.random() < profile.bluffChance;
  if (aggressive && (wantsRaise || wantsBluff)) {
    // Size roughly half to full pot on top of the current bet, clamped legal.
    const sizing = pot * (0.5 + Math.random() * 0.5);
    const amount = clampAmount(aggressive, state.currentBet + sizing);
    return { type: aggressive.type, amount };
  }

  if (check) return { type: HOLDEM_ACTIONS.CHECK };

  // Facing a bet: demand a stronger hand the bigger the price.
  const price = call.amount / (pot + call.amount);
  const required = profile.playThreshold + price * 0.4;
  if (strength >= required) return { type: HOLDEM_ACTIONS.CALL };
  return { type: HOLDEM_ACTIONS.FOLD };
}

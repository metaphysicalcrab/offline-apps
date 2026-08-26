import { evaluateFive, HAND_RANKS } from './pokerEval.js';

export const VP_MIN_BET = 1;
export const VP_MAX_BET = 5;
export const VP_STARTING_CREDITS = 200;

// 9/6 Jacks or Better (full-pay). Column = coins bet (1-5); the max-bet
// royal jumps to 4000 — the reason max bet is always correct play.
export const VP_PAYTABLE = [
  { key: 'royal_flush', label: 'Royal Flush', pays: [250, 500, 750, 1000, 4000] },
  { key: 'straight_flush', label: 'Straight Flush', pays: [50, 100, 150, 200, 250] },
  { key: 'four_kind', label: 'Four of a Kind', pays: [25, 50, 75, 100, 125] },
  { key: 'full_house', label: 'Full House', pays: [9, 18, 27, 36, 45] },
  { key: 'flush', label: 'Flush', pays: [6, 12, 18, 24, 30] },
  { key: 'straight', label: 'Straight', pays: [4, 8, 12, 16, 20] },
  { key: 'three_kind', label: 'Three of a Kind', pays: [3, 6, 9, 12, 15] },
  { key: 'two_pair', label: 'Two Pair', pays: [2, 4, 6, 8, 10] },
  { key: 'jacks_or_better', label: 'Jacks or Better', pays: [1, 2, 3, 4, 5] },
];

const RANK_TO_KEY = {
  [HAND_RANKS.ROYAL_FLUSH]: 'royal_flush',
  [HAND_RANKS.STRAIGHT_FLUSH]: 'straight_flush',
  [HAND_RANKS.FOUR_KIND]: 'four_kind',
  [HAND_RANKS.FULL_HOUSE]: 'full_house',
  [HAND_RANKS.FLUSH]: 'flush',
  [HAND_RANKS.STRAIGHT]: 'straight',
  [HAND_RANKS.THREE_KIND]: 'three_kind',
  [HAND_RANKS.TWO_PAIR]: 'two_pair',
};

const JACK_VALUE = 11; // evaluateFive tiebreak values: J=11 .. A=14

// -> { key, label } for a paying hand, or null for a losing one.
export function classifyHand(cards) {
  const result = evaluateFive(cards);
  const key = RANK_TO_KEY[result.rank];
  if (key) {
    return { key, label: VP_PAYTABLE.find((r) => r.key === key).label };
  }
  // Only pairs of Jacks or better pay; the paired value leads the tiebreak.
  if (result.rank === HAND_RANKS.PAIR && result.tiebreak[0] >= JACK_VALUE) {
    return { key: 'jacks_or_better', label: 'Jacks or Better' };
  }
  return null;
}

export function payoutFor(key, bet) {
  const row = VP_PAYTABLE.find((r) => r.key === key);
  if (!row) return 0;
  return row.pays[bet - 1] ?? 0;
}

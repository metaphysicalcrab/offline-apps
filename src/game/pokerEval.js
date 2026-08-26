export const HAND_RANKS = {
  HIGH_CARD: 0,
  PAIR: 1,
  TWO_PAIR: 2,
  THREE_KIND: 3,
  STRAIGHT: 4,
  FLUSH: 5,
  FULL_HOUSE: 6,
  FOUR_KIND: 7,
  STRAIGHT_FLUSH: 8,
  ROYAL_FLUSH: 9,
};

export const HAND_NAMES = {
  [HAND_RANKS.HIGH_CARD]: 'High Card',
  [HAND_RANKS.PAIR]: 'Pair',
  [HAND_RANKS.TWO_PAIR]: 'Two Pair',
  [HAND_RANKS.THREE_KIND]: 'Three of a Kind',
  [HAND_RANKS.STRAIGHT]: 'Straight',
  [HAND_RANKS.FLUSH]: 'Flush',
  [HAND_RANKS.FULL_HOUSE]: 'Full House',
  [HAND_RANKS.FOUR_KIND]: 'Four of a Kind',
  [HAND_RANKS.STRAIGHT_FLUSH]: 'Straight Flush',
  [HAND_RANKS.ROYAL_FLUSH]: 'Royal Flush',
};

// Ace-high values for poker. Deliberately not RANK_VALUES from constants.js,
// which uses A=1 for high-low/blackjack ordering.
const POKER_RANK_VALUES = {
  2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 7, 8: 8,
  9: 9, 10: 10, J: 11, Q: 12, K: 13, A: 14,
};

// Base 15 fits any card value (max 14); rank * 15^5 dominates any packed
// tiebreak (at most 5 digits), so score totally orders all hands.
const TIEBREAK_BASE = 15;
const CATEGORY_STEP = TIEBREAK_BASE ** 5;

function pokerValue(card) {
  return POKER_RANK_VALUES[card.rank];
}

function packScore(rank, tiebreak) {
  const packed = tiebreak.reduce((acc, v) => acc * TIEBREAK_BASE + v, 0);
  return rank * CATEGORY_STEP + packed;
}

// Returns the straight's high card value, 0 if not a straight.
// The wheel (A-2-3-4-5) plays the ace low and returns 5.
function straightHigh(sortedValues) {
  const unique = [...new Set(sortedValues)];
  if (unique.length !== 5) return 0;
  if (unique[0] - unique[4] === 4) return unique[0];
  if (unique[0] === 14 && unique[1] === 5 && unique[4] === 2) return 5;
  return 0;
}

export function evaluateFive(cards) {
  if (cards.length !== 5) {
    throw new Error(`evaluateFive requires exactly 5 cards, got ${cards.length}`);
  }

  const values = cards.map(pokerValue).sort((a, b) => b - a);
  const counts = new Map();
  for (const v of values) counts.set(v, (counts.get(v) || 0) + 1);
  // Grouped card first, kickers after: count desc, then value desc.
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const shape = groups.map(([, count]) => count).join('');
  const groupValues = groups.map(([value]) => value);
  const isFlush = cards.every((c) => c.suit === cards[0].suit);
  const high = straightHigh(values);

  let rank;
  let tiebreak;
  if (high && isFlush) {
    rank = high === 14 ? HAND_RANKS.ROYAL_FLUSH : HAND_RANKS.STRAIGHT_FLUSH;
    tiebreak = [high];
  } else if (shape === '41') {
    rank = HAND_RANKS.FOUR_KIND;
    tiebreak = groupValues;
  } else if (shape === '32') {
    rank = HAND_RANKS.FULL_HOUSE;
    tiebreak = groupValues;
  } else if (isFlush) {
    rank = HAND_RANKS.FLUSH;
    tiebreak = values;
  } else if (high) {
    rank = HAND_RANKS.STRAIGHT;
    tiebreak = [high];
  } else if (shape === '311') {
    rank = HAND_RANKS.THREE_KIND;
    tiebreak = groupValues;
  } else if (shape === '221') {
    rank = HAND_RANKS.TWO_PAIR;
    tiebreak = groupValues;
  } else if (shape === '2111') {
    rank = HAND_RANKS.PAIR;
    tiebreak = groupValues;
  } else {
    rank = HAND_RANKS.HIGH_CARD;
    tiebreak = values;
  }

  return { rank, name: HAND_NAMES[rank], score: packScore(rank, tiebreak), tiebreak };
}

function fiveCardCombos(cards) {
  const combos = [];
  const chosen = [];
  const pick = (start) => {
    if (chosen.length === 5) {
      combos.push([...chosen]);
      return;
    }
    for (let i = start; i <= cards.length - (5 - chosen.length); i++) {
      chosen.push(cards[i]);
      pick(i + 1);
      chosen.pop();
    }
  };
  pick(0);
  return combos;
}

export function bestOfSeven(cards) {
  if (cards.length < 5 || cards.length > 7) {
    throw new Error(`bestOfSeven requires 5 to 7 cards, got ${cards.length}`);
  }

  let best = null;
  for (const combo of fiveCardCombos(cards)) {
    const result = evaluateFive(combo);
    if (!best || result.score > best.score) {
      best = { ...result, cards: combo };
    }
  }
  return best;
}

export function compareHands(a, b) {
  return a.score - b.score;
}

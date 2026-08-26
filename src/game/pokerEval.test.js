import { describe, it, expect } from 'vitest';
import { HAND_RANKS, HAND_NAMES, evaluateFive, bestOfSeven, compareHands } from './pokerEval.js';

let nextId = 0;

function card(spec) {
  const suit = spec.slice(-1);
  const rank = spec.slice(0, -1);
  return { rank, suit, id: nextId++ };
}

function hand(...specs) {
  return specs.map(card);
}

describe('evaluateFive category recognition', () => {
  it('recognizes high card', () => {
    const result = evaluateFive(hand('A♠', 'J♥', '9♦', '7♣', '3♠'));
    expect(result.rank).toBe(HAND_RANKS.HIGH_CARD);
    expect(result.name).toBe('High Card');
    expect(result.tiebreak).toEqual([14, 11, 9, 7, 3]);
  });

  it('recognizes a pair', () => {
    const result = evaluateFive(hand('8♠', '8♥', 'K♦', '5♣', '2♠'));
    expect(result.rank).toBe(HAND_RANKS.PAIR);
    expect(result.tiebreak).toEqual([8, 13, 5, 2]);
  });

  it('recognizes two pair', () => {
    const result = evaluateFive(hand('J♠', 'J♥', '4♦', '4♣', 'A♠'));
    expect(result.rank).toBe(HAND_RANKS.TWO_PAIR);
    expect(result.name).toBe('Two Pair');
    expect(result.tiebreak).toEqual([11, 4, 14]);
  });

  it('recognizes three of a kind', () => {
    const result = evaluateFive(hand('6♠', '6♥', '6♦', 'Q♣', '9♠'));
    expect(result.rank).toBe(HAND_RANKS.THREE_KIND);
    expect(result.tiebreak).toEqual([6, 12, 9]);
  });

  it('recognizes a straight', () => {
    const result = evaluateFive(hand('9♠', '8♥', '7♦', '6♣', '5♠'));
    expect(result.rank).toBe(HAND_RANKS.STRAIGHT);
    expect(result.tiebreak).toEqual([9]);
  });

  it('recognizes a flush', () => {
    const result = evaluateFive(hand('K♥', 'J♥', '8♥', '6♥', '2♥'));
    expect(result.rank).toBe(HAND_RANKS.FLUSH);
    expect(result.tiebreak).toEqual([13, 11, 8, 6, 2]);
  });

  it('recognizes a full house', () => {
    const result = evaluateFive(hand('10♠', '10♥', '10♦', '3♣', '3♠'));
    expect(result.rank).toBe(HAND_RANKS.FULL_HOUSE);
    expect(result.tiebreak).toEqual([10, 3]);
  });

  it('recognizes four of a kind', () => {
    const result = evaluateFive(hand('Q♠', 'Q♥', 'Q♦', 'Q♣', '7♠'));
    expect(result.rank).toBe(HAND_RANKS.FOUR_KIND);
    expect(result.tiebreak).toEqual([12, 7]);
  });

  it('recognizes a straight flush', () => {
    const result = evaluateFive(hand('9♣', '8♣', '7♣', '6♣', '5♣'));
    expect(result.rank).toBe(HAND_RANKS.STRAIGHT_FLUSH);
    expect(result.name).toBe('Straight Flush');
    expect(result.tiebreak).toEqual([9]);
  });

  it('recognizes a royal flush', () => {
    const result = evaluateFive(hand('A♦', 'K♦', 'Q♦', 'J♦', '10♦'));
    expect(result.rank).toBe(HAND_RANKS.ROYAL_FLUSH);
    expect(result.name).toBe('Royal Flush');
  });

  it('throws on wrong card count', () => {
    expect(() => evaluateFive(hand('A♠', 'K♠', 'Q♠', 'J♠'))).toThrow();
  });
});

describe('straight edge cases', () => {
  it('scores the wheel as a 5-high straight', () => {
    const wheel = evaluateFive(hand('A♠', '2♥', '3♦', '4♣', '5♠'));
    expect(wheel.rank).toBe(HAND_RANKS.STRAIGHT);
    expect(wheel.tiebreak).toEqual([5]);

    const sixHigh = evaluateFive(hand('2♠', '3♥', '4♦', '5♣', '6♠'));
    expect(compareHands(sixHigh, wheel)).toBeGreaterThan(0);
  });

  it('scores the wheel straight flush below a 6-high straight flush, not as royal', () => {
    const steelWheel = evaluateFive(hand('A♥', '2♥', '3♥', '4♥', '5♥'));
    expect(steelWheel.rank).toBe(HAND_RANKS.STRAIGHT_FLUSH);
    expect(steelWheel.tiebreak).toEqual([5]);

    const sixHigh = evaluateFive(hand('2♣', '3♣', '4♣', '5♣', '6♣'));
    expect(compareHands(sixHigh, steelWheel)).toBeGreaterThan(0);
  });

  it('recognizes the ace-high straight', () => {
    const broadway = evaluateFive(hand('A♠', 'K♥', 'Q♦', 'J♣', '10♠'));
    expect(broadway.rank).toBe(HAND_RANKS.STRAIGHT);
    expect(broadway.tiebreak).toEqual([14]);

    const kingHigh = evaluateFive(hand('K♠', 'Q♥', 'J♦', '10♣', '9♠'));
    expect(compareHands(broadway, kingHigh)).toBeGreaterThan(0);
  });

  it('does not treat A-K-Q-J-9 or Q-K-A-2-3 as straights', () => {
    expect(evaluateFive(hand('A♠', 'K♥', 'Q♦', 'J♣', '9♠')).rank).toBe(HAND_RANKS.HIGH_CARD);
    expect(evaluateFive(hand('Q♠', 'K♥', 'A♦', '2♣', '3♠')).rank).toBe(HAND_RANKS.HIGH_CARD);
  });
});

describe('category ordering', () => {
  it('ranks a flush above any straight', () => {
    const worstFlush = evaluateFive(hand('7♠', '5♠', '4♠', '3♠', '2♠'));
    const bestStraight = evaluateFive(hand('A♠', 'K♥', 'Q♦', 'J♣', '10♠'));
    expect(compareHands(worstFlush, bestStraight)).toBeGreaterThan(0);
  });

  it('ranks a full house above any flush', () => {
    const worstFullHouse = evaluateFive(hand('2♠', '2♥', '2♦', '3♣', '3♠'));
    const bestFlush = evaluateFive(hand('A♠', 'K♠', 'Q♠', 'J♠', '9♠'));
    expect(compareHands(worstFullHouse, bestFlush)).toBeGreaterThan(0);
  });

  it('orders every category by score', () => {
    const ladder = [
      hand('A♠', 'J♥', '9♦', '7♣', '3♠'),
      hand('2♠', '2♥', '4♦', '5♣', '7♠'),
      hand('2♠', '2♥', '3♦', '3♣', '4♠'),
      hand('2♠', '2♥', '2♦', '3♣', '4♠'),
      hand('A♠', '2♥', '3♦', '4♣', '5♠'),
      hand('7♠', '5♠', '4♠', '3♠', '2♠'),
      hand('2♠', '2♥', '2♦', '3♣', '3♠'),
      hand('2♠', '2♥', '2♦', '2♣', '3♠'),
      hand('A♥', '2♥', '3♥', '4♥', '5♥'),
      hand('A♦', 'K♦', 'Q♦', 'J♦', '10♦'),
    ];
    const scores = ladder.map((cards) => evaluateFive(cards).score);
    for (let i = 1; i < scores.length; i++) {
      expect(scores[i]).toBeGreaterThan(scores[i - 1]);
    }
  });
});

describe('kicker comparisons', () => {
  it('breaks pair-vs-pair ties on kickers', () => {
    const kingsAceKicker = evaluateFive(hand('K♠', 'K♥', 'A♦', 'Q♣', 'J♠'));
    const kingsNineKicker = evaluateFive(hand('K♦', 'K♣', 'A♠', 'Q♥', '9♦'));
    expect(compareHands(kingsAceKicker, kingsNineKicker)).toBeGreaterThan(0);
  });

  it('breaks two-pair ties on high pair, low pair, then kicker', () => {
    const acesAndTwos = evaluateFive(hand('A♠', 'A♥', '2♦', '2♣', '3♠'));
    const kingsAndQueens = evaluateFive(hand('K♠', 'K♥', 'Q♦', 'Q♣', 'A♠'));
    expect(compareHands(acesAndTwos, kingsAndQueens)).toBeGreaterThan(0);

    const jacksAndFivesHigh = evaluateFive(hand('J♠', 'J♥', '5♦', '5♣', 'K♠'));
    const jacksAndFivesLow = evaluateFive(hand('J♦', 'J♣', '5♠', '5♥', '9♦'));
    expect(compareHands(jacksAndFivesHigh, jacksAndFivesLow)).toBeGreaterThan(0);

    const jacksAndFours = evaluateFive(hand('J♠', 'J♥', '4♦', '4♣', 'A♠'));
    expect(compareHands(jacksAndFivesLow, jacksAndFours)).toBeGreaterThan(0);
  });

  it('treats identical hands in different suits as equal', () => {
    const a = evaluateFive(hand('K♠', 'K♥', 'A♦', 'Q♣', 'J♠'));
    const b = evaluateFive(hand('K♦', 'K♣', 'A♥', 'Q♠', 'J♦'));
    expect(compareHands(a, b)).toBe(0);
    expect(a.score).toBe(b.score);
  });
});

describe('bestOfSeven', () => {
  it('finds the board flush over a pocket pair', () => {
    const cards = hand('A♠', 'A♦', '9♥', '7♥', '5♥', '3♥', '2♥');
    const best = bestOfSeven(cards);
    expect(best.rank).toBe(HAND_RANKS.FLUSH);
    expect(best.cards).toHaveLength(5);
    expect(best.cards.every((c) => c.suit === '♥')).toBe(true);
  });

  it('handles counterfeit two pair by playing the board pairs', () => {
    const cards = hand('2♠', '2♦', '8♥', '8♣', 'K♠', 'K♦', 'Q♥');
    const best = bestOfSeven(cards);
    expect(best.rank).toBe(HAND_RANKS.TWO_PAIR);
    expect(best.tiebreak).toEqual([13, 8, 12]);
    expect(best.cards.some((c) => c.rank === '2')).toBe(false);
  });

  it('picks the highest straight available in seven cards', () => {
    const cards = hand('5♠', '6♦', '7♥', '8♣', '9♠', '10♦', '2♥');
    const best = bestOfSeven(cards);
    expect(best.rank).toBe(HAND_RANKS.STRAIGHT);
    expect(best.tiebreak).toEqual([10]);
  });

  it('works with exactly five cards', () => {
    const cards = hand('Q♠', 'Q♥', 'Q♦', 'Q♣', '7♠');
    const best = bestOfSeven(cards);
    expect(best.rank).toBe(HAND_RANKS.FOUR_KIND);
    expect(best.cards).toHaveLength(5);
  });

  it('works with six cards', () => {
    const cards = hand('10♠', '10♥', '10♦', '3♣', '3♠', 'A♦');
    const best = bestOfSeven(cards);
    expect(best.rank).toBe(HAND_RANKS.FULL_HOUSE);
    expect(best.tiebreak).toEqual([10, 3]);
  });

  it('throws outside 5-7 cards', () => {
    expect(() => bestOfSeven(hand('A♠', 'K♠', 'Q♠', 'J♠'))).toThrow();
    expect(() => bestOfSeven(hand('A♠', 'K♠', 'Q♠', 'J♠', '10♠', '9♠', '8♠', '7♠'))).toThrow();
  });
});

describe('compareHands', () => {
  it('returns positive when a wins, negative when b wins, zero when tied', () => {
    const flush = evaluateFive(hand('K♥', 'J♥', '8♥', '6♥', '2♥'));
    const straight = evaluateFive(hand('9♠', '8♥', '7♦', '6♣', '5♠'));
    expect(compareHands(flush, straight)).toBeGreaterThan(0);
    expect(compareHands(straight, flush)).toBeLessThan(0);
    expect(compareHands(flush, flush)).toBe(0);
  });

  it('compares evaluateFive results against bestOfSeven results', () => {
    const seven = bestOfSeven(hand('A♠', 'A♦', 'A♥', 'K♣', 'K♠', '3♦', '2♥'));
    const five = evaluateFive(hand('Q♠', 'Q♥', 'Q♦', 'J♣', 'J♠'));
    expect(seven.rank).toBe(HAND_RANKS.FULL_HOUSE);
    expect(compareHands(seven, five)).toBeGreaterThan(0);
  });
});

describe('HAND_NAMES', () => {
  it('has a display name for every rank', () => {
    for (const value of Object.values(HAND_RANKS)) {
      expect(typeof HAND_NAMES[value]).toBe('string');
      expect(HAND_NAMES[value].length).toBeGreaterThan(0);
    }
  });
});

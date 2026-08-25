import { describe, it, expect } from 'vitest';
import {
  getOptimalAction,
  getHiLoValue,
  getRunningCount,
  getTrueCount,
} from './blackjackStrategy.js';
import { BLACKJACK_ACTIONS } from '../constants.js';

const { HIT, STAND, DOUBLE, SPLIT, SURRENDER } = BLACKJACK_ACTIONS;

const c = (rank, suit = '♠') => ({ rank, suit });
const cards = (...ranks) => ranks.map((r) => c(r));

// All actions on the table — chart lookups return the raw table cell.
const ALL = [HIT, STAND, DOUBLE, SPLIT, SURRENDER];

describe('getHiLoValue', () => {
  it('counts 2-6 as +1', () => {
    for (const rank of ['2', '3', '4', '5', '6']) {
      expect(getHiLoValue(c(rank))).toBe(1);
    }
  });

  it('counts 7-9 as 0', () => {
    for (const rank of ['7', '8', '9']) {
      expect(getHiLoValue(c(rank))).toBe(0);
    }
  });

  it('counts 10, faces, and aces as -1', () => {
    for (const rank of ['10', 'J', 'Q', 'K', 'A']) {
      expect(getHiLoValue(c(rank))).toBe(-1);
    }
  });
});

describe('getRunningCount', () => {
  it('sums Hi-Lo values over the dealt cards', () => {
    // +1 +1 0 -1 -1 = 0
    expect(getRunningCount(cards('2', '6', '8', 'K', 'A'))).toBe(0);
    // +1 +1 +1 = 3
    expect(getRunningCount(cards('3', '4', '5'))).toBe(3);
  });

  it('is 0 for no cards', () => {
    expect(getRunningCount([])).toBe(0);
  });
});

describe('getTrueCount', () => {
  it('divides the running count by decks remaining', () => {
    expect(getTrueCount(6, 3)).toBe(2);
    expect(getTrueCount(-7, 2)).toBe(-3.5);
  });

  it('rounds to one decimal place', () => {
    expect(getTrueCount(1, 3)).toBe(0.3);
    expect(getTrueCount(2, 3)).toBe(0.7);
  });

  it('returns the raw running count when no decks remain', () => {
    expect(getTrueCount(5, 0)).toBe(5);
    expect(getTrueCount(5, -1)).toBe(5);
  });
});

describe('getOptimalAction — hard totals', () => {
  it('surrenders hard 15 vs 10 but hits vs A', () => {
    expect(getOptimalAction(cards('10', '5'), c('10'), ALL)).toBe(SURRENDER);
    expect(getOptimalAction(cards('10', '5'), c('A'), ALL)).toBe(HIT);
  });

  it('surrenders hard 16 vs 9, 10, and A', () => {
    expect(getOptimalAction(cards('10', '6'), c('9'), ALL)).toBe(SURRENDER);
    expect(getOptimalAction(cards('10', '6'), c('10'), ALL)).toBe(SURRENDER);
    expect(getOptimalAction(cards('10', '6'), c('A'), ALL)).toBe(SURRENDER);
  });

  it('stands hard 16 vs a weak dealer card', () => {
    expect(getOptimalAction(cards('10', '6'), c('6'), ALL)).toBe(STAND);
  });

  it('treats face-card upcards as 10', () => {
    expect(getOptimalAction(cards('10', '6'), c('K'), ALL)).toBe(SURRENDER);
    expect(getOptimalAction(cards('10', '6'), c('Q'), ALL)).toBe(SURRENDER);
    expect(getOptimalAction(cards('10', '6'), c('J'), ALL)).toBe(SURRENDER);
  });

  it('doubles hard 11 vs 2-10, hits vs A under S17, doubles vs A under H17', () => {
    expect(getOptimalAction(cards('6', '5'), c('2'), ALL)).toBe(DOUBLE);
    expect(getOptimalAction(cards('6', '5'), c('10'), ALL)).toBe(DOUBLE);
    expect(getOptimalAction(cards('6', '5'), c('A'), ALL)).toBe(HIT);
    expect(getOptimalAction(cards('6', '5'), c('A'), ALL, { dealerStandsSoft17: false })).toBe(DOUBLE);
  });

  it('always stands hard 17+', () => {
    expect(getOptimalAction(cards('10', '7'), c('A'), ALL)).toBe(STAND);
    expect(getOptimalAction(cards('10', '9'), c('10'), ALL)).toBe(STAND);
  });
});

describe('getOptimalAction — soft totals', () => {
  it('stands soft 18 vs 2', () => {
    expect(getOptimalAction(cards('A', '7'), c('2'), ALL)).toBe(STAND);
  });

  it('doubles soft 18 vs 3-6', () => {
    for (const up of ['3', '4', '5', '6']) {
      expect(getOptimalAction(cards('A', '7'), c(up), ALL)).toBe(DOUBLE);
    }
  });

  it('hits soft 18 vs 9', () => {
    expect(getOptimalAction(cards('A', '7'), c('9'), ALL)).toBe(HIT);
  });

  it('always stands soft 19 (S17 chart: no double vs 6)', () => {
    for (const up of ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'A']) {
      expect(getOptimalAction(cards('A', '8'), c(up), ALL)).toBe(STAND);
    }
  });
});

describe('getOptimalAction — pairs', () => {
  it('always splits aces and 8s', () => {
    for (const up of ['2', '6', '10', 'A']) {
      expect(getOptimalAction([c('A', '♠'), c('A', '♥')], c(up), ALL)).toBe(SPLIT);
      expect(getOptimalAction([c('8', '♠'), c('8', '♥')], c(up), ALL)).toBe(SPLIT);
    }
  });

  it('never splits 10s (face pairs included)', () => {
    expect(getOptimalAction([c('10', '♠'), c('10', '♥')], c('5'), ALL)).toBe(STAND);
    expect(getOptimalAction([c('K', '♠'), c('K', '♥')], c('6'), ALL)).toBe(STAND);
  });

  it('never splits 5s — doubles vs 2-9, hits vs 10/A', () => {
    for (const up of ['2', '5', '9']) {
      expect(getOptimalAction([c('5', '♠'), c('5', '♥')], c(up), ALL)).toBe(DOUBLE);
    }
    expect(getOptimalAction([c('5', '♠'), c('5', '♥')], c('10'), ALL)).toBe(HIT);
    expect(getOptimalAction([c('5', '♠'), c('5', '♥')], c('A'), ALL)).toBe(HIT);
  });

  it('stands 9s vs 7, 10, and A but splits otherwise', () => {
    const nines = () => [c('9', '♠'), c('9', '♥')];
    expect(getOptimalAction(nines(), c('7'), ALL)).toBe(STAND);
    expect(getOptimalAction(nines(), c('10'), ALL)).toBe(STAND);
    expect(getOptimalAction(nines(), c('A'), ALL)).toBe(STAND);
    expect(getOptimalAction(nines(), c('6'), ALL)).toBe(SPLIT);
    expect(getOptimalAction(nines(), c('8'), ALL)).toBe(SPLIT);
  });

  it('falls through to the hard table when split is unavailable', () => {
    // 8,8 vs 10 without split: hard 16 vs 10 = surrender.
    expect(getOptimalAction([c('8', '♠'), c('8', '♥')], c('10'), [HIT, STAND, DOUBLE, SURRENDER]))
      .toBe(SURRENDER);
  });
});

describe('getOptimalAction — fallbacks when the chart action is unavailable', () => {
  it('stands a 3-card soft 18 vs 4 with only hit/stand (double-else-stand)', () => {
    expect(getOptimalAction(cards('A', '3', '4'), c('4'), [HIT, STAND])).toBe(STAND);
  });

  it('hits a 2-card hard 10 vs 5 without double (double-else-hit)', () => {
    expect(getOptimalAction(cards('6', '4'), c('5'), [HIT, STAND])).toBe(HIT);
  });

  it('hits when surrender is unavailable', () => {
    expect(getOptimalAction(cards('10', '6'), c('10'), [HIT, STAND, DOUBLE])).toBe(HIT);
    expect(getOptimalAction(cards('10', '5'), c('10'), [HIT, STAND])).toBe(HIT);
  });

  it('falls back on soft 13-17 doubles to hit, not stand', () => {
    // A,6 (soft 17) vs 5 is a double; without it the chart says hit.
    expect(getOptimalAction(cards('A', '6'), c('5'), [HIT, STAND])).toBe(HIT);
  });
});

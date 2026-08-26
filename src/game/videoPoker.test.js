import { describe, it, expect } from 'vitest';
import { classifyHand, payoutFor, VP_PAYTABLE, VP_MAX_BET } from './videoPoker.js';

let id = 0;
const c = (rank, suit = '♠') => ({ rank, suit, id: id++ });

describe('classifyHand', () => {
  it('recognizes a royal flush', () => {
    expect(classifyHand([c('A', '♥'), c('K', '♥'), c('Q', '♥'), c('J', '♥'), c('10', '♥')]).key)
      .toBe('royal_flush');
  });

  it('recognizes a wheel straight flush as straight flush, not royal', () => {
    expect(classifyHand([c('A', '♣'), c('2', '♣'), c('3', '♣'), c('4', '♣'), c('5', '♣')]).key)
      .toBe('straight_flush');
  });

  it('recognizes four of a kind, full house, flush, straight, trips, two pair', () => {
    expect(classifyHand([c('9', '♠'), c('9', '♥'), c('9', '♦'), c('9', '♣'), c('2', '♠')]).key).toBe('four_kind');
    expect(classifyHand([c('9', '♠'), c('9', '♥'), c('9', '♦'), c('2', '♣'), c('2', '♠')]).key).toBe('full_house');
    expect(classifyHand([c('2', '♦'), c('5', '♦'), c('9', '♦'), c('J', '♦'), c('K', '♦')]).key).toBe('flush');
    expect(classifyHand([c('5', '♠'), c('6', '♥'), c('7', '♦'), c('8', '♣'), c('9', '♠')]).key).toBe('straight');
    expect(classifyHand([c('4', '♠'), c('4', '♥'), c('4', '♦'), c('8', '♣'), c('9', '♠')]).key).toBe('three_kind');
    expect(classifyHand([c('4', '♠'), c('4', '♥'), c('8', '♦'), c('8', '♣'), c('9', '♠')]).key).toBe('two_pair');
  });

  it('pays a pair of jacks, queens, kings, and aces', () => {
    for (const rank of ['J', 'Q', 'K', 'A']) {
      expect(classifyHand([c(rank, '♠'), c(rank, '♥'), c('2', '♦'), c('7', '♣'), c('9', '♠')])?.key)
        .toBe('jacks_or_better');
    }
  });

  it('does not pay a pair of tens or lower, or high card', () => {
    expect(classifyHand([c('10', '♠'), c('10', '♥'), c('2', '♦'), c('7', '♣'), c('9', '♠')])).toBeNull();
    expect(classifyHand([c('2', '♠'), c('2', '♥'), c('K', '♦'), c('7', '♣'), c('9', '♠')])).toBeNull();
    expect(classifyHand([c('A', '♠'), c('K', '♥'), c('2', '♦'), c('7', '♣'), c('9', '♠')])).toBeNull();
  });
});

describe('payoutFor', () => {
  it('scales linearly except the max-bet royal', () => {
    expect(payoutFor('jacks_or_better', 1)).toBe(1);
    expect(payoutFor('jacks_or_better', 5)).toBe(5);
    expect(payoutFor('full_house', 3)).toBe(27);
    expect(payoutFor('royal_flush', 4)).toBe(1000);
    expect(payoutFor('royal_flush', VP_MAX_BET)).toBe(4000);
  });

  it('returns 0 for unknown keys', () => {
    expect(payoutFor(null, 5)).toBe(0);
    expect(payoutFor('nope', 5)).toBe(0);
  });

  it('has a 9/6 table (full pay)', () => {
    expect(VP_PAYTABLE.find((r) => r.key === 'full_house').pays[0]).toBe(9);
    expect(VP_PAYTABLE.find((r) => r.key === 'flush').pays[0]).toBe(6);
  });
});

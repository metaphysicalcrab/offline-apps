import { describe, it, expect } from 'vitest';
import {
  calculateHand,
  isBlackjack,
  isBusted,
  canSplit,
  canDouble,
  canSurrender,
  shouldDealerHit,
  resolveHand,
  getAvailableActions,
  needsNewShoe,
  getHandDisplayTotal,
} from './blackjack.js';
import { HAND_STATUS, BLACKJACK_ACTIONS } from '../constants.js';

const c = (rank, suit = '♠') => ({ rank, suit });
const cards = (...ranks) => ranks.map((r) => c(r));

// Default hand fixture; override fields per test.
const makeHand = (ranks, overrides = {}) => ({
  cards: cards(...ranks),
  bet: 100,
  status: HAND_STATUS.STAND,
  insuranceBet: 0,
  ...overrides,
});

const CONFIG = {
  blackjackPays: 1.5,
  doubleAfterSplit: true,
  resplitLimit: 4,
  surrenderAllowed: true,
};

describe('calculateHand', () => {
  it('treats [A,6] as soft 17', () => {
    expect(calculateHand(cards('A', '6'))).toEqual({ total: 17, soft: true });
  });

  it('treats [A,6,9] as hard 16 (ace demoted to 1)', () => {
    expect(calculateHand(cards('A', '6', '9'))).toEqual({ total: 16, soft: false });
  });

  it('treats [A,A] as soft 12 (one ace stays 11)', () => {
    expect(calculateHand(cards('A', 'A'))).toEqual({ total: 12, soft: true });
  });

  it('treats [A,A,9] as soft 21', () => {
    expect(calculateHand(cards('A', 'A', '9'))).toEqual({ total: 21, soft: true });
  });

  it('busts hard hands over 21', () => {
    expect(calculateHand(cards('K', 'Q', '5'))).toEqual({ total: 25, soft: false });
  });

  it('demotes every ace when needed and can still bust', () => {
    // A,A,K,10 -> 11+11+10+10=42 -> demote both aces -> 22 hard bust
    expect(calculateHand(cards('A', 'A', 'K', '10'))).toEqual({ total: 22, soft: false });
  });

  it('counts face cards as 10', () => {
    expect(calculateHand(cards('J', 'Q'))).toEqual({ total: 20, soft: false });
  });
});

describe('isBlackjack', () => {
  it('is true for a two-card 21', () => {
    expect(isBlackjack(cards('A', 'K'))).toBe(true);
    expect(isBlackjack(cards('10', 'A'))).toBe(true);
  });

  it('is false for a three-card 21', () => {
    expect(isBlackjack(cards('7', '7', '7'))).toBe(false);
  });

  it('is false for a two-card non-21', () => {
    expect(isBlackjack(cards('K', 'Q'))).toBe(false);
  });

  it('is false for a single ace', () => {
    expect(isBlackjack(cards('A'))).toBe(false);
  });
});

describe('isBusted', () => {
  it('is true over 21', () => {
    expect(isBusted(cards('K', 'Q', '5'))).toBe(true);
  });

  it('is false at exactly 21', () => {
    expect(isBusted(cards('A', 'K'))).toBe(false);
  });

  it('is false when aces rescue the hand', () => {
    expect(isBusted(cards('A', 'A', '9'))).toBe(false);
  });
});

describe('canSplit', () => {
  it('allows splitting a matching-rank pair with enough chips', () => {
    const hand = { cards: [c('8', '♠'), c('8', '♥')], bet: 100 };
    expect(canSplit(hand, 1, 4, 1000, true)).toBe(true);
  });

  it('requires exact rank match — K/Q (both 10-value) cannot split', () => {
    const hand = { cards: [c('K'), c('Q')], bet: 100 };
    expect(canSplit(hand, 1, 4, 1000, true)).toBe(false);
  });

  it('allows splitting aces', () => {
    const hand = { cards: [c('A', '♠'), c('A', '♥')], bet: 100 };
    expect(canSplit(hand, 1, 4, 1000, true)).toBe(true);
  });

  it('rejects when the resplit limit is reached', () => {
    const hand = { cards: [c('8', '♠'), c('8', '♥')], bet: 100 };
    expect(canSplit(hand, 4, 4, 1000, true)).toBe(false);
  });

  it('rejects when chips cannot cover a second bet', () => {
    const hand = { cards: [c('8', '♠'), c('8', '♥')], bet: 100 };
    expect(canSplit(hand, 1, 4, 99, true)).toBe(false);
    expect(canSplit(hand, 1, 4, 100, true)).toBe(true);
  });

  it('rejects hands with more than two cards', () => {
    const hand = { cards: cards('8', '8', '8'), bet: 100 };
    expect(canSplit(hand, 1, 4, 1000, true)).toBe(false);
  });
});

describe('canDouble', () => {
  it('allows doubling a two-card hand with any chips left (double for less)', () => {
    const hand = { cards: cards('5', '6'), bet: 100 };
    expect(canDouble(hand, 1000)).toBe(true);
    // Even 1 chip — less than the bet — still permits doubling for less.
    expect(canDouble(hand, 1)).toBe(true);
  });

  it('rejects with zero chips', () => {
    const hand = { cards: cards('5', '6'), bet: 100 };
    expect(canDouble(hand, 0)).toBe(false);
  });

  it('rejects after hitting (three cards)', () => {
    const hand = { cards: cards('2', '3', '5'), bet: 100 };
    expect(canDouble(hand, 1000)).toBe(false);
  });
});

describe('canSurrender', () => {
  it('allows surrender only on a two-card hand as the first action', () => {
    expect(canSurrender({ cards: cards('10', '6') }, true)).toBe(true);
  });

  it('rejects after the first action', () => {
    expect(canSurrender({ cards: cards('10', '6') }, false)).toBe(false);
  });

  it('rejects with more than two cards', () => {
    expect(canSurrender({ cards: cards('10', '3', '3') }, true)).toBe(false);
  });
});

describe('shouldDealerHit', () => {
  it('hits below 17', () => {
    expect(shouldDealerHit(cards('10', '6'), true)).toBe(true);
    expect(shouldDealerHit(cards('10', '6'), false)).toBe(true);
  });

  it('stands on hard 17 under both rules', () => {
    expect(shouldDealerHit(cards('10', '7'), true)).toBe(false);
    expect(shouldDealerHit(cards('10', '7'), false)).toBe(false);
  });

  it('stands on soft 17 when standsSoft17 is true (S17)', () => {
    expect(shouldDealerHit(cards('A', '6'), true)).toBe(false);
  });

  it('hits soft 17 when standsSoft17 is false (H17)', () => {
    expect(shouldDealerHit(cards('A', '6'), false)).toBe(true);
  });

  it('stands on 18+, soft or hard', () => {
    expect(shouldDealerHit(cards('A', '7'), false)).toBe(false);
    expect(shouldDealerHit(cards('10', '8'), false)).toBe(false);
  });
});

describe('resolveHand', () => {
  it('pays 3:2 for a natural (status blackjack)', () => {
    const hand = makeHand(['A', 'K'], { status: HAND_STATUS.BLACKJACK, bet: 100 });
    expect(resolveHand(hand, 20, false, CONFIG)).toEqual({ payout: 250, result: 'blackjack' });
  });

  it('rounds the natural bonus up with ceil on odd bets', () => {
    const hand = makeHand(['A', 'K'], { status: HAND_STATUS.BLACKJACK, bet: 25 });
    // 25 + ceil(25 * 1.5) = 25 + 38
    expect(resolveHand(hand, 20, false, CONFIG)).toEqual({ payout: 63, result: 'blackjack' });
  });

  it('pays a two-card 21 with status stand (e.g. post-split) at 1:1, not 3:2', () => {
    const hand = makeHand(['A', 'K'], { status: HAND_STATUS.STAND, bet: 100 });
    expect(resolveHand(hand, 20, false, CONFIG)).toEqual({ payout: 200, result: 'win' });
  });

  it('pushes a natural against a dealer natural', () => {
    const hand = makeHand(['A', 'K'], { status: HAND_STATUS.BLACKJACK, bet: 100 });
    expect(resolveHand(hand, 21, true, CONFIG)).toEqual({ payout: 100, result: 'push' });
  });

  it('loses a non-natural 21 to a dealer natural (no push)', () => {
    const hand = makeHand(['A', 'K'], { status: HAND_STATUS.STAND, bet: 100 });
    expect(resolveHand(hand, 21, true, CONFIG)).toEqual({ payout: 0, result: 'loss' });
  });

  it('pays 0 on a bust even when the dealer also busts', () => {
    const hand = makeHand(['K', 'Q', '5'], { status: HAND_STATUS.BUST, bet: 100 });
    expect(resolveHand(hand, 22, false, CONFIG)).toEqual({ payout: 0, result: 'bust' });
  });

  it('uses hand.bet as the full committed wager for doubled hands (no extra multiplier)', () => {
    // 100 original + 100 double already folded into bet by the DOUBLE reducer.
    const hand = makeHand(['K', 'Q'], { status: HAND_STATUS.STAND, bet: 200 });
    expect(resolveHand(hand, 18, false, CONFIG)).toEqual({ payout: 400, result: 'win' });
  });

  it('handles double-for-less the same way — bet is whatever was committed', () => {
    const hand = makeHand(['K', 'Q'], { status: HAND_STATUS.STAND, bet: 150 });
    expect(resolveHand(hand, 18, false, CONFIG)).toEqual({ payout: 300, result: 'win' });
  });

  it('returns ceil(bet / 2) on surrender', () => {
    const odd = makeHand(['10', '6'], { status: HAND_STATUS.SURRENDER, bet: 25 });
    expect(resolveHand(odd, 20, false, CONFIG)).toEqual({ payout: 13, result: 'surrender' });
    const even = makeHand(['10', '6'], { status: HAND_STATUS.SURRENDER, bet: 100 });
    expect(resolveHand(even, 20, false, CONFIG)).toEqual({ payout: 50, result: 'surrender' });
  });

  it('pays insurance at insuranceBet * 3 on a dealer blackjack', () => {
    const hand = makeHand(['10', '9'], { status: HAND_STATUS.STAND, bet: 100, insuranceBet: 50 });
    // Hand loses to the natural (0) but insurance returns 50 * 3.
    expect(resolveHand(hand, 21, true, CONFIG)).toEqual({ payout: 150, result: 'loss' });
  });

  it('pays no insurance without a dealer blackjack', () => {
    const hand = makeHand(['10', '9'], { status: HAND_STATUS.STAND, bet: 100, insuranceBet: 50 });
    // Hand wins 19 vs 18; the insurance stake is simply lost.
    expect(resolveHand(hand, 18, false, CONFIG)).toEqual({ payout: 200, result: 'win' });
  });

  it('pays 2x when the dealer busts', () => {
    const hand = makeHand(['10', '8'], { status: HAND_STATUS.STAND, bet: 100 });
    expect(resolveHand(hand, 22, false, CONFIG)).toEqual({ payout: 200, result: 'win' });
  });

  it('pushes equal totals', () => {
    const hand = makeHand(['10', '9'], { status: HAND_STATUS.STAND, bet: 100 });
    expect(resolveHand(hand, 19, false, CONFIG)).toEqual({ payout: 100, result: 'push' });
  });

  it('pays 0 on a plain loss', () => {
    const hand = makeHand(['10', '8'], { status: HAND_STATUS.STAND, bet: 100 });
    expect(resolveHand(hand, 19, false, CONFIG)).toEqual({ payout: 0, result: 'loss' });
  });
});

describe('getAvailableActions', () => {
  const { HIT, STAND, DOUBLE, SPLIT, SURRENDER } = BLACKJACK_ACTIONS;

  it('offers everything on the first action of a single pair hand', () => {
    const hand = { cards: [c('8', '♠'), c('8', '♥')], bet: 100 };
    const actions = getAvailableActions(hand, 1, CONFIG, 1000, true);
    expect(actions).toEqual([HIT, STAND, DOUBLE, SPLIT, SURRENDER]);
  });

  it('never offers surrender with more than one hand, even on a first action', () => {
    const hand = { cards: [c('8', '♠'), c('8', '♥')], bet: 100 };
    const actions = getAvailableActions(hand, 2, CONFIG, 1000, true);
    expect(actions).not.toContain(SURRENDER);
  });

  it('never offers surrender after the first action', () => {
    const hand = { cards: cards('10', '6'), bet: 100 };
    const actions = getAvailableActions(hand, 1, CONFIG, 1000, false);
    expect(actions).not.toContain(SURRENDER);
  });

  it('omits surrender when the config disallows it', () => {
    const hand = { cards: cards('10', '6'), bet: 100 };
    const config = { ...CONFIG, surrenderAllowed: false };
    expect(getAvailableActions(hand, 1, config, 1000, true)).not.toContain(SURRENDER);
  });

  it('gates double after a split on config.doubleAfterSplit', () => {
    const hand = { cards: cards('5', '6'), bet: 100 };
    const withDas = getAvailableActions(hand, 2, { ...CONFIG, doubleAfterSplit: true }, 1000, false);
    expect(withDas).toContain(DOUBLE);
    const withoutDas = getAvailableActions(hand, 2, { ...CONFIG, doubleAfterSplit: false }, 1000, false);
    expect(withoutDas).not.toContain(DOUBLE);
  });

  it('still doubles a single hand when doubleAfterSplit is false', () => {
    const hand = { cards: cards('5', '6'), bet: 100 };
    const actions = getAvailableActions(hand, 1, { ...CONFIG, doubleAfterSplit: false }, 1000, true);
    expect(actions).toContain(DOUBLE);
  });

  it('falls back to hit/stand (+surrender) with zero chips', () => {
    const hand = { cards: [c('8', '♠'), c('8', '♥')], bet: 100 };
    const actions = getAvailableActions(hand, 1, CONFIG, 0, true);
    expect(actions).toEqual([HIT, STAND, SURRENDER]);
  });

  it('offers only hit/stand on a three-card hand mid-play', () => {
    const hand = { cards: cards('2', '3', '5'), bet: 100 };
    expect(getAvailableActions(hand, 1, CONFIG, 1000, false)).toEqual([HIT, STAND]);
  });
});

describe('needsNewShoe', () => {
  it('needs a new shoe at or below the cut point', () => {
    // 6 decks * 52 = 312; cut point = floor(312 * 0.25) = 78
    expect(needsNewShoe(Array.from({ length: 78 }), 6, 0.75)).toBe(true);
    expect(needsNewShoe(Array.from({ length: 40 }), 6, 0.75)).toBe(true);
  });

  it('keeps the shoe above the cut point', () => {
    expect(needsNewShoe(Array.from({ length: 79 }), 6, 0.75)).toBe(false);
    expect(needsNewShoe(Array.from({ length: 312 }), 6, 0.75)).toBe(false);
  });
});

describe('getHandDisplayTotal', () => {
  it('shows both totals for soft hands', () => {
    expect(getHandDisplayTotal(cards('A', '6'))).toBe('7/17');
    expect(getHandDisplayTotal(cards('A', 'A'))).toBe('2/12');
    expect(getHandDisplayTotal(cards('A', 'A', '9'))).toBe('11/21');
  });

  it('shows a plain total for hard hands', () => {
    expect(getHandDisplayTotal(cards('10', '7'))).toBe('17');
    expect(getHandDisplayTotal(cards('A', '6', '9'))).toBe('16');
  });

  it('shows a plain total for busted hands', () => {
    expect(getHandDisplayTotal(cards('K', 'Q', '5'))).toBe('25');
  });
});

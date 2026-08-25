import { describe, it, expect, afterEach, vi } from 'vitest';
import { createDeck, shuffleDeck, compareCards, getCardLabel } from './deck.js';
import { SUITS, RANKS, SUIT_COLORS, RANK_VALUES } from '../constants.js';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('createDeck', () => {
  it('creates 52 cards', () => {
    expect(createDeck()).toHaveLength(52);
  });

  it('assigns unique sequential ids 0-51', () => {
    const ids = createDeck().map((card) => card.id);
    expect(new Set(ids).size).toBe(52);
    expect(ids).toEqual(Array.from({ length: 52 }, (_, i) => i));
  });

  it('contains every rank-suit combination exactly once', () => {
    const combos = createDeck().map((card) => `${card.rank}${card.suit}`);
    expect(new Set(combos).size).toBe(52);
    for (const suit of SUITS) {
      for (const rank of RANKS) {
        expect(combos).toContain(`${rank}${suit}`);
      }
    }
  });

  it('stamps each card with its suit color and rank value', () => {
    for (const card of createDeck()) {
      expect(card.color).toBe(SUIT_COLORS[card.suit]);
      expect(card.value).toBe(RANK_VALUES[card.rank]);
    }
  });

  it('starts with the ace of spades as card 0', () => {
    expect(createDeck()[0]).toEqual({
      id: 0,
      suit: '♠',
      rank: 'A',
      color: SUIT_COLORS['♠'],
      value: 1,
    });
  });
});

describe('shuffleDeck', () => {
  it('preserves the multiset of cards', () => {
    const deck = createDeck();
    const shuffled = shuffleDeck(deck);
    expect(shuffled).toHaveLength(52);
    const sortById = (a, b) => a.id - b.id;
    expect([...shuffled].sort(sortById)).toEqual([...deck].sort(sortById));
  });

  it('does not mutate the input deck', () => {
    const deck = createDeck();
    const snapshot = deck.map((card) => ({ ...card }));
    shuffleDeck(deck);
    expect(deck).toEqual(snapshot);
  });

  it('returns a new array, reordered under a rigged Math.random', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const deck = createDeck();
    const shuffled = shuffleDeck(deck);
    expect(shuffled).not.toBe(deck);
    // With Math.random always 0, every pass swaps index i with index 0,
    // so the order is guaranteed to change.
    expect(shuffled.map((card) => card.id)).not.toEqual(deck.map((card) => card.id));
  });
});

describe('compareCards', () => {
  const card = (rank) => ({ rank, value: RANK_VALUES[rank] });

  it('orders A < 2 < ... < K by value', () => {
    expect(compareCards(card('A'), card('2'))).toBe(-1);
    expect(compareCards(card('2'), card('A'))).toBe(1);
    expect(compareCards(card('K'), card('Q'))).toBe(1);
    expect(compareCards(card('10'), card('J'))).toBe(-1);
  });

  it('returns 0 for equal ranks', () => {
    expect(compareCards(card('7'), card('7'))).toBe(0);
  });

  it('sorts a mixed hand into ascending rank order', () => {
    const hand = [card('K'), card('A'), card('5'), card('J')];
    expect(hand.sort(compareCards).map((c) => c.rank)).toEqual(['A', '5', 'J', 'K']);
  });
});

describe('getCardLabel', () => {
  it('joins rank and suit', () => {
    expect(getCardLabel({ rank: 'A', suit: '♠' })).toBe('A♠');
    expect(getCardLabel({ rank: '10', suit: '♥' })).toBe('10♥');
    expect(getCardLabel({ rank: 'Q', suit: '♦' })).toBe('Q♦');
  });
});

import { describe, it, expect } from 'vitest';
import {
  CARD_HANDS, CARD_SECTIONS, CARD_VARIANTS, HAND_SIZE, MIN_JOKER_GROUP,
  parsePattern, cardHand, cardSection,
} from './americanMahjongCard.js';
import { copiesOf, FLOWER, JOKER, suitKind, windKind, BAM, CRAK, DOT } from './americanMahjongTiles.js';
import { RED, GREEN, WHITE } from './mahjongTiles.js';

const JOKERS = copiesOf(JOKER);
const variantsOf = (id) => CARD_VARIANTS.filter((variant) => variant.hand.id === id);
const shape = (variant) => variant.groups.map((g) => `${g.kind}x${g.count}`).sort().join(' ');
const groups = (list) => list.map(([kind, count]) => `${kind}x${count}`).sort().join(' ');

describe('the card', () => {
  it('lists fourteen-tile hands with unique ids in known sections', () => {
    expect(CARD_HANDS.length).toBeGreaterThanOrEqual(40);
    expect(new Set(CARD_HANDS.map((hand) => hand.id)).size).toBe(CARD_HANDS.length);
    for (const hand of CARD_HANDS) {
      const total = parsePattern(hand.pattern).flatMap((token) => token.groups)
        .reduce((sum, group) => sum + group.count, 0);
      expect(total, hand.id).toBe(HAND_SIZE);
      expect(cardSection(hand.section), hand.id).toBeDefined();
      expect(hand.value, hand.id).toBeGreaterThanOrEqual(25);
      expect(hand.value % 5, hand.id).toBe(0);
    }
    for (const section of CARD_SECTIONS) {
      expect(CARD_HANDS.some((hand) => hand.section === section.id), section.id).toBe(true);
    }
    expect(cardHand('R3').pattern).toBe('FF 1111a 2222b 3333c');
  });

  it('reads a pattern into tokens and groups', () => {
    expect(parsePattern('FF 2244a NEWS DDDb XXXXX')).toEqual([
      { text: 'FF', suit: null, groups: [{ type: 'flower', count: 2 }] },
      {
        text: '2244',
        suit: 'a',
        groups: [{ type: 'number', digit: 2, suit: 'a', count: 2 }, { type: 'number', digit: 4, suit: 'a', count: 2 }],
      },
      {
        text: 'NEWS',
        suit: null,
        groups: [
          { type: 'wind', wind: 3, count: 1 }, { type: 'wind', wind: 0, count: 1 },
          { type: 'wind', wind: 2, count: 1 }, { type: 'wind', wind: 1, count: 1 },
        ],
      },
      { text: 'DDD', suit: 'b', groups: [{ type: 'dragon', suit: 'b', count: 3 }] },
      { text: 'XXXXX', suit: null, groups: [{ type: 'anyWind', count: 5 }] },
    ]);
    expect(() => parsePattern('123')).toThrow(/Cannot read/);
    expect(() => parsePattern('DDD')).toThrow(/Dragon without a suit/);
  });

  it('expands every hand into variants that can actually be built', () => {
    for (const variant of CARD_VARIANTS) {
      const total = variant.groups.reduce((sum, group) => sum + group.count, 0);
      expect(total, variant.key).toBe(HAND_SIZE);
      let jokersNeeded = 0;
      for (const { kind, count } of variant.groups) {
        expect(variant.need[kind], variant.key).toBe(count);
        expect(kind, variant.key).not.toBe(JOKER);
        const over = count - copiesOf(kind);
        if (over > 0) {
          expect(count, variant.key).toBeGreaterThanOrEqual(MIN_JOKER_GROUP);
          jokersNeeded += over;
        }
      }
      expect(jokersNeeded, variant.key).toBeLessThanOrEqual(JOKERS);
    }
    for (const hand of CARD_HANDS) expect(variantsOf(hand.id).length, hand.id).toBeGreaterThan(0);
  });

  it('never puts the same variant under one hand twice', () => {
    for (const hand of CARD_HANDS) {
      const shapes = variantsOf(hand.id).map(shape);
      expect(new Set(shapes).size, hand.id).toBe(shapes.length);
    }
  });

  it('gives three different suits to a, b and c', () => {
    const run = variantsOf('R3');
    // FF 1111a 2222b 3333c: seven starting numbers, six ways to deal out the suits.
    expect(run).toHaveLength(42);
    expect(run.map(shape)).toContain(groups([
      [FLOWER, 2], [suitKind(CRAK, 1), 4], [suitKind(BAM, 2), 4], [suitKind(DOT, 3), 4],
    ]));
    expect(run.map(shape)).toContain(groups([
      [FLOWER, 2], [suitKind(DOT, 7), 4], [suitKind(CRAK, 8), 4], [suitKind(BAM, 9), 4],
    ]));
    for (const variant of run) {
      const suits = variant.groups.filter((g) => g.kind !== FLOWER).map((g) => Math.floor(g.kind / 9));
      expect(new Set(suits).size).toBe(3);
    }
  });

  it('keeps fixed numbers fixed and lets "like" numbers be any number', () => {
    expect(variantsOf('E1')).toHaveLength(3); // 222 444 6666 8888, one suit
    expect(variantsOf('L1')).toHaveLength(9); // FF 1111 1111 1111, any number
    expect(variantsOf('W1')).toHaveLength(1);
    expect(variantsOf('W1').map(shape)).toEqual([groups([
      [windKind(3), 4], [windKind(0), 4], [windKind(2), 3], [windKind(1), 3],
    ])]);
  });

  it('matches a dragon to its suit: Red–Crak, Green–Bam, White–Dot', () => {
    // FF 1111a 9999a DDDDa
    expect(variantsOf('O2').map(shape).sort()).toEqual([
      groups([[FLOWER, 2], [suitKind(CRAK, 1), 4], [suitKind(CRAK, 9), 4], [RED, 4]]),
      groups([[FLOWER, 2], [suitKind(BAM, 1), 4], [suitKind(BAM, 9), 4], [GREEN, 4]]),
      groups([[FLOWER, 2], [suitKind(DOT, 1), 4], [suitKind(DOT, 9), 4], [WHITE, 4]]),
    ].sort());
    // NNN SSS DDDDa DDDDb: any two different dragons
    expect(variantsOf('W2')).toHaveLength(3);
  });

  it('lets a quint of winds be any wind', () => {
    const winds = new Set(variantsOf('Q4').map((variant) => variant.groups[0].kind));
    expect([...winds].sort()).toEqual([0, 1, 2, 3].map(windKind).sort());
  });

  it('has no group a joker could fill in a Singles & Pairs hand, and a quint in every Quints hand', () => {
    for (const variant of CARD_VARIANTS) {
      const biggest = Math.max(...variant.groups.map((group) => group.count));
      if (variant.hand.section === 'pairs') expect(biggest, variant.key).toBeLessThan(MIN_JOKER_GROUP);
      if (variant.hand.section === 'quints') expect(biggest, variant.key).toBe(5);
    }
    expect(cardSection('pairs').noJokerlessBonus).toBe(true);
    expect(CARD_HANDS.filter((hand) => hand.section === 'pairs').every((hand) => hand.concealed)).toBe(true);
  });
});

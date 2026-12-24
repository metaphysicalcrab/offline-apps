import { describe, it, expect } from 'vitest';
import {
  createAmericanTiles, createShuffledAmericanTiles, countAmericanKinds, sortAmericanTiles,
  americanKindName, copiesOf, dragonOfSuit, suitKind, windKind, isJoker,
  AMERICAN_TILE_COUNT, AMERICAN_KIND_COUNT, FLOWER, JOKER, CRAK, BAM, DOT,
} from './americanMahjongTiles.js';
import { RED, GREEN, WHITE } from './mahjongTiles.js';
import { parseKinds } from './__fixtures__/americanMahjongTestKit.js';

describe('the American set', () => {
  it('has 152 tiles: four of each face, eight flowers and eight jokers', () => {
    const tiles = createAmericanTiles();
    expect(tiles).toHaveLength(AMERICAN_TILE_COUNT);
    expect(AMERICAN_TILE_COUNT).toBe(152);
    expect(new Set(tiles.map((tile) => tile.id)).size).toBe(152);
    const counts = countAmericanKinds(tiles);
    expect(counts).toHaveLength(AMERICAN_KIND_COUNT);
    counts.forEach((count, kind) => expect(count).toBe(copiesOf(kind)));
    expect(counts[FLOWER]).toBe(8);
    expect(counts[JOKER]).toBe(8);
    expect(counts[suitKind(BAM, 5)]).toBe(4);
  });

  it('shuffles without losing a tile', () => {
    const ids = createShuffledAmericanTiles().map((tile) => tile.id).sort((a, b) => a - b);
    expect(ids).toEqual(createAmericanTiles().map((tile) => tile.id));
  });

  it('pairs each suit with a dragon', () => {
    expect(dragonOfSuit(CRAK)).toBe(RED);
    expect(dragonOfSuit(BAM)).toBe(GREEN);
    expect(dragonOfSuit(DOT)).toBe(WHITE);
  });

  it('names tiles the way players call them', () => {
    expect(americanKindName(suitKind(BAM, 3))).toBe('3 Bam');
    expect(americanKindName(suitKind(CRAK, 9))).toBe('9 Crak');
    expect(americanKindName(suitKind(DOT, 1))).toBe('1 Dot');
    expect(americanKindName(windKind(3))).toBe('North');
    expect(americanKindName(WHITE)).toBe('White dragon');
    expect(americanKindName(FLOWER)).toBe('Flower');
    expect(americanKindName(JOKER)).toBe('Joker');
  });

  it('sorts a rack: jokers, flowers, craks, bams, dots, winds, dragons', () => {
    const rack = parseKinds('R 1d N 9b J 2c F 1b E 9c').map((kind, id) => ({ id, kind }));
    expect(sortAmericanTiles(rack).map((tile) => americanKindName(tile.kind))).toEqual([
      'Joker', 'Flower', '2 Crak', '9 Crak', '1 Bam', '9 Bam', '1 Dot', 'East', 'North', 'Red dragon',
    ]);
    expect(isJoker(rack[4])).toBe(true);
    expect(isJoker(rack[0])).toBe(false);
  });
});

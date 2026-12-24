import { describe, it, expect } from 'vitest';
import {
  createTiles, createShuffledTiles, countKinds, sortTiles, doraFromIndicator,
  suitOf, numberOf, isHonor, isTerminal, isTerminalOrHonor, isDragon, isWind,
  kindCode, kindName, tileName, TILE_COUNT, KIND_COUNT, SUITS,
  EAST, NORTH, WHITE, GREEN, RED, TERMINAL_HONOR_KINDS,
} from './mahjongTiles.js';
import { kindOf } from './__fixtures__/mahjongTestKit.js';

describe('the tile set', () => {
  it('has 136 tiles: four of each of 34 kinds', () => {
    const tiles = createTiles();
    expect(tiles).toHaveLength(TILE_COUNT);
    expect(countKinds(tiles)).toEqual(new Array(KIND_COUNT).fill(4));
    expect(new Set(tiles.map((t) => t.id)).size).toBe(TILE_COUNT);
  });

  it('prints one red five per suit when red fives are on, none when off', () => {
    const reds = createTiles({ redFives: true }).filter((t) => t.red);
    expect(reds.map((t) => kindCode(t.kind))).toEqual(['5m', '5p', '5s']);
    expect(createTiles({ redFives: false }).some((t) => t.red)).toBe(false);
  });

  it('shuffles without losing or duplicating tiles', () => {
    const ids = createShuffledTiles().map((t) => t.id).sort((a, b) => a - b);
    expect(ids).toEqual(createTiles().map((t) => t.id));
  });
});

describe('tile kinds', () => {
  it('knows suits and numbers', () => {
    expect(suitOf(kindOf('1m'))).toBe(SUITS.MAN);
    expect(suitOf(kindOf('9p'))).toBe(SUITS.PIN);
    expect(suitOf(kindOf('5s'))).toBe(SUITS.SOU);
    expect(suitOf(EAST)).toBe(SUITS.HONOR);
    expect(numberOf(kindOf('7s'))).toBe(7);
    expect(numberOf(WHITE)).toBeNull();
  });

  it('tells terminals, honors, winds and dragons apart', () => {
    expect(isTerminal(kindOf('1p'))).toBe(true);
    expect(isTerminal(kindOf('9s'))).toBe(true);
    expect(isTerminal(kindOf('2m'))).toBe(false);
    expect(isTerminal(EAST)).toBe(false);
    expect(isHonor(NORTH)).toBe(true);
    expect(isTerminalOrHonor(kindOf('8m'))).toBe(false);
    expect(isWind(NORTH)).toBe(true);
    expect(isWind(WHITE)).toBe(false);
    expect(isDragon(RED)).toBe(true);
    expect(isDragon(NORTH)).toBe(false);
    expect(TERMINAL_HONOR_KINDS).toHaveLength(13);
    expect(TERMINAL_HONOR_KINDS.every(isTerminalOrHonor)).toBe(true);
  });

  it('names tiles', () => {
    expect(kindCode(kindOf('5p'))).toBe('5p');
    expect(kindCode(GREEN)).toBe('G');
    expect(kindName(kindOf('3s'))).toBe('3 of bamboo');
    expect(kindName(EAST)).toBe('East wind');
    expect(kindName(RED)).toBe('Red dragon');
    expect(tileName({ kind: kindOf('5m'), red: true })).toBe('Red 5 of characters');
  });
});

describe('dora', () => {
  it('is the next tile in the suit, wrapping 9 to 1', () => {
    expect(doraFromIndicator(kindOf('1m'))).toBe(kindOf('2m'));
    expect(doraFromIndicator(kindOf('9m'))).toBe(kindOf('1m'));
    expect(doraFromIndicator(kindOf('9p'))).toBe(kindOf('1p'));
    expect(doraFromIndicator(kindOf('9s'))).toBe(kindOf('1s'));
  });

  it('cycles winds and dragons separately', () => {
    expect(doraFromIndicator(EAST)).toBe(EAST + 1);
    expect(doraFromIndicator(NORTH)).toBe(EAST);
    expect(doraFromIndicator(WHITE)).toBe(GREEN);
    expect(doraFromIndicator(RED)).toBe(WHITE);
  });
});

describe('sorting', () => {
  it('orders by kind and puts the red five first among fives', () => {
    const tiles = createTiles();
    const pick = (kind, red) => tiles.find((t) => t.kind === kind && t.red === red);
    const hand = [pick(EAST, false), pick(kindOf('5m'), false), pick(kindOf('1m'), false), pick(kindOf('5m'), true)];
    expect(sortTiles(hand).map((t) => (t.red ? 'r' : '') + kindCode(t.kind))).toEqual(['1m', 'r5m', '5m', 'E']);
  });
});

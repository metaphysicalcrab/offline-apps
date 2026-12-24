import { shuffleDeck } from './deck.js';
import {
  SUITS, suitOf, numberOf, isWind, isDragon, EAST, WHITE, GREEN, RED, WIND_NAMES,
} from './mahjongTiles.js';

// American Mah Jongg is played with the 34 faces of the riichi set (kinds
// 0–33, see mahjongTiles.js) and two more: flowers and jokers. A *tile* is
// one of the 152 physical pieces: { id, kind }.
export const FLOWER = 34;
export const JOKER = 35;
export const AMERICAN_KIND_COUNT = 36;
const COPIES = 4;
const FLOWER_COPIES = 8;
const JOKER_COPIES = 8;
export const AMERICAN_TILE_COUNT = 34 * COPIES + FLOWER_COPIES + JOKER_COPIES;

// The suits by their American names. Each suit has a dragon that goes with it.
export const CRAK = SUITS.MAN;
export const DOT = SUITS.PIN;
export const BAM = SUITS.SOU;
export const AMERICAN_SUITS = [CRAK, DOT, BAM];
export const SUIT_LABELS = { [CRAK]: 'Crak', [DOT]: 'Dot', [BAM]: 'Bam' };
const SUIT_DRAGONS = { [CRAK]: RED, [BAM]: GREEN, [DOT]: WHITE };
const NUMBERS_PER_SUIT = 9;

export function dragonOfSuit(suit) {
  return SUIT_DRAGONS[suit];
}

export function suitKind(suit, number) {
  return suit * NUMBERS_PER_SUIT + number - 1;
}

export function windKind(index) {
  return EAST + index;
}

export function copiesOf(kind) {
  if (kind === FLOWER) return FLOWER_COPIES;
  if (kind === JOKER) return JOKER_COPIES;
  return COPIES;
}

export function isJoker(tile) {
  return tile.kind === JOKER;
}

// All 152 tiles in kind order.
export function createAmericanTiles() {
  const tiles = [];
  for (let kind = 0; kind < AMERICAN_KIND_COUNT; kind++) {
    for (let copy = 0; copy < copiesOf(kind); copy++) tiles.push({ id: tiles.length, kind });
  }
  return tiles;
}

export function createShuffledAmericanTiles() {
  return shuffleDeck(createAmericanTiles());
}

// How many tiles of each kind: an array of 36 counts.
export function countAmericanKinds(tiles) {
  const counts = new Array(AMERICAN_KIND_COUNT).fill(0);
  for (const tile of tiles) counts[tile.kind]++;
  return counts;
}

// Rack order: jokers, flowers, then craks, bams and dots, winds, dragons.
const SUIT_RANK = { [CRAK]: 0, [BAM]: 1, [DOT]: 2 };
function rackRank(kind) {
  if (kind === JOKER) return 0;
  if (kind === FLOWER) return 1;
  if (isDragon(kind)) return 300 + kind;
  if (isWind(kind)) return 200 + kind;
  return 10 + SUIT_RANK[suitOf(kind)] * NUMBERS_PER_SUIT + numberOf(kind);
}

export function sortAmericanTiles(tiles) {
  return [...tiles].sort((a, b) => rackRank(a.kind) - rackRank(b.kind) || a.id - b.id);
}

const DRAGON_NAMES = { [RED]: 'Red dragon', [GREEN]: 'Green dragon', [WHITE]: 'White dragon' };

// The name a player would call a tile by: "3 Bam", "North", "Red dragon".
export function americanKindName(kind) {
  if (kind === JOKER) return 'Joker';
  if (kind === FLOWER) return 'Flower';
  if (isDragon(kind)) return DRAGON_NAMES[kind];
  if (isWind(kind)) return WIND_NAMES[kind - EAST];
  return `${numberOf(kind)} ${SUIT_LABELS[suitOf(kind)]}`;
}

import { shuffleDeck } from './deck.js';

// A tile *kind* is a number 0–33:
//   0–8   characters (man) 1–9
//   9–17  circles (pin) 1–9
//   18–26 bamboo (sou) 1–9
//   27–30 winds: east, south, west, north
//   31–33 dragons: white (haku), green (hatsu), red (chun)
// A *tile* is one of the 136 physical pieces: { id, kind, red }.
export const KIND_COUNT = 34;
export const COPIES_PER_KIND = 4;
export const TILE_COUNT = KIND_COUNT * COPIES_PER_KIND;

export const SUITS = { MAN: 0, PIN: 1, SOU: 2, HONOR: 3 };
const SUIT_LETTERS = ['m', 'p', 's'];
const SUIT_NAMES = ['characters', 'circles', 'bamboo'];
const NUMBERS_PER_SUIT = 9;
const FIRST_HONOR = 27;

export const EAST = 27;
export const SOUTH = 28;
export const WEST = 29;
export const NORTH = 30;
export const WHITE = 31;
export const GREEN = 32;
export const RED = 33;

export const WIND_KINDS = [EAST, SOUTH, WEST, NORTH];
export const DRAGON_KINDS = [WHITE, GREEN, RED];
export const WIND_NAMES = ['East', 'South', 'West', 'North'];
const HONOR_NAMES = ['East', 'South', 'West', 'North', 'White', 'Green', 'Red'];

// The three fives that are printed red when red fives are in play.
export const RED_FIVE_KINDS = [4, 13, 22];

// The thirteen terminals and honors (yaochuuhai), in kind order.
export const TERMINAL_HONOR_KINDS = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33];

// The all-green tiles: 2, 3, 4, 6, 8 of bamboo and the green dragon.
export const GREEN_KINDS = [19, 20, 21, 23, 25, GREEN];

export function suitOf(kind) {
  return kind >= FIRST_HONOR ? SUITS.HONOR : Math.floor(kind / NUMBERS_PER_SUIT);
}

// 1–9 for suited tiles, null for honors.
export function numberOf(kind) {
  return kind >= FIRST_HONOR ? null : (kind % NUMBERS_PER_SUIT) + 1;
}

export function isHonor(kind) {
  return kind >= FIRST_HONOR;
}

export function isTerminal(kind) {
  if (kind >= FIRST_HONOR) return false;
  const n = kind % NUMBERS_PER_SUIT;
  return n === 0 || n === NUMBERS_PER_SUIT - 1;
}

export function isTerminalOrHonor(kind) {
  return isHonor(kind) || isTerminal(kind);
}

export function isDragon(kind) {
  return kind >= WHITE;
}

export function isWind(kind) {
  return kind >= EAST && kind <= NORTH;
}

// The dora is the tile after the indicator: 9 wraps to 1 inside a suit,
// north wraps to east, red dragon wraps to white.
export function doraFromIndicator(kind) {
  if (kind < FIRST_HONOR) {
    const suitStart = kind - (kind % NUMBERS_PER_SUIT);
    return suitStart + ((kind - suitStart + 1) % NUMBERS_PER_SUIT);
  }
  if (kind <= NORTH) return EAST + ((kind - EAST + 1) % WIND_KINDS.length);
  return WHITE + ((kind - WHITE + 1) % DRAGON_KINDS.length);
}

// All 136 tiles in kind order. With red fives, one five per suit is red.
export function createTiles({ redFives = true } = {}) {
  const tiles = [];
  for (let kind = 0; kind < KIND_COUNT; kind++) {
    for (let copy = 0; copy < COPIES_PER_KIND; copy++) {
      tiles.push({
        id: kind * COPIES_PER_KIND + copy,
        kind,
        red: redFives && copy === 0 && RED_FIVE_KINDS.includes(kind),
      });
    }
  }
  return tiles;
}

export function createShuffledTiles(options) {
  return shuffleDeck(createTiles(options));
}

// How many tiles of each kind: an array of 34 counts.
export function countKinds(tiles) {
  const counts = new Array(KIND_COUNT).fill(0);
  for (const tile of tiles) counts[tile.kind]++;
  return counts;
}

// Hand order: by kind, red five ahead of its plain siblings.
export function compareTiles(a, b) {
  if (a.kind !== b.kind) return a.kind - b.kind;
  if (a.red !== b.red) return a.red ? -1 : 1;
  return a.id - b.id;
}

export function sortTiles(tiles) {
  return [...tiles].sort(compareTiles);
}

// Short notation: "5m", "0p" for a red five, "E", "Wh"…
const HONOR_CODES = ['E', 'S', 'W', 'N', 'Wh', 'G', 'R'];
export function kindCode(kind) {
  if (kind >= FIRST_HONOR) return HONOR_CODES[kind - FIRST_HONOR];
  return `${numberOf(kind)}${SUIT_LETTERS[suitOf(kind)]}`;
}

// Spoken name, used for labels: "5 of circles", "East wind", "Red dragon".
export function kindName(kind) {
  if (kind >= WHITE) return `${HONOR_NAMES[kind - FIRST_HONOR]} dragon`;
  if (kind >= FIRST_HONOR) return `${HONOR_NAMES[kind - FIRST_HONOR]} wind`;
  return `${numberOf(kind)} of ${SUIT_NAMES[suitOf(kind)]}`;
}

export function tileName(tile) {
  return tile.red ? `Red ${kindName(tile.kind)}` : kindName(tile.kind);
}

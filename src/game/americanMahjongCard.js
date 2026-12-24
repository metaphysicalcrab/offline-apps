import {
  AMERICAN_KIND_COUNT, AMERICAN_SUITS, FLOWER, dragonOfSuit, suitKind, windKind,
} from './americanMahjongTiles.js';

// The card: the list of hands that win. This is the app's own card, written
// in the style American players know — it is not any league's card.
//
// A hand is written as groups separated by spaces:
//   FFFF        flowers
//   NNN EE W S  winds, by name
//   XXX         any one wind
//   222a 44b    numbers; the letter is a suit — a, b and c are always three
//               different suits, and any suits will do
//   DDDa        the dragon that goes with suit a (Red–Crak, Green–Bam,
//               White–Dot); with a letter no number uses, simply a dragon
//               different from the others
//   2468a       different digits in one token are separate tiles: singles,
//               or pairs as in 2244a
// A group of three or more identical tiles may use jokers; singles and pairs
// may not.
//
//   any: 'run'   the digits are relative — any run of consecutive numbers
//   any: 'like'  the digit stands for any one number
//   concealed    no calls except the last tile for Mah Jongg

export const CARD_SECTIONS = [
  { id: 'evens', title: 'Evens', sub: '2 4 6 8' },
  { id: 'odds', title: 'Odds', sub: '1 3 5 7 9' },
  { id: 'like', title: 'Like Numbers', sub: 'the same number in different suits' },
  { id: 'runs', title: 'Runs', sub: 'consecutive numbers' },
  { id: 'threes', title: 'Threes', sub: '3 6 9' },
  { id: 'winds', title: 'Winds & Dragons', sub: '' },
  { id: 'quints', title: 'Quints', sub: 'five of a kind — a joker is always needed' },
  { id: 'pairs', title: 'Singles & Pairs', sub: 'no jokers anywhere; no jokerless bonus', noJokerlessBonus: true },
];

const X = false;
const C = true;
const hand = (id, section, pattern, value, concealed, note, any = null) => ({
  id, section, pattern, value, concealed, note, any,
});

export const CARD_HANDS = [
  hand('E1', 'evens', '222a 444a 6666a 8888a', 50, X, 'One suit'),
  hand('E2', 'evens', 'FF 2222a 44a 66a 8888a', 50, X, 'One suit'),
  hand('E3', 'evens', '2222a 4444b 6666c 88a', 50, X, 'Three suits; the 8s match the 2s'),
  hand('E4', 'evens', '22a 444a 44b 666b 8888c', 50, X, 'Three suits'),
  hand('E5', 'evens', 'FFFF 2468a 222b 222c', 35, X, 'Three suits'),
  hand('E6', 'evens', '222a 444a 666b 888b DDc', 40, C, 'Two suits and the third suit\'s dragon'),

  hand('O1', 'odds', '11a 333a 5555a 777a 99a', 40, X, 'One suit'),
  hand('O2', 'odds', 'FF 1111a 9999a DDDDa', 50, X, 'One suit and its dragon'),
  hand('O3', 'odds', '111a 333a 3333b 5555b', 50, X, 'Two suits'),
  hand('O4', 'odds', '555a 777a 7777b 9999b', 40, X, 'Two suits'),
  hand('O5', 'odds', '11a 33a 555b 777b 9999c', 40, X, 'Three suits'),
  hand('O6', 'odds', 'FFFF 1357a 999b 999c', 35, X, 'Three suits'),
  hand('O7', 'odds', '135a 7777a 9999a 135b', 35, C, 'Two suits'),

  hand('L1', 'like', 'FF 1111a 1111b 1111c', 35, X, 'Any one number', 'like'),
  hand('L2', 'like', '111a 111b 1111c DDDDc', 35, X, 'Any one number; the dragon goes with the kong', 'like'),
  hand('L3', 'like', 'FFFF NEWS 11a 11b 11c', 25, C, 'Any one number', 'like'),

  hand('R1', 'runs', '111a 2222a 333a 4444a', 35, X, 'Any 4 numbers in a row, one suit', 'run'),
  hand('R2', 'runs', '111a 222a 333a 444b 55b', 25, X, 'Any 5 numbers in a row, two suits', 'run'),
  hand('R3', 'runs', 'FF 1111a 2222b 3333c', 35, X, 'Any 3 numbers in a row, three suits', 'run'),
  hand('R4', 'runs', '11a 22a 333b 444b 5555c', 30, X, 'Any 5 numbers in a row, three suits', 'run'),
  hand('R5', 'runs', 'FFFF 1a 22a 333a 4444a', 25, X, 'Any 4 numbers in a row, one suit', 'run'),
  hand('R6', 'runs', '112233a 4444b 4444c', 35, X, 'Any 4 numbers in a row, three suits', 'run'),
  hand('R7', 'runs', '123a 123b 1111c 2222c', 25, C, 'Any 3 numbers in a row, three suits', 'run'),
  hand('R8', 'runs', 'FF 123456789a DDDa', 25, C, 'One suit, 1 to 9, and its dragon'),

  hand('T1', 'threes', '333a 666a 6666b 9999b', 35, X, 'Two suits'),
  hand('T2', 'threes', 'FF 3333a 6666b 9999c', 50, X, 'Three suits'),
  hand('T3', 'threes', '33a 66a 99a 3333b 3333c', 50, X, 'Three suits'),
  hand('T4', 'threes', 'FFFF 369a 666b 6666c', 35, X, 'Three suits'),
  hand('T5', 'threes', '333a 666a 999a 369b DDc', 30, C, 'Two suits and the third suit\'s dragon'),

  hand('W1', 'winds', 'NNNN EEEE WWW SSS', 25, X, ''),
  hand('W2', 'winds', 'NNN SSS DDDDa DDDDb', 40, X, 'Any two dragons'),
  hand('W3', 'winds', 'EEE WWW DDDDa DDDDb', 40, X, 'Any two dragons'),
  hand('W4', 'winds', 'FF NNNN SSSS DDDDa', 50, X, 'Any dragon'),
  hand('W5', 'winds', 'FF EEEE WWWW DDDDa', 50, X, 'Any dragon'),
  hand('W6', 'winds', 'FFFF DDDa DDDb DDDDc', 35, X, 'All three dragons'),
  hand('W7', 'winds', 'NEWS 111a 111b 1111c', 25, X, 'Any one number', 'like'),
  hand('W8', 'winds', 'NNN EEE WWW SSS 11a', 30, C, 'Any pair of numbers', 'like'),

  hand('Q1', 'quints', 'FF 11111a 22a 33333a', 50, X, 'Any 3 numbers in a row, one suit', 'run'),
  hand('Q2', 'quints', '11111a 11111b 1111c', 50, X, 'Any one number', 'like'),
  hand('Q3', 'quints', 'FFFF 11111a 22222b', 50, X, 'Any 2 numbers in a row, two suits', 'run'),
  hand('Q4', 'quints', 'XXXXX 1111a DDDDDa', 40, X, 'Any wind, any number, and that suit\'s dragon', 'like'),

  hand('S1', 'pairs', 'NN EE WW SS DDa DDb DDc', 40, C, ''),
  hand('S2', 'pairs', 'FF 112233a 112233b', 30, C, 'Any 3 numbers in a row, two suits', 'run'),
  hand('S3', 'pairs', 'FF 22446688a DDa DDb', 35, C, 'One suit, its dragon and one other'),
  hand('S4', 'pairs', '1133557799a 11b 99b', 40, C, 'Two suits'),
  hand('S5', 'pairs', 'FF 1122a 1122b 1122c', 35, C, 'Any 2 numbers in a row, three suits', 'run'),
  hand('S6', 'pairs', 'FF 336699a 336699b', 50, C, 'Two suits'),
];

export const HAND_SIZE = 14;
// A group this big or bigger may be filled out with jokers, and may be exposed.
export const MIN_JOKER_GROUP = 3;
const WIND_LETTERS = 'ESWN';
const SUIT_VARS = 'abc';
const HIGHEST_NUMBER = 9;

// Splits "2244" into [['2', 2], ['4', 2]].
function runsOf(text) {
  const runs = [];
  for (const symbol of text) {
    const last = runs[runs.length - 1];
    if (last && last[0] === symbol) last[1]++;
    else runs.push([symbol, 1]);
  }
  return runs;
}

// A pattern as tokens for display, each with its abstract groups:
//   { text, suit: 'a' | 'b' | 'c' | null, groups: [{ type, count, ... }] }
// Group types: flower, wind (index 0–3 east/south/west/north), anyWind,
// dragon (suit), number (digit, suit).
export function parsePattern(pattern) {
  return pattern.split(' ').map((token) => {
    const suit = SUIT_VARS.includes(token[token.length - 1]) ? token[token.length - 1] : null;
    const text = suit ? token.slice(0, -1) : token;
    const groups = runsOf(text).map(([symbol, count]) => {
      if (symbol === 'F') return { type: 'flower', count };
      if (symbol === 'X') return { type: 'anyWind', count };
      if (symbol === 'D') return { type: 'dragon', suit, count };
      if (WIND_LETTERS.includes(symbol)) return { type: 'wind', wind: WIND_LETTERS.indexOf(symbol), count };
      const digit = Number(symbol);
      if (!suit || !(digit >= 1 && digit <= HIGHEST_NUMBER)) throw new Error(`Cannot read "${token}" in "${pattern}"`);
      return { type: 'number', digit, suit, count };
    });
    if (groups.some((g) => g.type === 'dragon' && !suit)) throw new Error(`Dragon without a suit in "${pattern}"`);
    return { text, suit, groups };
  });
}

function suitAssignments(vars) {
  const results = [];
  const assign = (index, used, map) => {
    if (index === vars.length) { results.push({ ...map }); return; }
    for (const suit of AMERICAN_SUITS) {
      if (used.includes(suit)) continue;
      assign(index + 1, [...used, suit], { ...map, [vars[index]]: suit });
    }
  };
  assign(0, [], {});
  return results;
}

// How many of each kind a variant asks for. No hand on the card uses one tile
// in two groups, which is what lets a variant be this simple.
function needOf(cardHand, groups) {
  const need = new Array(AMERICAN_KIND_COUNT).fill(0);
  for (const group of groups) {
    if (need[group.kind]) throw new Error(`Card hand ${cardHand.id} uses one tile in two groups`);
    need[group.kind] = group.count;
  }
  return need;
}

// Every concrete set of tiles a card hand allows: one *variant* per choice of
// suits, numbers and wind: { hand, groups: [{ kind, count }], need, key }.
function expandHand(cardHand) {
  const groups = parsePattern(cardHand.pattern).flatMap((token) => token.groups);
  const vars = [...new Set(groups.map((g) => g.suit).filter(Boolean))].sort();
  const digits = groups.filter((g) => g.type === 'number').map((g) => g.digit);
  const shifts = cardHand.any ? HIGHEST_NUMBER - Math.max(...digits) : 0;
  const winds = groups.some((g) => g.type === 'anyWind') ? [0, 1, 2, 3] : [null];
  const variants = new Map();
  for (const suits of suitAssignments(vars)) {
    for (let shift = 0; shift <= shifts; shift++) {
      for (const wind of winds) {
        const concrete = groups.map((g) => {
          if (g.type === 'flower') return { kind: FLOWER, count: g.count };
          if (g.type === 'wind') return { kind: windKind(g.wind), count: g.count };
          if (g.type === 'anyWind') return { kind: windKind(wind), count: g.count };
          if (g.type === 'dragon') return { kind: dragonOfSuit(suits[g.suit]), count: g.count };
          return { kind: suitKind(suits[g.suit], g.digit + shift), count: g.count };
        });
        const key = concrete.map((g) => `${g.kind}x${g.count}`).sort().join(' ');
        if (!variants.has(key)) {
          variants.set(key, { hand: cardHand, groups: concrete, need: needOf(cardHand, concrete), key });
        }
      }
    }
  }
  return [...variants.values()];
}

export const CARD_VARIANTS = CARD_HANDS.flatMap(expandHand);

export function cardHand(id) {
  return CARD_HANDS.find((h) => h.id === id);
}

export function cardSection(id) {
  return CARD_SECTIONS.find((s) => s.id === id);
}

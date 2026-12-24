import { GAME_MODES } from './constants.js';

// Central game registry — the picker, header, and App routing all read from
// here, so adding a game is one entry plus its component.
// `tableLayout: true` = pinned-zone casino layout (App locks the shell to
// 100dvh and the game manages its own scrolling).
export const GAMES = [
  {
    id: GAME_MODES.FREE_DRAW,
    name: 'Free Draw',
    tagline: 'A shared deck for anything',
    group: 'party',
    glyph: '♦',
  },
  {
    id: GAME_MODES.KINGS_CUP,
    name: "King's Cup",
    tagline: 'The classic circle game',
    group: 'party',
    glyph: '♚',
  },
  {
    id: GAME_MODES.HIGH_LOW,
    name: 'High-Low',
    tagline: 'Call the next card, ride the streak',
    group: 'party',
    glyph: '♥',
  },
  {
    id: GAME_MODES.RIDE_THE_BUS,
    name: 'Ride the Bus',
    tagline: 'Four calls to get off the bus',
    group: 'party',
    glyph: '♣',
  },
  {
    id: GAME_MODES.BLACKJACK,
    name: 'Blackjack',
    tagline: 'Full rules, hints, and counting',
    group: 'casino',
    glyph: '♠',
    tableLayout: true,
  },
  {
    id: GAME_MODES.VIDEO_POKER,
    name: 'Video Poker',
    tagline: 'Jacks or Better, 9/6 paytable',
    group: 'casino',
    glyph: '♦',
    tableLayout: true,
  },
  {
    id: GAME_MODES.BACCARAT,
    name: 'Baccarat',
    tagline: 'Player, banker, or tie',
    group: 'casino',
    glyph: '♥',
    tableLayout: true,
  },
  {
    id: GAME_MODES.HOLDEM,
    name: "Hold'em",
    tagline: 'No-limit poker at one table',
    group: 'casino',
    glyph: '♠',
    tableLayout: true,
  },
  {
    id: GAME_MODES.MAHJONG,
    name: 'Riichi Mahjong',
    tagline: 'Japanese rules against three opponents',
    group: 'tiles',
    glyph: '▣',
    tableLayout: true,
  },
  {
    id: GAME_MODES.AMERICAN_MAHJONG,
    name: 'Mah Jongg',
    tagline: 'American rules: jokers, flowers and a card of hands',
    group: 'tiles',
    glyph: '✿',
    tableLayout: true,
  },
];

export const GAME_GROUPS = [
  { id: 'party', label: 'Party' },
  { id: 'casino', label: 'Casino' },
  { id: 'tiles', label: 'Tiles' },
];

export function getGame(id) {
  return GAMES.find((g) => g.id === id) || GAMES[0];
}

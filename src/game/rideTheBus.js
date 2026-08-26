import { RANK_VALUES } from '../constants.js';

export const RTB_PHASES = ['color', 'highlow', 'inout', 'suit'];

export const RTB_PHASE_INFO = {
  color: {
    title: 'Red or Black?',
    prompt: 'Guess the color of your first card.',
    options: ['red', 'black'],
  },
  highlow: {
    title: 'Higher or Lower?',
    prompt: 'Will your next card be higher or lower than your first? Ties drink!',
    options: ['higher', 'lower'],
  },
  inout: {
    title: 'Inside or Outside?',
    prompt: 'Will your next card fall inside or outside your first two? Hitting an edge drinks!',
    options: ['inside', 'outside'],
  },
  suit: {
    title: 'Pick a Suit',
    prompt: 'Guess the suit of your final card.',
    options: ['♠', '♥', '♦', '♣'],
  },
};

const RED_SUITS = ['♥', '♦'];

function getCardValue(card) {
  return RANK_VALUES[card.rank];
}

function getCardColor(card) {
  return RED_SUITS.includes(card.suit) ? 'red' : 'black';
}

function getLabel(card) {
  return `${card.rank}${card.suit}`;
}

function checkColor(guess, cards) {
  const card = cards[0];
  const color = getCardColor(card);
  return {
    correct: guess === color,
    detail: `${getLabel(card)} is ${color}`,
  };
}

function checkHighLow(guess, cards) {
  const first = cards[0];
  const drawn = cards[1];
  const firstValue = getCardValue(first);
  const drawnValue = getCardValue(drawn);
  if (drawnValue === firstValue) {
    return {
      correct: false,
      detail: `${getLabel(drawn)} ties ${getLabel(first)} — ties drink`,
    };
  }
  const result = drawnValue > firstValue ? 'higher' : 'lower';
  return {
    correct: guess === result,
    detail: `${getLabel(drawn)} is ${result} than ${getLabel(first)}`,
  };
}

function checkInOut(guess, cards) {
  const [first, second, drawn] = cards;
  const low = Math.min(getCardValue(first), getCardValue(second));
  const high = Math.max(getCardValue(first), getCardValue(second));
  const drawnValue = getCardValue(drawn);
  const range = `${getLabel(first)} and ${getLabel(second)}`;
  if (drawnValue === low || drawnValue === high) {
    return {
      correct: false,
      detail: `${getLabel(drawn)} hits the edge of ${range} — ties drink`,
    };
  }
  const result = drawnValue > low && drawnValue < high ? 'inside' : 'outside';
  return {
    correct: guess === result,
    detail: `${getLabel(drawn)} is ${result} ${range}`,
  };
}

function checkSuit(guess, cards) {
  const card = cards[3];
  return {
    correct: card.suit === guess,
    detail: card.suit === guess
      ? `${getLabel(card)} matches ${guess}`
      : `${getLabel(card)} is ${card.suit}, not ${guess}`,
  };
}

export function checkGuess(phase, guess, cards) {
  switch (phase) {
    case 'color':
      return checkColor(guess, cards);
    case 'highlow':
      return checkHighLow(guess, cards);
    case 'inout':
      return checkInOut(guess, cards);
    case 'suit':
      return checkSuit(guess, cards);
    default:
      throw new Error(`Unknown Ride the Bus phase: ${phase}`);
  }
}

export function sipsForPhase(phaseIndex) {
  return (phaseIndex + 1) * 2;
}

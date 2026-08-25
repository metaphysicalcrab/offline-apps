import { describe, it, expect } from 'vitest';
import { RTB_PHASES, RTB_PHASE_INFO, checkGuess, sipsForPhase } from './rideTheBus.js';

// Cards deliberately omit `value`/`color` to prove the module derives them
// from rank/suit alone.
function card(rank, suit) {
  return { rank, suit, id: `${rank}${suit}` };
}

describe('RTB_PHASES', () => {
  it('lists the four phases in order', () => {
    expect(RTB_PHASES).toEqual(['color', 'highlow', 'inout', 'suit']);
  });
});

describe('RTB_PHASE_INFO', () => {
  it('has title, prompt, and options for every phase', () => {
    for (const phase of RTB_PHASES) {
      const info = RTB_PHASE_INFO[phase];
      expect(typeof info.title).toBe('string');
      expect(info.title.length).toBeGreaterThan(0);
      expect(typeof info.prompt).toBe('string');
      expect(info.prompt.length).toBeGreaterThan(0);
      expect(Array.isArray(info.options)).toBe(true);
    }
  });

  it('offers the two guess strings for the first three phases', () => {
    expect(RTB_PHASE_INFO.color.options).toEqual(['red', 'black']);
    expect(RTB_PHASE_INFO.highlow.options).toEqual(['higher', 'lower']);
    expect(RTB_PHASE_INFO.inout.options).toEqual(['inside', 'outside']);
  });

  it('offers the four suit chars for the suit phase', () => {
    expect(RTB_PHASE_INFO.suit.options).toEqual(['♠', '♥', '♦', '♣']);
  });
});

describe('checkGuess — color', () => {
  it('marks red guesses correct for hearts and diamonds', () => {
    expect(checkGuess('color', 'red', [card('7', '♥')]).correct).toBe(true);
    expect(checkGuess('color', 'red', [card('A', '♦')]).correct).toBe(true);
  });

  it('marks black guesses correct for spades and clubs', () => {
    expect(checkGuess('color', 'black', [card('K', '♠')]).correct).toBe(true);
    expect(checkGuess('color', 'black', [card('2', '♣')]).correct).toBe(true);
  });

  it('marks wrong-color guesses incorrect', () => {
    expect(checkGuess('color', 'black', [card('7', '♥')]).correct).toBe(false);
    expect(checkGuess('color', 'red', [card('K', '♠')]).correct).toBe(false);
  });

  it('mentions the card and its color in the detail', () => {
    const { detail } = checkGuess('color', 'red', [card('7', '♥')]);
    expect(detail).toContain('7♥');
    expect(detail).toContain('red');
  });
});

describe('checkGuess — highlow', () => {
  it('marks higher correct when the drawn card is higher', () => {
    const cards = [card('7', '♦'), card('J', '♠')];
    expect(checkGuess('highlow', 'higher', cards).correct).toBe(true);
    expect(checkGuess('highlow', 'lower', cards).correct).toBe(false);
  });

  it('marks lower correct when the drawn card is lower', () => {
    const cards = [card('J', '♠'), card('7', '♦')];
    expect(checkGuess('highlow', 'lower', cards).correct).toBe(true);
    expect(checkGuess('highlow', 'higher', cards).correct).toBe(false);
  });

  it('treats ace as low and king as high', () => {
    expect(checkGuess('highlow', 'lower', [card('2', '♣'), card('A', '♥')]).correct).toBe(true);
    expect(checkGuess('highlow', 'higher', [card('Q', '♣'), card('K', '♥')]).correct).toBe(true);
  });

  it('marks a value tie wrong for both guesses', () => {
    const cards = [card('9', '♠'), card('9', '♥')];
    expect(checkGuess('highlow', 'higher', cards).correct).toBe(false);
    expect(checkGuess('highlow', 'lower', cards).correct).toBe(false);
  });

  it('mentions both cards in the detail', () => {
    const { detail } = checkGuess('highlow', 'lower', [card('J', '♠'), card('7', '♦')]);
    expect(detail).toBe('7♦ is lower than J♠');
  });

  it('mentions both cards in the tie detail', () => {
    const { detail } = checkGuess('highlow', 'higher', [card('9', '♠'), card('9', '♥')]);
    expect(detail).toContain('9♥');
    expect(detail).toContain('9♠');
  });
});

describe('checkGuess — inout', () => {
  it('marks inside correct for a card strictly between the first two', () => {
    const cards = [card('4', '♣'), card('J', '♠'), card('7', '♦')];
    expect(checkGuess('inout', 'inside', cards).correct).toBe(true);
    expect(checkGuess('inout', 'outside', cards).correct).toBe(false);
  });

  it('marks outside correct for a card strictly beyond the first two', () => {
    const cards = [card('4', '♣'), card('J', '♠'), card('2', '♥')];
    expect(checkGuess('inout', 'outside', cards).correct).toBe(true);
    expect(checkGuess('inout', 'inside', cards).correct).toBe(false);
  });

  it('works regardless of whether the first card is lower or higher', () => {
    const insideCards = [card('J', '♠'), card('4', '♣'), card('7', '♦')];
    expect(checkGuess('inout', 'inside', insideCards).correct).toBe(true);
    const outsideCards = [card('J', '♠'), card('4', '♣'), card('K', '♥')];
    expect(checkGuess('inout', 'outside', outsideCards).correct).toBe(true);
  });

  it('marks a match on the low boundary wrong for both guesses', () => {
    const cards = [card('4', '♣'), card('J', '♠'), card('4', '♥')];
    expect(checkGuess('inout', 'inside', cards).correct).toBe(false);
    expect(checkGuess('inout', 'outside', cards).correct).toBe(false);
  });

  it('marks a match on the high boundary wrong for both guesses', () => {
    const cards = [card('4', '♣'), card('J', '♠'), card('J', '♦')];
    expect(checkGuess('inout', 'inside', cards).correct).toBe(false);
    expect(checkGuess('inout', 'outside', cards).correct).toBe(false);
  });

  it('mentions all three cards in the detail', () => {
    const { detail } = checkGuess('inout', 'inside', [card('4', '♣'), card('J', '♠'), card('7', '♦')]);
    expect(detail).toContain('7♦');
    expect(detail).toContain('4♣');
    expect(detail).toContain('J♠');
    expect(detail).toContain('inside');
  });

  it('mentions the drawn card in the boundary detail', () => {
    const { detail } = checkGuess('inout', 'outside', [card('4', '♣'), card('J', '♠'), card('J', '♦')]);
    expect(detail).toContain('J♦');
  });
});

describe('checkGuess — suit', () => {
  const cards = [card('4', '♣'), card('J', '♠'), card('7', '♦'), card('9', '♥')];

  it('marks an exact suit match correct', () => {
    expect(checkGuess('suit', '♥', cards).correct).toBe(true);
  });

  it('marks any other suit incorrect', () => {
    expect(checkGuess('suit', '♠', cards).correct).toBe(false);
    expect(checkGuess('suit', '♦', cards).correct).toBe(false);
    expect(checkGuess('suit', '♣', cards).correct).toBe(false);
  });

  it('mentions the drawn card and the guess in the detail', () => {
    expect(checkGuess('suit', '♥', cards).detail).toContain('9♥');
    const miss = checkGuess('suit', '♠', cards).detail;
    expect(miss).toContain('9♥');
    expect(miss).toContain('♠');
  });
});

describe('checkGuess — unknown phase', () => {
  it('throws on an unrecognized phase', () => {
    expect(() => checkGuess('bogus', 'red', [card('7', '♥')])).toThrow(/bogus/);
  });
});

describe('sipsForPhase', () => {
  it('escalates 2, 4, 6, 8 across the four phases', () => {
    expect(sipsForPhase(0)).toBe(2);
    expect(sipsForPhase(1)).toBe(4);
    expect(sipsForPhase(2)).toBe(6);
    expect(sipsForPhase(3)).toBe(8);
  });
});

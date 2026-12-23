import { describe, it, expect } from 'vitest';
import {
  MAX_ADD_FUNDS, ADD_FUNDS_PRESETS,
  parseAmountInput, describeAmountProblem, isValidAmount, betPresets,
} from './amounts.js';

describe('parseAmountInput', () => {
  it('reads whole-dollar amounts, tolerating commas, spaces and a $', () => {
    expect(parseAmountInput('40')).toBe(40);
    expect(parseAmountInput(' 1,250 ')).toBe(1250);
    expect(parseAmountInput('$75')).toBe(75);
    expect(parseAmountInput('0')).toBe(0);
  });

  it('rejects anything that is not a plain whole number', () => {
    for (const bad of ['', '   ', '12.5', '-5', '1e3', 'abc', '5x', '１２', null, undefined, 40]) {
      expect(parseAmountInput(bad)).toBeNull();
    }
  });

  it('rejects absurdly long input instead of overflowing', () => {
    expect(parseAmountInput('9'.repeat(10))).toBeNull();
  });
});

describe('describeAmountProblem', () => {
  const range = { min: 5, max: 1000 };

  it('accepts amounts inside the range, bounds included', () => {
    expect(describeAmountProblem(5, range)).toBeNull();
    expect(describeAmountProblem(1000, range)).toBeNull();
    expect(describeAmountProblem(137, range)).toBeNull();
  });

  it('explains what is wrong outside the range', () => {
    expect(describeAmountProblem(4, range)).toBe('The minimum is $5.');
    expect(describeAmountProblem(1001, range)).toBe('The most you can enter is $1,000.');
    expect(describeAmountProblem(null, range)).toBe('Enter a whole dollar amount.');
  });

  it('reports an empty range (a broke player) rather than a nonsense bound', () => {
    expect(describeAmountProblem(1, { min: 1, max: 0 })).toBe('Not enough chips.');
  });

  it('defaults the minimum to $1', () => {
    expect(describeAmountProblem(0, { max: 50 })).toBe('The minimum is $1.');
    expect(describeAmountProblem(1, { max: 50 })).toBeNull();
  });
});

describe('isValidAmount', () => {
  it('requires an in-range integer', () => {
    expect(isValidAmount(25, { min: 1, max: 100 })).toBe(true);
    expect(isValidAmount(101, { min: 1, max: 100 })).toBe(false);
    expect(isValidAmount(2.5, { min: 1, max: 100 })).toBe(false);
    expect(isValidAmount('25', { min: 1, max: 100 })).toBe(false);
    expect(isValidAmount(null, { min: 1, max: 100 })).toBe(false);
  });
});

describe('betPresets', () => {
  it('offers quarter, half and all-in of the stack', () => {
    expect(betPresets(1000)).toEqual([
      { label: '¼ · $250', value: 250 },
      { label: '½ · $500', value: 500 },
      { label: 'All in', value: 1000 },
    ]);
  });

  it('floors to whole dollars and drops duplicates on small stacks', () => {
    expect(betPresets(3)).toEqual([{ label: '½ · $1', value: 1 }, { label: 'All in', value: 3 }]);
    expect(betPresets(1)).toEqual([{ label: 'All in', value: 1 }]);
  });

  it('respects a table minimum and offers nothing to a broke player', () => {
    expect(betPresets(30, { min: 10 })).toEqual([
      { label: '½ · $15', value: 15 },
      { label: 'All in', value: 30 },
    ]);
    expect(betPresets(0)).toEqual([]);
    expect(betPresets(4, { min: 5 })).toEqual([]);
  });
});

describe('add-funds constants', () => {
  it('keeps every preset within the per-top-up cap', () => {
    for (const preset of ADD_FUNDS_PRESETS) {
      expect(preset.value).toBeGreaterThan(0);
      expect(preset.value).toBeLessThanOrEqual(MAX_ADD_FUNDS);
    }
  });
});

import { describe, it, expect } from 'vitest';
import { getRuleForCard, mergeWithDefaults } from './kingsCupRules.js';
import { DEFAULT_KINGS_CUP_RULES } from '../constants.js';

describe('getRuleForCard', () => {
  it('returns the default rule when no custom rules are given', () => {
    expect(getRuleForCard({ rank: 'A' }, null)).toEqual(DEFAULT_KINGS_CUP_RULES.A);
    expect(getRuleForCard({ rank: 'K' }, undefined)).toEqual(DEFAULT_KINGS_CUP_RULES.K);
  });

  it('returns the custom override for a rank when present', () => {
    const custom = { A: { title: 'Custom Ace', desc: 'Do the custom thing.' } };
    expect(getRuleForCard({ rank: 'A' }, custom)).toEqual(custom.A);
  });

  it('falls back to the default for ranks without an override', () => {
    const custom = { A: { title: 'Custom Ace', desc: 'Do the custom thing.' } };
    expect(getRuleForCard({ rank: '2' }, custom)).toEqual(DEFAULT_KINGS_CUP_RULES['2']);
  });

  it('ignores a falsy override entry and uses the default', () => {
    const custom = { A: undefined };
    expect(getRuleForCard({ rank: 'A' }, custom)).toEqual(DEFAULT_KINGS_CUP_RULES.A);
  });

  it('returns the placeholder rule for an unknown rank', () => {
    expect(getRuleForCard({ rank: 'Z' }, null)).toEqual({
      title: '???',
      desc: 'No rule defined.',
    });
  });
});

describe('mergeWithDefaults', () => {
  it('returns a full copy of the defaults when no custom rules are given', () => {
    const merged = mergeWithDefaults(null);
    expect(merged).toEqual(DEFAULT_KINGS_CUP_RULES);
    // Entries are copies, not shared references with the defaults.
    expect(merged.A).not.toBe(DEFAULT_KINGS_CUP_RULES.A);
  });

  it('fills every default rank even when only some are customized', () => {
    const merged = mergeWithDefaults({ A: { title: 'Custom', desc: 'Custom desc.' } });
    expect(Object.keys(merged).sort()).toEqual(Object.keys(DEFAULT_KINGS_CUP_RULES).sort());
    expect(merged['7']).toEqual(DEFAULT_KINGS_CUP_RULES['7']);
  });

  it('keeps custom title and desc when both are provided', () => {
    const merged = mergeWithDefaults({ Q: { title: 'My Title', desc: 'My desc.' } });
    expect(merged.Q).toEqual({ title: 'My Title', desc: 'My desc.' });
  });

  it('falls back per-field when a custom field is empty', () => {
    const merged = mergeWithDefaults({
      A: { title: '', desc: 'Only a desc.' },
      K: { title: 'Only a title', desc: '' },
    });
    expect(merged.A).toEqual({
      title: DEFAULT_KINGS_CUP_RULES.A.title,
      desc: 'Only a desc.',
    });
    expect(merged.K).toEqual({
      title: 'Only a title',
      desc: DEFAULT_KINGS_CUP_RULES.K.desc,
    });
  });

  it('drops custom keys that are not default ranks', () => {
    const merged = mergeWithDefaults({ Joker: { title: 'Wild', desc: 'Anything goes.' } });
    expect(merged).not.toHaveProperty('Joker');
  });

  it('does not mutate the defaults', () => {
    const before = JSON.parse(JSON.stringify(DEFAULT_KINGS_CUP_RULES));
    const merged = mergeWithDefaults({ A: { title: 'Changed', desc: 'Changed.' } });
    merged.A.title = 'Mutated after merge';
    expect(DEFAULT_KINGS_CUP_RULES).toEqual(before);
  });
});

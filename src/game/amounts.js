// Typed money amounts — parsing and range rules shared by every "enter an
// amount" control. Pure so the rules are testable without a DOM.

// The most a player can add to their stack in one go.
export const MAX_ADD_FUNDS = 100000;

export const ADD_FUNDS_PRESETS = [
  { label: '$100', value: 100 },
  { label: '$500', value: 500 },
  { label: '$1,000', value: 1000 },
  { label: '$5,000', value: 5000 },
];

// "1,250" / " 40 " → whole dollars; anything that isn't a plain whole number
// (empty, decimals, signs, letters) → null.
export function parseAmountInput(text) {
  if (typeof text !== 'string') return null;
  const cleaned = text.replace(/[,\s$]/g, '');
  if (!/^\d{1,9}$/.test(cleaned)) return null;
  return Number(cleaned);
}

const money = (n) => `$${n.toLocaleString('en-US')}`;

// Human-readable reason an amount can't be used, or null when it's fine.
export function describeAmountProblem(amount, { min = 1, max }) {
  if (amount === null) return 'Enter a whole dollar amount.';
  if (max < min) return 'Not enough chips.';
  if (amount < min) return `The minimum is ${money(min)}.`;
  if (amount > max) return `The most you can enter is ${money(max)}.`;
  return null;
}

export function isValidAmount(amount, range) {
  return Number.isInteger(amount) && describeAmountProblem(amount, range) === null;
}

// Quick-pick bet sizes for a stack: fractions of what the player has, deduped
// and floored to whole dollars. Always ends with "All in".
export function betPresets(chips, { min = 1 } = {}) {
  if (!(chips >= min)) return [];
  const candidates = [
    { label: '¼', value: Math.floor(chips / 4) },
    { label: '½', value: Math.floor(chips / 2) },
    { label: 'All in', value: chips },
  ];
  const seen = new Set();
  return candidates
    .filter((c) => c.value >= min && !seen.has(c.value) && seen.add(c.value))
    .map((c) => (c.label === 'All in' ? c : { ...c, label: `${c.label} · ${money(c.value)}` }));
}

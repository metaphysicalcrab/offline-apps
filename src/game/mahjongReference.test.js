import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createTiles, EAST } from './mahjongTiles.js';
import { calculateShanten } from './mahjongHand.js';
import { evaluateWin } from './mahjongYaku.js';
import { winPayments } from './mahjongScore.js';

// Hands scored by an independent calculator (the `mahjong` Python package);
// see scripts/generate-mahjong-fixtures.py. MAHJONG_REFERENCE_FIXTURE points
// the same checks at a bigger sample.
const fixturePath = process.env.MAHJONG_REFERENCE_FIXTURE
  || fileURLToPath(new URL('./__fixtures__/mahjongReference.json', import.meta.url));
const fixture = JSON.parse(readFileSync(fixturePath, 'utf8'));

const TILES = createTiles({ redFives: true });
const WINNER = 0;
const OTHER_DEALER = 1;
const DISCARDER = 2;

function evaluate(testCase) {
  return evaluateWin({
    hand: testCase.closed.map((id) => TILES[id]),
    melds: testCase.melds.map((m) => ({ type: m.type, tiles: m.tiles.map((id) => TILES[id]) })),
    winTile: TILES[testCase.win],
    seatWind: testCase.seatWind,
    roundWind: testCase.roundWind,
    doraIndicators: testCase.dora,
    uraIndicators: testCase.ura,
    ...testCase.flags,
  });
}

// What the reference calls "main" and "additional": a ron's full price, or a
// self-draw's dealer share and non-dealer share.
function payments(testCase, result) {
  const dealer = testCase.seatWind === EAST ? WINNER : OTHER_DEALER;
  const deltas = winPayments({
    base: result.base, winner: WINNER, dealer, tsumo: testCase.flags.tsumo, loser: DISCARDER,
  });
  if (!testCase.flags.tsumo) return { main: -deltas[DISCARDER], additional: 0 };
  if (dealer === WINNER) return { main: -deltas[DISCARDER], additional: -deltas[DISCARDER] };
  return { main: -deltas[OTHER_DEALER], additional: -deltas[DISCARDER] };
}

function summarize(testCase) {
  const result = evaluate(testCase);
  if (!result) return { error: 'no_yaku' };
  return {
    han: result.han,
    ...(result.yakuman ? {} : { fu: result.fu }),
    yakuman: result.yakuman,
    yaku: result.yaku.map((y) => y.key).sort(),
    bonus: { dora: result.dora, aka: result.aka, ura: result.ura },
    ...payments(testCase, result),
  };
}

function expectedSummary(testCase) {
  const { expected } = testCase;
  if (expected.error) return { error: expected.error };
  if (!expected.yakuman) return expected;
  // Fu and dora are not counted on a yakuman.
  const { fu, ...rest } = expected;
  return { ...rest, bonus: { dora: 0, aka: 0, ura: 0 } };
}

describe('agreement with an independent scoring library', () => {
  it(`scores ${fixture.hands.length} random winning hands the same way`, () => {
    const mismatches = [];
    for (const testCase of fixture.hands) {
      const actual = summarize(testCase);
      const expected = expectedSummary(testCase);
      if (JSON.stringify(actual) !== JSON.stringify({ ...actual, ...expected })) {
        mismatches.push({ testCase, actual });
      }
    }
    expect(mismatches.slice(0, 5)).toEqual([]);
    expect(mismatches.length).toBe(0);
  });

  // The reference adds a correction when a hand holds all four copies of a
  // tile (the fourth is dead weight); this engine keeps the textbook formula
  // and settles tenpai from live waits instead, so those hands are compared
  // only loosely: never further from winning than the reference says.
  const holdsFourOfAKind = (c) => c.counts.some((count) => count === 4);

  it('finds the same shanten for random hands', () => {
    const comparable = fixture.shanten.filter((c) => !holdsFourOfAKind(c));
    expect(comparable.length).toBeGreaterThan(fixture.shanten.length / 2);
    const mismatches = comparable
      .map((c) => ({ ...c, actual: calculateShanten(c.counts, c.melds) }))
      .filter((c) => c.actual !== c.shanten);
    expect(mismatches.slice(0, 5)).toEqual([]);
    expect(mismatches.length).toBe(0);
  });

  it('never rates a hand with four of a kind as further away than the reference', () => {
    const worse = fixture.shanten
      .filter(holdsFourOfAKind)
      .map((c) => ({ ...c, actual: calculateShanten(c.counts, c.melds) }))
      .filter((c) => c.actual > c.shanten || c.shanten - c.actual > 2);
    expect(worse.slice(0, 5)).toEqual([]);
  });

  it('covers every yaku the engine knows', async () => {
    const { YAKU, YAKUMAN } = await import('./mahjongYaku.js');
    const seen = new Set(fixture.hands.flatMap((h) => h.expected.yaku || []));
    const missing = [...Object.keys(YAKU), ...Object.keys(YAKUMAN)].filter((key) => !seen.has(key));
    expect(missing).toEqual([]);
  });
});

import { describe, it, expect } from 'vitest';
import { countKinds } from './mahjongTiles.js';
import {
  calculateShanten, standardShanten, chiitoiShanten, kokushiShanten, findWaits,
  decomposeHand, isCompleteHand, isSevenPairs, isThirteenOrphans,
} from './mahjongHand.js';
import { parseKinds, kindOf } from './__fixtures__/mahjongTestKit.js';

const counts = (spec) => countKinds(parseKinds(spec));
const waits = (spec, melds = 0) => findWaits(counts(spec), melds);
const kinds = (spec) => parseKinds(spec).map((t) => t.kind);

describe('shanten', () => {
  it('is -1 for a complete hand', () => {
    expect(calculateShanten(counts('123m 456p 789s 111z 22z'))).toBe(-1);
    expect(isCompleteHand(counts('123m 456p 789s 111z 22z'))).toBe(true);
  });

  it('is 0 for a hand one tile from winning', () => {
    expect(calculateShanten(counts('123m 456p 789s 11z 22z'))).toBe(0);
    expect(calculateShanten(counts('123m 456p 789s 111z 2z'))).toBe(0);
  });

  it('counts tiles still needed', () => {
    expect(calculateShanten(counts('123m 456p 78s 11z 259s'))).toBe(1);
    expect(calculateShanten(counts('12m 45p 78s 11z 259s 3z'))).toBe(3);
  });

  it('rates a hand with nothing in it by its closest shape', () => {
    const scattered = counts('147m 258p 369s 1234z');
    expect(standardShanten(scattered)).toBe(8);
    expect(chiitoiShanten(scattered)).toBe(6);
    expect(kokushiShanten(scattered)).toBe(7);
    expect(calculateShanten(scattered)).toBe(6);
  });

  it('counts called sets as finished', () => {
    expect(calculateShanten(counts('123m 456p 11z 22z'), 1)).toBe(0);
    expect(calculateShanten(counts('11z'), 4)).toBe(-1);
    expect(calculateShanten(counts('1z'), 4)).toBe(0);
  });

  it('knows seven pairs', () => {
    expect(chiitoiShanten(counts('1122m 3344p 5566s 7z'))).toBe(0);
    expect(calculateShanten(counts('1122m 3344p 5566s 77z'))).toBe(-1);
    // Four of a kind is one pair, not two: five pairs and a sixth kind here.
    expect(chiitoiShanten(counts('1111m 3344p 5566s 7z'))).toBe(2);
  });

  it('knows thirteen orphans', () => {
    expect(kokushiShanten(counts('19m 19p 19s 1234567z'))).toBe(0);
    expect(kokushiShanten(counts('19m 19p 19s 1234567z 1m'))).toBe(-1);
    expect(kokushiShanten(counts('19m 19p 19s 123456z 55m'))).toBe(1);
  });

  it('ignores seven pairs and thirteen orphans once the hand is open', () => {
    // Five pairs beside a called set: one is the pair, three more can grow.
    expect(calculateShanten(counts('1122m 3344p 55s'), 1)).toBe(2);
  });
});

describe('waits', () => {
  it('finds both sides of an open run', () => {
    expect(waits('23m 456p 789s 111z 22z')).toEqual(kinds('14m'));
  });

  it('finds a middle and an edge wait', () => {
    expect(waits('13m 456p 789s 111z 22z')).toEqual(kinds('2m'));
    expect(waits('12m 456p 789s 111z 22z')).toEqual(kinds('3m'));
  });

  it('finds every tile of a many-sided wait', () => {
    expect(waits('2345678m 111p 222s')).toEqual(kinds('258m'));
    expect(waits('1112345678999m')).toEqual(kinds('123456789m'));
    expect(waits('19m 19p 19s 1234567z')).toEqual(kinds('19m 19p 19s 1234567z'));
  });

  it('finds the waits of seven pairs', () => {
    expect(waits('1122m 3344p 5566s 7z')).toEqual(kinds('7z'));
  });

  it('does not list a tile the hand already holds four of', () => {
    expect(waits('112233s 6666s 999s')).toEqual([]);
  });

  it('is empty for a hand that is not tenpai', () => {
    expect(waits('147m 258p 369s 1234z')).toEqual([]);
  });

  it('works with called sets', () => {
    expect(waits('23m 11z', 3)).toEqual(kinds('14m'));
    expect(waits('5z', 4)).toEqual(kinds('5z'));
  });
});

describe('splitting a complete hand', () => {
  it('returns the single reading of a plain hand', () => {
    const splits = decomposeHand(counts('123m 456p 789s 111z 22z'));
    expect(splits).toHaveLength(1);
    expect(splits[0].head).toBe(kindOf('2z'));
    expect(splits[0].sets).toEqual([
      { type: 'run', kind: kindOf('1m') },
      { type: 'run', kind: kindOf('4p') },
      { type: 'run', kind: kindOf('7s') },
      { type: 'triplet', kind: kindOf('1z') },
    ]);
  });

  it('returns both readings of three identical runs', () => {
    const splits = decomposeHand(counts('111222333m 456p 22z'));
    const shapes = splits.map((s) => s.sets.map((set) => set.type).join()).sort();
    expect(shapes).toEqual(['run,run,run,run', 'triplet,triplet,triplet,run']);
  });

  it('returns every choice of pair', () => {
    // 11123m + sets: the pair can be 11 (with 123) only; 1112233 has more.
    expect(decomposeHand(counts('11123m 456p 789s 555z'))).toHaveLength(1);
    expect(decomposeHand(counts('22334455m 678p 999s'))).toHaveLength(2);
  });

  it('is empty when the tiles do not form four sets and a pair', () => {
    expect(decomposeHand(counts('1122m 3344p 5566s 77z'))).toEqual([]);
    expect(decomposeHand(counts('123m 456p 789s 11z 23z'))).toEqual([]);
  });
});

describe('special shapes', () => {
  it('recognises seven different pairs', () => {
    expect(isSevenPairs(counts('1122m 3344p 5566s 77z'))).toBe(true);
    expect(isSevenPairs(counts('1111m 3344p 5566s 77z'))).toBe(false);
    expect(isSevenPairs(counts('123m 456p 789s 111z 22z'))).toBe(false);
  });

  it('recognises thirteen orphans', () => {
    expect(isThirteenOrphans(counts('19m 19p 19s 1234567z 9s'))).toBe(true);
    expect(isThirteenOrphans(counts('19m 19p 19s 1234567z'))).toBe(false);
    expect(isThirteenOrphans(counts('19m 19p 19s 123456z 55m'))).toBe(false);
  });
});

import { describe, it, expect } from 'vitest';
import {
  allowsExposures, tilesAway, isLive, findWin, isJokerless, exposureSizes, exposureTiles,
  closestHands, variantLayout, exposedCount,
} from './americanMahjongHand.js';
import { CARD_VARIANTS, cardHand } from './americanMahjongCard.js';
import { countAmericanKinds, copiesOf, AMERICAN_KIND_COUNT, JOKER } from './americanMahjongTiles.js';
import { tiles, exposure, kindOf, parseKinds } from './__fixtures__/americanMahjongTestKit.js';

const counts = (text) => countAmericanKinds(tiles(text));
// The variant of a card hand made of exactly these tiles.
const variant = (id, text) => {
  const want = parseKinds(text).sort((a, b) => a - b).join(',');
  const found = CARD_VARIANTS.find((v) => v.hand.id === id
    && v.groups.flatMap((g) => new Array(g.count).fill(g.kind)).sort((a, b) => a - b).join(',') === want);
  if (!found) throw new Error(`No variant of ${id} is ${text}`);
  return found;
};
const allUnseen = () => Array.from({ length: AMERICAN_KIND_COUNT }, (_, kind) => copiesOf(kind));

const RUN = variant('R3', 'F*2 1c*4 2b*4 3d*3 3d');
const PAIRS = variant('S1', 'N*2 E*2 W*2 S*2 R*2 G*2 Wh*2');
const EVENS = variant('E2', 'F*2 2c*4 4c*2 6c*2 8c*4');

describe('tiles away', () => {
  it('counts the tiles a rack still needs', () => {
    expect(tilesAway(RUN, counts('F*2 1c*4 2b*4 3d*4'))).toBe(0);
    expect(tilesAway(RUN, counts('F*2 1c*4 2b*4 3d*3 9d'))).toBe(1);
    expect(tilesAway(RUN, counts('F 1c 2b 3d 9d'))).toBe(10);
    expect(tilesAway(RUN, counts(''))).toBe(14);
  });

  it('ignores spare copies', () => {
    expect(tilesAway(RUN, counts('F*5 1c*4 2b*4'))).toBe(4);
  });

  it('lets jokers fill groups of three or more', () => {
    expect(tilesAway(RUN, counts('F*2 1c*2 2b*3 3d J*4'))).toBe(2);
    expect(tilesAway(RUN, counts('F*2 1c J*3 2b*4 3d*4'))).toBe(0);
    expect(tilesAway(RUN, counts('F*2 J*8 2b*4'))).toBe(0);
  });

  it('never lets a joker stand in a pair or as a single', () => {
    expect(tilesAway(RUN, counts('F J 1c*4 2b*4 3d*4'))).toBe(1);
    expect(tilesAway(PAIRS, counts('N*2 E*2 W*2 S*2 R*2 G*2 Wh J'))).toBe(1);
    expect(tilesAway(EVENS, counts('F*2 2c*4 4c J 6c*2 8c*4'))).toBe(1);
  });

  it('counts an exposure as that group done', () => {
    expect(tilesAway(RUN, counts('F*2 2b*4 3d*4'), [exposure('1c*3 J')])).toBe(0);
    expect(tilesAway(RUN, counts('F*2 1c*4 2b 3d'), [exposure('1c*3 J')])).toBe(6);
  });
});

describe('exposures and the card', () => {
  it('must each be one whole group of the hand', () => {
    expect(allowsExposures(RUN, [])).toBe(true);
    expect(allowsExposures(RUN, [exposure('1c*4')])).toBe(true);
    expect(allowsExposures(RUN, [exposure('1c*2 J*2'), exposure('3d*4')])).toBe(true);
    expect(allowsExposures(RUN, [exposure('1c*3')])).toBe(false);
    expect(allowsExposures(RUN, [exposure('9c*4')])).toBe(false);
    expect(exposedCount([exposure('1c*2 J*2'), exposure('3d*3')])).toBe(7);
  });

  it('are not allowed by a concealed hand', () => {
    const concealed = variant('E6', '2c*3 4c*3 6b*3 8b*3 Wh*2');
    expect(concealed.hand.concealed).toBe(true);
    expect(allowsExposures(concealed, [])).toBe(true);
    expect(allowsExposures(concealed, [exposure('2c*3')])).toBe(false);
  });
});

describe('finding Mah Jongg', () => {
  it('recognises a finished hand', () => {
    expect(findWin(tiles('F*2 1c*4 2b*4 3d*4')).hand.id).toBe('R3');
    expect(findWin(tiles('F*2 1c*4 2b*4 3d*2 J*2')).hand.id).toBe('R3');
    expect(findWin(tiles('N*2 E*2 W*2 S*2 R*2 G*2 Wh*2')).hand.id).toBe('S1');
    expect(findWin(tiles('F*2 5c*5 6c*2 7c*4 J'))?.hand.id).toBe('Q1');
  });

  it('wants exactly fourteen tiles, exposures included', () => {
    expect(findWin(tiles('F*2 1c*4 2b*4 3d*3'))).toBeNull();
    expect(findWin(tiles('F*2 1c*4 2b*4 3d*4 9d'))).toBeNull();
    expect(findWin(tiles('F*2 2b*4 3d*4'), [exposure('1c*4')]).hand.id).toBe('R3');
    expect(findWin(tiles('F*2 2b*4 3d*4 1c'), [exposure('1c*4')])).toBeNull();
  });

  it('turns down a rack that is merely close', () => {
    expect(findWin(tiles('F*2 1c*4 2b*4 3d*3 9d'))).toBeNull();
    expect(findWin(tiles('F J 1c*4 2b*4 3d*4'))).toBeNull();
    // Runs do not wrap and suits may not repeat.
    expect(findWin(tiles('F*2 8c*4 9b*4 1d*4'))).toBeNull();
    expect(findWin(tiles('F*2 1c*4 2c*4 3d*4'))).toBeNull();
  });

  it('will not finish a concealed hand that has an exposure', () => {
    expect(findWin(tiles('2c*3 4c*3 6b*3 8b*3 Wh*2')).hand.id).toBe('E6');
    expect(findWin(tiles('4c*3 6b*3 8b*3 Wh*2'), [exposure('2c*3')])).toBeNull();
  });

  it('picks the dearer hand when the tiles fit two', () => {
    for (const variantA of CARD_VARIANTS) {
      const win = findWin(variantA.groups.flatMap((g, i) => (
        new Array(g.count).fill(0).map((_, j) => ({ id: i * 10 + j, kind: g.kind }))
      )));
      expect(win.hand.value, variantA.key).toBeGreaterThanOrEqual(variantA.hand.value);
    }
  });

  it('knows a jokerless hand', () => {
    expect(isJokerless(tiles('F*2 1c*4'), [exposure('2b*4')])).toBe(true);
    expect(isJokerless(tiles('F*2 1c*3 J'), [exposure('2b*4')])).toBe(false);
    expect(isJokerless(tiles('F*2 1c*4'), [exposure('2b*3 J')])).toBe(false);
  });
});

describe('calling for an exposure', () => {
  it('needs the rest of the group in the rack, jokers counting', () => {
    const bam = kindOf('3b');
    expect(exposureSizes(tiles('3b'), [], bam)).toEqual([]);
    expect(exposureSizes(tiles('3b J'), [], bam)).toEqual([3]);
    expect(exposureSizes(tiles('3b*3 J'), [], bam)).toEqual([3, 4, 5]);
    expect(exposureSizes(tiles('J*5'), [], bam)).toEqual([3, 4, 5]);
  });

  it('is never for a joker, nor for a kind already exposed', () => {
    expect(exposureSizes(tiles('J*4'), [], JOKER)).toEqual([]);
    expect(exposureSizes(tiles('3b J*4'), [exposure('3b*3')], kindOf('3b'))).toEqual([]);
  });

  it('only offers sizes some hand on the card uses for that tile', () => {
    // Flowers come in twos and fours on this card: a pung of flowers is no use.
    expect(exposureSizes(tiles('F*3'), [], kindOf('F'))).toEqual([4]);
    expect(exposureSizes(tiles('F*2'), [], kindOf('F'))).toEqual([]);
  });

  it('takes real tiles from the rack before jokers', () => {
    const rack = tiles('3b*2 J*2 9d');
    expect(exposureTiles(rack, kindOf('3b'), 3).map((t) => t.kind)).toEqual(parseKinds('3b 3b'));
    expect(exposureTiles(rack, kindOf('3b'), 4).map((t) => t.kind)).toEqual(parseKinds('3b 3b J'));
    expect(exposureTiles(rack, kindOf('3b'), 5).map((t) => t.kind)).toEqual(parseKinds('3b 3b J J'));
    expect(() => exposureTiles(rack, kindOf('3b'), 6)).toThrow(/Not enough/);
  });
});

describe('what can still be made', () => {
  it('needs the real tile to be somewhere for a pair or a single', () => {
    const rack = counts('N*2 E*2 W*2 S*2 R*2 G*2 Wh');
    const unseen = allUnseen();
    expect(isLive(PAIRS, rack, [], unseen)).toBe(true);
    unseen[kindOf('Wh')] = 0;
    expect(isLive(PAIRS, rack, [], unseen)).toBe(false);
  });

  it('lets jokers cover a group whose real tiles are gone', () => {
    const rack = counts('F*2 1c*4 2b*4 3d*2');
    const unseen = allUnseen();
    unseen[kindOf('3d')] = 0;
    expect(isLive(RUN, rack, [], unseen)).toBe(true);
    unseen[JOKER] = 1;
    expect(isLive(RUN, rack, [], unseen)).toBe(false);
    expect(isLive(RUN, counts('F*2 1c*4 2b*4 3d*2 J'), [], unseen)).toBe(true);
  });
});

describe('the closest hands', () => {
  it('lists each card hand once, nearest first', () => {
    const list = closestHands(tiles('F*2 1c*4 2b*4 3d*2 9d'));
    expect(list[0]).toMatchObject({ away: 2, live: true });
    expect(list[0].hand.id).toBe('R3');
    expect(new Set(list.map((entry) => entry.hand.id)).size).toBe(list.length);
    for (let i = 1; i < list.length; i++) expect(list[i].away).toBeGreaterThanOrEqual(list[i - 1].away);
  });

  it('leaves out hands the exposures rule out', () => {
    const list = closestHands(tiles('F*2 2b*4 3d*2 9d'), [exposure('1c*4')]);
    expect(list.length).toBeGreaterThan(0);
    expect(list.every((entry) => !entry.hand.concealed)).toBe(true);
    expect(list.every((entry) => entry.variant.need[kindOf('1c')] === 4)).toBe(true);
  });

  it('puts hands that can no longer be made last', () => {
    const unseen = allUnseen();
    unseen[kindOf('3d')] = 0;
    unseen[JOKER] = 0;
    const list = closestHands(tiles('F*2 1c*4 2b*4 3d*2 9d'), [], { unseen });
    const dead = list.findIndex((entry) => !entry.live);
    expect(dead).toBeGreaterThan(0);
    expect(list.slice(dead).every((entry) => !entry.live)).toBe(true);
    expect(list[0].live).toBe(true);
  });

  it('breaks a tie towards the dearer hand', () => {
    const list = closestHands(tiles(''));
    expect(list[0].away).toBe(14);
    expect(list[0].hand.value).toBe(Math.max(...CARD_VARIANTS.map((v) => v.hand.value)));
    expect(cardHand(list[0].hand.id)).toBe(list[0].hand);
  });
});

describe('how a rack fills a hand', () => {
  it('shows what is held, what jokers cover and what is missing', () => {
    const layout = variantLayout(RUN, tiles('F 1c*2 3d*4 J*3 9d'), []);
    const of = (code) => layout.find((group) => group.kind === kindOf(code));
    expect(of('F')).toMatchObject({ count: 2, held: 1, jokers: 0, missing: 1, exposed: false });
    expect(of('1c')).toMatchObject({ count: 4, held: 2, jokers: 2, missing: 0 });
    expect(of('2b')).toMatchObject({ count: 4, held: 0, jokers: 1, missing: 3 });
    expect(of('3d')).toMatchObject({ count: 4, held: 4, jokers: 0, missing: 0 });
    expect(layout.reduce((sum, group) => sum + group.missing, 0)).toBe(tilesAway(RUN, counts('F 1c*2 3d*4 J*3 9d')));
  });

  it('marks an exposed group as down', () => {
    const layout = variantLayout(RUN, tiles('F*2 2b*4'), [exposure('1c*3 J')]);
    expect(layout.find((group) => group.kind === kindOf('1c'))).toMatchObject({ exposed: true, missing: 0 });
  });
});

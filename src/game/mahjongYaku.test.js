import { describe, it, expect } from 'vitest';
import { EAST, SOUTH } from './mahjongTiles.js';
import { evaluateWin, YAKU, YAKUMAN } from './mahjongYaku.js';
import { TilePool, parseKinds, kindOf } from './__fixtures__/mahjongTestKit.js';

// win('concealed tiles, winning tile included', 'winning tile', options)
// Defaults: ron, south seat in the east round, no dora in play.
function win(closed, winning, { melds = [], dora = [], ura = [], ...flags } = {}) {
  const pool = new TilePool();
  const meldList = melds.map(([type, spec]) => ({ type, tiles: pool.takeAll(spec) }));
  const hand = pool.takeAll(closed);
  const wanted = parseKinds(winning)[0];
  const winTile = hand.find((t) => t.kind === wanted.kind && t.red === wanted.red);
  if (!winTile) throw new Error(`${winning} is not in ${closed}`);
  return evaluateWin({
    hand,
    melds: meldList,
    winTile,
    tsumo: false,
    seatWind: SOUTH,
    roundWind: EAST,
    doraIndicators: dora.map(kindOf),
    uraIndicators: ura.map(kindOf),
    ...flags,
  });
}

const keys = (result) => result.yaku.map((y) => y.key).sort();

describe('needing a yaku', () => {
  it('rejects a complete hand with no yaku', () => {
    expect(win('234m 567p 99s 78s 6s', '6s', { melds: [['chi', '123s']] })).toBeNull();
  });

  it('does not count dora as a yaku', () => {
    expect(win('234m 567p 99s 78s 6s', '6s', { melds: [['chi', '123s']], dora: ['8s'] })).toBeNull();
  });

  it('accepts the same tiles closed and self-drawn', () => {
    const result = win('123s 234m 567p 99s 79s 8s', '8s', { tsumo: true });
    expect(keys(result)).toEqual(['menzenTsumo']);
  });

  it('returns null for tiles that are not a winning hand', () => {
    expect(win('123m 456p 789s 11z 23z 9m', '9m')).toBeNull();
  });
});

describe('one-han yaku', () => {
  it('riichi, ippatsu and a closed self-draw stack', () => {
    const result = win('123m 456p 789s 99m 23s 4s', '4s', { riichi: true, ippatsu: true, tsumo: true });
    expect(keys(result)).toEqual(['ippatsu', 'menzenTsumo', 'pinfu', 'riichi']);
    expect(result.han).toBe(4);
  });

  it('counts double riichi instead of riichi', () => {
    const result = win('123m 456p 789s 99m 23s 4s', '4s', { doubleRiichi: true });
    expect(keys(result)).toEqual(['doubleRiichi', 'pinfu']);
    expect(result.han).toBe(3);
  });

  it('gives pinfu for four runs, a valueless pair and a two-sided wait', () => {
    expect(keys(win('123m 456p 789s 99m 23s 4s', '4s'))).toEqual(['pinfu']);
  });

  it('denies pinfu for a middle, edge or pair wait', () => {
    expect(win('123m 456p 789s 99m 24s 3s', '3s')).toBeNull();
    expect(win('123m 456p 789s 99m 12s 3s', '3s')).toBeNull();
    expect(win('123m 456p 789s 234s 9m 9m', '9m')).toBeNull();
  });

  it('denies pinfu when the pair scores: dragons, seat wind, round wind', () => {
    expect(win('123m 456p 789s 55z 23s 4s', '4s')).toBeNull();
    expect(win('123m 456p 789s 22z 23s 4s', '4s')).toBeNull();
    expect(win('123m 456p 789s 11z 23s 4s', '4s')).toBeNull();
    // West is worth nothing to a south seat in the east round.
    expect(keys(win('123m 456p 789s 33z 23s 4s', '4s'))).toEqual(['pinfu']);
  });

  it('gives tanyao for all simples, open or closed', () => {
    expect(keys(win('234m 567p 88s 67s 5s', '5s', { melds: [['pon', '333p']] }))).toEqual(['tanyao']);
    expect(keys(win('234m 567p 333p 88s 67s 5s', '5s'))).toEqual(['tanyao']);
  });

  it('gives iipeikou only to a closed hand', () => {
    expect(keys(win('223344m 567p 99s 33z 3z', '3z'))).toEqual(['iipeikou']);
    expect(win('223344m 99s 33z 3z', '3z', { melds: [['chi', '567p']] })).toBeNull();
  });

  it('gives a han for each scoring triplet', () => {
    expect(keys(win('555z 123m 456p 99s 78s 9s', '9s'))).toEqual(['yakuhaiWhite']);
    expect(keys(win('666z 123m 456p 99s 78s 9s', '9s'))).toEqual(['yakuhaiGreen']);
    expect(keys(win('777z 123m 456p 99s 78s 9s', '9s'))).toEqual(['yakuhaiRed']);
    expect(keys(win('222z 123m 456p 99s 78s 9s', '9s'))).toEqual(['seatWind']);
    expect(keys(win('111z 123m 456p 99s 78s 9s', '9s'))).toEqual(['roundWind']);
    expect(win('333z 123m 456p 99s 78s 9s', '9s')).toBeNull();
  });

  it('counts a wind that is both seat and round wind twice', () => {
    const result = win('111z 123m 456p 99s 78s 9s', '9s', { seatWind: EAST });
    expect(keys(result)).toEqual(['roundWind', 'seatWind']);
    expect(result.han).toBe(2);
  });

  it('gives a han for how the last tile arrived', () => {
    const open = { melds: [['chi', '123s']] };
    expect(keys(win('234m 567p 99s 78s 6s', '6s', { ...open, tsumo: true, haitei: true }))).toEqual(['haitei']);
    expect(keys(win('234m 567p 99s 78s 6s', '6s', { ...open, houtei: true }))).toEqual(['houtei']);
    expect(keys(win('234m 567p 99s 78s 6s', '6s', { ...open, chankan: true }))).toEqual(['chankan']);
    expect(keys(win('234m 567p 99s 78s 6s', '6s', { ...open, tsumo: true, rinshan: true }))).toEqual(['rinshan']);
  });
});

describe('two-han yaku and up', () => {
  it('reads seven pairs as two pairs of identical runs when it can', () => {
    const result = win('223344m 556677p 88s', '8s');
    expect(keys(result)).toEqual(['ryanpeikou', 'tanyao']);
    expect(result.han).toBe(4);
  });

  it('scores seven pairs at 25 fu', () => {
    const result = win('1199m 3355p 77s 1166z', '6z');
    expect(keys(result)).toEqual(['chiitoitsu']);
    expect(result.fu).toBe(25);
    expect(result.han).toBe(2);
  });

  it('gives the same run in three suits, worth less open', () => {
    const closed = win('234m 234p 234s 99m 79s 8s', '8s');
    expect(keys(closed)).toEqual(['sanshokuDoujun']);
    expect(closed.han).toBe(2);
    const open = win('234p 234s 99m 79s 8s', '8s', { melds: [['chi', '234m']] });
    expect(keys(open)).toEqual(['sanshokuDoujun']);
    expect(open.han).toBe(1);
  });

  it('gives a straight, worth less open', () => {
    const closed = win('123456789m 99p 79s 8s', '8s');
    expect(keys(closed)).toEqual(['ittsu']);
    expect(closed.han).toBe(2);
    expect(win('456789m 99p 79s 8s', '8s', { melds: [['chi', '123m']] }).han).toBe(1);
  });

  it('tells chanta, junchan and honroutou apart', () => {
    expect(keys(win('123m 789p 999s 11z 12s 3s', '3s'))).toEqual(['chanta']);
    expect(keys(win('123m 789p 999s 11m 12s 3s', '3s'))).toEqual(['junchan']);
    expect(keys(win('111m 999p 111z 99s 33z 3z', '3z', { melds: [] }))).toContain('honroutou');
    // One run without a terminal spoils both.
    expect(win('123m 789p 999s 11z 23s 4s', '4s')).toBeNull();
  });

  it('counts a triplet finished by ron as open', () => {
    const ron = win('111m 444p 777s 22m 99s 9s', '9s');
    expect(keys(ron)).toEqual(['sanankou', 'toitoi']);
    const tsumo = win('111m 444p 777s 22m 99s 9s', '9s', { tsumo: true });
    expect(keys(tsumo)).toEqual(['suuankou']);
    expect(tsumo.yakuman).toBe(1);
  });

  it('gives all triplets, the same triplet in three suits and three kans', () => {
    const result = win('222m 5s 5s', '5s', {
      melds: [['pon', '333m'], ['pon', '333p'], ['pon', '333s']],
    });
    expect(keys(result)).toEqual(['sanshokuDoukou', 'tanyao', 'toitoi']);
    const kans = win('456m 5s 5s', '5s', {
      melds: [['minkan', '2222m'], ['ankan', '8888p'], ['kakan', '3333s']],
    });
    expect(keys(kans)).toEqual(['sankantsu', 'tanyao']);
  });

  it('gives little three dragons with its two dragon triplets', () => {
    const result = win('555z 666z 77z 234m 68s 7s', '7s');
    expect(keys(result)).toEqual(['shousangen', 'yakuhaiGreen', 'yakuhaiWhite']);
    expect(result.han).toBe(4);
  });

  it('gives half and full flush, one han less open', () => {
    expect(keys(win('123m 456m 789m 33z 24m 3m', '3m'))).toEqual(['honitsu', 'ittsu']);
    expect(win('123m 456m 789m 33z 24m 3m', '3m').han).toBe(5);
    expect(win('456m 789m 33z 24m 3m', '3m', { melds: [['chi', '123m']] }).han).toBe(3);
    const full = win('123m 456m 789m 22m 23m 4m', '4m');
    expect(keys(full)).toContain('chinitsu');
    const openFull = win('456m 789m 22m 23m 4m', '4m', { melds: [['chi', '123m']] });
    expect(openFull.yaku.find((y) => y.key === 'chinitsu').han).toBe(5);
  });
});

describe('fu', () => {
  it('is 20 for a self-drawn pinfu and 30 for a pinfu ron', () => {
    expect(win('123m 456p 789s 99m 23s 4s', '4s', { tsumo: true }).fu).toBe(20);
    expect(win('123m 456p 789s 99m 23s 4s', '4s').fu).toBe(30);
  });

  it('adds 10 for a closed ron and 2 for an awkward wait, rounded up', () => {
    // 20 + 10 closed ron + 2 pair wait = 32.
    expect(win('234m 678m 234p 678p 5m 5m', '5m').fu).toBe(40);
  });

  it('counts triplets by how they were made and what they are', () => {
    // 20 + 10 closed ron + 8 concealed terminal triplet + 2 middle wait
    // + 2 dragon pair = 42.
    expect(win('999m 234p 678p 55z 46s 5s', '5s', { riichi: true }).fu).toBe(50);
    // 20 + 4 open honor triplet + 2 middle wait + 2 self-draw = 28.
    expect(win('234p 678p 88s 46m 5m', '5m', { melds: [['pon', '555z']], tsumo: true }).fu).toBe(30);
    // 20 + 2 open simple triplet = 22: an open triplet is worth half a concealed one.
    expect(win('234p 678p 88s 45m 6m', '6m', { melds: [['pon', '333s']] }).fu).toBe(30);
    // 20 + 10 + 4 concealed simple triplet + 8 concealed terminal triplet = 42.
    expect(win('333s 999m 678p 88s 45m 6m', '6m', { riichi: true }).fu).toBe(50);
  });

  it('counts kans at four times a triplet', () => {
    // 20 + 32 concealed honor kan + 10 closed ron = 62.
    expect(win('234p 678p 88s 45m 6m', '6m', { melds: [['ankan', '5555z']] }).fu).toBe(70);
    // 20 + 8 open simple kan = 28.
    expect(win('234p 678p 88s 45m 6m', '6m', { melds: [['minkan', '3333s']] }).fu).toBe(30);
  });

  it('gives an open hand of runs 30 on a ron', () => {
    expect(win('234p 678p 88s 45m 6m', '6m', { melds: [['chi', '234s']] }).fu).toBe(30);
  });

  it('adds 2 for a scoring pair and 4 for a double wind', () => {
    // Self-draw with a concealed triplet and a middle wait: 20 + 2 + 4 + 2 = 28,
    // so the pair decides which side of 30 the hand lands on.
    const plain = win('333m 456p 789s 33z 13s 2s', '2s', { tsumo: true });
    expect(plain.fu).toBe(30); // 28
    const roundWind = win('333m 456p 789s 11z 13s 2s', '2s', { tsumo: true });
    expect(roundWind.fu).toBe(30); // 30
    const doubleWind = win('333m 456p 789s 11z 13s 2s', '2s', { tsumo: true, seatWind: EAST });
    expect(doubleWind.fu).toBe(40); // 32
  });

  it('reads a wait as two-sided when that makes pinfu', () => {
    // 2344 + 4 is 234 with a pair wait, or 23 + 4 beside the pair 44.
    const result = win('23m 44m 456p 789s 234s 4m', '4m', { riichi: true });
    expect(keys(result)).toEqual(['pinfu', 'riichi']);
    expect(result.fu).toBe(30);
  });

  it('reads the same wait as a pair wait when the 2 fu pay more', () => {
    // No pinfu to protect here: 20 + 4 + 4 + 2 = 30 two-sided, 32 as a pair wait.
    const result = win('23m 44m 4m', '4m', {
      melds: [['pon', '555z'], ['pon', '111z'], ['pon', '222p']],
    });
    expect(result.fu).toBe(40);
  });
});

describe('dora', () => {
  it('counts indicators, red fives and — with riichi — ura', () => {
    const result = win('123m 406p 789s 99m 23s 4s', '4s', {
      riichi: true, dora: ['8m', '3s'], ura: ['3p'],
    });
    expect(result.dora).toBe(3); // two 9m and the 4s
    expect(result.aka).toBe(1);
    expect(result.ura).toBe(1);
    expect(result.han).toBe(2 + 5);
  });

  it('ignores ura without riichi', () => {
    const result = win('123m 456p 789s 99m 23s 4s', '4s', { ura: ['3p'] });
    expect(result.ura).toBe(0);
  });

  it('turns 13 han into a counted yakuman', () => {
    const result = win('123m 456m 789m 22m 23m 4m', '4m', {
      riichi: true, ippatsu: true, tsumo: true, dora: ['1m', '1m'],
    });
    expect(result.han).toBeGreaterThanOrEqual(13);
    expect(result.yakuman).toBe(0);
    expect(result.base).toBe(8000);
  });
});

describe('yakuman', () => {
  it('thirteen orphans, double on the 13-sided wait', () => {
    expect(keys(win('19m 19p 19s 1234567z 1m', '9m'))).toEqual(['kokushi']);
    const thirteen = win('19m 19p 19s 1234567z 1m', '1m');
    expect(keys(thirteen)).toEqual(['kokushi13']);
    expect(thirteen.yakuman).toBe(2);
  });

  it('four concealed triplets, double on the pair wait', () => {
    const result = win('111m 444p 777s 999s 2m 2m', '2m');
    expect(keys(result)).toEqual(['suuankouTanki']);
    expect(result.base).toBe(16000);
  });

  it('big three dragons, open or closed', () => {
    const result = win('123m 9s 9s', '9s', { melds: [['pon', '555z'], ['pon', '666z'], ['pon', '777z']] });
    expect(keys(result)).toEqual(['daisangen']);
  });

  it('little and big four winds', () => {
    expect(keys(win('111z 222z 333z 44z 12m 3m', '3m'))).toEqual(['shousuushii']);
    const big = win('9m 9m', '9m', {
      melds: [['pon', '111z'], ['pon', '222z'], ['pon', '333z'], ['pon', '444z']],
    });
    expect(keys(big)).toEqual(['daisuushii']);
    expect(big.yakuman).toBe(2);
  });

  it('all honors, also as seven pairs', () => {
    const triplets = win('777z 5z 5z', '5z', { melds: [['pon', '111z'], ['pon', '222z'], ['pon', '666z']] });
    expect(keys(triplets)).toContain('tsuuiisou');
    expect(keys(win('11223344556677z', '7z'))).toEqual(['tsuuiisou']);
  });

  it('all terminals and all green', () => {
    const terminals = win('999p 9s 9s', '9s', { melds: [['pon', '111m'], ['pon', '999m'], ['pon', '111p']] });
    expect(keys(terminals)).toEqual(['chinroutou']);
    const green = win('234s 6z 6z', '6z', { melds: [['chi', '234s'], ['pon', '666s'], ['pon', '888s']] });
    expect(keys(green)).toEqual(['ryuuiisou']);
  });

  it('nine gates, double on the nine-sided wait', () => {
    expect(keys(win('1112345678999m 5m', '1m'))).toEqual(['chuuren']);
    expect(keys(win('1112345678999m 5m', '5m'))).toEqual(['chuuren9']);
  });

  it('four kans', () => {
    const result = win('5s 5s', '5s', {
      melds: [['minkan', '2222m'], ['ankan', '8888p'], ['kakan', '3333s'], ['minkan', '7777s']],
    });
    expect(keys(result)).toEqual(['suukantsu']);
  });

  it('winning on the deal', () => {
    expect(keys(win('123m 456p 789s 99m 24s 3s', '3s', { tsumo: true, tenhou: true }))).toEqual(['tenhou']);
    expect(keys(win('123m 456p 789s 99m 24s 3s', '3s', { tsumo: true, chiihou: true }))).toEqual(['chiihou']);
  });

  it('stack, and drop ordinary yaku and dora', () => {
    const result = win('555z 2z 2z', '2z', {
      melds: [['pon', '111z'], ['pon', '666z'], ['pon', '777z']], dora: ['4z'], tsumo: true, haitei: true,
    });
    expect(keys(result)).toEqual(['daisangen', 'tsuuiisou']);
    expect(result.yakuman).toBe(2);
    expect(result.dora).toBe(0);
    expect(result.base).toBe(16000);
  });

  it('beat a counted yakuman worth the same', () => {
    // Four concealed triplets that also read as a full flush with dora.
    const result = win('111s 222s 333s 66s 888s', '8s', {
      tsumo: true, riichi: true, ippatsu: true, ura: ['1s', '2s'],
    });
    expect(keys(result)).toEqual(['suuankou']);
  });
});

describe('the yaku tables', () => {
  it('name every yaku in romaji and English', () => {
    for (const entry of [...Object.values(YAKU), ...Object.values(YAKUMAN)]) {
      expect(entry.name).toBeTruthy();
      expect(entry.english).toBeTruthy();
    }
  });

  it('mark the closed-only yaku', () => {
    const closedOnly = Object.keys(YAKU).filter((key) => YAKU[key].han[1] === 0).sort();
    expect(closedOnly).toEqual([
      'chiitoitsu', 'doubleRiichi', 'iipeikou', 'ippatsu', 'menzenTsumo', 'pinfu', 'riichi', 'ryanpeikou',
    ]);
  });
});

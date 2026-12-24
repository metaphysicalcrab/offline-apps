import { describe, it, expect } from 'vitest';
import {
  basePoints, limitName, winPayments, notenPayments, nagashiPayments,
} from './mahjongScore.js';

const DEALER = 0;
const ron = (han, fu, winner, extra = {}) => winPayments({
  base: basePoints(han, fu), winner, dealer: DEALER, tsumo: false, loser: 2, ...extra,
});
const tsumo = (han, fu, winner, extra = {}) => winPayments({
  base: basePoints(han, fu), winner, dealer: DEALER, tsumo: true, ...extra,
});

describe('base points', () => {
  it('is fu × 2^(han+2) below the limits', () => {
    expect(basePoints(1, 30)).toBe(240);
    expect(basePoints(3, 40)).toBe(1280);
    expect(basePoints(4, 30)).toBe(1920);
  });

  it('caps at mangan and steps up through the limit hands', () => {
    expect(basePoints(4, 40)).toBe(2000);
    expect(basePoints(3, 70)).toBe(2000);
    expect(basePoints(5, 30)).toBe(2000);
    expect(basePoints(6, 30)).toBe(3000);
    expect(basePoints(7, 30)).toBe(3000);
    expect(basePoints(8, 30)).toBe(4000);
    expect(basePoints(10, 30)).toBe(4000);
    expect(basePoints(11, 30)).toBe(6000);
    expect(basePoints(12, 30)).toBe(6000);
    expect(basePoints(13, 30)).toBe(8000);
    expect(basePoints(20, 30)).toBe(8000);
  });

  it('multiplies for yakuman', () => {
    expect(basePoints(0, 0, 1)).toBe(8000);
    expect(basePoints(0, 0, 2)).toBe(16000);
  });

  it('names the limit hands', () => {
    expect(limitName(3, 30)).toBeNull();
    expect(limitName(4, 30)).toBeNull();
    expect(limitName(4, 40)).toBe('Mangan');
    expect(limitName(5, 30)).toBe('Mangan');
    expect(limitName(6, 30)).toBe('Haneman');
    expect(limitName(8, 30)).toBe('Baiman');
    expect(limitName(11, 30)).toBe('Sanbaiman');
    expect(limitName(13, 30)).toBe('Counted yakuman');
    expect(limitName(0, 0, 1)).toBe('Yakuman');
    expect(limitName(0, 0, 2)).toBe('Double yakuman');
  });
});

describe('ron payments', () => {
  it('charges the discarder base × 4, rounded up to 100', () => {
    expect(ron(1, 30, 1)).toEqual([0, 1000, -1000, 0]);
    expect(ron(2, 25, 1)).toEqual([0, 1600, -1600, 0]);
    expect(ron(3, 40, 1)).toEqual([0, 5200, -5200, 0]);
    expect(ron(4, 30, 1)).toEqual([0, 7700, -7700, 0]);
    expect(ron(2, 110, 1)).toEqual([0, 7100, -7100, 0]);
    expect(ron(5, 30, 1)).toEqual([0, 8000, -8000, 0]);
  });

  it('charges base × 6 when the dealer wins', () => {
    expect(ron(1, 30, DEALER)).toEqual([1500, 0, -1500, 0]);
    expect(ron(4, 30, DEALER)).toEqual([11600, 0, -11600, 0]);
    expect(ron(5, 30, DEALER)).toEqual([12000, 0, -12000, 0]);
  });

  it('adds 300 per counter', () => {
    expect(ron(1, 30, 1, { honba: 2 })).toEqual([0, 1600, -1600, 0]);
  });
});

describe('self-draw payments', () => {
  it('has the dealer pay double when another player wins', () => {
    expect(tsumo(2, 30, 1)).toEqual([-1000, 2000, -500, -500]);
    expect(tsumo(1, 30, 3)).toEqual([-500, -300, -300, 1100]);
    expect(tsumo(5, 30, 2)).toEqual([-4000, -2000, 8000, -2000]);
  });

  it('has everyone pay double when the dealer wins', () => {
    expect(tsumo(3, 30, DEALER)).toEqual([6000, -2000, -2000, -2000]);
    expect(tsumo(5, 30, DEALER)).toEqual([12000, -4000, -4000, -4000]);
  });

  it('adds 100 per counter from each player', () => {
    expect(tsumo(2, 30, 1, { honba: 3 })).toEqual([-1300, 2900, -800, -800]);
  });
});

describe('responsibility payment (pao)', () => {
  const yakuman = basePoints(0, 0, 1);

  it('has the liable player pay the whole of a self-draw, counters included', () => {
    const deltas = winPayments({
      base: yakuman, winner: 1, dealer: DEALER, tsumo: true, honba: 1, pao: { liable: 3, base: yakuman },
    });
    expect(deltas).toEqual([0, 32300, 0, -32300]);
  });

  it('splits a ron between the liable player and the discarder', () => {
    const deltas = winPayments({
      base: yakuman, winner: 1, dealer: DEALER, tsumo: false, loser: 2, honba: 1, pao: { liable: 3, base: yakuman },
    });
    expect(deltas).toEqual([0, 32300, -16300, -16000]);
  });

  it('is an ordinary ron when the liable player is the discarder', () => {
    const deltas = winPayments({
      base: yakuman, winner: 1, dealer: DEALER, tsumo: false, loser: 3, pao: { liable: 3, base: yakuman },
    });
    expect(deltas).toEqual([0, 32000, 0, -32000]);
  });

  it('covers only the liable yakuman of a multiple yakuman', () => {
    const deltas = winPayments({
      base: yakuman * 2, winner: 1, dealer: DEALER, tsumo: true, pao: { liable: 3, base: yakuman },
    });
    // 32000 from the liable player, plus the second yakuman split three ways.
    expect(deltas).toEqual([-16000, 64000, -8000, -40000]);
  });
});

describe('draw payments', () => {
  it('moves 3000 from players who are not tenpai to those who are', () => {
    expect(notenPayments([true, false, false, false])).toEqual([3000, -1000, -1000, -1000]);
    expect(notenPayments([true, true, false, false])).toEqual([1500, 1500, -1500, -1500]);
    expect(notenPayments([false, true, true, true])).toEqual([-3000, 1000, 1000, 1000]);
  });

  it('moves nothing when all or none are tenpai', () => {
    expect(notenPayments([true, true, true, true])).toEqual([0, 0, 0, 0]);
    expect(notenPayments([false, false, false, false])).toEqual([0, 0, 0, 0]);
  });

  it('pays nagashi mangan like a mangan self-draw', () => {
    expect(nagashiPayments(DEALER, DEALER)).toEqual([12000, -4000, -4000, -4000]);
    expect(nagashiPayments(2, DEALER)).toEqual([-4000, -2000, 8000, -2000]);
  });
});

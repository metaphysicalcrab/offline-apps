import { describe, it, expect, afterEach, vi } from 'vitest';
import {
  getRandomNPCName,
  getNPCBet,
  getNPCAction,
  getNPCInsuranceDecision,
  getNPCActionDelay,
} from './npcPlayer.js';
import { CHIP_DENOMINATIONS, BLACKJACK_ACTIONS } from '../constants.js';

const { HIT, STAND, DOUBLE, SPLIT, SURRENDER } = BLACKJACK_ACTIONS;

const c = (rank, suit = '♠') => ({ rank, suit });
const cards = (...ranks) => ranks.map((r) => c(r));

afterEach(() => {
  vi.restoreAllMocks();
});

describe('getNPCBet', () => {
  it('bets ~3% of chips snapped to the nearest denomination (no variance roll)', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    // target = max(5, floor(1000 * 0.03)) = 30 -> nearest denom 25
    expect(getNPCBet(1000)).toBe(25);
  });

  it('breaks nearest-denomination ties upward', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    // target = 300; |100-300| === |500-300|, the <= comparison keeps the later 500
    expect(getNPCBet(10000)).toBe(500);
  });

  it('drops one tier when the variance roll is low', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.1);
    expect(getNPCBet(1000)).toBe(5);
  });

  it('bumps one tier when the variance roll is high and chips cover it', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.9);
    expect(getNPCBet(1000)).toBe(100);
  });

  it('will not bump a tier the chips cannot cover', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.9);
    // target 5 -> best 5; next tier 25 > 20 chips, so stays at 5
    expect(getNPCBet(20)).toBe(5);
  });

  it('clamps to the whole stack below the smallest denomination (chips = 3 bets 3, not 5)', () => {
    // Documented actual behavior: with chips below the minimum chip (5), the
    // snap loop never finds an affordable denomination, `best` stays at 5, and
    // the final Math.min(best, chips) returns the raw chip count — a bet that
    // is NOT a member of CHIP_DENOMINATIONS but never exceeds the stack.
    const spy = vi.spyOn(Math, 'random');
    for (const roll of [0.1, 0.5, 0.9]) {
      spy.mockReturnValue(roll);
      expect(getNPCBet(3)).toBe(3);
    }
  });

  it('never exceeds chips, and returns a denomination whenever chips >= 5', () => {
    const spy = vi.spyOn(Math, 'random');
    for (const chips of [3, 5, 7, 24, 25, 60, 150, 1000, 10000]) {
      for (const roll of [0.05, 0.5, 0.95]) {
        spy.mockReturnValue(roll);
        const bet = getNPCBet(chips);
        expect(bet).toBeLessThanOrEqual(chips);
        expect(bet).toBeGreaterThan(0);
        if (chips >= CHIP_DENOMINATIONS[0]) {
          expect(CHIP_DENOMINATIONS).toContain(bet);
        }
      }
    }
  });
});

describe('getRandomNPCName', () => {
  it('returns a base name that is not already taken', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    // Alex and Jordan are taken; the first remaining name is Sam.
    expect(getRandomNPCName(['Alex', 'Jordan'])).toBe('Sam');
  });

  it('never collides with existing names across the random range', () => {
    const spy = vi.spyOn(Math, 'random');
    const existing = ['Alex', 'Casey', 'Quinn'];
    for (const roll of [0, 0.25, 0.5, 0.75, 0.999]) {
      spy.mockReturnValue(roll);
      expect(existing).not.toContain(getRandomNPCName(existing));
    }
  });

  it('appends " 2" to a base name when all eight names are taken', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const all = ['Alex', 'Jordan', 'Sam', 'Casey', 'Morgan', 'Riley', 'Quinn', 'Taylor'];
    expect(getRandomNPCName(all)).toBe('Alex 2');
  });

  it('skips numbered names that are also taken', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const all = ['Alex', 'Jordan', 'Sam', 'Casey', 'Morgan', 'Riley', 'Quinn', 'Taylor'];
    expect(getRandomNPCName([...all, 'Alex 2', 'Alex 3'])).toBe('Alex 4');
  });
});

describe('getNPCAction', () => {
  it('plays the optimal action when the mistake roll misses', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    // Hard 18 vs 6 -> stand.
    const action = getNPCAction({ cards: cards('10', '8') }, c('6'), [HIT, STAND]);
    expect(action).toBe(STAND);
  });

  it('plays a non-optimal available action when the mistake roll hits', () => {
    vi.spyOn(Math, 'random')
      .mockReturnValueOnce(0.05) // mistake roll: < 0.1
      .mockReturnValueOnce(0); // pick alternatives[0]
    const action = getNPCAction({ cards: cards('10', '8') }, c('6'), [HIT, STAND]);
    expect(action).toBe(HIT);
  });

  it('picks the mistake from the full alternatives list', () => {
    vi.spyOn(Math, 'random')
      .mockReturnValueOnce(0.05)
      .mockReturnValueOnce(0.99); // pick the last alternative
    const available = [HIT, STAND, DOUBLE, SPLIT, SURRENDER];
    // Pair of 8s vs 10 -> optimal is split; alternatives are the other four.
    const action = getNPCAction({ cards: [c('8', '♠'), c('8', '♥')] }, c('10'), available);
    expect(action).toBe(SURRENDER);
    expect(action).not.toBe(SPLIT);
    expect(available).toContain(action);
  });

  it('returns the optimal action on a mistake roll with no alternatives', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.05);
    const action = getNPCAction({ cards: cards('10', '8') }, c('6'), [STAND]);
    expect(action).toBe(STAND);
  });

  it('always returns a member of availableActions', () => {
    const spy = vi.spyOn(Math, 'random');
    const available = [HIT, STAND];
    for (const roll of [0, 0.05, 0.09, 0.1, 0.5, 0.99]) {
      spy.mockReturnValue(roll);
      const action = getNPCAction({ cards: cards('10', '6') }, c('10'), available);
      expect(available).toContain(action);
    }
  });
});

describe('getNPCInsuranceDecision', () => {
  it('never takes insurance', () => {
    expect(getNPCInsuranceDecision()).toBe(false);
  });
});

describe('getNPCActionDelay', () => {
  it('returns 800ms plus up to 700ms of jitter', () => {
    const spy = vi.spyOn(Math, 'random');
    spy.mockReturnValue(0.5);
    expect(getNPCActionDelay()).toBe(1150);
    spy.mockReturnValue(0);
    expect(getNPCActionDelay()).toBe(800);
    spy.mockReturnValue(0.999);
    expect(getNPCActionDelay()).toBeLessThan(1500);
  });
});

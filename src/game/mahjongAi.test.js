import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  createMahjongGame, startHand, MAHJONG_PHASES as P, SEAT_COUNT, GAME_LENGTHS,
} from './mahjongState.js';
import { TILE_COUNT } from './mahjongTiles.js';
import { RIICHI_STICK } from './mahjongScore.js';
import { getLegalActions, applyAction, seatsToAct } from './mahjong.js';
import { nextHand } from './mahjongSettlement.js';
import { chooseMahjongAction } from './mahjongAi.js';
import {
  deal, discard, riichi, tsumogiri, kindOf,
} from './__fixtures__/mahjongTestKit.js';

const J1 = '147m 147p 147s 1234z';
const J2 = '258m 258p 258s 1234z';
const J3 = '369m 369p 369s 1234z';
const READY = '234567m 23456p 88s';

const tileKind = (state, seat, action) => state.hands[seat].find((t) => t.id === action.tile).kind;

describe('chooseMahjongAction', () => {
  it('has nothing to do when it is not asked', () => {
    const s = deal({ hands: [J1, J2, J3, READY], draws: '9m' });
    expect(chooseMahjongAction(s, 1)).toBeNull();
  });

  it('takes a win by self-draw', () => {
    const s = deal({ hands: ['123m 456p 789s 99m 23s', J1, J2, J3], draws: '4s' });
    expect(chooseMahjongAction(s, 0)).toEqual({ type: 'tsumo' });
  });

  it('takes a win off a discard', () => {
    const s = discard(deal({ hands: [J1, J2, J3, '234m 678m 234p 678p 5m'], draws: '5m', dora: '9s' }), 0, '5m');
    expect(chooseMahjongAction(s, 3)).toEqual({ type: 'ron' });
  });

  it('declares riichi when a closed hand is ready', () => {
    const s = deal({ hands: [READY, J1, J2, J3], draws: '1s' });
    const action = chooseMahjongAction(s, 0);
    expect(action.type).toBe('riichi');
    expect(tileKind(s, 0, action)).toBe(kindOf('1s'));
  });

  it('throws the tile the hand needs least', () => {
    // One away from ready whether the north wind or the 9p goes; the wind is worth less.
    const s = deal({ hands: ['123m 456m 78m 12p 55s 9p', J1, J2, J3], draws: '4z' });
    for (let i = 0; i < 20; i++) {
      const action = chooseMahjongAction(s, 0);
      expect(action.type).toBe('discard');
      expect(tileKind(s, 0, action)).toBe(kindOf('4z'));
    }
  });

  it('keeps a red five when a plain one does the same job', () => {
    // Ready after throwing any of the three fives.
    const s = deal({ hands: ['05m 123p 456p 789p 12s', J1, J2, J3], draws: '5m' });
    const action = chooseMahjongAction(s, 0);
    expect(action.type).toBe('riichi');
    expect(tileKind(s, 0, action)).toBe(kindOf('5m'));
    expect(s.hands[0].find((t) => t.id === action.tile).red).toBe(false);
  });

  it('does not open its hand with no yaku in sight', () => {
    const s = discard(deal({ hands: [J1, J3, '99m 258m 258p 258s 12z', '47m 258p 369s 12345z'], draws: '9m' }), 0, '9m');
    expect(getLegalActions(s, 2).some((a) => a.type === 'pon')).toBe(true);
    expect(chooseMahjongAction(s, 2)).toEqual({ type: 'pass' });
  });

  it('calls a pair of dragons', () => {
    const s = discard(deal({ hands: [J1, J3, '55z 1233m 456p 78s 9m 1z', '47m 258p 369s 12346z'], draws: '5z' }), 0, '5z');
    expect(chooseMahjongAction(s, 2).type).toBe('pon');
  });

  it('declares a concealed kan that costs the hand nothing', () => {
    const s = deal({ hands: ['111m 234p 567p 99s 78s', J2, J3, '47m 147p 147s 12345z'], draws: '1m' });
    expect(chooseMahjongAction(s, 0)).toEqual({ type: 'ankan', kind: kindOf('1m') });
  });

  it('redeals nine terminals, unless thirteen orphans is close', () => {
    const far = deal({ hands: ['19m 19p 19s 1234z 258m', J1, J2, J3], draws: '5m' });
    expect(chooseMahjongAction(far, 0)).toEqual({ type: 'kyuushu' });
    const close = deal({ hands: ['19m 19p 19s 1234z 258m', J1, J2, J3], draws: '5z' });
    expect(chooseMahjongAction(close, 0).type).toBe('discard');
  });

  it('gives up a hopeless hand against a riichi, throwing a safe tile', () => {
    const s = riichi(deal({ hands: [READY, J1, J2, J3], draws: '1s 9p' }), 0, '1s');
    expect(s.turn).toBe(1);
    const action = chooseMahjongAction(s, 1);
    // The declarer's own discard can never win for them.
    expect(tileKind(s, 1, action)).toBe(kindOf('1s'));
  });

  it('treats tiles thrown after the riichi as safe too', () => {
    let s = riichi(deal({ hands: [READY, J1, '258m 258p 369s 1234z', J3], draws: '1z 9m 9p' }), 0, '1z');
    s = tsumogiri(s); // seat 1 throws the 9m and the riichi hand lets it go
    const action = chooseMahjongAction(s, 2);
    expect([kindOf('1z'), kindOf('9m')]).toContain(tileKind(s, 2, action));
  });
});

// Mulberry32: a small seeded generator, so a failing game can be replayed.
function seededRandom(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function checkTable(s, totalPoints) {
  const ids = new Set();
  const add = (tile) => ids.add(tile.id);
  [s.wall, s.rinshan, s.doraIndicators, s.uraIndicators, s.deadExtra, ...s.hands].forEach((pile) => pile.forEach(add));
  s.melds.forEach((melds) => melds.forEach((m) => m.tiles.forEach(add)));
  const unclaimed = s.discards.flat().filter((d) => d.calledBy === null);
  unclaimed.forEach((d) => add(d.tile));
  const placed = s.wall.length + s.rinshan.length + s.doraIndicators.length + s.uraIndicators.length
    + s.deadExtra.length + s.hands.flat().length + s.melds.flat().reduce((n, m) => n + m.tiles.length, 0)
    + unclaimed.length;
  // Every tile is somewhere, and nowhere twice.
  expect(placed).toBe(TILE_COUNT);
  expect(ids.size).toBe(TILE_COUNT);
  expect(s.players.reduce((sum, p) => sum + p.points, 0) + s.riichiSticks * RIICHI_STICK).toBe(totalPoints);
  if (s.phase === P.HAND_OVER) return;
  for (let seat = 0; seat < SEAT_COUNT; seat++) {
    const kanTiles = s.melds[seat].filter((m) => m.tiles.length === 4).length;
    const size = s.hands[seat].length + s.melds[seat].flatMap((m) => m.tiles).length - kanTiles;
    expect(size).toBe(s.phase === P.TURN && s.turn === seat ? 14 : 13);
  }
}

describe('four computer players', () => {
  afterEach(() => vi.restoreAllMocks());

  const GAMES = 6;
  const MAX_STEPS = 20000;

  it('play whole games to the end without breaking the table', () => {
    vi.spyOn(Math, 'random').mockImplementation(seededRandom(20261224));
    let hands = 0;
    for (let game = 0; game < GAMES; game++) {
      let s = startHand(createMahjongGame({
        players: [0, 1, 2, 3].map((i) => ({ id: `p${i}`, name: `P${i}`, isNPC: true })),
        length: game % 2 ? GAME_LENGTHS.EAST : GAME_LENGTHS.SOUTH,
      }));
      const totalPoints = s.rules.startingPoints * SEAT_COUNT;
      let steps = 0;
      while (s.phase !== P.GAME_OVER) {
        expect(++steps).toBeLessThan(MAX_STEPS);
        checkTable(s, totalPoints);
        if (s.phase === P.HAND_OVER) {
          const { result } = s;
          const won = result.type === 'win' ? result.sticks.amount : 0;
          // Points only move between players, apart from sticks coming off the table.
          expect(result.deltas.reduce((sum, d) => sum + d, 0)).toBe(won);
          hands++;
          s = nextHand(s);
          continue;
        }
        const [seat] = seatsToAct(s);
        const action = chooseMahjongAction(s, seat);
        expect(getLegalActions(s, seat)).toContainEqual(action);
        s = applyAction(s, seat, action);
      }
      expect(s.players.reduce((sum, p) => sum + p.points, 0)).toBe(totalPoints);
      expect(s.final.standings.map((r) => r.place)).toEqual([1, 2, 3, 4]);
    }
    expect(hands).toBeGreaterThanOrEqual(GAMES * 4);
  }, 60000);
});

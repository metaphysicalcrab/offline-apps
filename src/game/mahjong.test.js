import { describe, it, expect } from 'vitest';
import {
  MAHJONG_PHASES as P, DRAW_TYPES, startHand, seatWindOf, roundWindOf, isFuriten, isTenpai,
  liveWaits, describeWaits,
} from './mahjongState.js';
import { EAST, SOUTH, WEST, NORTH } from './mahjongTiles.js';
import { getLegalActions, applyAction, seatsToAct, forcedDiscard } from './mahjong.js';
import { nextHand } from './mahjongSettlement.js';
import {
  deal, newGame, rigWall, act, discard, riichi, passAll, tsumogiri, actionTypes,
  kindOf, parseKinds,
} from './__fixtures__/mahjongTestKit.js';

// Hands that can never chi (no two tiles within two of each other), pon or win.
const J1 = '147m 147p 147s 1234z';
const J2 = '258m 258p 258s 1234z';
const J3 = '369m 369p 369s 1234z';
// Tenpai on 1p, 4p and 7p; all simples and all runs.
const READY = '234567m 23456p 88s';
// All simples, waiting on the single 5m to make its pair.
const TANKI_5M = '234m 678m 234p 678p 5m';

const types = (state, seat) => actionTypes(getLegalActions(state, seat));
const yakuKeys = (win) => win.yaku.map((y) => y.key).sort();
const points = (state) => state.players.map((p) => p.points);
const kinds = (spec) => parseKinds(spec).map((t) => t.kind);

describe('dealing', () => {
  it('gives the dealer fourteen tiles and everyone else thirteen', () => {
    const s = deal();
    expect(s.hands.map((h) => h.length)).toEqual([14, 13, 13, 13]);
    expect(s.wall).toHaveLength(69);
    expect(s.rinshan).toHaveLength(4);
    expect(s.doraRevealed).toBe(1);
    expect(s.phase).toBe(P.TURN);
    expect(s.turn).toBe(0);
  });

  it('seats the winds from the dealer', () => {
    const s = startHand(newGame({ dealer: 2 }));
    expect(s.hands.map((h) => h.length)).toEqual([13, 13, 14, 13]);
    expect(s.turn).toBe(2);
    expect([0, 1, 2, 3].map((seat) => seatWindOf(s, seat))).toEqual([WEST, NORTH, EAST, SOUTH]);
    expect(roundWindOf(s)).toBe(EAST);
  });

  it('deals a rigged wall as written', () => {
    const s = deal({ hands: [J1, J2, J3, READY], draws: '9m 9p', dora: '5z', rinshan: '7z' });
    expect(s.hands[3].map((t) => t.kind).sort((a, b) => a - b)).toEqual(kinds(READY));
    expect(s.hands[0].find((t) => t.id === s.drawn).kind).toBe(kindOf('9m'));
    expect(s.doraIndicators[0].kind).toBe(kindOf('5z'));
    expect(s.rinshan[s.rinshan.length - 1].kind).toBe(kindOf('7z'));
    expect(tsumogiri(s).hands[1].some((t) => t.kind === kindOf('9p'))).toBe(true);
  });

  it('refuses to deal mid-hand or with a short wall', () => {
    expect(() => startHand(deal())).toThrow(/Cannot deal/);
    expect(() => startHand(newGame(), { tiles: rigWall().slice(1) })).toThrow(/136/);
  });
});

describe('turns', () => {
  it('passes to the next seat after an unclaimed discard', () => {
    const s = tsumogiri(deal({ hands: [J1, J2, J3, READY], draws: '9m 9p' }));
    expect(s.turn).toBe(1);
    expect(s.hands[1]).toHaveLength(14);
    expect(s.discards[0]).toHaveLength(1);
    expect(s.discards[0][0].tsumogiri).toBe(true);
    expect(s.wall).toHaveLength(68);
  });

  it('rejects anything that is not a legal move', () => {
    const s = deal({ hands: [J1, J2, J3, READY], draws: '9m' });
    expect(() => act(s, 1, 'discard', { tile: s.hands[1][0].id })).toThrow(/Illegal/);
    expect(() => act(s, 0, 'discard', { tile: 9999 })).toThrow(/Illegal/);
    expect(() => act(s, 0, 'tsumo')).toThrow(/Illegal/);
    expect(() => act(s, 0, 'pass')).toThrow(/Illegal/);
  });

  it('does not change the state it was given', () => {
    const s = deal({ hands: [J1, J2, J3, READY], draws: '9m' });
    const before = JSON.stringify(s);
    tsumogiri(s);
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe('claiming a discard', () => {
  // Seat 0 throws the 5m: seat 1 can chi it, seat 2 can pon it, seat 3 wins on it.
  const setup = () => discard(deal({
    hands: [J1, '46m 28p 28s 1234567z', '05m 39p 39s 1234567z', TANKI_5M],
    draws: '5m',
    dora: '9s',
  }), 0, '5m');

  it('offers each player what they can do with the tile', () => {
    const s = setup();
    expect(s.phase).toBe(P.CALLS);
    expect(types(s, 0)).toEqual([]);
    expect(types(s, 1)).toEqual(['chi', 'pass']);
    expect(types(s, 2)).toEqual(['pass', 'pon']);
    expect(types(s, 3)).toEqual(['pass', 'ron']);
    expect(seatsToAct(s)).toEqual([1, 2, 3]);
  });

  it('ends the hand at once on a ron nobody else can join', () => {
    const s = act(setup(), 3, 'ron');
    expect(s.phase).toBe(P.HAND_OVER);
    expect(s.result.wins.map((w) => [w.seat, w.from])).toEqual([[3, 0]]);
  });

  it('waits for a player who could still win before giving the tile away', () => {
    let s = setup();
    s = act(s, 1, 'chi', { tiles: getLegalActions(s, 1)[0].tiles });
    s = act(s, 2, 'pon', { tiles: getLegalActions(s, 2)[0].tiles });
    expect(s.phase).toBe(P.CALLS);
    s = act(s, 3, 'pass');
    expect(s.phase).toBe(P.TURN);
    expect(s.turn).toBe(2);
    expect(s.melds[2][0].type).toBe('pon');
    expect(s.melds[2][0].from).toBe(0);
    expect(s.discards[0][0].calledBy).toBe(2);
    expect(s.hands[2]).toHaveLength(11);
  });

  it('does not wait for a chi once a pon is declared', () => {
    let s = act(setup(), 3, 'pass');
    s = act(s, 2, 'pon', { tiles: getLegalActions(s, 2)[0].tiles });
    expect(s.phase).toBe(P.TURN);
    expect(s.turn).toBe(2);
  });

  it('gives a chi to the next player when nobody outranks it', () => {
    let s = passAll(act(act(setup(), 3, 'pass'), 2, 'pass'));
    expect(s.turn).toBe(1); // everyone passed: seat 1 simply draws
    s = act(act(setup(), 3, 'pass'), 2, 'pass');
    s = act(s, 1, 'chi', { tiles: getLegalActions(s, 1)[0].tiles });
    expect(s.turn).toBe(1);
    expect(s.melds[1][0].type).toBe('chi');
    expect(s.melds[1][0].tiles.map((t) => t.kind)).toEqual(kinds('456m'));
    expect(s.drawn).toBeNull();
  });

  it('allows only a discard straight after a call', () => {
    let s = act(act(setup(), 3, 'pass'), 2, 'pass');
    s = act(s, 1, 'chi', { tiles: getLegalActions(s, 1)[0].tiles });
    expect(types(s, 1)).toEqual(['discard']);
  });

  it('only lets the next player chi', () => {
    // Seat 2 holds 4-6 of characters but sits two seats after the discarder.
    const s = discard(deal({ hands: [J1, J2, '46m 28p 28s 1234567z', J3], draws: '5m' }), 0, '5m');
    expect(s.phase).toBe(P.TURN);
    expect(s.turn).toBe(1);
  });

  it('offers a pon with or without the red five, and a kan with all three', () => {
    const s = discard(deal({ hands: [J1, J3, '055m 39p 39s 123456z', '28m 28p 28s 1234567z'], draws: '5m' }), 0, '5m');
    const options = getLegalActions(s, 2);
    expect(actionTypes(options)).toEqual(['kan', 'pass', 'pon']);
    const pons = options.filter((a) => a.type === 'pon');
    expect(pons).toHaveLength(2);
    const redCounts = pons.map((a) => s.hands[2].filter((t) => a.tiles.includes(t.id) && t.red).length);
    expect(redCounts.sort()).toEqual([0, 1]);
  });
});

describe('swap calling (kuikae)', () => {
  it('forbids discarding the called tile or the other end of the run', () => {
    let s = discard(deal({ hands: [J1, '4567m 28p 28s 12345z', J2, J3], draws: '4m' }), 0, '4m');
    s = act(s, 1, 'chi', { tiles: getLegalActions(s, 1).find((a) => a.type === 'chi').tiles });
    expect(s.turnFlags.kuikae.sort()).toEqual(kinds('47m'));
    const discardable = getLegalActions(s, 1).map((a) => s.hands[1].find((t) => t.id === a.tile).kind);
    expect(discardable).not.toContain(kindOf('4m'));
    expect(discardable).not.toContain(kindOf('7m'));
    expect(discardable).toContain(kindOf('2p'));
  });

  it('does not offer a chi that would leave nothing to discard', () => {
    const s = structuredClone(deal({ hands: [J1, '4567m 28p 28s 12345z', J2, J3], draws: '4m' }));
    const keep = s.hands[1].filter((t) => kinds('4567m').includes(t.kind));
    const rest = s.hands[1].filter((t) => !keep.includes(t));
    s.hands[1] = keep;
    s.melds[1] = [0, 1, 2].map((i) => ({ type: 'pon', tiles: rest.slice(i * 3, i * 3 + 3), called: null, from: 0 }));
    const after = discard(s, 0, '4m');
    expect(getLegalActions(after, 1).some((a) => a.type === 'chi')).toBe(false);
  });
});

describe('riichi', () => {
  it('is offered only on discards that keep the hand tenpai', () => {
    const s = deal({ hands: [READY, J1, J2, J3], draws: '1s' });
    const options = getLegalActions(s, 0).filter((a) => a.type === 'riichi');
    expect(options.map((a) => s.hands[0].find((t) => t.id === a.tile).kind)).toEqual(kinds('1s'));
    expect(types(deal({ hands: [J1, READY, J2, J3], draws: '9m' }), 0)).toEqual(['discard']);
  });

  it('needs 1000 points and four tiles left in the wall', () => {
    const poor = structuredClone(deal({ hands: [READY, J1, J2, J3], draws: '1s' }));
    poor.players[0].points = 900;
    expect(types(poor, 0)).not.toContain('riichi');
    const late = structuredClone(deal({ hands: [READY, J1, J2, J3], draws: '1s' }));
    late.wall = late.wall.slice(0, 3);
    expect(types(late, 0)).not.toContain('riichi');
  });

  it('is not offered on an open hand', () => {
    const s = structuredClone(deal({ hands: [READY, J1, J2, J3], draws: '1s' }));
    const pair = s.hands[0].filter((t) => t.kind === kindOf('8s'));
    s.hands[0] = s.hands[0].filter((t) => !pair.includes(t));
    const third = s.wall.splice(s.wall.findIndex((t) => t.kind === kindOf('8s')), 1)[0];
    s.melds[0] = [{ type: 'pon', tiles: [...pair, third], called: third.id, from: 1 }];
    expect(types(s, 0)).not.toContain('riichi');
  });

  it('costs 1000 once the discard goes unclaimed, and locks the hand', () => {
    let s = riichi(deal({ hands: [READY, J1, J2, J3], draws: '1s 9m 9p 9s 9m' }), 0, '1s');
    expect(s.riichi[0]).toMatchObject({ accepted: true, ippatsu: true });
    expect(points(s)).toEqual([24000, 25000, 25000, 25000]);
    expect(s.riichiSticks).toBe(1);
    expect(s.discards[0][0].riichi).toBe(true);
    s = tsumogiri(tsumogiri(tsumogiri(s)));
    expect(s.turn).toBe(0);
    expect(getLegalActions(s, 0)).toEqual([{ type: 'discard', tile: s.drawn }]);
  });

  it('is a double riichi on the first discard, plain later', () => {
    const first = riichi(deal({ hands: [READY, J1, J2, J3], draws: '1s' }), 0, '1s');
    expect(first.riichi[0].double).toBe(true);
    let later = deal({ hands: [READY, J1, J2, J3], draws: '1s 9m 9p 9s 9m' });
    later = tsumogiri(tsumogiri(tsumogiri(tsumogiri(later))));
    later = riichi(later, 0, '9m');
    expect(later.riichi[0].double).toBe(false);
  });

  it('wins with ippatsu on the next draw', () => {
    let s = riichi(deal({
      hands: [READY, J1, J2, J3], draws: '1s 9m 9p 9s 4p', dora: '1z', ura: '2z',
    }), 0, '1s');
    s = tsumogiri(tsumogiri(tsumogiri(s)));
    expect(types(s, 0)).toEqual(['discard', 'tsumo']);
    s = act(s, 0, 'tsumo');
    const [win] = s.result.wins;
    expect(yakuKeys(win)).toEqual(['doubleRiichi', 'ippatsu', 'menzenTsumo', 'pinfu', 'tanyao']);
    expect(win.limit).toBe('Haneman');
    // 6000 from each player, and the riichi stick comes back.
    expect(points(s)).toEqual([43000, 19000, 19000, 19000]);
    expect(s.riichiSticks).toBe(0);
    expect(s.result.showUra).toBe(true);
  });

  it('loses ippatsu when anyone calls a tile', () => {
    let s = riichi(deal({
      hands: [READY, J1, '77z 258m 258p 258s 13z', J3], draws: '1s 7z 9s 4p', dora: '1z', ura: '2z',
    }), 0, '1s');
    s = act(s, 1, 'discard', { tile: s.drawn });
    s = act(s, 2, 'pon', { tiles: getLegalActions(s, 2)[0].tiles });
    expect(s.riichi[0].ippatsu).toBe(false);
    s = passAll(discard(s, 2, '1z'));
    s = tsumogiri(s);
    s = act(s, 0, 'tsumo');
    expect(yakuKeys(s.result.wins[0])).toEqual(['doubleRiichi', 'menzenTsumo', 'pinfu', 'tanyao']);
  });

  it('loses ippatsu after the next discard of its own', () => {
    let s = riichi(deal({ hands: [READY, J1, J2, J3], draws: '1s 9m 9p 9s 9m' }), 0, '1s');
    s = tsumogiri(tsumogiri(tsumogiri(tsumogiri(s))));
    expect(s.riichi[0].ippatsu).toBe(false);
  });

  it('is not paid for when the riichi tile is won on', () => {
    let s = riichi(deal({
      hands: [READY, '234m 678m 234p 678p 5s', J2, J3], draws: '5s', dora: '1z',
    }), 0, '5s');
    expect(s.phase).toBe(P.CALLS);
    expect(s.riichiSticks).toBe(0);
    s = act(s, 1, 'ron');
    // All simples, 40 fu: 1300, and no riichi stick changes hands.
    expect(points(s)).toEqual([23700, 26300, 25000, 25000]);
    expect(s.riichiSticks).toBe(0);
  });
});

describe('winning on the deal', () => {
  const COMPLETE = '123m 456p 789s 99m 23s';

  it('gives the dealer tenhou', () => {
    const s = deal({ hands: [COMPLETE, J1, J2, J3], draws: '4s' });
    expect(types(s, 0)).toContain('tsumo');
    const done = act(s, 0, 'tsumo');
    expect(yakuKeys(done.result.wins[0])).toEqual(['tenhou']);
    expect(points(done)).toEqual([73000, 9000, 9000, 9000]);
  });

  it('gives another player chiihou on their first draw', () => {
    let s = tsumogiri(deal({ hands: [J1, COMPLETE, J2, J3], draws: '9p 4s' }));
    s = act(s, 1, 'tsumo');
    expect(yakuKeys(s.result.wins[0])).toEqual(['chiihou']);
    expect(points(s)).toEqual([9000, 57000, 17000, 17000]);
  });

  it('is an ordinary win once the first turn has passed', () => {
    let s = deal({ hands: [J1, COMPLETE, J2, J3], draws: '9p 8p 8m 8s 8p 4s', dora: '5z' });
    for (let i = 0; i < 5; i++) s = tsumogiri(s);
    s = act(s, 1, 'tsumo');
    expect(yakuKeys(s.result.wins[0])).toEqual(['menzenTsumo', 'pinfu']);
    // 2 han 20 fu: 700 from the dealer, 400 from the others.
    expect(s.result.deltas).toEqual([-700, 1500, -400, -400]);
  });
});

describe('furiten', () => {
  const WAITING = '23456m 123p 456p 77s'; // 1m, 4m, 7m — pinfu on any of them

  it('blocks a ron when a wait is among your own discards, but not a self-draw', () => {
    let s = tsumogiri(deal({ hands: [J1, WAITING, J2, J3], draws: '9s 1m 9p 9s 9p 7m', dora: '5z' }));
    expect(isFuriten(s, 1)).toBe(false);
    s = tsumogiri(s); // seat 1 throws away the 1m that would have won
    expect(isFuriten(s, 1)).toBe(true);
    s = tsumogiri(tsumogiri(s));
    s = discard(s, 0, '4m');
    expect(types(s, 1)).toEqual(['chi', 'pass']);
    s = passAll(s);
    expect(s.hands[1].find((t) => t.id === s.drawn).kind).toBe(kindOf('7m'));
    expect(types(s, 1)).toContain('tsumo');
  });

  it('blocks a ron for the rest of the go-around after passing on a winning tile', () => {
    let s = deal({
      hands: [J1, '578m 258p 258s 1234z', J3, WAITING], draws: '9s 9p 9p 9s 9m', dora: '5z',
    });
    s = discard(s, 0, '4m');
    expect(types(s, 3)).toEqual(['pass', 'ron']);
    s = act(s, 3, 'pass');
    expect(s.furiten[3].temporary).toBe(true);
    // Seat 1 throws another winning tile: no ron is offered.
    s = discard(s, 1, '7m');
    expect(s.phase).toBe(P.TURN);
    expect(s.turn).toBe(2);
    // After seat 3's own discard the furiten is over.
    s = tsumogiri(tsumogiri(s));
    expect(s.furiten[3].temporary).toBe(false);
    s = discard(s, 0, '1m');
    expect(types(s, 3)).toEqual(['pass', 'ron']);
  });

  it('is permanent once a riichi hand lets a winning tile go', () => {
    let s = deal({
      hands: [J1, '578m 258p 258s 1234z', J3, WAITING], draws: '9s 9p 9p 9s 9m 9m 9p 1m', dora: '5z',
    });
    s = tsumogiri(tsumogiri(tsumogiri(s)));
    s = riichi(s, 3, '9s');
    s = act(discard(s, 0, '4m'), 3, 'pass');
    expect(s.furiten[3].permanent).toBe(true);
    s = discard(s, 1, '7m');
    expect(s.phase).toBe(P.TURN);
    s = tsumogiri(s);
    expect(s.turn).toBe(3);
    expect(types(s, 3)).toContain('tsumo');
  });

  it('applies to a winning tile the hand has no yaku for', () => {
    // Closed, no riichi, middle wait on 8s: complete but worth nothing on a ron.
    const s = discard(deal({ hands: [J2, J1, J3, '123m 789p 234s 99m 79s'], draws: '9p' }), 0, '8s');
    expect(s.phase).toBe(P.TURN);
    expect(s.furiten[3].temporary).toBe(true);
  });
});

describe('settling a win', () => {
  it('pays a ron with counters, and gives the winner the riichi sticks', () => {
    let s = deal({ hands: [J1, J2, J3, TANKI_5M], draws: '5m', dora: '9s' }, {}, { honba: 2, riichiSticks: 1 });
    s = act(discard(s, 0, '5m'), 3, 'ron');
    const [win] = s.result.wins;
    expect(yakuKeys(win)).toEqual(['tanyao']);
    expect([win.han, win.fu]).toEqual([1, 40]);
    expect(win.points).toBe(1900); // 1300 + 2 × 300
    expect(s.result.deltas).toEqual([-1900, 0, 0, 2900]);
    expect(s.result.sticks).toEqual({ seat: 3, amount: 1000 });
    expect(s.riichiSticks).toBe(0);
    expect(s.result.pointsBefore).toEqual([25000, 25000, 25000, 25000]);
    expect(win.hand).toHaveLength(13);
    expect(win.winTile.kind).toBe(kindOf('5m'));
  });

  describe('two players winning on one tile', () => {
    const setup = () => {
      const s = tsumogiri(deal({
        hands: [J1, J2, TANKI_5M, '345s 567s 345p 567p 5m'], draws: '9m 9p', dora: '9s',
      }, {}, { honba: 1, riichiSticks: 2 }));
      return discard(s, 1, '5m');
    };

    it('waits for both, then pays both', () => {
      let s = act(setup(), 3, 'ron');
      expect(s.phase).toBe(P.CALLS);
      s = act(s, 2, 'ron');
      expect(s.result.wins.map((w) => w.seat)).toEqual([2, 3]);
      // 1300 + 300 each from the discarder; the sticks go to the nearer winner.
      expect(s.result.deltas).toEqual([0, -3200, 3600, 1600]);
      expect(s.result.sticks).toEqual({ seat: 2, amount: 2000 });
    });

    it('pays one when the other passes', () => {
      const s = act(act(setup(), 3, 'ron'), 2, 'pass');
      expect(s.result.wins.map((w) => w.seat)).toEqual([3]);
      expect(s.result.deltas).toEqual([0, -1600, 0, 3600]);
    });
  });
});

describe('kans', () => {
  it('concealed kan: flips a dora at once and draws a replacement', () => {
    let s = deal({
      hands: ['111m 234p 567p 99s 78s', J2, J3, '47m 147p 147s 12345z'],
      draws: '1m', rinshan: '6s', dora: '1z 2z',
    });
    expect(types(s, 0)).toEqual(['ankan', 'discard', 'riichi']);
    s = act(s, 0, 'ankan', { kind: kindOf('1m') });
    expect(s.phase).toBe(P.TURN);
    expect(s.turn).toBe(0);
    expect(s.melds[0][0]).toMatchObject({ type: 'ankan', from: null });
    expect(s.doraRevealed).toBe(2);
    expect(s.hands[0]).toHaveLength(11);
    expect(s.turnFlags.rinshan).toBe(true);
    expect([s.wall.length, s.rinshan.length, s.deadExtra.length]).toEqual([68, 3, 1]);
    // The replacement tile completes the hand.
    s = act(s, 0, 'tsumo');
    const [win] = s.result.wins;
    expect(yakuKeys(win)).toEqual(['menzenTsumo', 'rinshan']);
    expect([win.han, win.fu]).toEqual([2, 60]); // 20 + 32 concealed terminal kan + 2
    expect(s.result.deltas).toEqual([6000, -2000, -2000, -2000]);
  });

  describe('added kan', () => {
    // Seat 0 pons the 2s, later draws the fourth; seat 2 waits on it in the middle of 1-3.
    const setup = () => {
      let s = tsumogiri(deal({
        hands: ['22s 147m 147p 1234z 9p', '258m 258p 58s 12346z', '13s 456m 456p 789p 55z', J3],
        draws: '9m 2s 9m 9s 9s 2s',
        dora: '1z',
      }));
      s = act(s, 1, 'discard', { tile: s.drawn });
      s = act(s, 0, 'pon', { tiles: getLegalActions(s, 0)[0].tiles });
      s = passAll(discard(s, 0, '9p'));
      s = tsumogiri(tsumogiri(tsumogiri(s)));
      return s;
    };

    it('can be robbed', () => {
      let s = setup();
      expect(types(s, 0)).toContain('kakan');
      s = act(s, 0, 'kakan', { tile: s.drawn });
      expect(s.phase).toBe(P.CALLS);
      expect(types(s, 2)).toEqual(['pass', 'ron']);
      s = act(s, 2, 'ron');
      const [win] = s.result.wins;
      expect(yakuKeys(win)).toEqual(['chankan']);
      expect(win.from).toBe(0);
      expect(s.result.deltas).toEqual([-1300, 0, 1300, 0]);
    });

    it('flips its dora only after the next discard', () => {
      let s = setup();
      s = act(act(s, 0, 'kakan', { tile: s.drawn }), 2, 'pass');
      expect(s.melds[0][0].type).toBe('kakan');
      expect(s.melds[0][0].tiles).toHaveLength(4);
      expect(s.furiten[2].temporary).toBe(true);
      expect(s.turnFlags.rinshan).toBe(true);
      expect([s.doraRevealed, s.pendingDora]).toEqual([1, 1]);
      s = passAll(act(s, 0, 'discard', { tile: s.drawn }));
      expect([s.doraRevealed, s.pendingDora]).toEqual([2, 0]);
    });
  });

  it('open kan: takes the discard, then draws a replacement', () => {
    let s = discard(deal({ hands: [J1, J3, '258m 258p 58s 12346z', '777z 258m 258p 258s 1z'], draws: '7z' }), 0, '7z');
    expect(types(s, 3)).toEqual(['kan', 'pass', 'pon']);
    s = act(s, 3, 'kan');
    expect(s.turn).toBe(3);
    expect(s.melds[3][0]).toMatchObject({ type: 'minkan', from: 0 });
    expect(s.melds[3][0].tiles).toHaveLength(4);
    expect(s.hands[3]).toHaveLength(11);
    expect([s.kanCount, s.doraRevealed, s.pendingDora]).toEqual([1, 1, 1]);
    s = passAll(act(s, 3, 'discard', { tile: s.drawn }));
    expect(s.doraRevealed).toBe(2);
    expect(s.turn).toBe(0);
  });

  it('lets thirteen orphans rob a concealed kan', () => {
    let s = deal({
      hands: ['111z 234p 567p 99s 78s', '258m 258p 258s 2345z', '19m 19p 19s 234567z 9m', '369m 369p 36s 23456z'],
      draws: '1z',
    });
    s = act(s, 0, 'ankan', { kind: kindOf('1z') });
    expect(s.phase).toBe(P.CALLS);
    expect(types(s, 2)).toEqual(['pass', 'ron']);
    s = act(s, 2, 'ron');
    expect(yakuKeys(s.result.wins[0])).toEqual(['kokushi']);
    expect(s.result.deltas).toEqual([-32000, 0, 32000, 0]);
  });

  it('after riichi, allows only a kan that leaves the waits alone', () => {
    // 111m as a triplet, waiting on 6s/9s: drawing the fourth 1m may be kanned.
    let fine = riichi(deal({
      hands: ['111m 234p 567p 99s 78s', J2, J3, '47m 147p 147s 12345z'], draws: '5z 9m 9p 8p 1m',
    }), 0, '5z');
    fine = tsumogiri(tsumogiri(tsumogiri(fine)));
    expect(types(fine, 0)).toEqual(['ankan', 'discard']);
    // 1112m waits on 2m and 3m; a kan of 1m would break the 3m wait.
    let spoiled = riichi(deal({
      hands: ['1112m 234p 567p 789s', J2, J3, '47m 147p 147s 12345z'], draws: '5z 9m 9p 8p 1m',
    }), 0, '5z');
    spoiled = tsumogiri(tsumogiri(tsumogiri(spoiled)));
    expect(types(spoiled, 0)).toEqual(['discard']);
  });
});

describe('draws', () => {
  const emptyWall = (state) => ({ ...structuredClone(state), wall: [] });

  it('pays tenpai players at an exhaustive draw and passes the deal on', () => {
    let s = emptyWall(deal({ hands: [J1, READY, J2, J3], draws: '9m' }));
    s = discard(s, 0, '4m');
    expect(s.phase).toBe(P.HAND_OVER);
    expect(s.result).toMatchObject({
      type: 'draw', drawType: DRAW_TYPES.EXHAUSTIVE, tenpai: [false, true, false, false], dealerTenpai: false,
    });
    expect(s.result.deltas).toEqual([-1000, 3000, -1000, -1000]);
    const next = nextHand(s);
    expect([next.dealer, next.honba, next.roundNumber]).toEqual([1, 1, 1]);
  });

  it('keeps the deal with a dealer who is tenpai', () => {
    let s = emptyWall(deal({ hands: [READY, J1, J2, J3], draws: '9m' }));
    s = discard(s, 0, '2m');
    expect(s.result.tenpai[0]).toBe(false); // threw the hand apart
    s = discard(emptyWall(deal({ hands: [READY, J1, J2, J3], draws: '5m' })), 0, '5m');
    expect(s.result.tenpai).toEqual([true, false, false, false]);
    const next = nextHand(s);
    expect([next.dealer, next.honba, next.roundNumber]).toEqual([0, 1, 0]);
  });

  it('does not count a wait on tiles the hand holds all four of', () => {
    const s = deal({ hands: [J1, '112233s 6666s 999s', J2, '147m 258p 258m 1234z'], draws: '9m' });
    expect(liveWaits(s, 1)).toEqual([]);
    expect(isTenpai(s, 1)).toBe(false);
  });

  it('pays nagashi mangan for a pond of unclaimed terminals and honors', () => {
    const s = discard(emptyWall(deal({ hands: [J1, READY, J2, J3], draws: '9m' })), 0, '1z');
    expect(s.result.nagashi).toEqual([0]);
    expect(s.result.deltas).toEqual([12000, -4000, -4000, -4000]);
  });

  it('allows only a ron on the last discard, worth houtei', () => {
    let s = emptyWall(deal({
      hands: [J1, '46m 28p 28s 1234567z', '05m 39p 39s 1234567z', TANKI_5M], draws: '5m', dora: '9s',
    }));
    s = discard(s, 0, '5m');
    expect(seatsToAct(s)).toEqual([3]);
    s = act(s, 3, 'ron');
    expect(yakuKeys(s.result.wins[0])).toEqual(['houtei', 'tanyao']);
  });

  it('gives haitei for a self-draw on the last tile', () => {
    let s = structuredClone(deal({ hands: [J1, '123m 456p 789s 99m 23s', J2, J3], draws: '9p', dora: '5z' }));
    s.wall = [s.wall.find((t) => t.kind === kindOf('4s'))];
    s.callsMade = true; // not the untouched first go-around
    s = tsumogiri(s);
    expect(s.wall).toHaveLength(0);
    s = act(s, 1, 'tsumo');
    expect(yakuKeys(s.result.wins[0])).toEqual(['haitei', 'menzenTsumo', 'pinfu']);
  });

  it('nine terminals: the first draw may be thrown in', () => {
    let s = deal({ hands: ['19m 19p 19s 1234z 258m', J1, J2, J3], draws: '5z' });
    expect(types(s, 0)).toContain('kyuushu');
    const redeal = nextHand(act(s, 0, 'kyuushu'));
    expect(act(s, 0, 'kyuushu').result).toMatchObject({ type: 'draw', drawType: DRAW_TYPES.KYUUSHU, seat: 0 });
    expect([redeal.dealer, redeal.honba]).toEqual([0, 1]);
    // Not after the first discard.
    s = tsumogiri(tsumogiri(tsumogiri(tsumogiri(s))));
    expect(s.turn).toBe(0);
    expect(types(s, 0)).not.toContain('kyuushu');
  });

  it('four of the same wind on the first go-around ends the hand', () => {
    let s = deal({ hands: [J1, J2, J3, '2378m 2378p 237s 13z'], draws: '9m' });
    for (const seat of [0, 1, 2]) s = discard(s, seat, '3z');
    expect(s.phase).toBe(P.TURN);
    s = discard(s, 3, '3z');
    expect(s.result).toMatchObject({ type: 'draw', drawType: DRAW_TYPES.SUUFON });
  });

  it('four riichi declarations end the hand, the sticks staying on the table', () => {
    let s = deal({
      hands: ['123m 456m 789m 1199p', '123p 456p 789p 1199s', '123s 456s 789s 1199m', '234m 234p 234s 5566z'],
      draws: '1z 2z 3z 4z',
    });
    s = riichi(s, 0, '1z');
    s = riichi(s, 1, '2z');
    s = riichi(s, 2, '3z');
    expect(s.phase).toBe(P.TURN);
    s = riichi(s, 3, '4z');
    expect(s.result).toMatchObject({ type: 'draw', drawType: DRAW_TYPES.SUUCHA });
    expect(points(s)).toEqual([24000, 24000, 24000, 24000]);
    const next = nextHand(s);
    expect([next.dealer, next.honba, next.riichiSticks]).toEqual([0, 1, 4]);
  });

  it('four kans between two players end the hand after the next discard', () => {
    let s = deal({
      hands: ['111m 222m 3456p 789s', '111p 222p 3456s 789m', '469m 469p 258s 1234z', '358m 358p 147s 1234z'],
      draws: '1m 1p',
      rinshan: '2m 9p 2p 9s',
    });
    s = act(s, 0, 'ankan', { kind: kindOf('1m') });
    s = act(s, 0, 'ankan', { kind: kindOf('2m') });
    s = passAll(act(s, 0, 'discard', { tile: s.drawn }));
    s = act(s, 1, 'ankan', { kind: kindOf('1p') });
    s = act(s, 1, 'ankan', { kind: kindOf('2p') });
    expect([s.kanCount, s.doraRevealed, s.phase]).toEqual([4, 5, P.TURN]);
    expect(types(s, 1)).not.toContain('ankan');
    s = passAll(act(s, 1, 'discard', { tile: s.drawn }));
    expect(s.result).toMatchObject({ type: 'draw', drawType: DRAW_TYPES.SUUKAN });
  });
});

describe('responsibility for a big three dragons', () => {
  it('makes the player who fed the third dragon pay for the self-draw', () => {
    let s = deal({
      hands: ['7z 478m 147p 47s 1234z', '5z 258m 258p 258s 123z', '6z 369m 369p 369s 123z', '55z 66z 77z 123m 9p 159s'],
      draws: '9m 8p 9m 8s 8p 8s 8p 9s 9s 9p',
    });
    const pon = (state) => act(state, 3, 'pon', { tiles: getLegalActions(state, 3).find((a) => a.type === 'pon').tiles });
    s = tsumogiri(s);
    s = passAll(discard(pon(discard(s, 1, '5z')), 3, '1s'));
    s = tsumogiri(tsumogiri(s));
    s = passAll(discard(pon(discard(s, 2, '6z')), 3, '5s'));
    expect(s.pao[3]).toBeNull();
    s = passAll(discard(pon(discard(s, 0, '7z')), 3, '9s'));
    expect(s.pao[3]).toEqual({ yaku: 'daisangen', liable: 0 });
    s = tsumogiri(tsumogiri(tsumogiri(s)));
    expect(s.turn).toBe(3);
    s = act(s, 3, 'tsumo');
    expect(yakuKeys(s.result.wins[0])).toEqual(['daisangen']);
    expect(s.result.deltas).toEqual([-32000, 0, 0, 32000]);
  });
});

describe('hints', () => {
  it('lists each wait with the tiles left and whether a ron would score', () => {
    const s = deal({ hands: [J1, '123m 789p 234s 99m 79s', J2, READY], draws: '9s' });
    expect(describeWaits(s, 3)).toEqual([
      { kind: kindOf('1p'), remaining: 4, hasYaku: true },
      { kind: kindOf('4p'), remaining: 3, hasYaku: true },
      { kind: kindOf('7p'), remaining: 4, hasYaku: true },
    ]);
    // Tiles in other hands are unseen, so all four 8s count; a ron on one has no yaku.
    expect(describeWaits(s, 1)).toEqual([{ kind: kindOf('8s'), remaining: 4, hasYaku: false }]);
  });
});

describe('the engine API', () => {
  it('reports nobody to act once the hand is over', () => {
    const s = act(deal({ hands: ['19m 19p 19s 1234z 258m', J1, J2, J3], draws: '5z' }), 0, 'kyuushu');
    expect(seatsToAct(s)).toEqual([]);
    expect(getLegalActions(s, 0)).toEqual([]);
    expect(() => applyAction(s, 0, { type: 'discard', tile: 0 })).toThrow(/Illegal/);
  });

  it('names the round wind and seat winds', () => {
    const s = deal();
    expect(roundWindOf(s)).toBe(EAST);
    expect(seatWindOf(s, 1)).toBe(SOUTH);
  });

  describe('the forced discard of a hand in riichi', () => {
    // We declare, the others each draw and throw a 9, and our turn comes round.
    const afterRiichi = (ourDraw) => {
      let s = riichi(deal({ hands: [READY, J1, J2, J3], draws: `1s 9m 9p 9s ${ourDraw}` }), 0, '1s');
      for (let i = 0; i < 3; i++) s = tsumogiri(s);
      return s;
    };

    it('is the drawn tile when there is nothing to decide', () => {
      const s = afterRiichi('9s');
      expect(forcedDiscard(s, 0)).toEqual({ type: 'discard', tile: s.drawn });
    });

    it('does not apply when the draw wins', () => {
      const s = afterRiichi('4p');
      expect(types(s, 0)).toContain('tsumo');
      expect(forcedDiscard(s, 0)).toBeNull();
    });

    it('does not apply out of riichi, or out of turn', () => {
      const s = deal({ hands: [READY, J1, J2, J3], draws: '1s' });
      expect(forcedDiscard(s, 0)).toBeNull();
      expect(forcedDiscard(afterRiichi('9s'), 1)).toBeNull();
    });
  });
});

describe('moving on to the next hand', () => {
  const OTHER_WON = { type: 'win', dealerWon: false };
  const DEALER_WON = { type: 'win', dealerWon: true };
  const DEALER_NOTEN = { type: 'draw', drawType: DRAW_TYPES.EXHAUSTIVE, dealerTenpai: false };
  const DEALER_TENPAI = { type: 'draw', drawType: DRAW_TYPES.EXHAUSTIVE, dealerTenpai: true };
  const LAST = { roundNumber: 3, dealer: 3 };

  // A finished hand with a made-up result: only what happens next is under test.
  const finished = (result, { patch = {}, scores, length } = {}) => {
    const s = structuredClone(deal({}, length ? { length } : {}));
    Object.assign(s, { phase: P.HAND_OVER, result, ...patch });
    if (scores) s.players.forEach((p, seat) => { p.points = scores[seat]; });
    return s;
  };
  const position = (s) => [s.roundWind, s.roundNumber, s.dealer, s.honba];

  it('passes the deal on and clears the counters when the dealer loses', () => {
    const next = nextHand(finished(OTHER_WON, { patch: { honba: 2 } }));
    expect(position(next)).toEqual([0, 1, 1, 0]);
    expect(next.phase).toBe(P.TURN);
    expect(next.turn).toBe(1);
    expect(next.hands.map((h) => h.length)).toEqual([13, 14, 13, 13]);
    expect(next.result).toBeNull();
  });

  it('keeps the deal and adds a counter when the dealer wins', () => {
    expect(position(nextHand(finished(DEALER_WON, { patch: { honba: 2 } })))).toEqual([0, 0, 0, 3]);
  });

  it('adds a counter after a draw whether or not the deal moves', () => {
    expect(position(nextHand(finished(DEALER_NOTEN)))).toEqual([0, 1, 1, 1]);
    expect(position(nextHand(finished(DEALER_TENPAI)))).toEqual([0, 0, 0, 1]);
  });

  it('moves to the south round after four hands', () => {
    const next = nextHand(finished(OTHER_WON, { patch: LAST }));
    expect(position(next)).toEqual([1, 0, 0, 0]);
    expect(roundWindOf(next)).toBe(SOUTH);
  });

  it('follows the first dealer around the table', () => {
    const next = nextHand(finished(OTHER_WON, { patch: { initialDealer: 2, dealer: 3, roundNumber: 1 } }));
    expect(position(next)).toEqual([0, 2, 0, 0]);
  });

  it('refuses to move on mid-hand', () => {
    expect(() => nextHand(deal())).toThrow(/Cannot start/);
  });

  describe('ending the game', () => {
    const AHEAD = [31000, 23000, 23000, 23000];
    const LEVEL = [25000, 25000, 25000, 25000];

    it('ends an east-only game after East 4 once someone has reached the target', () => {
      const done = nextHand(finished(OTHER_WON, { patch: LAST, scores: AHEAD, length: 'east' }));
      expect(done.phase).toBe(P.GAME_OVER);
      expect(done.final.standings.map((r) => [r.seat, r.place, r.points])).toEqual([
        [0, 1, 31000], [1, 2, 23000], [2, 3, 23000], [3, 4, 23000],
      ]);
      expect(seatsToAct(done)).toEqual([]);
    });

    it('plays a full game through the south round', () => {
      expect(nextHand(finished(OTHER_WON, { patch: LAST, scores: AHEAD })).phase).toBe(P.TURN);
      const done = nextHand(finished(OTHER_WON, { patch: { ...LAST, roundWind: 1 }, scores: AHEAD }));
      expect(done.phase).toBe(P.GAME_OVER);
    });

    it('goes to sudden-death overtime when nobody reached the target', () => {
      const overtime = nextHand(finished(OTHER_WON, { patch: LAST, scores: LEVEL, length: 'east' }));
      expect(position(overtime)).toEqual([1, 0, 0, 0]);
      // In overtime the game ends the moment anyone gets there…
      const reached = finished(OTHER_WON, { patch: { roundWind: 1 }, scores: AHEAD, length: 'east' });
      expect(nextHand(reached).phase).toBe(P.GAME_OVER);
      // …continues while nobody has…
      const short = finished(OTHER_WON, { patch: { roundWind: 1 }, scores: LEVEL, length: 'east' });
      expect(position(nextHand(short))).toEqual([1, 1, 1, 0]);
      // …and lasts one extra round at most.
      const spent = finished(OTHER_WON, { patch: { ...LAST, roundWind: 1 }, scores: LEVEL, length: 'east' });
      expect(nextHand(spent).phase).toBe(P.GAME_OVER);
    });

    it('ends at once when somebody goes below zero, but not at exactly zero', () => {
      expect(nextHand(finished(OTHER_WON, { scores: [50100, 25000, 25000, -100] })).phase).toBe(P.GAME_OVER);
      expect(nextHand(finished(OTHER_WON, { scores: [50000, 25000, 25000, 0] })).phase).toBe(P.TURN);
    });

    it('lets a leading dealer stop after winning the last hand', () => {
      const leading = finished(DEALER_WON, { patch: { ...LAST, roundWind: 1 }, scores: [20000, 20000, 20000, 40000] });
      expect(nextHand(leading).phase).toBe(P.GAME_OVER);
      const trailing = finished(DEALER_WON, { patch: { ...LAST, roundWind: 1 }, scores: [40000, 20000, 10000, 30000] });
      expect(position(nextHand(trailing))).toEqual([1, 3, 3, 1]);
    });

    it('gives riichi sticks nobody won to first place', () => {
      const done = nextHand(finished(OTHER_WON, {
        patch: { ...LAST, roundWind: 1, riichiSticks: 2 }, scores: [20000, 38000, 20000, 20000],
      }));
      expect(done.players.map((p) => p.points)).toEqual([20000, 40000, 20000, 20000]);
      expect(done.riichiSticks).toBe(0);
      expect(done.final.standings[0]).toEqual({ seat: 1, points: 40000, place: 1 });
    });

    it('breaks ties in favour of the seat nearer the first dealer', () => {
      const done = nextHand(finished(OTHER_WON, {
        patch: { initialDealer: 1, dealer: 0, roundNumber: 3, roundWind: 1 }, scores: [30000, 30000, 20000, 20000],
      }));
      expect(done.final.standings.map((r) => r.seat)).toEqual([1, 0, 2, 3]);
    });
  });
});

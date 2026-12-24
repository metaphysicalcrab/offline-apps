import { describe, it, expect, vi, afterEach } from 'vitest';
import { chooseAmericanAction } from './americanMahjongAi.js';
import {
  AMERICAN_ACTIONS as A, AMERICAN_PHASES as P, GAME_HANDS, SEAT_COUNT, createAmericanGame, startHand,
} from './americanMahjongState.js';
import {
  getLegalActions, isLegalAction, applyAction, seatsToAct, nextHand,
} from './americanMahjong.js';
import { JOKER, AMERICAN_TILE_COUNT } from './americanMahjongTiles.js';
import { HAND_SIZE } from './americanMahjongCard.js';
import {
  deal, act, discard, passAny, kindOf, throwAway,
} from './__fixtures__/americanMahjongTestKit.js';

const kindThrown = (state, seat) => {
  const action = chooseAmericanAction(state, seat);
  expect(action.type).toBe(A.DISCARD);
  return state.hands[seat].find((tile) => tile.id === action.tileId).kind;
};

describe('a computer player in the Charleston', () => {
  const start = (rig) => deal(rig, { charleston: true });

  it('passes three tiles it has no use for', () => {
    const state = start({ hands: ['', 'F*2 1c*4 2b*4 9d E N'] });
    const action = chooseAmericanAction(state, 1);
    expect(action.type).toBe(A.PASS_TILES);
    expect(isLegalAction(state, 1, action)).toBe(true);
    const kinds = action.tileIds.map((id) => state.hands[1].find((tile) => tile.id === id).kind);
    expect(kinds.sort()).toEqual([kindOf('9d'), kindOf('E'), kindOf('N')].sort());
  });

  it('never passes a joker', () => {
    const state = start({ hands: ['', 'J*8 F*2 1c*3'] });
    const action = chooseAmericanAction(state, 1);
    expect(action.tileIds).toHaveLength(3);
    for (const id of action.tileIds) {
      expect(state.hands[1].find((tile) => tile.id === id).kind).not.toBe(JOKER);
    }
  });

  it('keeps a strong rack together on a blind pass', () => {
    // One tile from Mah Jongg: one loose tile, so one tile of its own and two blind.
    const state = passAny(passAny(start({ hands: ['', 'F*2 1c*4 2b*4 3d*3'] })));
    const tight = { ...state, hands: state.hands.map((hand, seat) => (seat === 1 ? start({ hands: ['', 'F*2 1c*4 2b*4 3d*2 9d'] }).hands[1] : hand)) };
    const action = chooseAmericanAction(tight, 1);
    expect(action.tileIds).toHaveLength(1);
    expect(tight.hands[1].find((tile) => tile.id === action.tileIds[0]).kind).toBe(kindOf('9d'));
  });

  it('stops the Charleston when it has nothing to spare, and goes on when it has', () => {
    const atVote = (rack) => {
      const state = passAny(passAny(passAny(start())));
      const fixed = start({ hands: ['', rack] }).hands[1];
      return { ...state, hands: state.hands.map((hand, seat) => (seat === 1 ? fixed : hand)) };
    };
    expect(chooseAmericanAction(atVote('F*2 1c*4 2b*4 3d*2 9d'), 1)).toEqual({ type: A.VOTE, again: false });
    expect(chooseAmericanAction(atVote(''), 1)).toEqual({ type: A.VOTE, again: true });
  });

  it('offers as many tiles for the courtesy pass as it can spare', () => {
    const atOffer = (rack) => {
      let state = passAny(passAny(passAny(start())));
      for (const seat of [0, 1, 2, 3]) state = act(state, seat, { type: A.VOTE, again: false });
      const fixed = start({ hands: ['', rack] }).hands[1];
      return { ...state, hands: state.hands.map((hand, seat) => (seat === 1 ? fixed : hand)) };
    };
    expect(chooseAmericanAction(atOffer('F*2 1c*4 2b*4 3d*2 9d'), 1)).toEqual({ type: A.OFFER, count: 1 });
    expect(chooseAmericanAction(atOffer('F*2 1c*4 2b*4 3d*3'), 1)).toEqual({ type: A.OFFER, count: 0 });
    expect(chooseAmericanAction(atOffer(''), 1)).toEqual({ type: A.OFFER, count: 3 });
  });
});

describe('a computer player on its turn', () => {
  it('declares Mah Jongg when it has it', () => {
    const state = throwAway(deal({ hands: ['', 'F*2 1c*4 2b*4 3d*3'], draws: '3d' }), 0);
    expect(chooseAmericanAction(state, 1)).toEqual({ type: A.MAHJONG });
  });

  it('throws the tile its hand has no use for', () => {
    const state = throwAway(deal({ hands: ['', 'F*2 1c*4 2b*4 3d*2 N'], draws: '9d' }), 0);
    expect([kindOf('N'), kindOf('9d')]).toContain(kindThrown(state, 1));
    const east = deal({ hands: ['F*2 1c*4 2b*4 3d*3 N'] });
    expect(kindThrown(east, 0)).toBe(kindOf('N'));
  });

  it('keeps a joker over a loose tile', () => {
    const east = deal({ hands: ['F*2 1c*4 2b*3 3d*2 J E S'] });
    expect([kindOf('E'), kindOf('S')]).toContain(kindThrown(east, 0));
  });

  it('gives up on a hand whose tiles are gone', () => {
    // Seat 1 wants the pair of white dragons, and three of them are on the table.
    let state = deal({ hands: ['Wh*3', 'N*2 E*2 W*2 S*2 R*2 G*2 Wh'], draws: '9d 8d' });
    const before = kindThrown(throwAway(state, 0), 1);
    expect(before).toBe(kindOf('9d'));
    state = { ...state, discards: state.hands[0].filter((t) => t.kind === kindOf('Wh')).map((tile) => ({ tile, seat: 0 })) };
    state = { ...state, hands: state.hands.map((hand, seat) => (seat === 0 ? hand.filter((t) => t.kind !== kindOf('Wh')) : hand)) };
    state = { ...state, hands: [[...state.hands[0], ...state.wall.slice(0, 3)], ...state.hands.slice(1)], wall: state.wall.slice(3) };
    const after = kindThrown(throwAway(state, 0), 1);
    expect(after).not.toBe(kindOf('9d'));
  });

  it('takes a joker from an exposure when it holds the real tile', () => {
    let state = deal({ hands: ['3b', '', '3b J*2 9d', 'F*2 1c*4 2b*4 3d*2 3b'], draws: '8d' });
    state = act(discard(state, 0, '3b'), 2, { type: A.CALL, size: 3 });
    state = discard(state, 2, '9d');
    const action = chooseAmericanAction(state, 3);
    expect(action).toMatchObject({ type: A.EXCHANGE, seat: 2, index: 0 });
    const next = act(state, 3, action);
    expect(chooseAmericanAction(next, 3).type).toBe(A.DISCARD);
  });
});

describe('a computer player offered a discard', () => {
  it('takes it for Mah Jongg', () => {
    const state = discard(deal({ hands: ['3d', '', 'F*2 1c*4 2b*4 3d*3'] }), 0, '3d');
    expect(chooseAmericanAction(state, 2)).toEqual({ type: A.MAHJONG });
  });

  it('calls a tile that brings its nearest hand a step closer', () => {
    const state = discard(deal({ hands: ['3d', '', 'F*2 1c*4 2b*2 3d*3 E S'] }), 0, '3d');
    expect(getLegalActions(state, 2).map((a) => a.type)).toEqual([A.CALL, A.CALL, A.PASS]);
    expect(chooseAmericanAction(state, 2)).toEqual({ type: A.CALL, size: 4 });
  });

  it('lets a tile go when calling it would not help', () => {
    // A pung of 9 Dot fits nothing this rack is building.
    const state = discard(deal({ hands: ['9d', '', 'F*2 1c*4 2b*3 3d*2 9d*2'] }), 0, '9d');
    expect(getLegalActions(state, 2).some((a) => a.type === A.CALL)).toBe(true);
    expect(chooseAmericanAction(state, 2)).toEqual({ type: A.PASS });
  });

  it('stays concealed when its nearest hand has to be', () => {
    // 222 444 666 888 DD in two suits is concealed; calling the 2 would throw it away.
    const state = discard(deal({ hands: ['2c', '', '2c*2 4c*3 6b*3 8b*2 Wh*2 E'] }), 0, '2c');
    expect(getLegalActions(state, 2).some((a) => a.type === A.CALL)).toBe(true);
    expect(chooseAmericanAction(state, 2)).toEqual({ type: A.PASS });
  });

  it('has nothing to choose when it is not asked', () => {
    const state = deal();
    expect(state.phase).toBe(P.TURN);
    expect(() => chooseAmericanAction(state, 2)).toThrow(/nothing to do/);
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

function checkTable(s) {
  const exposed = s.exposures.map((list) => list.flatMap((exposure) => exposure.tiles));
  const piles = [s.wall, ...s.hands, ...exposed, s.discards.map((entry) => entry.tile)];
  if (s.pending) piles.push([s.pending.tile]);
  const ids = new Set(piles.flat().map((tile) => tile.id));
  // Every tile is somewhere, and nowhere twice.
  expect(piles.reduce((sum, pile) => sum + pile.length, 0)).toBe(AMERICAN_TILE_COUNT);
  expect(ids.size).toBe(AMERICAN_TILE_COUNT);
  // Points only ever move between players.
  expect(s.players.reduce((sum, player) => sum + player.points, 0)).toBe(0);
  if (s.phase === P.HAND_OVER) return;
  // Thirteen tiles each, and a fourteenth for whoever is to throw: East
  // through the Charleston, then the player whose turn it is.
  const holder = s.phase === P.CALLS ? null : s.turn;
  for (let seat = 0; seat < SEAT_COUNT; seat++) {
    expect(s.hands[seat].length + exposed[seat].length).toBe(seat === holder ? HAND_SIZE : HAND_SIZE - 1);
  }
}

describe('four computer players', () => {
  afterEach(() => vi.restoreAllMocks());

  // Two games of four hands and one of eight.
  const GAMES = 3;
  const MAX_STEPS = 20000;

  it('play whole games to the end without breaking the table', () => {
    vi.spyOn(Math, 'random').mockImplementation(seededRandom(20261224));
    let hands = 0;
    let wins = 0;
    for (let game = 0; game < GAMES; game++) {
      let s = startHand(createAmericanGame({
        players: [0, 1, 2, 3].map((i) => ({ id: `p${i}`, name: `P${i}`, isNPC: true })),
        hands: game % 2 ? GAME_HANDS.DOUBLE : GAME_HANDS.ROUND,
        // One game goes straight to play.
        charleston: game !== GAMES - 1,
      }));
      let steps = 0;
      while (s.phase !== P.GAME_OVER) {
        expect(++steps).toBeLessThan(MAX_STEPS);
        checkTable(s);
        if (s.phase === P.HAND_OVER) {
          const { result } = s;
          expect(result.deltas.reduce((sum, delta) => sum + delta, 0)).toBe(0);
          if (result.type === 'win') {
            wins++;
            // The winner is paid by everyone else, and by nobody twice.
            expect(result.deltas.filter((delta) => delta < 0)).toHaveLength(SEAT_COUNT - 1);
            expect(result.deltas[result.seat]).toBeGreaterThan(0);
          }
          hands++;
          s = nextHand(s);
          continue;
        }
        const [seat] = seatsToAct(s);
        const action = chooseAmericanAction(s, seat);
        expect(isLegalAction(s, seat, action)).toBe(true);
        s = applyAction(s, seat, action);
      }
      expect(s.players.reduce((sum, player) => sum + player.points, 0)).toBe(0);
      expect(s.final.standings).toHaveLength(SEAT_COUNT);
    }
    expect(hands).toBe(GAME_HANDS.ROUND * 2 + GAME_HANDS.DOUBLE);
    // Computer players that could not finish a hand would be no opponents at all.
    expect(wins).toBeGreaterThan(hands / 2);
  }, 60000);
});

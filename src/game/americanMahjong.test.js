import { describe, it, expect } from 'vitest';
import {
  AMERICAN_PHASES as P, AMERICAN_ACTIONS as A, CHARLESTON_STEPS, VOTE_STEP, OFFER_STEP,
  startHand, charlestonStep, unseenCounts, lastDiscard, seatWindOf,
} from './americanMahjongState.js';
import {
  getLegalActions, applyAction, isLegalAction, seatsToAct, nextHand, getStandings,
} from './americanMahjong.js';
import { chooseAmericanAction } from './americanMahjongAi.js';
import { cardHand } from './americanMahjongCard.js';
import { JOKER, AMERICAN_TILE_COUNT } from './americanMahjongTiles.js';
import {
  deal, newGame, act, discard, findTile, passAll, passTiles, passAny, throwAway,
  actionTypes, kindOf, kindsOf, parseKinds,
} from './__fixtures__/americanMahjongTestKit.js';

const call = (size) => ({ type: A.CALL, size });
const PASS = { type: A.PASS };
const MAHJONG = { type: A.MAHJONG };
const stepId = (state) => charlestonStep(state).id;
const held = (state, seat, code) => state.hands[seat].filter((tile) => tile.kind === kindOf(code)).length;

// A rack one tile short of FF 1111 2222 3333 in three suits: it wants a 3 Dot.
const RUN_WAITING = 'F*2 1c*4 2b*4 3d*3';
const RUN_VALUE = cardHand('R3').value;

describe('the deal', () => {
  it('gives East fourteen tiles and everyone else thirteen', () => {
    const state = deal({}, { dealer: 2 });
    expect(state.hands.map((hand) => hand.length)).toEqual([13, 13, 14, 13]);
    expect(state.wall).toHaveLength(AMERICAN_TILE_COUNT - 53);
    expect(seatWindOf(state, 2)).toBe(0);
    expect(seatWindOf(state, 1)).toBe(3);
  });

  it('starts with the Charleston, or with East to discard when it is switched off', () => {
    expect(deal({}, { charleston: true }).phase).toBe(P.CHARLESTON);
    const state = deal({}, { charleston: false, dealer: 1 });
    expect(state.phase).toBe(P.TURN);
    expect(state.turn).toBe(1);
    expect(state.charleston).toBeNull();
  });

  it('refuses a wall of the wrong size', () => {
    expect(() => startHand(newGame(), { tiles: [] })).toThrow(/152/);
  });

  it('stays plain JSON', () => {
    const state = passAny(deal({}, { charleston: true }));
    expect(JSON.parse(JSON.stringify(state))).toEqual(state);
  });
});

describe('the Charleston', () => {
  const start = (rig = {}) => deal(rig, { charleston: true });

  it('runs right, across, left, then a vote', () => {
    expect(CHARLESTON_STEPS.map((step) => step.id)).toEqual([
      'first-right', 'first-across', 'first-left', 'vote',
      'second-left', 'second-across', 'second-right', 'courtesy-offer', 'courtesy',
    ]);
    let state = start();
    expect(stepId(state)).toBe('first-right');
    state = passAny(state);
    expect(stepId(state)).toBe('first-across');
    state = passAny(state);
    expect(stepId(state)).toBe('first-left');
    state = passAny(state);
    expect(stepId(state)).toBe('vote');
  });

  it('asks every seat for exactly three tiles, never a joker', () => {
    const state = start({ hands: ['J*2'] });
    const [offer] = getLegalActions(state, 0);
    expect(offer).toMatchObject({ type: A.PASS_TILES, min: 3, max: 3 });
    expect(offer.tileIds).toHaveLength(12);
    const joker = state.hands[0].find((tile) => tile.kind === JOKER);
    const two = offer.tileIds.slice(0, 2);
    expect(isLegalAction(state, 0, { type: A.PASS_TILES, tileIds: [...two, joker.id] })).toBe(false);
    expect(isLegalAction(state, 0, { type: A.PASS_TILES, tileIds: two })).toBe(false);
    expect(isLegalAction(state, 0, { type: A.PASS_TILES, tileIds: [...two, two[0]] })).toBe(false);
    expect(isLegalAction(state, 0, { type: A.PASS_TILES, tileIds: offer.tileIds.slice(0, 3) })).toBe(true);
  });

  it('holds the tiles until all four have chosen, then passes them to the right', () => {
    let state = start({ hands: ['1c 2c 3c', '4b 5b 6b', '7d 8d 9d', 'E S W'] });
    state = passTiles(state, 0, '1c 2c 3c');
    expect(getLegalActions(state, 0)).toEqual([]);
    expect(() => passTiles(state, 0, '1c 2c 3c')).toThrow(/Illegal/);
    expect(held(state, 0, '1c')).toBe(1);
    state = passTiles(state, 1, '4b 5b 6b');
    state = passTiles(state, 2, '7d 8d 9d');
    expect(stepId(state)).toBe('first-right');
    state = passTiles(state, 3, 'E S W');
    expect(stepId(state)).toBe('first-across');
    // Seat 1 sits to the right of seat 0.
    expect(['1c', '2c', '3c'].map((code) => held(state, 1, code))).toEqual([1, 1, 1]);
    expect(['E', 'S', 'W'].map((code) => held(state, 0, code))).toEqual([1, 1, 1]);
    expect(held(state, 0, '1c')).toBe(0);
    expect(state.hands.map((hand) => hand.length)).toEqual([14, 13, 13, 13]);
    expect(kindsOf(state.hands[1].filter((tile) => state.charleston.received[1].includes(tile.id))))
      .toEqual(parseKinds('1c 2c 3c'));
  });

  it('passes across and to the left', () => {
    let state = passAny(start({ hands: ['1c 2c 3c', '4b 5b 6b', '7d 8d 9d', 'E S W'] }));
    // After the first pass: seat 0 holds E S W, seat 1 holds 1c 2c 3c…
    state = passTiles(state, 0, 'E S W');
    state = passTiles(state, 1, '1c 2c 3c');
    state = passTiles(state, 2, '4b 5b 6b');
    state = passTiles(state, 3, '7d 8d 9d');
    expect(stepId(state)).toBe('first-left');
    expect(held(state, 2, 'E')).toBe(1);
    expect(held(state, 3, '1c')).toBe(1);
    state = passTiles(state, 0, '4b 5b 6b');
    state = passTiles(state, 1, '7d 8d 9d');
    state = passTiles(state, 2, 'E S W');
    state = passTiles(state, 3, '1c 2c 3c');
    // Seat 3 sits to the left of seat 0.
    expect(held(state, 3, '4b')).toBe(1);
    expect(held(state, 0, '7d')).toBe(1);
    expect(stepId(state)).toBe('vote');
  });

  describe('the blind pass', () => {
    const atFirstLeft = () => passAny(passAny(start()));

    it('lets a seat put up fewer than three on the last pass of a round', () => {
      const state = atFirstLeft();
      expect(getLegalActions(state, 0)[0]).toMatchObject({ min: 0, max: 3 });
      expect(isLegalAction(state, 0, { type: A.PASS_TILES, tileIds: [] })).toBe(true);
    });

    it('makes up the rest, unseen, from the tiles on their way in', () => {
      let state = atFirstLeft();
      // Seat 0 puts up one tile of its own. Seat 1, on its right, passes three its way.
      const [own] = getLegalActions(state, 0)[0].tileIds;
      state = act(state, 0, { type: A.PASS_TILES, tileIds: [own] });
      const fromOne = getLegalActions(state, 1)[0].tileIds.slice(0, 3);
      state = act(state, 1, { type: A.PASS_TILES, tileIds: fromOne });
      state = passAny(state);
      expect(stepId(state)).toBe('vote');
      // Seat 0 handed two of seat 1's tiles straight on to seat 3 and kept one.
      expect(state.charleston.received[0]).toEqual([fromOne[2]]);
      expect(state.charleston.received[3]).toEqual([own, fromOne[0], fromOne[1]]);
      expect(state.hands.map((hand) => hand.length)).toEqual([14, 13, 13, 13]);
      expect(state.hands[0].some((tile) => tile.id === fromOne[2])).toBe(true);
      expect(state.hands[3].some((tile) => tile.id === fromOne[0])).toBe(true);
    });

    it('moves nothing when all four pass blind', () => {
      let state = atFirstLeft();
      const before = state.hands.map((hand) => kindsOf(hand));
      for (const seat of [0, 1, 2, 3]) state = act(state, seat, { type: A.PASS_TILES, tileIds: [] });
      expect(stepId(state)).toBe('vote');
      expect(state.hands.map((hand) => kindsOf(hand))).toEqual(before);
      expect(state.charleston.received).toEqual([[], [], [], []]);
    });

    it('sends a tile all the way round when only one seat puts tiles up', () => {
      let state = atFirstLeft();
      const mine = getLegalActions(state, 2)[0].tileIds.slice(0, 3);
      state = act(state, 2, { type: A.PASS_TILES, tileIds: mine });
      for (const seat of [0, 1, 3]) state = act(state, seat, { type: A.PASS_TILES, tileIds: [] });
      expect(state.charleston.received[2]).toEqual(mine);
      expect(state.hands.map((hand) => hand.length)).toEqual([14, 13, 13, 13]);
    });
  });

  describe('the second Charleston', () => {
    const atVote = () => passAny(passAny(passAny(start())));

    it('happens only when everyone agrees', () => {
      let state = atVote();
      expect(state.charleston.step).toBe(VOTE_STEP);
      expect(getLegalActions(state, 1)).toEqual([{ type: A.VOTE, again: true }, { type: A.VOTE, again: false }]);
      for (const seat of [0, 1, 2, 3]) state = act(state, seat, { type: A.VOTE, again: true });
      expect(stepId(state)).toBe('second-left');
      expect(state.charleston.stoppedBy).toBeNull();
      state = passAny(state);
      expect(stepId(state)).toBe('second-across');
      state = passAny(state);
      expect(stepId(state)).toBe('second-right');
      expect(getLegalActions(state, 0)[0]).toMatchObject({ min: 0, max: 3 });
      state = passAny(state);
      expect(stepId(state)).toBe('courtesy-offer');
    });

    it('is called off by a single player', () => {
      let state = atVote();
      state = act(state, 0, { type: A.VOTE, again: true });
      state = act(state, 1, { type: A.VOTE, again: false });
      state = act(state, 2, { type: A.VOTE, again: true });
      expect(state.charleston.step).toBe(VOTE_STEP);
      state = act(state, 3, { type: A.VOTE, again: true });
      expect(state.charleston.step).toBe(OFFER_STEP);
      expect(state.charleston.stoppedBy).toEqual([1]);
    });
  });

  describe('the courtesy pass', () => {
    const atOffer = (rig) => {
      let state = passAny(passAny(passAny(start(rig))));
      for (const seat of [0, 1, 2, 3]) state = act(state, seat, { type: A.VOTE, again: false });
      return state;
    };
    const offer = (state, counts) => counts.reduce(
      (next, count, seat) => act(next, seat, { type: A.OFFER, count }), state,
    );

    it('swaps the smaller of the two numbers named by players sitting opposite', () => {
      let state = offer(atOffer(), [3, 2, 1, 0]);
      expect(stepId(state)).toBe('courtesy');
      expect(state.charleston.agreed).toEqual([1, 0, 1, 0]);
      expect(seatsToAct(state)).toEqual([0, 2]);
      expect(getLegalActions(state, 0)[0]).toMatchObject({ min: 1, max: 1 });
      const mine = getLegalActions(state, 0)[0].tileIds[0];
      const theirs = getLegalActions(state, 2)[0].tileIds[0];
      state = act(state, 0, { type: A.PASS_TILES, tileIds: [mine] });
      expect(state.phase).toBe(P.CHARLESTON);
      state = act(state, 2, { type: A.PASS_TILES, tileIds: [theirs] });
      expect(state.phase).toBe(P.TURN);
      expect(state.hands[0].some((tile) => tile.id === theirs)).toBe(true);
      expect(state.hands[2].some((tile) => tile.id === mine)).toBe(true);
      expect(state.hands.map((hand) => hand.length)).toEqual([14, 13, 13, 13]);
    });

    it('is skipped when nobody agrees to swap', () => {
      const state = offer(atOffer(), [0, 3, 3, 0]);
      expect(state.phase).toBe(P.TURN);
      expect(state.turn).toBe(0);
      expect(actionTypes(state, 0)).toEqual([A.DISCARD]);
    });

    it('cannot offer more tiles than the rack has to give', () => {
      // East holds fourteen tiles, twelve of them jokers… eight, in fact: all there are.
      const state = atOffer({ hands: ['J*8'] });
      const jokers = state.hands[0].filter((tile) => tile.kind === JOKER).length;
      expect(jokers).toBe(8);
      expect(getLegalActions(state, 0).map((o) => o.count)).toEqual([0, 1, 2, 3]);
    });
  });

  it('hands play to East once it is over', () => {
    let state = deal({}, { charleston: true, dealer: 3 });
    while (state.phase === P.CHARLESTON) {
      const [seat] = seatsToAct(state);
      state = act(state, seat, chooseAmericanAction(state, seat));
    }
    expect(state.phase).toBe(P.TURN);
    expect(state.turn).toBe(3);
    expect(state.hands[3]).toHaveLength(14);
    expect(state.drawn).toBeNull();
  });
});

describe('a turn', () => {
  it('opens with East discarding, then the next player draws', () => {
    let state = deal({ draws: '9d' });
    expect(seatsToAct(state)).toEqual([0]);
    expect(actionTypes(state, 0)).toEqual([A.DISCARD]);
    expect(getLegalActions(state, 0)).toHaveLength(14);
    expect(getLegalActions(state, 1)).toEqual([]);
    state = throwAway(state, 0);
    expect(state.turn).toBe(1);
    expect(state.hands[1]).toHaveLength(14);
    expect(state.hands[1].find((tile) => tile.id === state.drawn).kind).toBe(kindOf('9d'));
    expect(state.discards).toHaveLength(1);
    expect(lastDiscard(state).seat).toBe(0);
  });

  it('rejects a move from a seat whose turn it is not, and a tile it does not hold', () => {
    const state = deal();
    const theirs = state.hands[1][0];
    expect(() => act(state, 1, { type: A.DISCARD, tileId: theirs.id })).toThrow(/Illegal/);
    expect(() => act(state, 0, { type: A.DISCARD, tileId: theirs.id })).toThrow(/Illegal/);
    expect(() => act(state, 0, MAHJONG)).toThrow(/Illegal/);
    expect(isLegalAction(state, 0, null)).toBe(false);
  });

  it('numbers its decisions', () => {
    const state = deal();
    expect(state.moveCount).toBe(0);
    expect(throwAway(state, 0).moveCount).toBe(1);
  });

  it('puts a discarded joker out of reach', () => {
    let state = deal({ hands: ['J', 'J*2 3b*2'] });
    state = discard(state, 0, 'J');
    expect(state.pending).toBeNull();
    expect(state.turn).toBe(1);
    expect(lastDiscard(state).tile.kind).toBe(JOKER);
  });
});

describe('calling a discard', () => {
  it('offers a pung to a seat holding a pair, and lays it down', () => {
    let state = deal({ hands: ['3b', '', '3b*2'], draws: '9d' });
    state = discard(state, 0, '3b');
    expect(state.phase).toBe(P.CALLS);
    expect(seatsToAct(state)).toEqual([2]);
    expect(getLegalActions(state, 2)).toEqual([call(3), PASS]);
    state = act(state, 2, call(3));
    expect(state.phase).toBe(P.TURN);
    expect(state.turn).toBe(2);
    expect(state.drawn).toBeNull();
    expect(state.hands[2]).toHaveLength(11);
    expect(state.exposures[2]).toHaveLength(1);
    expect(kindsOf(state.exposures[2][0].tiles)).toEqual(parseKinds('3b*3'));
    expect(state.discards).toHaveLength(0);
    expect(state.announcement).toMatchObject({ seat: 2, type: A.CALL, size: 3, from: 0 });
    expect(actionTypes(state, 2)).toEqual([A.DISCARD]);
    // Play goes on from the caller: seat 1 has lost its turn.
    state = throwAway(state, 2);
    expect(state.turn).toBe(3);
  });

  it('leaves the tile on the table when everyone lets it go', () => {
    let state = deal({ hands: ['3b', '', '3b*2'] });
    state = act(discard(state, 0, '3b'), 2, PASS);
    expect(state.phase).toBe(P.TURN);
    expect(state.turn).toBe(1);
    expect(state.discards.map((d) => d.tile.kind)).toEqual([kindOf('3b')]);
  });

  it('offers every size the rack can make', () => {
    const sizes = (rack) => {
      const state = discard(deal({ hands: ['3b', '', rack] }), 0, '3b');
      return getLegalActions(state, 2).filter((a) => a.type === A.CALL).map((a) => a.size);
    };
    expect(sizes('3b')).toEqual([]);
    expect(sizes('3b*2')).toEqual([3]);
    expect(sizes('3b*3')).toEqual([3, 4]);
    expect(sizes('3b*2 J*2')).toEqual([3, 4, 5]);
    expect(sizes('J*2')).toEqual([3]);
  });

  it('puts real tiles down before jokers', () => {
    let state = deal({ hands: ['3b', '', '3b*2 J*2'] });
    state = act(discard(state, 0, '3b'), 2, call(4));
    expect(kindsOf(state.exposures[2][0].tiles)).toEqual(parseKinds('3b*3 J'));
    expect(held(state, 2, 'J')).toBe(1);
    expect(held(state, 2, '3b')).toBe(0);
  });

  it('never offers a call for a pair or a single', () => {
    const state = discard(deal({ hands: ['N', '', 'N E*2 W*2 S*2 R*2 G*2'] }), 0, 'N');
    expect(state.pending).toBeNull();
  });

  it('holds a player to hands their exposures still allow', () => {
    const rig = { hands: ['3b N', '', '3b*3 3c*2 N*2 E', '3c N'], draws: '1d' };
    // With nothing exposed, a pair of Norths can call a third.
    expect(getLegalActions(discard(deal(rig), 0, 'N'), 2)).toEqual([call(3), PASS]);
    // Once a kong of 3 Bam is down, no hand left has a pung of North in it…
    let state = act(discard(deal(rig), 0, '3b'), 2, call(4));
    state = discard(state, 2, 'E');
    expect(state.turn).toBe(3);
    expect(discard(state, 3, 'N').pending).toBeNull();
    // …but like numbers in another suit still go with it.
    state = discard(state, 3, '3c');
    expect(getLegalActions(state, 2)).toEqual([call(3), PASS]);
  });

  it('gives the tile to the seat next in turn when two want it', () => {
    const open = () => discard(deal({ hands: ['3b', '3b J', '', '3b*2'] }), 0, '3b');
    expect(seatsToAct(open())).toEqual([1, 3]);
    // Seat 3 speaks first, but seat 1 has the better claim and is still to answer.
    let state = act(open(), 3, call(3));
    expect(state.phase).toBe(P.CALLS);
    expect(seatsToAct(state)).toEqual([1]);
    expect(act(state, 1, call(3)).turn).toBe(1);
    expect(act(state, 1, PASS).turn).toBe(3);
    // Seat 1 speaks first: nobody can outrank it.
    state = act(open(), 1, call(3));
    expect(state.phase).toBe(P.TURN);
    expect(state.turn).toBe(1);
  });
});

describe('Mah Jongg', () => {
  it('on a discard: the discarder pays double', () => {
    let state = deal({ hands: ['3d', 'J', '', RUN_WAITING.replace('1c*4', '1c*3 J')] });
    state = discard(state, 0, '3d');
    expect(getLegalActions(state, 3)).toEqual([MAHJONG, PASS]);
    state = act(state, 3, MAHJONG);
    expect(state.phase).toBe(P.HAND_OVER);
    expect(state.result).toMatchObject({
      type: 'win', seat: 3, from: 0, selfPicked: false, handId: 'R3', value: RUN_VALUE, jokerless: false,
    });
    expect(state.result.payments).toEqual([RUN_VALUE * 2, RUN_VALUE, RUN_VALUE, 0]);
    expect(state.result.deltas).toEqual([-RUN_VALUE * 2, -RUN_VALUE, -RUN_VALUE, RUN_VALUE * 4]);
    expect(state.players.map((p) => p.points)).toEqual(state.result.deltas);
    expect(state.hands[3]).toHaveLength(14);
    expect(seatsToAct(state)).toEqual([]);
  });

  it('picked from the wall: everyone pays double', () => {
    let state = deal({ hands: ['', RUN_WAITING.replace('2b*4', '2b*3 J')], draws: '3d' });
    state = throwAway(state, 0);
    expect(getLegalActions(state, 1)[0]).toEqual(MAHJONG);
    state = act(state, 1, MAHJONG);
    expect(state.result).toMatchObject({ seat: 1, from: null, selfPicked: true, jokerless: false });
    expect(state.result.payments).toEqual([RUN_VALUE * 2, 0, RUN_VALUE * 2, RUN_VALUE * 2]);
    expect(state.result.tileId).toBe(state.drawn);
  });

  it('without a joker doubles every payment', () => {
    let state = deal({ hands: ['3d', '', '', RUN_WAITING] });
    state = act(discard(state, 0, '3d'), 3, MAHJONG);
    expect(state.result.jokerless).toBe(true);
    expect(state.result.payments).toEqual([RUN_VALUE * 4, RUN_VALUE * 2, RUN_VALUE * 2, 0]);
  });

  it('pays no jokerless bonus on a Singles & Pairs hand', () => {
    const value = cardHand('S1').value;
    let state = deal({ hands: ['', 'N*2 E*2 W*2 S*2 R*2 G*2 Wh'], draws: 'Wh' });
    state = act(throwAway(state, 0), 1, MAHJONG);
    expect(state.result).toMatchObject({ handId: 'S1', jokerless: false });
    expect(state.result.payments).toEqual([value * 2, 0, value * 2, value * 2]);
  });

  it('can take a discard for a pair or a single, concealed hand or not', () => {
    let state = deal({ hands: ['Wh', '', 'N*2 E*2 W*2 S*2 R*2 G*2 Wh'] });
    state = discard(state, 0, 'Wh');
    expect(getLegalActions(state, 2)).toEqual([MAHJONG, PASS]);
    expect(act(state, 2, MAHJONG).result).toMatchObject({ handId: 'S1', seat: 2, from: 0 });
  });

  it('beats a call for an exposure, whoever speaks first', () => {
    const open = () => discard(deal({ hands: ['3d', 'J*2', '', RUN_WAITING] }), 0, '3d');
    expect(getLegalActions(open(), 1)).toEqual([call(3), PASS]);
    // The caller answers first: the table still waits for the stronger claim.
    let state = act(open(), 1, call(3));
    expect(state.phase).toBe(P.CALLS);
    expect(act(state, 3, MAHJONG).result.seat).toBe(3);
    expect(act(state, 3, PASS).exposures[1]).toHaveLength(1);
    // Mah Jongg first: settled at once.
    state = act(open(), 3, MAHJONG);
    expect(state.phase).toBe(P.HAND_OVER);
  });

  it('goes to the seat next in turn when two players call it', () => {
    const open = () => discard(deal({
      hands: ['3d', RUN_WAITING, '', 'F*2 3c*4 3b*4 J*3'],
    }), 0, '3d');
    expect(seatsToAct(open())).toEqual([1, 3]);
    let state = act(open(), 3, MAHJONG);
    expect(state.phase).toBe(P.CALLS);
    expect(act(state, 1, MAHJONG).result.seat).toBe(1);
    expect(act(state, 1, PASS).result).toMatchObject({ seat: 3, handId: 'L1' });
    state = act(open(), 1, MAHJONG);
    expect(state.result.seat).toBe(1);
  });

  it('is the only thing offered to a seat that could also expose the tile', () => {
    const state = discard(deal({ hands: ['3d', '', '', RUN_WAITING] }), 0, '3d');
    expect(getLegalActions(state, 3)).toEqual([MAHJONG, PASS]);
  });

  it('counts exposures towards the hand', () => {
    let state = deal({ hands: ['1c 3d', '', 'F*2 1c*3 2b*4 3d*3 E'], draws: '9d 8d 7d' });
    state = act(discard(state, 0, '1c'), 2, call(4));
    state = discard(state, 2, 'E'); // 2 → 3 draws
    state = throwAway(state, 3); // 3 → 0 draws
    state = discard(state, 0, '3d');
    expect(getLegalActions(state, 2)).toEqual([MAHJONG, PASS]);
    state = act(state, 2, MAHJONG);
    expect(state.result).toMatchObject({ handId: 'R3', seat: 2 });
    expect(state.hands[2]).toHaveLength(10);
  });
});

describe('exchanging a joker', () => {
  // Seat 2 calls a pung of 3 Bam with one real tile and a joker; seat 3 holds
  // the fourth 3 Bam.
  const exposed = (seat3 = '3b') => {
    let state = deal({ hands: ['3b', '', '3b J*2 9d', seat3], draws: '3d' });
    state = act(discard(state, 0, '3b'), 2, call(3));
    return discard(state, 2, '9d');
  };

  it('swaps the real tile for the joker on your own turn', () => {
    let state = exposed();
    expect(state.turn).toBe(3);
    const natural = findTile(state, 3, '3b');
    const offer = { type: A.EXCHANGE, seat: 2, index: 0, tileId: natural.id };
    expect(getLegalActions(state, 3)).toContainEqual(offer);
    state = act(state, 3, offer);
    expect(state.turn).toBe(3);
    expect(state.phase).toBe(P.TURN);
    expect(held(state, 3, 'J')).toBe(1);
    expect(held(state, 3, '3b')).toBe(0);
    expect(kindsOf(state.exposures[2][0].tiles)).toEqual(parseKinds('3b*3'));
    expect(state.hands[3]).toHaveLength(14);
    expect(state.announcement).toMatchObject({ seat: 3, type: A.EXCHANGE, from: 2 });
    expect(getLegalActions(state, 3).some((a) => a.type === A.EXCHANGE)).toBe(false);
  });

  it('is not offered to a rack without the real tile', () => {
    const state = exposed('');
    expect(actionTypes(state, 3)).toEqual([A.DISCARD]);
  });

  it('can be made from your own exposure', () => {
    let state = deal({ hands: ['3b', '', '3b J*2 9d'], draws: '1d 2d 4d 3b' });
    state = act(discard(state, 0, '3b'), 2, call(3));
    state = discard(state, 2, '9d');
    state = throwAway(throwAway(throwAway(state, 3), 0), 1);
    expect(state.turn).toBe(2);
    expect(actionTypes(state, 2)).toContain(A.EXCHANGE);
  });

  it('can finish a hand, which then counts as picked from the wall', () => {
    let state = exposed('F*2 1c*4 2b*4 3d*2 3b');
    const natural = findTile(state, 3, '3b');
    expect(actionTypes(state, 3)).not.toContain(A.MAHJONG);
    state = act(state, 3, { type: A.EXCHANGE, seat: 2, index: 0, tileId: natural.id });
    expect(getLegalActions(state, 3)[0]).toEqual(MAHJONG);
    state = act(state, 3, MAHJONG);
    expect(state.result).toMatchObject({ seat: 3, selfPicked: true, handId: 'R3', jokerless: false });
  });
});

describe('the end of the wall', () => {
  const lastTile = (rig) => {
    const state = deal(rig);
    return { ...state, wall: state.wall.slice(-1) };
  };

  it('is a wall game with nothing paid when the last discard goes unclaimed', () => {
    let state = lastTile();
    state = throwAway(state, 0);
    expect(state.wall).toHaveLength(0);
    expect(state.turn).toBe(1);
    state = act(state, 1, { type: A.DISCARD, tileId: state.hands[1][0].id });
    expect(state.phase).toBe(P.HAND_OVER);
    expect(state.result).toEqual({ type: 'wall', deltas: [0, 0, 0, 0] });
    expect(state.players.map((p) => p.points)).toEqual([0, 0, 0, 0]);
  });

  it('lets the last discard be taken for Mah Jongg but not for an exposure', () => {
    let state = lastTile({ hands: ['', '3d 3b', '3b*2', RUN_WAITING], draws: '9d' });
    state = throwAway(state, 0);
    const exposureTile = discard(state, 1, '3b');
    expect(exposureTile.result).toMatchObject({ type: 'wall' });
    const winningTile = discard(state, 1, '3d');
    expect(seatsToAct(winningTile)).toEqual([3]);
    expect(act(winningTile, 3, MAHJONG).result).toMatchObject({ type: 'win', seat: 3 });
    expect(act(winningTile, 3, PASS).result).toMatchObject({ type: 'wall' });
  });
});

describe('what a seat can see', () => {
  it('counts out its own rack, the discards and every exposure', () => {
    let state = deal({ hands: ['3b', '', '3b J*2 9d'] });
    expect(unseenCounts(state, 1)[JOKER]).toBe(8);
    expect(unseenCounts(state, 2)[JOKER]).toBe(6);
    expect(unseenCounts(state, 2)[kindOf('3b')]).toBe(3);
    state = discard(state, 0, '3b');
    expect(unseenCounts(state, 1)[kindOf('3b')]).toBe(3);
    state = act(state, 2, call(3));
    expect(unseenCounts(state, 1)[kindOf('3b')]).toBe(2);
    expect(unseenCounts(state, 1)[JOKER]).toBe(7);
    state = discard(state, 2, '9d');
    expect(unseenCounts(state, 1)[kindOf('9d')]).toBeLessThan(4);
  });
});

describe('from hand to hand', () => {
  const wallGame = (state) => {
    let next = { ...state, wall: [] };
    while (next.phase === P.CHARLESTON) next = passAny(next, 0);
    return passAll(throwAwayAtEnd(next));
  };
  const throwAwayAtEnd = (state) => act(state, state.turn, getLegalActions(state, state.turn).find((a) => a.type === A.DISCARD));

  it('passes East to the right after every hand', () => {
    let state = wallGame(deal({}, { dealer: 2 }));
    expect(state.phase).toBe(P.HAND_OVER);
    state = nextHand(state);
    expect(state.dealer).toBe(3);
    expect(state.handCount).toBe(2);
    expect(state.phase).toBe(P.TURN);
    expect(state.hands.map((hand) => hand.length)).toEqual([13, 13, 13, 14]);
    expect(state.result).toBeNull();
    expect(state.discards).toEqual([]);
  });

  it('ends after the agreed number of hands', () => {
    let state = deal({}, { hands: 4 });
    for (let hand = 1; hand <= 4; hand++) {
      expect(state.handCount).toBe(hand);
      state = wallGame(state);
      state = nextHand(state);
    }
    expect(state.phase).toBe(P.GAME_OVER);
    expect(state.final.standings).toHaveLength(4);
    expect(() => nextHand(state)).toThrow();
  });

  it('refuses to move on in the middle of a hand', () => {
    expect(() => nextHand(deal())).toThrow(/Cannot move on/);
  });

  it('ranks the players, sharing a place between equal scores', () => {
    const state = deal({}, { dealer: 1 });
    const scored = (points) => ({ ...state, players: state.players.map((p, i) => ({ ...p, points: points[i] })) });
    expect(getStandings(scored([50, -100, 150, -100])).map((row) => [row.seat, row.place]))
      .toEqual([[2, 1], [0, 2], [1, 3], [3, 3]]);
    expect(getStandings(scored([0, 0, 0, 0])).map((row) => [row.seat, row.place]))
      .toEqual([[1, 1], [2, 1], [3, 1], [0, 1]]);
  });
});

describe('four computer players', () => {
  it('play whole games without losing a tile or a point', () => {
    let seed = 20261224;
    const original = Math.random;
    Math.random = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    try {
      let results = 0;
      for (let game = 0; game < 2; game++) {
        let state = startHand(newGame({ charleston: true, hands: 4 }));
        while (state.phase !== P.GAME_OVER) {
          if (state.phase === P.HAND_OVER) {
            results++;
            expect(state.players.reduce((sum, p) => sum + p.points, 0)).toBe(0);
            state = nextHand(state);
            continue;
          }
          const [seat] = seatsToAct(state);
          state = applyAction(state, seat, chooseAmericanAction(state, seat));
          const exposed = state.exposures.flat().reduce((sum, e) => sum + e.tiles.length, 0);
          const total = state.wall.length + state.hands.flat().length + exposed
            + state.discards.length + (state.pending ? 1 : 0);
          expect(total).toBe(AMERICAN_TILE_COUNT);
        }
      }
      expect(results).toBe(8);
    } finally {
      Math.random = original;
    }
  }, 30000);
});

import { describe, it, expect } from 'vitest';
import { automaticMove, HUMAN_SEAT } from './useAmericanMahjong.js';
import { AMERICAN_PHASES as P, AMERICAN_ACTIONS as A } from '../game/americanMahjongState.js';
import {
  applyAction, getLegalActions, isLegalAction, seatsToAct, nextHand,
} from '../game/americanMahjong.js';
import { deal, act, discard, throwAway } from '../game/__fixtures__/americanMahjongTestKit.js';

// One tile from FF 1111 2222 3333 in three suits: it wants a 3 Dot.
const READY = 'F*2 1c*4 2b*3 J 3d*3';

// Plays the table's own moves until it has none left to make.
function settle(state) {
  let next = state;
  for (let move = automaticMove(next); move; move = automaticMove(next)) {
    next = applyAction(next, move.seat, move.action);
  }
  return next;
}

describe('what the table does on its own', () => {
  it('leaves a person\'s turn to the person', () => {
    const s = deal({ dealer: HUMAN_SEAT });
    expect(s.phase).toBe(P.TURN);
    expect(s.turn).toBe(HUMAN_SEAT);
    expect(automaticMove(s)).toBeNull();
  });

  it('plays a computer player\'s turn', () => {
    const s = throwAway(deal({ dealer: HUMAN_SEAT }), HUMAN_SEAT);
    expect(s.turn).toBe(1);
    const move = automaticMove(s);
    expect(move.seat).toBe(1);
    expect(isLegalAction(s, 1, move.action)).toBe(true);
    expect(move.delay).toBeGreaterThan(0);
  });

  it('does nothing once the hand is over, or the game', () => {
    const offered = discard(deal({ dealer: 3, hands: [READY, '', '', '3d'] }, { dealer: 3, hands: 4 }), 3, '3d');
    const won = act(offered, HUMAN_SEAT, { type: A.MAHJONG });
    expect(won.phase).toBe(P.HAND_OVER);
    expect(automaticMove(won)).toBeNull();
    const over = nextHand({ ...won, handCount: won.rules.hands });
    expect(over.phase).toBe(P.GAME_OVER);
    expect(automaticMove(over)).toBeNull();
  });

  describe('in the Charleston', () => {
    const charleston = () => deal({ dealer: HUMAN_SEAT }, { charleston: true });

    it('has the computer players choose without waiting for the person', () => {
      const s = charleston();
      expect(s.phase).toBe(P.CHARLESTON);
      expect(seatsToAct(s)).toContain(HUMAN_SEAT);
      const move = automaticMove(s);
      expect(move.seat).not.toBe(HUMAN_SEAT);
      expect(isLegalAction(s, move.seat, move.action)).toBe(true);
    });

    it('then waits on the same pass until the person has chosen', () => {
      const s = settle(charleston());
      expect(seatsToAct(s)).toEqual([HUMAN_SEAT]);
      expect(s.charleston.step).toBe(0);
      expect(s.hands.map((hand) => hand.length)).toEqual([14, 13, 13, 13]);
    });
  });

  describe('when a discard can be claimed', () => {
    // Seat 3 throws a 3 Bam. The person could take it for a pung with their
    // jokers; so could seat 1, with a pair.
    const contested = () => discard(
      deal({ dealer: 3, hands: ['3b J*2', '3b*2', '', '3b'] }, { dealer: 3 }), 3, '3b',
    );

    it('waits for the person before any computer player answers', () => {
      const s = contested();
      expect(s.phase).toBe(P.CALLS);
      expect(seatsToAct(s).sort()).toEqual([HUMAN_SEAT, 1]);
      expect(automaticMove(s)).toBeNull();
    });

    it('lets the computer players answer once the person has', () => {
      const s = act(contested(), HUMAN_SEAT, { type: A.PASS });
      expect(s.phase).toBe(P.CALLS);
      const move = automaticMove(s);
      expect(move.seat).toBe(1);
      expect(isLegalAction(s, 1, move.action)).toBe(true);
    });

    it('answers without waiting when no person is involved', () => {
      // The person throws a 3 Bam that only seat 2 can use.
      const s = discard(deal({ dealer: HUMAN_SEAT, hands: ['3b', '', '3b*2'] }), HUMAN_SEAT, '3b');
      expect(seatsToAct(s)).toEqual([2]);
      expect(automaticMove(s).seat).toBe(2);
    });

    it('lets a tile go by at once, but pauses before taking one', () => {
      const s = act(contested(), HUMAN_SEAT, { type: A.PASS });
      expect(getLegalActions(s, 1).map((offer) => offer.type)).toEqual(expect.arrayContaining([A.CALL, A.PASS]));
      const move = automaticMove(s);
      // A call is held back long enough for the discard to be seen first.
      const SEEN_MS = 100;
      if (move.action.type === A.PASS) expect(move.delay).toBeLessThan(SEEN_MS);
      else expect(move.delay).toBeGreaterThan(SEEN_MS);
    });
  });
});

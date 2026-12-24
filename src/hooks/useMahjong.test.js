import { describe, it, expect } from 'vitest';
import { automaticMove, HUMAN_SEAT } from './useMahjong.js';
import { MAHJONG_PHASES } from '../game/mahjongState.js';
import { getLegalActions, seatsToAct } from '../game/mahjong.js';
import { deal, act, discard, riichi, tsumogiri } from '../game/__fixtures__/mahjongTestKit.js';

// Hands with no pairs and no neighbouring tiles: they cannot call or win.
const J1 = '147m 147p 147s 1234z';
const J2 = '258m 258p 258s 1234z';
const J3 = '369m 369p 369s 1234z';
// One tile from winning on 1p, 4p or 7p.
const READY = '234567m 23456p 88s';

// The person (seat 0, dealing) declares riichi; the others each draw and throw
// a 9, and the turn comes back round with `ourDraw` in hand.
function backRoundInRiichi(ourDraw) {
  let s = riichi(deal({ hands: [READY, J1, J2, J3], draws: `1s 9m 9p 9s ${ourDraw}` }), HUMAN_SEAT, '1s');
  for (let i = 0; i < 3; i++) s = tsumogiri(s);
  return s;
}

describe('what the table does on its own', () => {
  it('leaves a person\'s turn to the person', () => {
    const s = deal({ hands: [READY, J1, J2, J3], draws: '9m' });
    expect(s.turn).toBe(HUMAN_SEAT);
    expect(automaticMove(s)).toBeNull();
  });

  it('plays a computer player\'s turn', () => {
    const s = tsumogiri(deal({ hands: [READY, J1, J2, J3], draws: '9m 9p' }));
    expect(s.turn).toBe(1);
    const move = automaticMove(s);
    expect(move.seat).toBe(1);
    expect(getLegalActions(s, 1)).toContainEqual(move.action);
    expect(move.delay).toBeGreaterThan(0);
  });

  it('throws the drawn tile for a person in riichi with nothing to decide', () => {
    const s = backRoundInRiichi('9s');
    expect(automaticMove(s)).toMatchObject({ seat: HUMAN_SEAT, action: { type: 'discard', tile: s.drawn } });
  });

  it('leaves a winning draw in riichi to the person', () => {
    expect(automaticMove(backRoundInRiichi('4p'))).toBeNull();
  });

  it('does nothing once the hand is over', () => {
    const s = act(backRoundInRiichi('4p'), HUMAN_SEAT, 'tsumo');
    expect(s.phase).toBe(MAHJONG_PHASES.HAND_OVER);
    expect(automaticMove(s)).toBeNull();
  });

  describe('when a discard can be claimed', () => {
    // Seat 3 throws a 5m. The person could chi it; seat 1 could pon it, and a
    // pon outranks a chi.
    const contested = () => discard(
      deal({
        dealer: 3,
        hands: ['34m 19p 19s 1234567z', '05m 147p 147s 1234z 9p', J2, '5m 147m 147p 147s 123z'],
        draws: '9m',
      }, { dealer: 3 }),
      3, '5m',
    );

    it('waits for the person before any computer player answers', () => {
      const s = contested();
      expect(s.phase).toBe(MAHJONG_PHASES.CALLS);
      expect(seatsToAct(s)).toEqual([HUMAN_SEAT, 1]);
      expect(automaticMove(s)).toBeNull();
    });

    it('lets the computer players answer once the person has', () => {
      const s = act(contested(), HUMAN_SEAT, 'pass');
      expect(s.phase).toBe(MAHJONG_PHASES.CALLS);
      const move = automaticMove(s);
      expect(move.seat).toBe(1);
      expect(getLegalActions(s, 1)).toContainEqual(move.action);
    });

    it('answers without waiting when no person is involved', () => {
      // The person throws a 9m that only seat 2 can pon.
      const s = discard(deal({ hands: [READY, J1, '99m 258p 258s 12345z', J3], draws: '9m' }), HUMAN_SEAT, '9m');
      expect(seatsToAct(s)).toEqual([2]);
      expect(automaticMove(s).seat).toBe(2);
    });
  });
});

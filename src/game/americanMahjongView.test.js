import { describe, it, expect } from 'vitest';
import {
  sideOf, sidePhrase, groupName, formatScore, handLabel, discardTally, tableTalk,
  charlestonPrompt, passButtonLabel, closestFor, awayLabel, handInWords, resultSummary,
  placeWord, recordLine, winningGroups,
} from './americanMahjongView.js';
import { AMERICAN_ACTIONS as A } from './americanMahjongState.js';
import { getLegalActions } from './americanMahjong.js';
import { cardHand } from './americanMahjongCard.js';
import {
  deal, act, discard, passAny, throwAway, kindOf,
} from './__fixtures__/americanMahjongTestKit.js';

describe('wording', () => {
  it('places the other seats round the viewer', () => {
    expect([0, 1, 2, 3].map((seat) => sideOf(seat, 0))).toEqual([0, 1, 2, 3]);
    expect(sideOf(0, 3)).toBe(1);
    expect(sideOf(1, 3)).toBe(2);
    expect(sidePhrase(1)).toBe('on your right');
    expect(sidePhrase(2)).toBe('opposite you');
    expect(sidePhrase(3)).toBe('on your left');
  });

  it('names groups and scores', () => {
    expect([3, 4, 5, 6].map(groupName)).toEqual(['pung', 'kong', 'quint', 'sextet']);
    expect(formatScore(0)).toBe('0');
    expect(formatScore(125)).toBe('+125');
    expect(formatScore(-50)).toBe('\u221250');
    expect(formatScore(1200)).toBe('+1,200');
    expect(awayLabel(0)).toBe('Mah Jongg');
    expect(awayLabel(1)).toBe('1 tile away');
    expect(awayLabel(4)).toBe('4 tiles away');
    expect(placeWord(1)).toBe('first');
    expect(placeWord(4)).toBe('fourth');
    expect(recordLine({ games: 1, places: [1, 0, 0, 0] })).toBe('1 game played · first place 1 time');
    expect(recordLine({ games: 5, places: [2, 1, 1, 1] })).toBe('5 games played · first place 2 times');
  });

  it('reads a card hand aloud without the suit letters', () => {
    expect(handInWords(cardHand('R3'))).toBe(
      `Runs: FF 1111 2222 3333. Any 3 numbers in a row, three suits. Exposed, ${cardHand('R3').value}.`,
    );
    expect(handInWords(cardHand('S1'))).toBe(`Singles & Pairs: NN EE WW SS DD DD DD. Concealed, ${cardHand('S1').value}.`);
  });
});

describe('the table', () => {
  it('labels the hand', () => {
    expect(handLabel(deal({}, { hands: 8 }))).toBe('Hand 1 of 8');
  });

  it('tallies the discards, the one on offer included', () => {
    let state = deal({ hands: ['3b 9d', '', '3b*2'] });
    expect(discardTally(state).every((n) => n === 0)).toBe(true);
    state = discard(state, 0, '3b');
    expect(state.pending).not.toBeNull();
    expect(discardTally(state)[kindOf('3b')]).toBe(1);
    state = act(state, 2, { type: A.CALL, size: 3 });
    expect(discardTally(state)[kindOf('3b')]).toBe(0);
  });

  it('says what just happened', () => {
    let state = deal({ hands: ['3b 9d', '', '3b J*2 E', '3b'], draws: '1d' });
    expect(tableTalk(state, 0)).toBe('East starts');
    state = discard(state, 0, '3b');
    expect(tableTalk(state, 0)).toBe('You threw 3 Bam');
    expect(tableTalk(state, 2)).toBe('P0 threw 3 Bam');
    state = act(state, 2, { type: A.CALL, size: 3 });
    expect(tableTalk(state, 0)).toBe('P2 called 3 Bam for a pung');
    state = discard(state, 2, 'E');
    expect(tableTalk(state, 0)).toBe('P2 threw East');
    const offer = getLegalActions(state, 3).find((a) => a.type === A.EXCHANGE);
    state = act(state, 3, offer);
    expect(tableTalk(state, 0)).toBe('P3 swapped 3 Bam for a joker');
    expect(tableTalk(deal({}, { charleston: true }), 0)).toBe('');
  });

  it('finds the hands nearest a rack', () => {
    const state = deal({ hands: ['F*2 1c*4 2b*4 3d*2'] });
    const list = closestFor(state, 0, 3);
    expect(list).toHaveLength(3);
    expect(list[0].hand.id).toBe('R3');
    expect(list[0].away).toBe(2);
  });
});

describe('the Charleston prompt', () => {
  const start = () => deal({}, { charleston: true });
  const prompt = (state, seat = 0) => charlestonPrompt(state, seat, getLegalActions(state, seat));

  it('says where the tiles go', () => {
    let state = start();
    expect(prompt(state)).toEqual({
      title: 'First Charleston', detail: 'Pass 3 tiles to P1, on your right. Jokers stay.', waiting: false,
    });
    state = passAny(state);
    expect(prompt(state).detail).toBe('Pass 3 tiles to P2, opposite you. Jokers stay.');
    state = passAny(state);
    expect(prompt(state).detail).toMatch(/^Pass 3 tiles to P3, on your left\. Jokers stay\. You may pick fewer/);
  });

  it('waits once the seat has chosen', () => {
    const state = act(start(), 0, { type: A.PASS_TILES, tileIds: getLegalActions(start(), 0)[0].tileIds.slice(0, 3) });
    expect(prompt(state)).toMatchObject({ waiting: true, detail: 'Waiting for the others…' });
  });

  it('asks about a second Charleston and the courtesy pass', () => {
    let state = passAny(passAny(passAny(start())));
    expect(prompt(state).title).toBe('Go round again?');
    for (const seat of [0, 1, 2, 3]) state = act(state, seat, { type: A.VOTE, again: true });
    expect(prompt(state).title).toBe('Second Charleston');
    state = passAny(passAny(passAny(state)));
    expect(prompt(state)).toMatchObject({ title: 'Courtesy pass' });
    expect(prompt(state).detail).toMatch(/swap with P2, opposite you/);
    for (const seat of [0, 1, 2, 3]) state = act(state, seat, { type: A.OFFER, count: 2 });
    expect(prompt(state).detail).toBe('Choose 2 tiles to swap with P2, opposite you.');
  });

  it('labels the pass button', () => {
    expect(passButtonLabel({ min: 3, max: 3 }, 2)).toBe('Pass 3');
    expect(passButtonLabel({ min: 0, max: 3 }, 3)).toBe('Pass 3');
    expect(passButtonLabel({ min: 0, max: 3 }, 2)).toBe('Pass 2 + 1 blind');
    expect(passButtonLabel({ min: 0, max: 3 }, 0)).toBe('Pass 3 blind');
    expect(passButtonLabel({ min: 1, max: 1 }, 0)).toBe('Pass 1');
  });
});

describe('the result', () => {
  it('describes a win on a discard', () => {
    let state = deal({ hands: ['3d', '', '', 'F*2 1c*4 2b*4 3d*3'] });
    state = act(discard(state, 0, '3d'), 3, { type: A.MAHJONG });
    expect(resultSummary(state, 0)).toEqual({
      headline: 'P3 wins',
      how: 'You threw the last tile and pay double. No jokers in the hand: every payment is doubled.',
      hand: cardHand('R3'),
    });
    expect(resultSummary(state, 3).headline).toBe('Mah Jongg! You win');
    expect(resultSummary(state, 3).how).toMatch(/^P0 threw the last tile and pays double/);
    expect(tableTalk(state, 0)).toBe('P3 called Mah Jongg');
  });

  it('lays the winning tiles out group by group, jokers where they stand in', () => {
    let state = deal({ hands: ['1c 3d', '', 'F*2 1c*2 J 2b*3 J 3d*3 E'], draws: '9d 8d 7d' });
    state = act(discard(state, 0, '1c'), 2, { type: A.CALL, size: 4 });
    state = throwAway(discard(state, 2, 'E'), 3);
    state = act(discard(state, 0, '3d'), 2, { type: A.MAHJONG });
    const groups = winningGroups(state);
    expect(groups.map((group) => group.tiles.map((tile) => tile.kind))).toEqual([
      [kindOf('F'), kindOf('F')],
      [kindOf('1c'), kindOf('1c'), kindOf('1c'), kindOf('J')],
      [kindOf('2b'), kindOf('2b'), kindOf('2b'), kindOf('J')],
      [kindOf('3d'), kindOf('3d'), kindOf('3d'), kindOf('3d')],
    ]);
    expect(groups.map((group) => group.exposed)).toEqual([false, true, false, false]);
    expect(new Set(groups.flatMap((group) => group.tiles.map((tile) => tile.id))).size).toBe(14);
  });

  it('describes a win from the wall', () => {
    let state = deal({ hands: ['', 'F*2 1c*4 2b*3 J 3d*3'], draws: '3d' });
    state = act(throwAway(state, 0), 1, { type: A.MAHJONG });
    expect(resultSummary(state, 0).how).toBe('P1 picked the last tile from the wall: everyone pays double.');
  });

  it('describes a wall game', () => {
    let state = deal();
    state = { ...state, wall: [] };
    state = act(state, 0, { type: A.DISCARD, tileId: state.hands[0][0].id });
    expect(resultSummary(state, 0).headline).toBe('Wall game');
    expect(tableTalk(state, 0)).toBe('The wall is gone: nobody wins');
  });
});

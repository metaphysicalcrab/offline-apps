import { describe, it, expect, test } from 'vitest';
import {
  BACCARAT_BETS,
  BACCARAT_PAYOUTS,
  baccaratValue,
  handTotal,
  playRound,
  resolveBet,
} from './baccarat.js';

// Rank whose baccarat value is the given 0-9 digit ('10' stands in for 0).
const RANK_FOR_VALUE = ['10', 'A', '2', '3', '4', '5', '6', '7', '8', '9'];

let nextId = 0;

function card(rank, suit = '♠') {
  return { rank, suit, id: nextId++ };
}

// Builds a shoe from ranks listed in DEAL order. dealCard pops from the END
// of the array, so the list is reversed to place the first-dealt card last.
function riggedShoe(ranksInDealOrder) {
  return ranksInDealOrder.map((rank) => card(rank)).reverse();
}

describe('baccaratValue', () => {
  it('counts an ace as 1', () => {
    expect(baccaratValue(card('A'))).toBe(1);
  });

  it('counts pip cards 2-9 at face value', () => {
    for (let v = 2; v <= 9; v++) {
      expect(baccaratValue(card(String(v)))).toBe(v);
    }
  });

  it('counts 10, J, Q, K as 0', () => {
    for (const rank of ['10', 'J', 'Q', 'K']) {
      expect(baccaratValue(card(rank))).toBe(0);
    }
  });
});

describe('handTotal', () => {
  it('sums values mod 10 (A+9+K = 10 -> 0)', () => {
    expect(handTotal([card('A'), card('9'), card('K')])).toBe(0);
  });

  it('keeps totals under 10 unchanged', () => {
    expect(handTotal([card('2'), card('5')])).toBe(7);
  });

  it('drops the tens digit', () => {
    expect(handTotal([card('7'), card('8')])).toBe(5);
  });

  it('returns 0 for an empty hand', () => {
    expect(handTotal([])).toBe(0);
  });
});

describe('playRound - deal order', () => {
  it('deals player, banker, player, banker from the end of the shoe', () => {
    // Player stands on 7, banker stands on 6 — no third cards to worry about.
    const shoe = riggedShoe(['3', '2', '4', '4']);
    // dealCard pops from the end, so cards leave in index order 3, 2, 1, 0.
    const round = playRound(shoe);

    expect(round.playerCards.map((c) => c.id)).toEqual([shoe[3].id, shoe[1].id]);
    expect(round.bankerCards.map((c) => c.id)).toEqual([shoe[2].id, shoe[0].id]);
    expect(round.playerTotal).toBe(7);
    expect(round.bankerTotal).toBe(6);
  });
});

describe('playRound - naturals', () => {
  it('stops immediately on a player natural 9', () => {
    // Player 4+5 = 9, banker 2+3 = 5 — banker would draw, but the natural stops play.
    const round = playRound(riggedShoe(['4', '2', '5', '3', 'K', 'K']));
    expect(round.playerCards).toHaveLength(2);
    expect(round.bankerCards).toHaveLength(2);
    expect(round.playerTotal).toBe(9);
    expect(round.bankerTotal).toBe(5);
    expect(round.outcome).toBe(BACCARAT_BETS.PLAYER);
    expect(round.shoe).toHaveLength(2);
  });

  it('stops immediately on a banker natural 8', () => {
    // Player 2+3 = 5 would normally draw, but the banker natural ends the round.
    const round = playRound(riggedShoe(['2', '3', '3', '5', 'K', 'K']));
    expect(round.playerCards).toHaveLength(2);
    expect(round.bankerCards).toHaveLength(2);
    expect(round.playerTotal).toBe(5);
    expect(round.bankerTotal).toBe(8);
    expect(round.outcome).toBe(BACCARAT_BETS.BANKER);
    expect(round.shoe).toHaveLength(2);
  });

  it('resolves natural vs natural without drawing', () => {
    // Player 4+5 = 9, banker 10+9 = 9.
    const round = playRound(riggedShoe(['4', '10', '5', '9', 'K', 'K']));
    expect(round.playerCards).toHaveLength(2);
    expect(round.bankerCards).toHaveLength(2);
    expect(round.outcome).toBe(BACCARAT_BETS.TIE);
  });
});

describe('playRound - player third-card rule', () => {
  // Player 10 + rankFor(t) gives total t; banker 2+5 = 7 always stands.
  test.each([0, 1, 2, 3, 4, 5])('player draws on total %i', (t) => {
    const round = playRound(riggedShoe(['10', '2', RANK_FOR_VALUE[t], '5', 'K', 'K']));
    expect(round.playerCards).toHaveLength(3);
  });

  test.each([6, 7])('player stands on total %i', (t) => {
    const round = playRound(riggedShoe(['10', '2', RANK_FOR_VALUE[t], '5', 'K', 'K']));
    expect(round.playerCards).toHaveLength(2);
  });
});

describe('playRound - banker rule when player stands', () => {
  // Player 10+6 = 6 stands; banker 10 + rankFor(b) gives total b.
  test.each([0, 1, 2, 3, 4, 5])('banker draws on total %i', (b) => {
    const round = playRound(riggedShoe(['10', '10', '6', RANK_FOR_VALUE[b], 'K', 'K']));
    expect(round.playerCards).toHaveLength(2);
    expect(round.bankerCards).toHaveLength(3);
  });

  test.each([6, 7])('banker stands on total %i', (b) => {
    const round = playRound(riggedShoe(['10', '10', '6', RANK_FOR_VALUE[b], 'K', 'K']));
    expect(round.playerCards).toHaveLength(2);
    expect(round.bankerCards).toHaveLength(2);
  });
});

describe('playRound - banker tableau after a player draw', () => {
  // For each banker total, the set of player third-card values on which the
  // banker draws. Written out independently of the engine's own table.
  const DRAWS_ON = {
    0: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
    1: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
    2: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
    3: [0, 1, 2, 3, 4, 5, 6, 7, 9],
    4: [2, 3, 4, 5, 6, 7],
    5: [4, 5, 6, 7],
    6: [6, 7],
    7: [],
  };

  const cases = [];
  for (let b = 0; b <= 7; b++) {
    for (let t = 0; t <= 9; t++) {
      cases.push([b, t, DRAWS_ON[b].includes(t)]);
    }
  }

  test.each(cases)('banker %i vs player third %i -> draws: %s', (b, t, draws) => {
    // Player 2+3 = 5 always draws; player's third card carries value t.
    // Banker 10 + rankFor(b) gives total b (never a natural, since b <= 7).
    const shoe = riggedShoe(['2', '10', '3', RANK_FOR_VALUE[b], RANK_FOR_VALUE[t], '9']);
    const round = playRound(shoe);
    expect(round.playerCards).toHaveLength(3);
    expect(round.bankerCards).toHaveLength(draws ? 3 : 2);
  });
});

describe('playRound - outcomes', () => {
  it('awards the win to the higher total', () => {
    // Player 4+3 = 7 stands; banker 10+6 = 6 stands.
    const playerWin = playRound(riggedShoe(['4', '10', '3', '6', 'K', 'K']));
    expect(playerWin.outcome).toBe(BACCARAT_BETS.PLAYER);

    // Player 10+6 = 6 stands; banker 3+4 = 7 stands.
    const bankerWin = playRound(riggedShoe(['10', '3', '6', '4', 'K', 'K']));
    expect(bankerWin.outcome).toBe(BACCARAT_BETS.BANKER);
  });

  it('returns tie on equal totals', () => {
    // Player 10+6 = 6 stands; banker 3+3 = 6 stands.
    const round = playRound(riggedShoe(['10', '3', '6', '3', 'K', 'K']));
    expect(round.playerTotal).toBe(6);
    expect(round.bankerTotal).toBe(6);
    expect(round.outcome).toBe(BACCARAT_BETS.TIE);
  });
});

describe('playRound - shoe handling', () => {
  it('does not mutate the input shoe', () => {
    const shoe = riggedShoe(['2', '10', '3', '4', '5', '6', '7', '8']);
    const snapshot = JSON.parse(JSON.stringify(shoe));
    const round = playRound(shoe);
    expect(shoe).toEqual(snapshot);
    expect(round.shoe).not.toBe(shoe);
  });

  it('returns the shoe minus exactly the dealt cards', () => {
    const shoe = riggedShoe(['2', '10', '3', '4', '5', '6', '7', '8']);
    const round = playRound(shoe);
    const consumed = round.playerCards.length + round.bankerCards.length;
    expect(round.shoe).toHaveLength(shoe.length - consumed);
    expect(round.shoe).toEqual(shoe.slice(0, shoe.length - consumed));
  });
});

describe('resolveBet', () => {
  test.each([
    // [betType, amount, outcome, expected]
    [BACCARAT_BETS.PLAYER, 100, BACCARAT_BETS.PLAYER, 200],
    [BACCARAT_BETS.PLAYER, 100, BACCARAT_BETS.BANKER, 0],
    [BACCARAT_BETS.PLAYER, 100, BACCARAT_BETS.TIE, 100],
    [BACCARAT_BETS.BANKER, 100, BACCARAT_BETS.BANKER, 195],
    [BACCARAT_BETS.BANKER, 100, BACCARAT_BETS.PLAYER, 0],
    [BACCARAT_BETS.BANKER, 100, BACCARAT_BETS.TIE, 100],
    [BACCARAT_BETS.TIE, 25, BACCARAT_BETS.TIE, 225],
    [BACCARAT_BETS.TIE, 25, BACCARAT_BETS.PLAYER, 0],
    [BACCARAT_BETS.TIE, 25, BACCARAT_BETS.BANKER, 0],
  ])('%s bet of %i on outcome %s returns %i', (betType, amount, outcome, expected) => {
    expect(resolveBet(betType, amount, outcome)).toBe(expected);
  });

  it('exposes the standard payout table', () => {
    expect(BACCARAT_PAYOUTS).toEqual({ player: 1, banker: 0.95, tie: 8 });
  });
});

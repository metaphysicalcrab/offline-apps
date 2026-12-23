import { describe, it, expect } from 'vitest';
import { blackjackReducer, createInitialState } from './useBlackjack.js';
import { BLACKJACK_CONFIG, GAME_PHASE, HAND_STATUS } from '../constants.js';

const card = (rank, suit = '♠', id = Math.random()) => ({ rank, suit, id });

function tableOf(names) {
  let state = createInitialState({ config: BLACKJACK_CONFIG, initialChips: 1000 });
  state = blackjackReducer(state, { type: 'SET_PLAYER_IDENTITY', playerIndex: 0, id: 'host', name: names[0] });
  names.slice(1).forEach((name, i) => {
    state = blackjackReducer(state, { type: 'ADD_PLAYER', name, id: `p-${i}` });
  });
  return state;
}

// A dealt table sitting on an insurance offer (dealer shows an Ace).
function insuranceTable(names, { dealerHole = '9' } = {}) {
  const base = tableOf(names);
  return {
    ...base,
    phase: GAME_PHASE.INSURANCE,
    dealer: { cards: [card('A'), card(dealerHole)], hidden: true },
    players: base.players.map((p) => ({
      ...p,
      chips: 900,
      hands: [{ cards: [card('8'), card('7')], bet: 100, status: HAND_STATUS.PLAYING, isDoubled: false, insuranceBet: 0 }],
    })),
    insuranceDecided: [],
  };
}

describe('PLACE_BET', () => {
  it('sets, replaces and clears a bet during betting', () => {
    let state = tableOf(['Hank']);
    state = blackjackReducer(state, { type: 'PLACE_BET', playerIndex: 0, amount: 137 });
    expect(state.players[0].hands[0].bet).toBe(137);
    state = blackjackReducer(state, { type: 'PLACE_BET', playerIndex: 0, amount: 25 });
    expect(state.players[0].hands[0].bet).toBe(25);
    state = blackjackReducer(state, { type: 'PLACE_BET', playerIndex: 0, amount: 0 });
    expect(state.players[0].hands[0].bet).toBe(0);
  });

  it('rejects bets that are over the stack, negative, fractional or not numbers', () => {
    const state = tableOf(['Hank']);
    for (const amount of [1001, -5, 12.5, '25', NaN, undefined]) {
      expect(blackjackReducer(state, { type: 'PLACE_BET', playerIndex: 0, amount })).toBe(state);
    }
  });

  it('ignores a bet for a seat that does not exist', () => {
    const state = tableOf(['Hank']);
    expect(blackjackReducer(state, { type: 'PLACE_BET', playerIndex: 3, amount: 25 })).toBe(state);
  });

  it('cannot touch a hand once the cards are out', () => {
    // A guest's chip tap that crosses the host's Deal on the wire used to
    // replace their dealt hand with an empty one.
    let state = tableOf(['Hank', 'Gina']);
    state = blackjackReducer(state, { type: 'PLACE_BET', playerIndex: 0, amount: 25 });
    state = blackjackReducer(state, { type: 'PLACE_BET', playerIndex: 1, amount: 100 });
    state = blackjackReducer(state, { type: 'DEAL' });
    expect(state.phase).not.toBe(GAME_PHASE.BETTING);
    const after = blackjackReducer(state, { type: 'PLACE_BET', playerIndex: 1, amount: 5 });
    expect(after).toBe(state);
    expect(after.players[1].hands[0].cards).toHaveLength(2);
    expect(after.players[1].hands[0].bet).toBe(100);
  });
});

describe('seats', () => {
  it('names and tags a seat without disturbing the rest of it', () => {
    const state = tableOf(['Hank']);
    expect(state.players[0]).toMatchObject({ id: 'host', name: 'Hank', chips: 1000 });
    // Missing name keeps the existing one; unknown seat is a no-op.
    const tagged = blackjackReducer(state, { type: 'SET_PLAYER_IDENTITY', playerIndex: 0, id: 'host' });
    expect(tagged.players[0].name).toBe('Hank');
    expect(blackjackReducer(state, { type: 'SET_PLAYER_IDENTITY', playerIndex: 9, id: 'x' })).toBe(state);
  });

  it('seats a returning guest with the stack they left with', () => {
    const state = tableOf(['Hank']);
    const back = blackjackReducer(state, { type: 'ADD_PLAYER', name: 'Gina', id: 'p-9', chips: 1250 });
    expect(back.players[1]).toMatchObject({ id: 'p-9', name: 'Gina', chips: 1250 });
    const fresh = blackjackReducer(state, { type: 'ADD_PLAYER', name: 'Gus', id: 'p-8' });
    expect(fresh.players[1].chips).toBe(BLACKJACK_CONFIG.startingChips);
    // A busted-out returner really does come back with nothing.
    const broke = blackjackReducer(state, { type: 'ADD_PLAYER', name: 'Bo', id: 'p-7', chips: 0 });
    expect(broke.players[1].chips).toBe(0);
  });

  it('does not seat the same guest twice', () => {
    const state = tableOf(['Hank', 'Gina']);
    expect(blackjackReducer(state, { type: 'ADD_PLAYER', name: 'Gina', id: 'p-0' })).toBe(state);
  });
});

describe('SYNC_STATE / RESET (multiplayer guest)', () => {
  it('adopts the host\'s table rules along with the rest of the state', () => {
    const guest = createInitialState({ config: BLACKJACK_CONFIG, initialChips: 500 });
    const hostConfig = { ...BLACKJACK_CONFIG, deckCount: 2, surrenderAllowed: !BLACKJACK_CONFIG.surrenderAllowed };
    const hostState = { ...tableOf(['Hank', 'Gina']), config: hostConfig };
    const synced = blackjackReducer(guest, { type: 'SYNC_STATE', state: hostState });
    expect(synced.config).toEqual(hostConfig);
    expect(synced.players.map((p) => p.name)).toEqual(['Hank', 'Gina']);
  });

  it('goes back to the guest\'s own rules and bankroll on leaving', () => {
    const hostState = { ...tableOf(['Hank', 'Gina']), config: { ...BLACKJACK_CONFIG, deckCount: 2 } };
    const synced = blackjackReducer(
      createInitialState({ config: BLACKJACK_CONFIG, initialChips: 500 }),
      { type: 'SYNC_STATE', state: hostState },
    );
    const left = blackjackReducer(synced, { type: 'RESET', initialChips: 500, config: BLACKJACK_CONFIG });
    expect(left.config).toEqual(BLACKJACK_CONFIG);
    expect(left.players).toHaveLength(1);
    expect(left.players[0]).toMatchObject({ name: 'You', chips: 500 });
  });
});

describe('insurance at a shared table', () => {
  it('waits for every human — one "no thanks" does not close the offer', () => {
    const state = insuranceTable(['Hank', 'Gina', 'Gus']);
    const afterGina = blackjackReducer(state, { type: 'DECLINE_INSURANCE', playerIndex: 1 });
    expect(afterGina.phase).toBe(GAME_PHASE.INSURANCE);
    expect(afterGina.insuranceDecided).toEqual([1]);

    const afterHank = blackjackReducer(afterGina, { type: 'TAKE_INSURANCE', playerIndex: 0 });
    expect(afterHank.phase).toBe(GAME_PHASE.INSURANCE);
    expect(afterHank.players[0].hands[0].insuranceBet).toBe(50);
    expect(afterHank.players[0].chips).toBe(850);

    const afterGus = blackjackReducer(afterHank, { type: 'DECLINE_INSURANCE', playerIndex: 2 });
    expect(afterGus.phase).toBe(GAME_PHASE.PLAYER_TURN);
    expect(afterGus.insuranceDecided).toEqual([]);
    // Only the player who asked for it is insured.
    expect(afterGus.players.map((p) => p.hands[0].insuranceBet)).toEqual([50, 0, 0]);
  });

  it('counts each player\'s answer once', () => {
    const state = insuranceTable(['Hank', 'Gina']);
    const once = blackjackReducer(state, { type: 'TAKE_INSURANCE', playerIndex: 1 });
    const twice = blackjackReducer(once, { type: 'TAKE_INSURANCE', playerIndex: 1 });
    expect(twice).toBe(once);
    expect(twice.players[1].chips).toBe(850); // charged once
    // ...and they can't change their mind into a decline either.
    expect(blackjackReducer(once, { type: 'DECLINE_INSURANCE', playerIndex: 1 })).toBe(once);
  });

  it('a seatless decline closes the offer for everyone still deciding', () => {
    const state = insuranceTable(['Hank', 'Gina', 'Gus']);
    const insured = blackjackReducer(state, { type: 'TAKE_INSURANCE', playerIndex: 2 });
    const closed = blackjackReducer(insured, { type: 'DECLINE_INSURANCE' });
    expect(closed.phase).toBe(GAME_PHASE.PLAYER_TURN);
    expect(closed.players.map((p) => p.hands[0].insuranceBet)).toEqual([0, 0, 50]);
  });

  it('goes straight to the dealer when the peek finds a natural', () => {
    const state = insuranceTable(['Hank', 'Gina'], { dealerHole: 'K' });
    const one = blackjackReducer(state, { type: 'DECLINE_INSURANCE', playerIndex: 0 });
    expect(one.phase).toBe(GAME_PHASE.INSURANCE);
    const both = blackjackReducer(one, { type: 'DECLINE_INSURANCE', playerIndex: 1 });
    expect(both.phase).toBe(GAME_PHASE.DEALER_TURN);
  });

  it('never waits on NPCs, so a solo decision still settles it', () => {
    let state = insuranceTable(['You']);
    state = { ...state, players: [...state.players, { ...state.players[0], name: 'Bot', id: null, isNPC: true }] };
    expect(blackjackReducer(state, { type: 'TAKE_INSURANCE', playerIndex: 0 }).phase).toBe(GAME_PHASE.PLAYER_TURN);
    expect(blackjackReducer(state, { type: 'DECLINE_INSURANCE' }).phase).toBe(GAME_PHASE.PLAYER_TURN);
  });

  it('ignores insurance answers outside the insurance phase, and a take with no seat', () => {
    const betting = tableOf(['Hank', 'Gina']);
    expect(blackjackReducer(betting, { type: 'TAKE_INSURANCE', playerIndex: 0 })).toBe(betting);
    expect(blackjackReducer(betting, { type: 'DECLINE_INSURANCE' })).toBe(betting);
    const offer = insuranceTable(['Hank', 'Gina']);
    expect(blackjackReducer(offer, { type: 'TAKE_INSURANCE' })).toBe(offer);
  });
});

// A table mid-hand: every seat has two cards and it's seat 0's turn.
function playTable(names, hands) {
  const base = tableOf(names);
  return {
    ...base,
    phase: GAME_PHASE.PLAYER_TURN,
    currentPlayerIndex: 0,
    dealer: { cards: [card('9'), card('7')], hidden: true },
    players: base.players.map((p, i) => ({
      ...p,
      chips: 900,
      activeHandIndex: 0,
      hands: [{ cards: hands[i].map((r) => card(r)), bet: 100, status: HAND_STATUS.PLAYING, isDoubled: false, insuranceBet: 0 }],
    })),
  };
}
const act = (type, playerIndex, handIndex = 0) => ({ type, playerIndex, handIndex });

describe('play actions are only legal on your own turn', () => {
  it('ignores a seat acting out of turn', () => {
    const state = playTable(['Hank', 'Gina'], [['10', '6'], ['10', '7']]);
    for (const type of ['HIT', 'STAND', 'DOUBLE', 'SURRENDER']) {
      expect(blackjackReducer(state, act(type, 1))).toBe(state);
    }
  });

  it('ignores a second tap that arrives after the turn has moved on', () => {
    // Two Stands from the same guest land back to back: the first ends their
    // turn, the second must not stand the next player's hand for them.
    const state = playTable(['Hank', 'Gina', 'Gus'], [['10', '6'], ['10', '7'], ['10', '5']]);
    const once = blackjackReducer(state, act('STAND', 0));
    expect(once.currentPlayerIndex).toBe(1);
    const twice = blackjackReducer(once, act('STAND', 0));
    expect(twice).toBe(once);
    expect(twice.players[1].hands[0].status).toBe(HAND_STATUS.PLAYING);
  });

  it('cannot re-stand a busted hand into a winner', () => {
    // Bust on a hit, then a stray Stand arrives while the dealer is playing.
    let state = playTable(['Hank'], [['10', '6']]);
    state = { ...state, shoe: [card('K')] }; // next card busts
    const bust = blackjackReducer(state, act('HIT', 0));
    expect(bust.players[0].hands[0].status).toBe(HAND_STATUS.BUST);
    expect(bust.phase).toBe(GAME_PHASE.DEALER_TURN);
    const stray = blackjackReducer(bust, act('STAND', 0));
    expect(stray).toBe(bust);
    expect(stray.players[0].hands[0].status).toBe(HAND_STATUS.BUST);
  });

  it('cannot restart a finished round', () => {
    // A late action during the results screen used to push the phase back to
    // the dealer's turn, replaying the dealer and paying everyone twice.
    const over = { ...playTable(['Hank', 'Gina'], [['10', '8'], ['10', '7']]), phase: GAME_PHASE.ROUND_OVER };
    for (const type of ['HIT', 'STAND', 'DOUBLE', 'SPLIT', 'SURRENDER']) {
      expect(blackjackReducer(over, act(type, 0))).toBe(over);
      expect(blackjackReducer(over, act(type, 1))).toBe(over);
    }
  });

  it('does not crash on a split with no cards on the table', () => {
    const betting = tableOf(['Hank', 'Gina']);
    expect(blackjackReducer(betting, act('SPLIT', 1))).toBe(betting);
    expect(blackjackReducer(betting, { type: 'SPLIT' })).toBe(betting);
  });

  it('refuses moves the rules do not offer right now', () => {
    const state = playTable(['Hank'], [['10', '6']]);
    expect(blackjackReducer(state, act('SPLIT', 0))).toBe(state); // not a pair
    // After a hit, the hand has three cards: no doubling any more.
    const hit = blackjackReducer({ ...state, shoe: [card('2')] }, act('HIT', 0));
    expect(hit.players[0].hands[0].cards).toHaveLength(3);
    expect(blackjackReducer(hit, act('DOUBLE', 0))).toBe(hit);
  });

  it('ignores an action aimed at the wrong split hand', () => {
    const state = playTable(['Hank'], [['8', '8']]);
    const split = blackjackReducer({ ...state, shoe: [card('3'), card('2')] }, act('SPLIT', 0));
    expect(split.players[0].hands).toHaveLength(2);
    expect(split.players[0].activeHandIndex).toBe(0);
    // Hand 1 isn't up yet.
    expect(blackjackReducer(split, act('STAND', 0, 1))).toBe(split);
    const first = blackjackReducer(split, act('STAND', 0, 0));
    expect(first.players[0].activeHandIndex).toBe(1);
    // ...and a repeat of that same Stand doesn't finish hand 1 as well.
    expect(blackjackReducer(first, act('STAND', 0, 0))).toBe(first);
  });

  it('still plays a normal turn', () => {
    const state = playTable(['Hank', 'Gina'], [['10', '6'], ['10', '7']]);
    const stood = blackjackReducer(state, act('STAND', 0));
    expect(stood.players[0].hands[0].status).toBe(HAND_STATUS.STAND);
    expect(stood.currentPlayerIndex).toBe(1);
    const doubled = blackjackReducer({ ...stood, shoe: [card('2')] }, act('DOUBLE', 1));
    expect(doubled.players[1].hands[0]).toMatchObject({ bet: 200, isDoubled: true });
    expect(doubled.phase).toBe(GAME_PHASE.DEALER_TURN);
  });
});

describe('actions addressed by seat id (sent on a remote player\'s behalf)', () => {
  it('lands on that player even when the seats have shifted since the host looked them up', () => {
    // Hank, Gina, Gus. The host found Gus at index 2; Gina is removed in the
    // same tick, before Gus's bet is applied.
    let state = tableOf(['Hank', 'Gina', 'Gus']);
    state = blackjackReducer(state, { type: 'REMOVE_PLAYER', id: 'p-0' });
    state = blackjackReducer(state, { type: 'PLACE_BET', playerIndex: 2, seatId: 'p-1', amount: 75 });
    expect(state.players.map((p) => [p.name, p.hands[0]?.bet || 0])).toEqual([['Hank', 0], ['Gus', 75]]);
  });

  it('does not land on a neighbour when the index now belongs to someone else', () => {
    // The host found Gina at index 1; Gina is removed, so index 1 is now Gus.
    let state = tableOf(['Hank', 'Gina', 'Gus']);
    state = blackjackReducer(state, { type: 'REMOVE_PLAYER', id: 'p-0' });
    const after = blackjackReducer(state, { type: 'PLACE_BET', playerIndex: 1, seatId: 'p-0', amount: 75 });
    expect(after).toBe(state);
    const topUp = blackjackReducer(state, { type: 'RECHARGE', playerIndex: 1, seatId: 'p-0', amount: 500 });
    expect(topUp).toBe(state);
  });

  it('applies insurance answers and top-ups to the named seat', () => {
    let state = insuranceTable(['Hank', 'Gina']);
    state = blackjackReducer(state, { type: 'TAKE_INSURANCE', playerIndex: 0, seatId: 'p-0' });
    expect(state.players[1].hands[0].insuranceBet).toBe(50);
    expect(state.players[0].hands[0].insuranceBet).toBe(0);

    let betting = tableOf(['Hank', 'Gina']);
    betting = blackjackReducer(betting, { type: 'RECHARGE', playerIndex: 0, seatId: 'p-0', amount: 250 });
    expect(betting.players.map((p) => p.chips)).toEqual([1000, 1250]);
  });

  it('still needs it to be that seat\'s turn to play', () => {
    const state = {
      ...insuranceTable(['Hank', 'Gina']),
      phase: GAME_PHASE.PLAYER_TURN,
      currentPlayerIndex: 0,
    };
    const after = blackjackReducer(state, { type: 'STAND', playerIndex: 1, handIndex: 0, seatId: 'p-0' });
    expect(after).toBe(state);
  });

  it('leaves actions without a seat id exactly as they were', () => {
    let state = tableOf(['Hank', 'Gina']);
    state = blackjackReducer(state, { type: 'PLACE_BET', playerIndex: 1, amount: 40 });
    expect(state.players[1].hands[0].bet).toBe(40);
  });
});

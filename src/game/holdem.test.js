import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  HOLDEM_PHASES,
  HOLDEM_ACTIONS,
  createHoldemGame,
  startHand,
  getLegalActions,
  applyAction,
  nextHand,
} from './holdem.js';
import { NPC_PERSONALITIES, getHoldemNPCAction } from './holdemNpc.js';

let nextId = 0;

function card(spec) {
  const suit = spec.slice(-1);
  const rank = spec.slice(0, -1);
  return { rank, suit, id: nextId++ };
}

function cards(...specs) {
  return specs.map(card);
}

function makeGame(stacks, options = {}) {
  return createHoldemGame({
    players: stacks.map((chips, i) => ({ id: `p${i}`, name: `P${i}`, chips, isNPC: false })),
    ...options,
  });
}

// Overwrites hole cards and/or the stub deck on a copy of the state.
// `deck` is given in DEAL order (flop 1-3, turn, river); the engine pops from
// the end, so it is stored reversed.
function rig(state, { holes, deck } = {}) {
  return {
    ...state,
    deck: deck ? cards(...deck).reverse() : state.deck,
    players: state.players.map((p, i) =>
      holes && holes[i] ? { ...p, hole: cards(...holes[i]) } : p
    ),
  };
}

function act(state, type, amount) {
  return applyAction(state, { type, amount });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('blinds and first action', () => {
  it('posts blinds left of the button with 3+ players', () => {
    const s = startHand(makeGame([1000, 1000, 1000]));
    expect(s.phase).toBe(HOLDEM_PHASES.PREFLOP);
    expect(s.players[1].betThisStreet).toBe(5);
    expect(s.players[2].betThisStreet).toBe(10);
    expect(s.players[0].betThisStreet).toBe(0);
    expect(s.currentBet).toBe(10);
    expect(s.pot).toBe(15);
    expect(s.currentIndex).toBe(0);
    expect(s.players.every((p) => p.hole.length === 2)).toBe(true);
    expect(s.deck.length).toBe(52 - 6);
  });

  it('heads-up: button posts SB and acts first preflop', () => {
    const s = startHand(makeGame([1000, 1000]));
    expect(s.players[0].betThisStreet).toBe(5);
    expect(s.players[1].betThisStreet).toBe(10);
    expect(s.currentIndex).toBe(0);
    expect(s.players[0].chips).toBe(995);
    expect(s.players[1].chips).toBe(990);
  });

  it('heads-up: BB acts first postflop', () => {
    let s = startHand(makeGame([1000, 1000]));
    s = act(s, HOLDEM_ACTIONS.CALL);
    expect(s.currentIndex).toBe(1);
    s = act(s, HOLDEM_ACTIONS.CHECK);
    expect(s.phase).toBe(HOLDEM_PHASES.FLOP);
    expect(s.currentIndex).toBe(1);
  });

  it('short stacks post what they have and are all-in', () => {
    const s = startHand(makeGame([1000, 3, 1000]));
    expect(s.players[1].betThisStreet).toBe(3);
    expect(s.players[1].allIn).toBe(true);
    expect(s.currentBet).toBe(10);
    expect(s.pot).toBe(13);
  });

  it('skips players with no chips when dealing', () => {
    const s = startHand(makeGame([1000, 0, 1000]));
    expect(s.players[1].sittingOut).toBe(true);
    expect(s.players[1].hole).toEqual([]);
    // Two active players: heads-up rules, button posts SB.
    expect(s.players[0].betThisStreet).toBe(5);
    expect(s.players[2].betThisStreet).toBe(10);
  });
});

describe('fold-around', () => {
  it('awards the pot to the BB without showdown when everyone folds', () => {
    let s = startHand(makeGame([1000, 1000, 1000]));
    s = act(s, HOLDEM_ACTIONS.FOLD);
    expect(s.currentIndex).toBe(1);
    s = act(s, HOLDEM_ACTIONS.FOLD);
    expect(s.phase).toBe(HOLDEM_PHASES.HAND_OVER);
    expect(s.results.winners).toEqual([2]);
    expect(s.players[2].chips).toBe(1005);
    expect(s.results.perPlayer[2]).toEqual({ index: 2, net: 5, handName: null, payout: 15 });
    expect(s.results.perPlayer[1].net).toBe(-5);
    expect(s.results.perPlayer[0].net).toBe(0);
  });
});

describe('street advancement', () => {
  it('check-around deals 3/1/1 community cards then resolves showdown', () => {
    let s = startHand(makeGame([1000, 1000]));
    s = act(s, HOLDEM_ACTIONS.CALL);
    s = act(s, HOLDEM_ACTIONS.CHECK);
    expect(s.phase).toBe(HOLDEM_PHASES.FLOP);
    expect(s.community.length).toBe(3);
    expect(s.deck.length).toBe(52 - 4 - 3);
    s = act(s, HOLDEM_ACTIONS.CHECK);
    s = act(s, HOLDEM_ACTIONS.CHECK);
    expect(s.phase).toBe(HOLDEM_PHASES.TURN);
    expect(s.community.length).toBe(4);
    s = act(s, HOLDEM_ACTIONS.CHECK);
    s = act(s, HOLDEM_ACTIONS.CHECK);
    expect(s.phase).toBe(HOLDEM_PHASES.RIVER);
    expect(s.community.length).toBe(5);
    s = act(s, HOLDEM_ACTIONS.CHECK);
    s = act(s, HOLDEM_ACTIONS.CHECK);
    expect(s.phase).toBe(HOLDEM_PHASES.HAND_OVER);
    expect(s.results).not.toBeNull();
    expect(s.results.board.length).toBe(5);
    expect(s.players[0].chips + s.players[1].chips).toBe(2000);
  });

  it('the closing call on the aggressor advances the street', () => {
    let s = startHand(makeGame([1000, 1000, 1000]));
    s = act(s, HOLDEM_ACTIONS.CALL);
    s = act(s, HOLDEM_ACTIONS.CALL);
    s = act(s, HOLDEM_ACTIONS.CHECK); // BB option closes preflop
    expect(s.phase).toBe(HOLDEM_PHASES.FLOP);
    expect(s.currentIndex).toBe(1); // SB first postflop
    s = act(s, HOLDEM_ACTIONS.CHECK);
    s = act(s, HOLDEM_ACTIONS.BET, 30);
    s = act(s, HOLDEM_ACTIONS.CALL); // button calls
    expect(s.phase).toBe(HOLDEM_PHASES.FLOP);
    s = act(s, HOLDEM_ACTIONS.CALL); // SB's call closes the street
    expect(s.phase).toBe(HOLDEM_PHASES.TURN);
    expect(s.community.length).toBe(4);
    expect(s.currentIndex).toBe(1);
  });
});

describe('min-raise rules', () => {
  it('throws on a raise below the minimum', () => {
    const s = startHand(makeGame([1000, 1000, 1000]));
    expect(() => act(s, HOLDEM_ACTIONS.RAISE, 15)).toThrow();
    const s2 = act(s, HOLDEM_ACTIONS.RAISE, 30);
    // Last raise was 20, so the next raise must reach at least 50.
    expect(() => act(s2, HOLDEM_ACTIONS.RAISE, 40)).toThrow();
    expect(() => act(s2, HOLDEM_ACTIONS.RAISE, 50)).not.toThrow();
  });

  it('throws on a bet below the big blind when not all-in', () => {
    let s = startHand(makeGame([1000, 1000]));
    s = act(s, HOLDEM_ACTIONS.CALL);
    s = act(s, HOLDEM_ACTIONS.CHECK);
    expect(s.phase).toBe(HOLDEM_PHASES.FLOP);
    expect(() => act(s, HOLDEM_ACTIONS.BET, 5)).toThrow();
  });

  it('allows an all-in below the min-raise but does not reopen betting', () => {
    let s = startHand(makeGame([1000, 45, 1000]));
    s = act(s, HOLDEM_ACTIONS.RAISE, 30); // UTG opens
    // SB all-in for 45 total: below the 50 minimum, allowed as all-in.
    const raiseEntry = getLegalActions(s).find((a) => a.type === HOLDEM_ACTIONS.RAISE);
    expect(raiseEntry).toEqual({ type: HOLDEM_ACTIONS.RAISE, min: 45, max: 45 });
    s = act(s, HOLDEM_ACTIONS.RAISE, 45);
    expect(s.players[1].allIn).toBe(true);
    expect(s.currentBet).toBe(45);
    // BB never acted, so it may still raise — min based on the last FULL raise.
    const bbRaise = getLegalActions(s).find((a) => a.type === HOLDEM_ACTIONS.RAISE);
    expect(bbRaise.min).toBe(65);
    s = act(s, HOLDEM_ACTIONS.FOLD);
    // Back on UTG, who already acted: the short all-in did not reopen betting.
    const types = getLegalActions(s).map((a) => a.type);
    expect(types).toContain(HOLDEM_ACTIONS.FOLD);
    expect(types).toContain(HOLDEM_ACTIONS.CALL);
    expect(types).not.toContain(HOLDEM_ACTIONS.RAISE);
    expect(types).not.toContain(HOLDEM_ACTIONS.CHECK);
    s = act(s, HOLDEM_ACTIONS.CALL);
    // Only all-in players remain against UTG: board runs out to a result.
    expect(s.phase).toBe(HOLDEM_PHASES.HAND_OVER);
    expect(s.results).not.toBeNull();
    expect(s.players.reduce((sum, p) => sum + p.chips, 0)).toBe(2045);
  });
});

describe('showdown and pots', () => {
  it('auto-runs the board when everyone is all-in preflop', () => {
    let s = startHand(makeGame([1000, 1000]));
    s = rig(s, {
      holes: [['A♠', 'A♥'], ['K♦', 'K♣']],
      deck: ['2♠', '7♦', '9♣', 'J♥', '3♠'],
    });
    s = act(s, HOLDEM_ACTIONS.RAISE, 1000);
    s = act(s, HOLDEM_ACTIONS.CALL);
    expect(s.phase).toBe(HOLDEM_PHASES.HAND_OVER);
    expect(s.community.map((c) => c.rank + c.suit)).toEqual(['2♠', '7♦', '9♣', 'J♥', '3♠']);
    expect(s.results.winners).toEqual([0]);
    expect(s.players[0].chips).toBe(2000);
    expect(s.players[1].chips).toBe(0);
    expect(s.results.perPlayer[0]).toEqual({ index: 0, net: 1000, handName: 'Pair', payout: 2000 });
    expect(s.results.perPlayer[1].net).toBe(-1000);
    expect(s.results.board.length).toBe(5);
  });

  it('builds side pots from commitment levels (short stack wins main only)', () => {
    let s = startHand(makeGame([50, 100, 200]));
    s = rig(s, {
      holes: [['A♠', 'A♦'], ['K♠', 'K♦'], ['Q♠', 'Q♦']],
      deck: ['2♥', '7♦', '9♣', 'J♥', '3♥'],
    });
    s = act(s, HOLDEM_ACTIONS.RAISE, 50); // button all-in
    s = act(s, HOLDEM_ACTIONS.RAISE, 100); // SB all-in
    s = act(s, HOLDEM_ACTIONS.RAISE, 200); // BB all-in
    expect(s.phase).toBe(HOLDEM_PHASES.HAND_OVER);
    // Main pot 150 to p0 (aces), side pot 100 to p1 (kings),
    // p2's uncalled 100 flows back.
    expect(s.players.map((p) => p.chips)).toEqual([150, 100, 100]);
    expect(s.results.winners).toEqual([0, 1]);
    expect(s.results.perPlayer.map((r) => r.net)).toEqual([100, 0, -100]);
    expect(s.results.perPlayer.map((r) => r.payout)).toEqual([150, 100, 100]);
  });

  it('splits ties evenly with the odd chip to the earliest seat left of the button', () => {
    let s = startHand(makeGame([100, 100, 100]));
    s = rig(s, {
      holes: [['2♥', '3♦'], ['8♥', '9♥'], ['4♣', '5♦']],
      deck: ['A♠', 'K♠', 'Q♠', 'J♠', '10♠'], // royal flush plays off the board
    });
    s = act(s, HOLDEM_ACTIONS.CALL);
    s = act(s, HOLDEM_ACTIONS.FOLD); // SB out, pot is an odd 25
    s = act(s, HOLDEM_ACTIONS.CHECK);
    for (let i = 0; i < 6; i++) s = act(s, HOLDEM_ACTIONS.CHECK);
    expect(s.phase).toBe(HOLDEM_PHASES.HAND_OVER);
    expect(s.results.winners).toEqual([0, 2]);
    expect(s.players.map((p) => p.chips)).toEqual([102, 95, 103]);
    expect(s.results.perPlayer.map((r) => r.net)).toEqual([2, -5, 3]);
    expect(s.results.perPlayer[0].handName).toBe('Royal Flush');
    expect(s.results.perPlayer[2].handName).toBe('Royal Flush');
    expect(s.results.perPlayer[1].handName).toBe(null);
  });
});

describe('legal action guards', () => {
  it('never offers check when facing a bet', () => {
    const s = startHand(makeGame([1000, 1000, 1000]));
    const types = getLegalActions(s).map((a) => a.type);
    expect(types).not.toContain(HOLDEM_ACTIONS.CHECK);
    expect(types).not.toContain(HOLDEM_ACTIONS.BET);
    expect(getLegalActions(s).find((a) => a.type === HOLDEM_ACTIONS.CALL).amount).toBe(10);
  });

  it('never offers call when there is nothing to call', () => {
    let s = startHand(makeGame([1000, 1000, 1000]));
    s = act(s, HOLDEM_ACTIONS.CALL);
    s = act(s, HOLDEM_ACTIONS.CALL);
    // BB option: everyone limped.
    const actions = getLegalActions(s);
    const types = actions.map((a) => a.type);
    expect(types).toContain(HOLDEM_ACTIONS.CHECK);
    expect(types).not.toContain(HOLDEM_ACTIONS.CALL);
    expect(actions.find((a) => a.type === HOLDEM_ACTIONS.RAISE)).toEqual({
      type: HOLDEM_ACTIONS.RAISE,
      min: 20,
      max: 1000,
    });
  });

  it('does not mutate the input state', () => {
    const s = startHand(makeGame([1000, 1000, 1000]));
    const before = JSON.stringify(s);
    act(s, HOLDEM_ACTIONS.FOLD);
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe('nextHand', () => {
  it('rotates the button past busted players and resets per-hand state', () => {
    let s = startHand(makeGame([1000, 1000, 1000]));
    s = act(s, HOLDEM_ACTIONS.FOLD);
    s = act(s, HOLDEM_ACTIONS.FOLD);
    s = nextHand(s);
    expect(s.phase).toBe(HOLDEM_PHASES.WAITING);
    expect(s.buttonIndex).toBe(1);
    expect(s.results).toBe(null);
    expect(s.community).toEqual([]);
    expect(s.pot).toBe(0);
    expect(s.players.every((p) => p.hole.length === 0 && p.totalCommitted === 0)).toBe(true);

    const busted = nextHand(makeGame([1000, 0, 1000]));
    expect(busted.buttonIndex).toBe(2);
    expect(busted.players[1].sittingOut).toBe(true);
  });
});

// Deterministic PRNG so the property loop replays identically.
function mulberry32(seed) {
  let a = seed;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('NPC', () => {
  it('returns only legal actions across 200+ random states', () => {
    vi.spyOn(Math, 'random').mockImplementation(mulberry32(1234));
    const bettingPhases = [
      HOLDEM_PHASES.PREFLOP,
      HOLDEM_PHASES.FLOP,
      HOLDEM_PHASES.TURN,
      HOLDEM_PHASES.RIVER,
    ];
    let statesChecked = 0;
    for (let handNo = 0; handNo < 200; handNo++) {
      const count = 2 + (handNo % 5);
      const stacks = Array.from({ length: count }, () => 1 + Math.floor(Math.random() * 400));
      let s = startHand(makeGame(stacks, { buttonIndex: handNo % count }));
      let steps = 0;
      while (bettingPhases.includes(s.phase) && steps < 20) {
        const personality = NPC_PERSONALITIES[(handNo + steps) % NPC_PERSONALITIES.length];
        const action = getHoldemNPCAction(s, personality);
        const entry = getLegalActions(s).find((a) => a.type === action.type);
        expect(entry).toBeDefined();
        if (action.type === HOLDEM_ACTIONS.BET || action.type === HOLDEM_ACTIONS.RAISE) {
          expect(Number.isInteger(action.amount)).toBe(true);
          expect(action.amount).toBeGreaterThanOrEqual(entry.min);
          expect(action.amount).toBeLessThanOrEqual(entry.max);
        }
        s = applyAction(s, action);
        statesChecked++;
        steps++;
      }
      // Every hand must terminate with the chips conserved.
      expect(s.players.reduce((sum, p) => sum + p.chips, 0) + (s.phase === HOLDEM_PHASES.HAND_OVER ? 0 : s.pot))
        .toBe(stacks.reduce((sum, v) => sum + v, 0));
    }
    expect(statesChecked).toBeGreaterThanOrEqual(200);
  });
});

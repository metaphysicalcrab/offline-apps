import {
  countKinds, sortTiles, suitOf, numberOf, isHonor, isDragon, isWind, DRAGON_KINDS, WIND_KINDS,
} from './mahjongTiles.js';
import {
  calculateShanten, findWaits, decomposeHand, isCompleteHand, SHANTEN_TENPAI,
} from './mahjongHand.js';
import { evaluateWin } from './mahjongYaku.js';
import { RIICHI_STICK } from './mahjongScore.js';
import {
  MAHJONG_PHASES, MAHJONG_ACTIONS, MELD_TYPES, DRAW_TYPES, SEAT_COUNT, MAX_KANS,
  nextSeat, seatsAfter, freshTurnFlags, isHandClosed, isFirstUninterruptedTurn, canDeclareKan,
  hasNineTerminals, liveWaits, isFuriten, buildWinContext,
} from './mahjongState.js';
import {
  settleTsumo, settleRon, settleExhaustiveDraw, settleAbortiveDraw,
} from './mahjongSettlement.js';

// Riichi mahjong turn flow. A hand alternates between two phases:
//   TURN   state.turn holds 3n+2 tiles and must discard (or win, kan, …)
//   CALLS  a discard — or a tile being added to a kan — waits for the other
//          players to claim it or pass
// getLegalActions lists what a seat may do; applyAction does it and returns
// the next state, throwing on anything not in that list.

const A = MAHJONG_ACTIONS;
// Riichi needs a draw still to come for the declarer: four tiles in the wall.
const MIN_WALL_FOR_RIICHI = 4;
// When several players claim one discard: ron beats pon and kan, which beat chi.
const CLAIM_RANK = { [A.RON]: 3, [A.PON]: 2, [A.KAN]: 2, [A.CHI]: 1, [A.PASS]: 0 };
const WINDOW = { DISCARD: 'discard', KAKAN: 'kakan', ANKAN: 'ankan' };

// --- Options on your own turn ------------------------------------------------

// A concealed kan after riichi may not change the hand: the tile must be the
// one just drawn, the waits must stay the same, and the three tiles already
// held must be a triplet in every reading of the hand.
function canKanInRiichi(state, seat, kind) {
  const hand = state.hands[seat];
  const drawn = hand.find((t) => t.id === state.drawn);
  if (!drawn || drawn.kind !== kind) return false;
  const meldCount = state.melds[seat].length;
  const before = countKinds(hand.filter((t) => t.id !== drawn.id));
  const after = countKinds(hand.filter((t) => t.kind !== kind));
  const waitsBefore = findWaits(before, meldCount);
  const waitsAfter = findWaits(after, meldCount + 1);
  if (waitsBefore.length === 0 || waitsBefore.join() !== waitsAfter.join()) return false;
  return waitsBefore.every((wait) => {
    const complete = [...before];
    complete[wait]++;
    const readings = decomposeHand(complete);
    return readings.length > 0
      && readings.every((r) => r.sets.some((s) => s.type === 'triplet' && s.kind === kind));
  });
}

function kanActions(state, seat) {
  if (!canDeclareKan(state)) return [];
  const hand = state.hands[seat];
  const inRiichi = Boolean(state.riichi[seat]);
  const actions = [];
  countKinds(hand).forEach((count, kind) => {
    if (count < 4) return;
    if (inRiichi && !canKanInRiichi(state, seat, kind)) return;
    actions.push({ type: A.ANKAN, kind });
  });
  if (inRiichi) return actions;
  for (const meld of state.melds[seat]) {
    if (meld.type !== MELD_TYPES.PON) continue;
    const fourth = hand.find((t) => t.kind === meld.tiles[0].kind);
    if (fourth) actions.push({ type: A.KAKAN, tile: fourth.id });
  }
  return actions;
}

function riichiActions(state, seat) {
  const hand = state.hands[seat];
  if (state.riichi[seat] || !isHandClosed(state, seat)) return [];
  if (state.players[seat].points < RIICHI_STICK || state.wall.length < MIN_WALL_FOR_RIICHI) return [];
  if (calculateShanten(countKinds(hand), state.melds[seat].length) > SHANTEN_TENPAI) return [];
  const keepsTenpai = new Map();
  const actions = [];
  for (const tile of hand) {
    if (!keepsTenpai.has(tile.kind)) {
      const rest = hand.filter((t) => t.id !== tile.id);
      keepsTenpai.set(tile.kind, liveWaits(state, seat, rest).length > 0);
    }
    if (keepsTenpai.get(tile.kind)) actions.push({ type: A.RIICHI, tile: tile.id });
  }
  return actions;
}

function turnActions(state, seat) {
  const hand = state.hands[seat];
  const { afterCall, kuikae } = state.turnFlags;
  const actions = [];
  // Straight after a chi or pon the only move is a discard.
  if (!afterCall) {
    if (evaluateWin(buildWinContext(state, seat))) actions.push({ type: A.TSUMO });
    if (isFirstUninterruptedTurn(state, seat) && hasNineTerminals(hand)) actions.push({ type: A.KYUUSHU });
    actions.push(...kanActions(state, seat));
    actions.push(...riichiActions(state, seat));
  }
  if (state.riichi[seat]) {
    // A riichi hand is locked: the drawn tile goes straight back out.
    actions.push({ type: A.DISCARD, tile: state.drawn });
    return actions;
  }
  for (const tile of hand) {
    if (!kuikae.includes(tile.kind)) actions.push({ type: A.DISCARD, tile: tile.id });
  }
  return actions;
}

// --- Claims on a discard -----------------------------------------------------

// After a call you may not discard the tile you called, nor the tile at the
// other end of a run you called into (calling 4 on 5-6 forbids 4 and 7).
function kuikaeKinds(type, calledKind, usedKinds) {
  if (type !== MELD_TYPES.CHI) return [calledKind];
  const [low, high] = [...usedKinds].sort((a, b) => a - b);
  const forbidden = [calledKind];
  if (calledKind < low && numberOf(calledKind) + 3 <= 9) forbidden.push(calledKind + 3);
  if (calledKind > high && numberOf(calledKind) - 3 >= 1) forbidden.push(calledKind - 3);
  return forbidden;
}

// The distinct ways to take `needed` tiles of one kind from the hand: a red
// five and a plain five are different choices, two plain fives are not.
function pickVariants(hand, kind, needed) {
  const plain = hand.filter((t) => t.kind === kind && !t.red);
  const red = hand.filter((t) => t.kind === kind && t.red);
  const variants = [];
  for (let reds = 0; reds <= Math.min(red.length, needed); reds++) {
    if (needed - reds > plain.length) continue;
    variants.push([...red.slice(0, reds), ...plain.slice(0, needed - reds)]);
  }
  return variants;
}

function ponActions(hand, tile) {
  return pickVariants(hand, tile.kind, 2)
    .map((tiles) => ({ type: A.PON, tiles: tiles.map((t) => t.id).sort((a, b) => a - b) }));
}

function chiActions(hand, tile) {
  if (isHonor(tile.kind)) return [];
  const actions = [];
  const called = tile.kind;
  for (const [a, b] of [[called - 2, called - 1], [called - 1, called + 1], [called + 1, called + 2]]) {
    if (a < 0 || suitOf(a) !== suitOf(called) || suitOf(b) !== suitOf(called)) continue;
    const forbidden = kuikaeKinds(MELD_TYPES.CHI, called, [a, b]);
    for (const first of pickVariants(hand, a, 1)) {
      for (const second of pickVariants(hand, b, 1)) {
        const used = [first[0].id, second[0].id];
        // The call must leave something that may be discarded.
        const canDiscard = hand.some((t) => !used.includes(t.id) && !forbidden.includes(t.kind));
        if (canDiscard) actions.push({ type: A.CHI, tiles: used.sort((x, y) => x - y) });
      }
    }
  }
  return actions;
}

function markMissedWin(state, seat) {
  if (state.riichi[seat]) state.furiten[seat].permanent = true;
  else state.furiten[seat].temporary = true;
}

function ronOption(state, seat, source) {
  const { tile, window } = source;
  const counts = countKinds(state.hands[seat]);
  counts[tile.kind]++;
  if (!isCompleteHand(counts, state.melds[seat].length)) return false;
  const value = isFuriten(state, seat)
    ? null
    : evaluateWin(buildWinContext(state, seat, { tile, chankan: window !== WINDOW.DISCARD }));
  // Only thirteen orphans may rob a concealed kan, and missing that chance
  // does not make anyone furiten.
  if (window === WINDOW.ANKAN) return Boolean(value?.yaku.some((y) => y.key.startsWith('kokushi')));
  if (value) return true;
  markMissedWin(state, seat);
  return false;
}

function claimOptions(state, seat, source) {
  const options = [];
  if (ronOption(state, seat, source)) options.push({ type: A.RON });
  // The last discard of the hand can only be won on, and a riichi hand is locked.
  if (source.window !== WINDOW.DISCARD || state.wall.length === 0 || state.riichi[seat]) return options;
  const hand = state.hands[seat];
  const held = hand.filter((t) => t.kind === source.tile.kind).length;
  if (held >= 2) options.push(...ponActions(hand, source.tile));
  if (held >= 3 && canDeclareKan(state)) options.push({ type: A.KAN });
  if (seat === nextSeat(source.from)) options.push(...chiActions(hand, source.tile));
  return options;
}

// --- Moving the hand along ---------------------------------------------------

function announce(state, seat, type) {
  state.announcement = { id: (state.announcement?.id ?? 0) + 1, seat, type };
}

function revealPendingDora(state) {
  state.doraRevealed += state.pendingDora;
  state.pendingDora = 0;
}

function clearIppatsu(state) {
  for (const riichi of state.riichi) if (riichi) riichi.ippatsu = false;
}

// A riichi only stands — and costs its 1000 — once the discard is not ronned.
function acceptRiichi(state, seat) {
  const riichi = state.riichi[seat];
  if (!riichi || riichi.accepted) return;
  riichi.accepted = true;
  state.players[seat].points -= RIICHI_STICK;
  state.riichiSticks++;
}

function drawFor(state, seat) {
  if (state.wall.length === 0) {
    settleExhaustiveDraw(state);
    return;
  }
  const tile = state.wall.pop();
  state.hands[seat].push(tile);
  state.turn = seat;
  state.drawn = tile.id;
  state.turnFlags = freshTurnFlags();
  state.phase = MAHJONG_PHASES.TURN;
  state.pending = null;
}

// The kan is safe: flip its dora indicator and draw the replacement tile.
// A concealed kan shows its indicator at once, an open or added kan after
// the next discard (or the next kan).
function completeKan(state, seat, { concealed }) {
  revealPendingDora(state);
  if (concealed) state.doraRevealed++;
  else state.pendingDora++;
  const tile = state.rinshan.pop();
  // The dead wall stays at fourteen: the live wall gives up its last tile.
  state.deadExtra.push(state.wall.shift());
  state.hands[seat].push(tile);
  state.turn = seat;
  state.drawn = tile.id;
  state.turnFlags = { ...freshTurnFlags(), rinshan: true };
  state.phase = MAHJONG_PHASES.TURN;
  state.pending = null;
}

function abortiveDrawAfterDiscard(state) {
  if (state.riichi.every((r) => r?.accepted)) return DRAW_TYPES.SUUCHA;
  const firsts = state.discards.map((pond) => pond[0]?.tile.kind);
  const firstRoundDone = !state.callsMade && state.discards.every((pond) => pond.length === 1);
  if (firstRoundDone && isWind(firsts[0]) && firsts.every((kind) => kind === firsts[0])) return DRAW_TYPES.SUUFON;
  const kanMakers = state.kansBy.filter((count) => count > 0).length;
  if (state.kanCount === MAX_KANS && kanMakers > 1) return DRAW_TYPES.SUUKAN;
  return null;
}

// Nobody claimed the tile.
function closeWindow(state, source) {
  if (source.window !== WINDOW.DISCARD) {
    completeKan(state, source.from, { concealed: source.window === WINDOW.ANKAN });
    return;
  }
  acceptRiichi(state, source.from);
  const abort = abortiveDrawAfterDiscard(state);
  if (abort) settleAbortiveDraw(state, abort);
  else drawFor(state, nextSeat(source.from));
}

function openWindow(state, source) {
  const options = {};
  for (const seat of seatsAfter(source.from)) {
    const claims = claimOptions(state, seat, source);
    if (claims.length > 0) options[seat] = [...claims, { type: A.PASS }];
  }
  if (Object.keys(options).length === 0) {
    closeWindow(state, source);
    return;
  }
  state.phase = MAHJONG_PHASES.CALLS;
  state.pending = { ...source, options, responses: {} };
}

// Feeding the call that completes an exposed big three dragons or big four
// winds makes that player liable for the yakuman (pao).
function notePao(state, seat, from, calledKind) {
  const exposed = state.melds[seat]
    .filter((m) => m.type !== MELD_TYPES.CHI)
    .map((m) => m.tiles[0].kind);
  if (isDragon(calledKind) && DRAGON_KINDS.every((kind) => exposed.includes(kind))) {
    state.pao[seat] = { yaku: 'daisangen', liable: from };
  }
  if (isWind(calledKind) && WIND_KINDS.every((kind) => exposed.includes(kind))) {
    state.pao[seat] = { yaku: 'daisuushii', liable: from };
  }
}

function takeFromHand(state, seat, ids) {
  const taken = state.hands[seat].filter((t) => ids.includes(t.id));
  state.hands[seat] = state.hands[seat].filter((t) => !ids.includes(t.id));
  return taken;
}

function performCall(state, seat, action, source) {
  const { tile, from } = source;
  const isKan = action.type === A.KAN;
  const type = isKan ? MELD_TYPES.MINKAN : action.type === A.PON ? MELD_TYPES.PON : MELD_TYPES.CHI;
  const ids = isKan
    ? state.hands[seat].filter((t) => t.kind === tile.kind).map((t) => t.id)
    : action.tiles;
  const used = takeFromHand(state, seat, ids);

  acceptRiichi(state, from);
  state.discards[from][state.discards[from].length - 1].calledBy = seat;
  state.melds[seat].push({ type, tiles: sortTiles([...used, tile]), called: tile.id, from });
  state.callsMade = true;
  clearIppatsu(state);
  notePao(state, seat, from, tile.kind);
  announce(state, seat, type);

  state.turn = seat;
  state.drawn = null;
  state.pending = null;
  state.phase = MAHJONG_PHASES.TURN;
  if (isKan) {
    state.kanCount++;
    state.kansBy[seat]++;
    completeKan(state, seat, { concealed: false });
    return;
  }
  state.turnFlags = {
    ...freshTurnFlags(),
    afterCall: true,
    kuikae: kuikaeKinds(type, tile.kind, used.map((t) => t.kind)),
  };
}

// Settles the claims once nobody still to answer could outrank — or, for
// ron, join — the best claim made so far.
function resolveWindowIfReady(state) {
  const { options, responses } = state.pending;
  const seats = Object.keys(options).map(Number);
  const rankOf = (action) => CLAIM_RANK[action.type];
  const answered = seats.filter((seat) => responses[seat]);
  const best = Math.max(0, ...answered.map((seat) => rankOf(responses[seat])));
  const stillMatters = seats.some((seat) => {
    if (responses[seat]) return false;
    const strongest = Math.max(...options[seat].map(rankOf));
    return strongest > best || strongest === CLAIM_RANK[A.RON];
  });
  if (stillMatters) return;

  const source = state.pending;
  const winners = answered.filter((seat) => responses[seat].type === A.RON);
  if (winners.length > 0) {
    settleRon(state, winners, {
      from: source.from, tile: source.tile, chankan: source.window !== WINDOW.DISCARD,
    });
    return;
  }
  // Anyone who could have won and let the tile go is now furiten.
  for (const seat of seats) {
    if (options[seat].some((a) => a.type === A.RON)) markMissedWin(state, seat);
  }
  const caller = answered.find((seat) => rankOf(responses[seat]) === best && best > 0);
  if (caller === undefined) closeWindow(state, source);
  else performCall(state, caller, responses[caller], source);
}

// --- Actions on your own turn ------------------------------------------------

function discard(state, seat, tileId, declareRiichi) {
  const firstTurn = isFirstUninterruptedTurn(state, seat);
  const [tile] = takeFromHand(state, seat, [tileId]);
  state.discards[seat].push({
    tile,
    riichi: declareRiichi,
    tsumogiri: tileId === state.drawn,
    calledBy: null,
    order: state.discardCount++,
  });
  if (declareRiichi) {
    state.riichi[seat] = { double: firstTurn, ippatsu: true, accepted: false };
    announce(state, seat, A.RIICHI);
  } else if (state.riichi[seat]) {
    state.riichi[seat].ippatsu = false;
  }
  // Letting a winning tile go only binds until your own next discard.
  state.furiten[seat].temporary = false;
  revealPendingDora(state);
  state.drawn = null;
  state.turnFlags = freshTurnFlags();
  openWindow(state, { window: WINDOW.DISCARD, from: seat, tile });
}

function declareAnkan(state, seat, kind) {
  const ids = state.hands[seat].filter((t) => t.kind === kind).map((t) => t.id);
  const tiles = takeFromHand(state, seat, ids);
  state.melds[seat].push({ type: MELD_TYPES.ANKAN, tiles, called: null, from: null });
  state.kanCount++;
  state.kansBy[seat]++;
  state.callsMade = true;
  clearIppatsu(state);
  state.drawn = null;
  announce(state, seat, MELD_TYPES.ANKAN);
  openWindow(state, { window: WINDOW.ANKAN, from: seat, tile: tiles[0] });
}

function declareKakan(state, seat, tileId) {
  const [tile] = takeFromHand(state, seat, [tileId]);
  const meld = state.melds[seat].find((m) => m.type === MELD_TYPES.PON && m.tiles[0].kind === tile.kind);
  meld.type = MELD_TYPES.KAKAN;
  meld.tiles.push(tile);
  meld.added = tile.id;
  state.kanCount++;
  state.kansBy[seat]++;
  clearIppatsu(state);
  state.drawn = null;
  announce(state, seat, MELD_TYPES.KAKAN);
  openWindow(state, { window: WINDOW.KAKAN, from: seat, tile });
}

// --- Public API --------------------------------------------------------------

export function getLegalActions(state, seat) {
  if (state.phase === MAHJONG_PHASES.TURN) {
    return seat === state.turn ? turnActions(state, seat) : [];
  }
  if (state.phase === MAHJONG_PHASES.CALLS) {
    if (state.pending.responses[seat]) return [];
    return state.pending.options[seat] || [];
  }
  return [];
}

function sameAction(a, b) {
  if (a.type !== b.type) return false;
  if (a.type === A.CHI || a.type === A.PON) {
    return Array.isArray(b.tiles) && a.tiles.join() === [...b.tiles].sort((x, y) => x - y).join();
  }
  if (a.type === A.ANKAN) return a.kind === b.kind;
  if (a.type === A.DISCARD || a.type === A.RIICHI || a.type === A.KAKAN) return a.tile === b.tile;
  return true;
}

export function applyAction(game, seat, action) {
  const legal = getLegalActions(game, seat).find((candidate) => sameAction(candidate, action));
  if (!legal) {
    throw new Error(`Illegal mahjong action for seat ${seat} during ${game.phase}: ${JSON.stringify(action)}`);
  }
  const state = structuredClone(game);

  if (state.phase === MAHJONG_PHASES.CALLS) {
    state.pending.responses[seat] = legal;
    if (legal.type === A.RON) announce(state, seat, A.RON);
    resolveWindowIfReady(state);
    return state;
  }

  switch (legal.type) {
    case A.DISCARD:
      discard(state, seat, legal.tile, false);
      break;
    case A.RIICHI:
      discard(state, seat, legal.tile, true);
      break;
    case A.TSUMO:
      announce(state, seat, A.TSUMO);
      settleTsumo(state, seat);
      break;
    case A.ANKAN:
      declareAnkan(state, seat, legal.kind);
      break;
    case A.KAKAN:
      declareKakan(state, seat, legal.tile);
      break;
    case A.KYUUSHU:
      settleAbortiveDraw(state, DRAW_TYPES.KYUUSHU, seat);
      break;
    default:
      throw new Error(`Unhandled mahjong action: ${legal.type}`);
  }
  return state;
}

// Which seats the table is waiting on right now.
export function seatsToAct(state) {
  if (state.phase === MAHJONG_PHASES.TURN) return [state.turn];
  if (state.phase !== MAHJONG_PHASES.CALLS) return [];
  return Object.keys(state.pending.options)
    .map(Number)
    .filter((seat) => !state.pending.responses[seat]);
}

// The discard a hand in riichi has no say in: on its turn with nothing to
// decide — no win, no kan — the tile it drew goes straight back out.
export function forcedDiscard(state, seat) {
  if (state.phase !== MAHJONG_PHASES.TURN || state.turn !== seat || !state.riichi[seat]) return null;
  const legal = getLegalActions(state, seat);
  return legal.length === 1 && legal[0].type === A.DISCARD ? legal[0] : null;
}

export const MAHJONG_SEATS = SEAT_COUNT;

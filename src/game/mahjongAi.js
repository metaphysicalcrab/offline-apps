import {
  KIND_COUNT, countKinds, isTerminalOrHonor, isHonor, isDragon, numberOf, doraFromIndicator,
} from './mahjongTiles.js';
import { calculateShanten, standardShanten, SHANTEN_TENPAI } from './mahjongHand.js';
import {
  MAHJONG_ACTIONS, MAHJONG_PHASES, MELD_TYPES, SEAT_COUNT,
  seatWindOf, roundWindOf, visibleCounts, liveWaits, doraIndicatorKinds, countTerminalHonorKinds,
} from './mahjongState.js';
import { getLegalActions } from './mahjong.js';

// The computer players. They see only what a person in that seat would: their
// own tiles, every discard and meld, and the dora indicators. The play is
// plain tile efficiency — keep the hand closest to winning with the most
// useful draws left — plus three habits that matter in riichi: declare riichi
// when ready, only open the hand when a yaku is already in sight, and stop
// pushing against someone else's riichi unless the hand is nearly there.

const A = MAHJONG_ACTIONS;

// What an opened hand is relying on for its yaku.
const PLAN = {
  CLOSED: 'closed', // riichi or a closed self-draw will do
  VALUE: 'value', // holds a triplet of dragons or of a wind that scores
  SIMPLES: 'simples', // going for all simples (tanyao)
  NONE: 'none', // opened with no yaku in sight
};

// Above this many terminal and honor kinds, a nine-terminals hand is worth
// playing for thirteen orphans instead of redealing.
const KOKUSHI_ATTEMPT_KINDS = 11;
// Pushing against a riichi from one tile off tenpai needs this many useful
// draws and this much wall left.
const PUSH_UKEIRE = 12;
const PUSH_WALL = 24;
// Among discards this close in useful draws, take the safer one.
const UKEIRE_SLACK = 4;
const KEEP_BY_NUMBER = [0, 2, 3, 4, 4, 4, 4, 4, 3, 2];
const KEEP_DORA_BONUS = 3;
const DANGER_BY_NUMBER = [0, 5, 7, 8, 10, 10, 10, 8, 7, 5];
const DANGER_SUJI = [0, 1.5, 2.5, 3, 3.5, 3.5, 3.5, 3, 2.5, 1.5];
const DANGER_HALF_SUJI = 7;
const DANGER_HONOR_BY_UNSEEN = [0, 1, 3, 5, 5];
const DANGER_VALUE_BONUS = 2;

function isValueKind(state, seat, kind) {
  return isDragon(kind) || kind === seatWindOf(state, seat) || kind === roundWindOf(state);
}

function planFor(state, seat, melds, handCounts) {
  if (melds.every((m) => m.type === MELD_TYPES.ANKAN)) return PLAN.CLOSED;
  const meldedValue = melds.some((m) => m.type !== MELD_TYPES.CHI && isValueKind(state, seat, m.tiles[0].kind));
  const heldValue = handCounts.some((count, kind) => count >= 3 && isValueKind(state, seat, kind));
  if (meldedValue || heldValue) return PLAN.VALUE;
  const allSimple = melds.every((m) => m.tiles.every((t) => !isTerminalOrHonor(t.kind)));
  return allSimple ? PLAN.SIMPLES : PLAN.NONE;
}

// Going for all simples, terminals and honors are dead weight.
function shantenFor(counts, meldCount, plan) {
  if (plan !== PLAN.SIMPLES) return calculateShanten(counts, meldCount);
  return standardShanten(counts.map((count, kind) => (isTerminalOrHonor(kind) ? 0 : count)), meldCount);
}

// How many unseen tiles would bring the hand closer to winning.
function countUsefulDraws(counts, meldCount, plan, seen, shanten) {
  let total = 0;
  for (let kind = 0; kind < KIND_COUNT; kind++) {
    if (seen[kind] >= 4 || (plan === PLAN.SIMPLES && isTerminalOrHonor(kind))) continue;
    counts[kind]++;
    if (shantenFor(counts, meldCount, plan) < shanten) total += 4 - seen[kind];
    counts[kind]--;
  }
  return total;
}

// How much a tile is worth holding on to when efficiency does not decide.
// The fraction keeps equal tiles from always leaving in the same order, so
// three computer players do not all open with the same wind.
function keepValue(state, seat, kind, doraKinds) {
  let value;
  if (isHonor(kind)) value = isValueKind(state, seat, kind) ? 1 : 0;
  else value = KEEP_BY_NUMBER[numberOf(kind)];
  if (doraKinds.includes(kind)) value += KEEP_DORA_BONUS;
  return value + Math.random() * 0.9;
}

// Every kind that could be discarded from a 3n+2 hand, best first: closest
// to winning, then most useful draws, then least worth keeping.
function rankDiscards(state, seat, tiles, meldCount, plan, seen) {
  const counts = countKinds(tiles);
  const doraKinds = doraIndicatorKinds(state).map(doraFromIndicator);
  const ranked = [];
  for (let kind = 0; kind < KIND_COUNT; kind++) {
    if (counts[kind] === 0) continue;
    counts[kind]--;
    const shanten = shantenFor(counts, meldCount, plan);
    ranked.push({
      kind,
      shanten,
      ukeire: countUsefulDraws(counts, meldCount, plan, seen, shanten),
      keep: keepValue(state, seat, kind, doraKinds),
    });
    counts[kind]++;
  }
  return ranked.sort((a, b) => a.shanten - b.shanten || b.ukeire - a.ukeire || a.keep - b.keep);
}

// --- Defence -----------------------------------------------------------------

// Players in riichi, with the kinds that cannot deal into them: their own
// discards, and anything thrown since they declared (they would have had to
// win on it or go furiten).
function findThreats(state, seat) {
  const threats = [];
  for (let other = 0; other < SEAT_COUNT; other++) {
    if (other === seat || !state.riichi[other]) continue;
    const declared = state.discards[other].find((d) => d.riichi);
    const safe = new Set(state.discards[other].map((d) => d.tile.kind));
    for (const pond of state.discards) {
      for (const d of pond) if (declared && d.order > declared.order) safe.add(d.tile.kind);
    }
    threats.push({ seat: other, safe });
  }
  return threats;
}

function dangerAgainst(state, threat, kind, seen) {
  if (threat.safe.has(kind)) return 0;
  if (isHonor(kind)) {
    const bonus = isValueKind(state, threat.seat, kind) ? DANGER_VALUE_BONUS : 0;
    return DANGER_HONOR_BY_UNSEEN[Math.max(0, 4 - seen[kind])] + bonus;
  }
  // Suji: a tile three away from one the player discarded cannot complete
  // their two-sided wait.
  const n = numberOf(kind);
  const lowSafe = n > 3 && threat.safe.has(kind - 3);
  const highSafe = n < 7 && threat.safe.has(kind + 3);
  const needsBoth = n >= 4 && n <= 6;
  if (needsBoth ? lowSafe && highSafe : lowSafe || highSafe) return DANGER_SUJI[n];
  if (needsBoth && (lowSafe || highSafe)) return DANGER_HALF_SUJI;
  return DANGER_BY_NUMBER[n];
}

function dangerOf(state, threats, kind, seen) {
  return threats.reduce((sum, threat) => sum + dangerAgainst(state, threat, kind, seen), 0);
}

// --- Decisions ---------------------------------------------------------------

function tileIdForKind(discards, state, seat, kind) {
  const hand = state.hands[seat];
  const candidates = discards
    .map((a) => hand.find((t) => t.id === a.tile))
    .filter((t) => t.kind === kind);
  // Keep the red five when there is a plain one to throw.
  return (candidates.find((t) => !t.red) || candidates[0]).id;
}

function chooseDiscard(state, seat, discards) {
  const hand = state.hands[seat];
  const melds = state.melds[seat];
  const seen = visibleCounts(state, seat);
  const plan = planFor(state, seat, melds, countKinds(hand));
  const allowed = new Set(discards.map((a) => hand.find((t) => t.id === a.tile).kind));
  const ranked = rankDiscards(state, seat, hand, melds.length, plan, seen).filter((r) => allowed.has(r.kind));
  const best = ranked[0];

  const threats = findThreats(state, seat);
  if (threats.length === 0) return { type: A.DISCARD, tile: tileIdForKind(discards, state, seat, best.kind) };

  const pushing = best.shanten === SHANTEN_TENPAI
    || (best.shanten === 1 && best.ukeire >= PUSH_UKEIRE && state.wall.length > PUSH_WALL);
  const pool = pushing
    ? ranked.filter((r) => r.shanten === best.shanten && r.ukeire >= best.ukeire - UKEIRE_SLACK)
    : ranked;
  let choice = pool[0];
  let lowest = dangerOf(state, threats, choice.kind, seen);
  for (const candidate of pool.slice(1)) {
    const danger = dangerOf(state, threats, candidate.kind, seen);
    if (danger < lowest) {
      choice = candidate;
      lowest = danger;
    }
  }
  return { type: A.DISCARD, tile: tileIdForKind(discards, state, seat, choice.kind) };
}

// Riichi on the discard that leaves the most winning tiles unseen, holding
// on to a red five when a plain one does the same job.
function chooseRiichi(state, seat, riichiActions) {
  const hand = state.hands[seat];
  const seen = visibleCounts(state, seat);
  let best = null;
  for (const action of riichiActions) {
    const thrown = hand.find((t) => t.id === action.tile);
    const rest = hand.filter((t) => t !== thrown);
    const left = liveWaits(state, seat, rest).reduce((sum, kind) => sum + Math.max(0, 4 - seen[kind]), 0);
    if (left === 0) continue;
    if (!best || left > best.left || (left === best.left && best.thrown.red && !thrown.red)) {
      best = { action, left, thrown };
    }
  }
  return best?.action ?? null;
}

function chooseKan(state, seat, legal) {
  const hand = state.hands[seat];
  const melds = state.melds[seat];
  const before = calculateShanten(countKinds(hand), melds.length);
  for (const action of legal) {
    if (action.type === A.ANKAN) {
      // In riichi only kans that leave the hand alone are legal: always take them.
      if (state.riichi[seat]) return action;
      const rest = hand.filter((t) => t.kind !== action.kind);
      if (calculateShanten(countKinds(rest), melds.length + 1) <= before) return action;
    }
    if (action.type === A.KAKAN && findThreats(state, seat).length === 0) {
      const rest = hand.filter((t) => t.id !== action.tile);
      // The hand is one tile lighter after the replacement draw comes in.
      if (calculateShanten(countKinds(rest), melds.length) <= before) return action;
    }
  }
  return null;
}

function chooseTurn(state, seat, legal) {
  const byType = (type) => legal.filter((a) => a.type === type);
  if (byType(A.KYUUSHU).length > 0 && countTerminalHonorKinds(state.hands[seat]) < KOKUSHI_ATTEMPT_KINDS) {
    return { type: A.KYUUSHU };
  }
  const kan = chooseKan(state, seat, legal);
  if (kan) return kan;
  const riichi = chooseRiichi(state, seat, byType(A.RIICHI));
  if (riichi) return riichi;
  return chooseDiscard(state, seat, byType(A.DISCARD));
}

// Whether to call a discard. Opening the hand gives up riichi, so it needs a
// yaku to stand on and has to bring the hand closer to winning.
function chooseClaim(state, seat, legal) {
  const pass = { type: A.PASS };
  const hand = state.hands[seat];
  const melds = state.melds[seat];
  const { tile } = state.pending;
  const seen = visibleCounts(state, seat);
  const planNow = planFor(state, seat, melds, countKinds(hand));
  const shantenNow = shantenFor(countKinds(hand), melds.length, planNow);
  if (findThreats(state, seat).length > 0 && shantenNow >= 2) return pass;
  // A closed hand that is already tenpai is better off declaring riichi.
  if (planNow === PLAN.CLOSED && shantenNow === SHANTEN_TENPAI) return pass;

  let best = null;
  for (const action of legal) {
    if (action.type !== A.PON && action.type !== A.CHI) continue;
    const rest = hand.filter((t) => !action.tiles.includes(t.id));
    const used = hand.filter((t) => action.tiles.includes(t.id));
    const called = { type: action.type, tiles: [...used, tile] };
    const plan = planFor(state, seat, [...melds, called], countKinds(rest));
    if (plan === PLAN.NONE || plan === PLAN.CLOSED) continue;
    const after = rankDiscards(state, seat, rest, melds.length + 1, plan, seen)[0];
    if (!after) continue;

    const valuePon = action.type === A.PON && isValueKind(state, seat, tile.kind);
    let worthIt = after.shanten < shantenNow;
    if (valuePon) worthIt = after.shanten <= shantenNow;
    // Breaking a closed hand for all simples only pays when it lands close.
    else if (plan === PLAN.SIMPLES && planNow === PLAN.CLOSED) worthIt = worthIt && after.shanten <= 1 && shantenNow >= 2;
    if (!worthIt) continue;
    if (!best || after.shanten < best.after.shanten
      || (after.shanten === best.after.shanten && after.ukeire > best.after.ukeire)) {
      best = { action, after };
    }
  }
  return best ? best.action : pass;
}

// The action a computer player takes at `seat`, or null when it has nothing
// to do. Always one of getLegalActions(state, seat).
export function chooseMahjongAction(state, seat) {
  const legal = getLegalActions(state, seat);
  if (legal.length === 0) return null;
  const win = legal.find((a) => a.type === A.TSUMO || a.type === A.RON);
  if (win) return win;
  if (state.phase === MAHJONG_PHASES.CALLS) return chooseClaim(state, seat, legal);
  return chooseTurn(state, seat, legal);
}

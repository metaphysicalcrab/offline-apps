import { isTerminalOrHonor, sortTiles } from './mahjongTiles.js';
import { evaluateWin, YAKUMAN } from './mahjongYaku.js';
import {
  winPayments, notenPayments, nagashiPayments, limitName, YAKUMAN_BASE, RIICHI_STICK,
} from './mahjongScore.js';
import {
  MAHJONG_PHASES, DRAW_TYPES, GAME_LENGTHS, SEAT_COUNT, HANDS_PER_ROUND,
  buildWinContext, isTenpai, seatsAfter, startHand,
} from './mahjongState.js';

// How a hand ends — a win, an exhaustive draw, an abortive draw — and what
// follows: who deals next, and whether the game is over. The settle*
// functions finish a hand on a state the caller has already cloned.

function addInto(total, deltas) {
  deltas.forEach((delta, seat) => { total[seat] += delta; });
}

function closeHand(state, result) {
  const pointsBefore = state.players.map((p) => p.points);
  result.deltas.forEach((delta, seat) => { state.players[seat].points += delta; });
  state.result = { ...result, pointsBefore };
  state.phase = MAHJONG_PHASES.HAND_OVER;
  state.pending = null;
}

// The player who fed the call that completed an exposed big three dragons or
// big four winds pays for that yakuman.
function paoFor(state, seat, value) {
  const pao = state.pao[seat];
  if (!pao || !value.yaku.some((y) => y.key === pao.yaku)) return null;
  return { liable: pao.liable, base: YAKUMAN_BASE * YAKUMAN[pao.yaku].value };
}

function buildWin(state, seat, { tile = null, from = null, chankan = false }) {
  const tsumo = tile === null;
  const context = buildWinContext(state, seat, { tile, chankan });
  const value = evaluateWin(context);
  if (!value) throw new Error(`Seat ${seat} cannot win: the hand has no yaku`);
  const deltas = winPayments({
    base: value.base,
    winner: seat,
    dealer: state.dealer,
    tsumo,
    loser: from,
    honba: state.honba,
    pao: paoFor(state, seat, value),
  });
  return {
    seat,
    from,
    tsumo,
    winTile: context.winTile,
    hand: sortTiles(context.hand.filter((t) => t.id !== context.winTile.id)),
    melds: state.melds[seat],
    riichi: Boolean(state.riichi[seat]),
    ...value,
    limit: limitName(value.han, value.fu, value.yakuman),
    points: deltas[seat],
    deltas,
  };
}

function settleWins(state, wins) {
  const deltas = new Array(SEAT_COUNT).fill(0);
  for (const win of wins) addInto(deltas, win.deltas);
  // Riichi sticks on the table go to the winner — with more than one, to the
  // one who would have played first after the discarder.
  const sticks = state.riichiSticks * RIICHI_STICK;
  deltas[wins[0].seat] += sticks;
  state.riichiSticks = 0;
  closeHand(state, {
    type: 'win',
    wins,
    deltas,
    sticks: { seat: wins[0].seat, amount: sticks },
    showUra: wins.some((w) => w.riichi),
    dealerWon: wins.some((w) => w.seat === state.dealer),
  });
}

export function settleTsumo(state, seat) {
  settleWins(state, [buildWin(state, seat, {})]);
}

// `winners` may be several seats: everyone who called ron on the tile wins.
export function settleRon(state, winners, { from, tile, chankan = false }) {
  const inTurnOrder = seatsAfter(from).filter((seat) => winners.includes(seat));
  settleWins(state, inTurnOrder.map((seat) => buildWin(state, seat, { tile, from, chankan })));
}

// Nagashi mangan: every discard a terminal or honor and none of them called.
function hasNagashiMangan(state, seat) {
  const pond = state.discards[seat];
  return pond.length > 0 && pond.every((d) => isTerminalOrHonor(d.tile.kind) && d.calledBy === null);
}

export function settleExhaustiveDraw(state) {
  const seats = [0, 1, 2, 3];
  const tenpai = seats.map((seat) => isTenpai(state, seat));
  const nagashi = seats.filter((seat) => hasNagashiMangan(state, seat));
  let deltas = new Array(SEAT_COUNT).fill(0);
  if (nagashi.length > 0) {
    for (const seat of nagashi) addInto(deltas, nagashiPayments(seat, state.dealer));
  } else {
    deltas = notenPayments(tenpai);
  }
  closeHand(state, {
    type: 'draw',
    drawType: DRAW_TYPES.EXHAUSTIVE,
    tenpai,
    nagashi,
    deltas,
    dealerTenpai: tenpai[state.dealer],
  });
}

export function settleAbortiveDraw(state, drawType, seat = null) {
  closeHand(state, {
    type: 'draw',
    drawType,
    seat, // who declared it, for kyuushu
    tenpai: [false, false, false, false],
    nagashi: [],
    deltas: new Array(SEAT_COUNT).fill(0),
    dealerTenpai: false,
  });
}

// --- Between hands -----------------------------------------------------------

// Ties go to whoever sat closer to the first dealer.
export function getStandings(state) {
  const seatOrder = (seat) => (seat - state.initialDealer + SEAT_COUNT) % SEAT_COUNT;
  return state.players
    .map((p, seat) => ({ seat, points: p.points }))
    .sort((a, b) => b.points - a.points || seatOrder(a.seat) - seatOrder(b.seat))
    .map((entry, index) => ({ ...entry, place: index + 1 }));
}

function finishGame(state) {
  // Riichi sticks nobody won go to first place.
  const leader = getStandings(state)[0].seat;
  state.players[leader].points += state.riichiSticks * RIICHI_STICK;
  state.riichiSticks = 0;
  state.phase = MAHJONG_PHASES.GAME_OVER;
  state.final = { standings: getStandings(state) };
  return state;
}

// The dealer stays after winning, after any abortive draw, and after an
// exhaustive draw they were tenpai for.
function dealerKeepsDeal(result) {
  if (result.type === 'win') return result.dealerWon;
  return result.drawType !== DRAW_TYPES.EXHAUSTIVE || result.dealerTenpai;
}

function isGameOver(state, dealerKeeps) {
  const points = state.players.map((p) => p.points);
  if (points.some((p) => p < 0)) return true;

  const lastWind = state.rules.length === GAME_LENGTHS.EAST ? 0 : 1;
  const targetReached = Math.max(...points) >= state.rules.targetPoints;
  const lastHandOfRound = state.roundNumber === HANDS_PER_ROUND - 1;

  // Overtime (nobody reached the target in regulation) is sudden death, and
  // lasts one extra round at most.
  if (state.roundWind > lastWind) {
    return targetReached || (lastHandOfRound && !dealerKeeps);
  }
  if (state.roundWind < lastWind || !lastHandOfRound) return false;
  if (!dealerKeeps) return targetReached;
  // A dealer who keeps the deal in the final hand ends the game by leading.
  return targetReached && getStandings(state)[0].seat === state.dealer;
}

// Moves on from a finished hand: deals the next one, or ends the game.
export function nextHand(game) {
  if (game.phase !== MAHJONG_PHASES.HAND_OVER) {
    throw new Error(`Cannot start the next mahjong hand during ${game.phase}`);
  }
  const state = structuredClone(game);
  const { result } = state;
  const dealerKeeps = dealerKeepsDeal(result);
  if (isGameOver(state, dealerKeeps)) return finishGame(state);

  state.honba = result.type === 'draw' || dealerKeeps ? state.honba + 1 : 0;
  if (!dealerKeeps) {
    state.roundNumber++;
    if (state.roundNumber === HANDS_PER_ROUND) {
      state.roundNumber = 0;
      state.roundWind++;
    }
    state.dealer = (state.initialDealer + state.roundNumber) % SEAT_COUNT;
  }
  return startHand(state);
}

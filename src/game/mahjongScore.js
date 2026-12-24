// Turning a hand's value (han, fu, yakuman) into points and who pays whom.
// Payment functions return point changes per seat: an array of four numbers
// that always sums to zero.

const SEATS = 4;
const MANGAN_BASE = 2000;
const HANEMAN_BASE = 3000;
const BAIMAN_BASE = 4000;
const SANBAIMAN_BASE = 6000;
export const YAKUMAN_BASE = 8000;
// 13 han or more from ordinary yaku and dora counts as one yakuman.
export const COUNTED_YAKUMAN_HAN = 13;

const HONBA_VALUE = 300; // per counter, split three ways on a self-draw
const NOTEN_POOL = 3000; // changes hands at an exhaustive draw
export const RIICHI_STICK = 1000;

function roundUpToHundred(points) {
  return Math.ceil(points / 100) * 100;
}

// The base every payment is a multiple of: fu × 2^(han+2), capped by the
// limit hands. Rounded-up mangan (kiriage) is not used: 4 han 30 fu and
// 3 han 60 fu stay at 1920.
export function basePoints(han, fu, yakuman = 0) {
  if (yakuman > 0) return YAKUMAN_BASE * yakuman;
  if (han >= COUNTED_YAKUMAN_HAN) return YAKUMAN_BASE;
  if (han >= 11) return SANBAIMAN_BASE;
  if (han >= 8) return BAIMAN_BASE;
  if (han >= 6) return HANEMAN_BASE;
  if (han >= 5) return MANGAN_BASE;
  return Math.min(MANGAN_BASE, fu * 2 ** (han + 2));
}

const YAKUMAN_NAMES = ['', 'Yakuman', 'Double yakuman', 'Triple yakuman'];

// "Mangan", "Haneman"… or null for a hand below the limits.
export function limitName(han, fu, yakuman = 0) {
  if (yakuman > 0) return YAKUMAN_NAMES[yakuman] || `${yakuman}× yakuman`;
  const base = basePoints(han, fu);
  if (base >= YAKUMAN_BASE) return 'Counted yakuman';
  if (base >= SANBAIMAN_BASE) return 'Sanbaiman';
  if (base >= BAIMAN_BASE) return 'Baiman';
  if (base >= HANEMAN_BASE) return 'Haneman';
  if (base >= MANGAN_BASE) return 'Mangan';
  return null;
}

// Point changes for one win, counters (honba) included, riichi sticks not.
//
// A ron is paid in full by the discarder: base × 6 to a dealer, × 4 otherwise.
// A self-draw is split: the dealer pays (or is paid) base × 2, the others
// base × 1, each share rounded up to 100.
//
// `pao` — { liable, base } — is the responsibility payment for a big three
// dragons or big four winds that one player completed by feeding the last
// call. For that part of the hand the liable player pays the whole of a
// self-draw (counters too) and half of a ron.
export function winPayments({ base, winner, dealer, tsumo, loser = null, honba = 0, pao = null }) {
  const deltas = new Array(SEATS).fill(0);
  const pay = (from, to, amount) => {
    deltas[from] -= amount;
    deltas[to] += amount;
  };
  const winnerIsDealer = winner === dealer;
  const fullMultiplier = winnerIsDealer ? 6 : 4;

  let sharedBase = base;
  let countersPaid = false;
  if (pao && pao.liable !== winner) {
    const liableBase = Math.min(pao.base, base);
    const liableTotal = roundUpToHundred(liableBase * fullMultiplier);
    sharedBase = base - liableBase;
    if (tsumo) {
      pay(pao.liable, winner, liableTotal + honba * HONBA_VALUE);
      countersPaid = true;
    } else if (pao.liable === loser) {
      pay(loser, winner, liableTotal);
    } else {
      pay(pao.liable, winner, liableTotal / 2);
      pay(loser, winner, liableTotal / 2);
    }
  }

  if (!tsumo) {
    pay(loser, winner, roundUpToHundred(sharedBase * fullMultiplier) + honba * HONBA_VALUE);
    return deltas;
  }

  for (let seat = 0; seat < SEATS; seat++) {
    if (seat === winner) continue;
    const multiplier = winnerIsDealer || seat === dealer ? 2 : 1;
    const counters = countersPaid ? 0 : (honba * HONBA_VALUE) / (SEATS - 1);
    pay(seat, winner, roundUpToHundred(sharedBase * multiplier) + counters);
  }
  return deltas;
}

// Exhaustive draw: players who are not tenpai pay 3000 between them to those
// who are. Nothing moves when everybody or nobody is tenpai.
export function notenPayments(tenpai) {
  const ready = tenpai.filter(Boolean).length;
  const deltas = new Array(SEATS).fill(0);
  if (ready === 0 || ready === SEATS) return deltas;
  for (let seat = 0; seat < SEATS; seat++) {
    deltas[seat] = tenpai[seat] ? NOTEN_POOL / ready : -NOTEN_POOL / (SEATS - ready);
  }
  return deltas;
}

// Nagashi mangan is paid like a mangan self-draw, without counters.
export function nagashiPayments(seat, dealer) {
  return winPayments({ base: MANGAN_BASE, winner: seat, dealer, tsumo: true });
}

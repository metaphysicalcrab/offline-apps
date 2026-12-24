import {
  countKinds, suitOf, numberOf, isHonor, isTerminal, isTerminalOrHonor, isDragon, isWind,
  doraFromIndicator, SUITS, GREEN_KINDS, WHITE, GREEN, RED,
} from './mahjongTiles.js';
import { decomposeHand, isSevenPairs, isThirteenOrphans } from './mahjongHand.js';
import { basePoints, COUNTED_YAKUMAN_HAN } from './mahjongScore.js';

// What a winning hand is worth: its yaku (scoring patterns), han and fu.
// evaluateWin tries every reading of the hand and returns the best-paying
// one, or null when the hand has no yaku and so may not win at all.

// han: [closed, open]; 0 open = the yaku needs a closed hand.
export const YAKU = {
  riichi: { name: 'Riichi', english: 'Ready hand', han: [1, 0] },
  doubleRiichi: { name: 'Double Riichi', english: 'Ready on the first discard', han: [2, 0] },
  ippatsu: { name: 'Ippatsu', english: 'Win within one turn of riichi', han: [1, 0] },
  menzenTsumo: { name: 'Menzen Tsumo', english: 'Self-draw with a closed hand', han: [1, 0] },
  pinfu: { name: 'Pinfu', english: 'All runs, two-sided wait', han: [1, 0] },
  tanyao: { name: 'Tanyao', english: 'All simples', han: [1, 1] },
  iipeikou: { name: 'Iipeikou', english: 'Two identical runs', han: [1, 0] },
  yakuhaiWhite: { name: 'Yakuhai', english: 'White dragon', han: [1, 1] },
  yakuhaiGreen: { name: 'Yakuhai', english: 'Green dragon', han: [1, 1] },
  yakuhaiRed: { name: 'Yakuhai', english: 'Red dragon', han: [1, 1] },
  seatWind: { name: 'Yakuhai', english: 'Seat wind', han: [1, 1] },
  roundWind: { name: 'Yakuhai', english: 'Round wind', han: [1, 1] },
  rinshan: { name: 'Rinshan Kaihou', english: 'Win on the kan replacement', han: [1, 1] },
  chankan: { name: 'Chankan', english: 'Robbing a kan', han: [1, 1] },
  haitei: { name: 'Haitei', english: 'Self-draw on the last tile', han: [1, 1] },
  houtei: { name: 'Houtei', english: 'Win on the last discard', han: [1, 1] },
  chanta: { name: 'Chanta', english: 'Terminal or honor in every set', han: [2, 1] },
  sanshokuDoujun: { name: 'Sanshoku Doujun', english: 'Same run in three suits', han: [2, 1] },
  ittsu: { name: 'Ittsu', english: 'Straight 1–9 in one suit', han: [2, 1] },
  toitoi: { name: 'Toitoi', english: 'All triplets', han: [2, 2] },
  sanankou: { name: 'Sanankou', english: 'Three concealed triplets', han: [2, 2] },
  sanshokuDoukou: { name: 'Sanshoku Doukou', english: 'Same triplet in three suits', han: [2, 2] },
  sankantsu: { name: 'Sankantsu', english: 'Three kans', han: [2, 2] },
  chiitoitsu: { name: 'Chiitoitsu', english: 'Seven pairs', han: [2, 0] },
  honroutou: { name: 'Honroutou', english: 'All terminals and honors', han: [2, 2] },
  shousangen: { name: 'Shousangen', english: 'Little three dragons', han: [2, 2] },
  honitsu: { name: 'Honitsu', english: 'Half flush', han: [3, 2] },
  junchan: { name: 'Junchan', english: 'Terminal in every set', han: [3, 2] },
  ryanpeikou: { name: 'Ryanpeikou', english: 'Two pairs of identical runs', han: [3, 0] },
  chinitsu: { name: 'Chinitsu', english: 'Full flush', han: [6, 5] },
};

// Yakuman, worth one limit each (two for the rarer forms).
export const YAKUMAN = {
  tenhou: { name: 'Tenhou', english: 'Blessing of heaven', value: 1 },
  chiihou: { name: 'Chiihou', english: 'Blessing of earth', value: 1 },
  kokushi: { name: 'Kokushi Musou', english: 'Thirteen orphans', value: 1 },
  kokushi13: { name: 'Kokushi Musou Juusanmen', english: 'Thirteen orphans, 13-sided wait', value: 2 },
  suuankou: { name: 'Suuankou', english: 'Four concealed triplets', value: 1 },
  suuankouTanki: { name: 'Suuankou Tanki', english: 'Four concealed triplets, pair wait', value: 2 },
  daisangen: { name: 'Daisangen', english: 'Big three dragons', value: 1 },
  shousuushii: { name: 'Shousuushii', english: 'Little four winds', value: 1 },
  daisuushii: { name: 'Daisuushii', english: 'Big four winds', value: 2 },
  tsuuiisou: { name: 'Tsuuiisou', english: 'All honors', value: 1 },
  chinroutou: { name: 'Chinroutou', english: 'All terminals', value: 1 },
  ryuuiisou: { name: 'Ryuuiisou', english: 'All green', value: 1 },
  chuuren: { name: 'Chuuren Poutou', english: 'Nine gates', value: 1 },
  chuuren9: { name: 'Junsei Chuuren Poutou', english: 'Nine gates, 9-sided wait', value: 2 },
  suukantsu: { name: 'Suukantsu', english: 'Four kans', value: 1 },
};

export const WAITS = {
  RYANMEN: 'ryanmen', // two-sided run
  KANCHAN: 'kanchan', // middle of a run
  PENCHAN: 'penchan', // 3 on 1-2 or 7 on 8-9
  SHANPON: 'shanpon', // one of two pairs
  TANKI: 'tanki', // the pair
};

const FU_BASE = 20;
const FU_SEVEN_PAIRS = 25;
const FU_CLOSED_RON = 10;
const FU_TSUMO = 2;
const FU_AWKWARD_WAIT = 2;
const FU_VALUE_PAIR = 2;
const FU_OPEN_TRIPLET = 2;
const FU_OPEN_KAN = 8;
const FU_PINFU_TSUMO = 20;
const FU_MINIMUM_RON = 30;
const NINE_GATES = [3, 1, 1, 1, 1, 1, 1, 1, 3];
const SUIT_STARTS = [0, 9, 18];

function meldToSet(meld) {
  const kind = Math.min(...meld.tiles.map((t) => t.kind));
  if (meld.type === 'chi') return { type: 'run', kind, concealed: false };
  if (meld.type === 'pon') return { type: 'triplet', kind, concealed: false };
  return { type: 'kan', kind, concealed: meld.type === 'ankan' };
}

// Every way the winning tile can sit in one split of the concealed tiles.
// Where it sits decides the wait (for fu and pinfu) and whether a triplet
// finished by ron still counts as concealed (it does not).
function placeWinningTile(split, winKind, tsumo) {
  const base = split.sets.map((s) => ({ ...s, concealed: true }));
  const placements = [];
  if (split.head === winKind) placements.push({ sets: base, wait: WAITS.TANKI });
  const seen = new Set();
  base.forEach((set, index) => {
    const signature = `${set.type}:${set.kind}`;
    if (seen.has(signature)) return;
    if (set.type === 'triplet' && set.kind === winKind) {
      seen.add(signature);
      const sets = base.map((s, i) => (i === index ? { ...s, concealed: tsumo } : s));
      placements.push({ sets, wait: WAITS.SHANPON });
    } else if (set.type === 'run' && winKind >= set.kind && winKind <= set.kind + 2) {
      seen.add(signature);
      const low = numberOf(set.kind);
      let wait = WAITS.RYANMEN;
      if (winKind === set.kind + 1) wait = WAITS.KANCHAN;
      else if (winKind === set.kind + 2 && low === 1) wait = WAITS.PENCHAN;
      else if (winKind === set.kind && low === 7) wait = WAITS.PENCHAN;
      placements.push({ sets: base, wait });
    }
  });
  return placements;
}

function isValuePair(kind, ctx) {
  return isDragon(kind) || kind === ctx.seatWind || kind === ctx.roundWind;
}

function calculateFu({ sets, head, wait, pinfu }, ctx, isClosed) {
  if (pinfu) return ctx.tsumo ? FU_PINFU_TSUMO : FU_MINIMUM_RON;
  let fu = FU_BASE;
  for (const set of sets) {
    if (set.type === 'run') continue;
    let value = set.type === 'kan' ? FU_OPEN_KAN : FU_OPEN_TRIPLET;
    if (set.concealed) value *= 2;
    if (isTerminalOrHonor(set.kind)) value *= 2;
    fu += value;
  }
  // A wind that is both seat and round wind counts twice.
  if (isDragon(head)) fu += FU_VALUE_PAIR;
  if (head === ctx.seatWind) fu += FU_VALUE_PAIR;
  if (head === ctx.roundWind) fu += FU_VALUE_PAIR;
  if (wait === WAITS.KANCHAN || wait === WAITS.PENCHAN || wait === WAITS.TANKI) fu += FU_AWKWARD_WAIT;
  if (ctx.tsumo) fu += FU_TSUMO;
  else if (isClosed) fu += FU_CLOSED_RON;
  // An open hand with nothing but runs is still worth 30 on a ron.
  if (!isClosed && fu === FU_BASE) fu = FU_MINIMUM_RON;
  return Math.ceil(fu / 10) * 10;
}

// Flags that only look at which tiles the hand holds, not how they group.
function tileTraits(allCounts) {
  const suits = new Set();
  let hasHonor = false;
  let allSimples = true;
  let allTerminalsOrHonors = true;
  let allGreen = true;
  allCounts.forEach((count, kind) => {
    if (count === 0) return;
    if (isHonor(kind)) hasHonor = true;
    else suits.add(suitOf(kind));
    if (isTerminalOrHonor(kind)) allSimples = false;
    else allTerminalsOrHonors = false;
    if (!GREEN_KINDS.includes(kind)) allGreen = false;
  });
  return { suits, hasHonor, allSimples, allTerminalsOrHonors, allGreen };
}

function situationalYaku(ctx, isClosed, add) {
  if (ctx.doubleRiichi) add('doubleRiichi');
  else if (ctx.riichi) add('riichi');
  if (ctx.ippatsu && (ctx.riichi || ctx.doubleRiichi)) add('ippatsu');
  if (ctx.tsumo && isClosed) add('menzenTsumo');
  if (ctx.rinshan) add('rinshan');
  if (ctx.chankan) add('chankan');
  if (ctx.haitei) add('haitei');
  if (ctx.houtei) add('houtei');
}

function flushYaku(traits, add) {
  if (traits.suits.size !== 1) return;
  add(traits.hasHonor ? 'honitsu' : 'chinitsu');
}

function isNineGates(shared) {
  const { ctx, closedCounts, traits } = shared;
  if (ctx.melds.length > 0 || traits.hasHonor || traits.suits.size !== 1) return null;
  const start = SUIT_STARTS[[...traits.suits][0]];
  const counts = closedCounts.slice(start, start + NINE_GATES.length);
  if (!counts.every((count, i) => count >= NINE_GATES[i])) return null;
  const before = [...counts];
  before[ctx.winTile.kind - start]--;
  return before.every((count, i) => count === NINE_GATES[i]) ? 'chuuren9' : 'chuuren';
}

function standardYakuman(shared, sets, head, wait) {
  const { ctx, traits } = shared;
  const found = [];
  const triples = sets.filter((s) => s.type !== 'run');
  if (ctx.tenhou) found.push('tenhou');
  if (ctx.chiihou) found.push('chiihou');
  if (triples.filter((s) => isDragon(s.kind)).length === 3) found.push('daisangen');
  const windTriples = triples.filter((s) => isWind(s.kind)).length;
  if (windTriples === 4) found.push('daisuushii');
  else if (windTriples === 3 && isWind(head)) found.push('shousuushii');
  if (traits.suits.size === 0) found.push('tsuuiisou');
  if (traits.allTerminalsOrHonors && !traits.hasHonor) found.push('chinroutou');
  if (traits.allGreen) found.push('ryuuiisou');
  if (triples.filter((s) => s.concealed).length === 4) {
    found.push(wait === WAITS.TANKI ? 'suuankouTanki' : 'suuankou');
  }
  if (sets.filter((s) => s.type === 'kan').length === 4) found.push('suukantsu');
  const nineGates = isNineGates(shared);
  if (nineGates) found.push(nineGates);
  return found;
}

function standardYaku(shared, sets, head, wait) {
  const { ctx, traits, isClosed } = shared;
  const yaku = [];
  const add = (key) => {
    const han = YAKU[key].han[isClosed ? 0 : 1];
    if (han > 0) yaku.push({ key, han });
  };
  const runs = sets.filter((s) => s.type === 'run');
  const triples = sets.filter((s) => s.type !== 'run');
  const hasRun = (kind) => runs.some((s) => s.kind === kind);
  const hasTriple = (kind) => triples.some((s) => s.kind === kind);

  situationalYaku(ctx, isClosed, add);

  const pinfu = isClosed && runs.length === 4 && !isValuePair(head, ctx) && wait === WAITS.RYANMEN;
  if (pinfu) add('pinfu');
  if (traits.allSimples) add('tanyao');

  if (isClosed) {
    const perRun = new Map();
    for (const run of runs) perRun.set(run.kind, (perRun.get(run.kind) || 0) + 1);
    let identicalPairs = 0;
    for (const count of perRun.values()) identicalPairs += Math.floor(count / 2);
    if (identicalPairs === 2) add('ryanpeikou');
    else if (identicalPairs === 1) add('iipeikou');
  }

  if (hasTriple(WHITE)) add('yakuhaiWhite');
  if (hasTriple(GREEN)) add('yakuhaiGreen');
  if (hasTriple(RED)) add('yakuhaiRed');
  if (hasTriple(ctx.seatWind)) add('seatWind');
  if (hasTriple(ctx.roundWind)) add('roundWind');

  const touchesEnd = (set, test) => (set.type === 'run'
    ? numberOf(set.kind) === 1 || numberOf(set.kind) === 7
    : test(set.kind));
  if (traits.allTerminalsOrHonors) {
    add('honroutou');
  } else if (isTerminalOrHonor(head) && sets.every((s) => touchesEnd(s, isTerminalOrHonor))) {
    add(traits.hasHonor ? 'chanta' : 'junchan');
  }

  for (let n = 0; n < 7; n++) {
    if (SUIT_STARTS.every((start) => hasRun(start + n))) add('sanshokuDoujun');
  }
  if (SUIT_STARTS.some((start) => hasRun(start) && hasRun(start + 3) && hasRun(start + 6))) add('ittsu');
  if (triples.length === 4) add('toitoi');
  if (triples.filter((s) => s.concealed).length === 3) add('sanankou');
  for (let n = 0; n < 9; n++) {
    if (SUIT_STARTS.every((start) => hasTriple(start + n))) add('sanshokuDoukou');
  }
  if (sets.filter((s) => s.type === 'kan').length === 3) add('sankantsu');
  if (isDragon(head) && triples.filter((s) => isDragon(s.kind)).length === 2) add('shousangen');
  flushYaku(traits, add);

  return { yaku, pinfu };
}

function countDora(shared) {
  const { ctx, allTiles, allCounts } = shared;
  const count = (indicators) => (indicators || [])
    .reduce((sum, indicator) => sum + allCounts[doraFromIndicator(indicator)], 0);
  return {
    dora: count(ctx.doraIndicators),
    ura: ctx.riichi || ctx.doubleRiichi ? count(ctx.uraIndicators) : 0,
    aka: allTiles.filter((t) => t.red).length,
  };
}

function describe(table, key, extra) {
  return { key, name: table[key].name, english: table[key].english, ...extra };
}

function yakumanResult(keys) {
  const yaku = keys.map((key) => describe(YAKUMAN, key, { yakuman: YAKUMAN[key].value }));
  const yakuman = yaku.reduce((sum, y) => sum + y.yakuman, 0);
  return {
    yaku,
    yakuman,
    han: COUNTED_YAKUMAN_HAN * yakuman,
    fu: 0,
    dora: 0,
    ura: 0,
    aka: 0,
    base: basePoints(0, 0, yakuman),
  };
}

function ordinaryResult(shared, yaku, fu) {
  if (yaku.length === 0) return null;
  const bonus = countDora(shared);
  const han = yaku.reduce((sum, y) => sum + y.han, 0) + bonus.dora + bonus.ura + bonus.aka;
  return {
    yaku: yaku.map(({ key, han: value }) => describe(YAKU, key, { han: value })),
    yakuman: 0,
    han,
    fu,
    ...bonus,
    base: basePoints(han, fu),
  };
}

function scoreStandard(shared, sets, head, wait) {
  const yakuman = standardYakuman(shared, sets, head, wait);
  if (yakuman.length > 0) return yakumanResult(yakuman);
  const { yaku, pinfu } = standardYaku(shared, sets, head, wait);
  const fu = calculateFu({ sets, head, wait, pinfu }, shared.ctx, shared.isClosed);
  return ordinaryResult(shared, yaku, fu);
}

function scoreSevenPairs(shared) {
  const { ctx, traits } = shared;
  const yakuman = [];
  if (ctx.tenhou) yakuman.push('tenhou');
  if (ctx.chiihou) yakuman.push('chiihou');
  if (traits.suits.size === 0) yakuman.push('tsuuiisou');
  if (yakuman.length > 0) return yakumanResult(yakuman);

  const yaku = [];
  const add = (key) => yaku.push({ key, han: YAKU[key].han[0] });
  situationalYaku(ctx, true, add);
  add('chiitoitsu');
  if (traits.allSimples) add('tanyao');
  if (traits.allTerminalsOrHonors) add('honroutou');
  flushYaku(traits, add);
  return ordinaryResult(shared, yaku, FU_SEVEN_PAIRS);
}

function scoreThirteenOrphans(shared) {
  const { ctx, closedCounts } = shared;
  const keys = [closedCounts[ctx.winTile.kind] === 2 ? 'kokushi13' : 'kokushi'];
  if (ctx.tenhou) keys.push('tenhou');
  if (ctx.chiihou) keys.push('chiihou');
  return yakumanResult(keys);
}

function isBetter(a, b) {
  if (a.base !== b.base) return a.base > b.base;
  // A real yakuman outranks the same payout reached by counting han.
  if (a.yakuman !== b.yakuman) return a.yakuman > b.yakuman;
  if (a.han !== b.han) return a.han > b.han;
  return a.fu > b.fu;
}

// ctx: {
//   hand        concealed tiles, winning tile included
//   melds       called sets and concealed kans: [{ type, tiles }]
//   winTile     the tile that completed the hand
//   tsumo       true for a self-draw, false for a ron
//   seatWind, roundWind                 wind kinds (27–30)
//   riichi, doubleRiichi, ippatsu, rinshan, chankan, haitei, houtei,
//   tenhou, chiihou                     how the win happened
//   doraIndicators, uraIndicators       revealed indicator kinds
// }
// Returns { yaku, yakuman, han, fu, dora, ura, aka, base } or null.
export function evaluateWin(ctx) {
  const closedCounts = countKinds(ctx.hand);
  const allTiles = [...ctx.hand, ...ctx.melds.flatMap((m) => m.tiles)];
  const allCounts = countKinds(allTiles);
  const shared = {
    ctx,
    closedCounts,
    allTiles,
    allCounts,
    traits: tileTraits(allCounts),
    isClosed: ctx.melds.every((m) => m.type === 'ankan'),
  };

  const candidates = [];
  if (ctx.melds.length === 0) {
    if (isThirteenOrphans(closedCounts)) candidates.push(scoreThirteenOrphans(shared));
    if (isSevenPairs(closedCounts)) candidates.push(scoreSevenPairs(shared));
  }
  const meldSets = ctx.melds.map(meldToSet);
  for (const split of decomposeHand(closedCounts)) {
    for (const placement of placeWinningTile(split, ctx.winTile.kind, ctx.tsumo)) {
      candidates.push(scoreStandard(shared, [...placement.sets, ...meldSets], split.head, placement.wait));
    }
  }

  let best = null;
  for (const candidate of candidates) {
    if (candidate && (!best || isBetter(candidate, best))) best = candidate;
  }
  return best;
}

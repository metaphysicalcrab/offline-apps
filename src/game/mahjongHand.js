import { KIND_COUNT, TERMINAL_HONOR_KINDS } from './mahjongTiles.js';

// Hand analysis over kind counts (an array of 34 numbers): how far a hand is
// from winning (shanten), which tiles finish it (waits), and every way a
// finished hand splits into a pair plus runs and triplets.
//
// `meldCount` is the number of sets already called (or concealed kans); the
// counts then hold 13 or 14 tiles minus three per meld.

const SUIT_SIZE = 9;
const SUIT_STARTS = [0, 9, 18];
const HONOR_START = 27;
const SETS_IN_HAND = 4;
const CHIITOI_PAIRS = 7;

export const SHANTEN_WON = -1;
export const SHANTEN_TENPAI = 0;

// --- Shanten -----------------------------------------------------------------

// For one suit, the most partial sets (pairs, neighbours, gapped pairs) that
// can sit beside each number of complete sets: best[m] = partial count, or -1
// when m complete sets cannot be made. Cached by the nine counts.
const suitCache = new Map();

function searchSuit(counts, from, complete, partial, best) {
  let i = from;
  while (i < SUIT_SIZE && counts[i] === 0) i++;
  if (i >= SUIT_SIZE) {
    if (partial > best[complete]) best[complete] = partial;
    return;
  }
  if (counts[i] >= 3) {
    counts[i] -= 3;
    searchSuit(counts, i, complete + 1, partial, best);
    counts[i] += 3;
  }
  if (i + 2 < SUIT_SIZE && counts[i + 1] > 0 && counts[i + 2] > 0) {
    counts[i]--; counts[i + 1]--; counts[i + 2]--;
    searchSuit(counts, i, complete + 1, partial, best);
    counts[i]++; counts[i + 1]++; counts[i + 2]++;
  }
  if (counts[i] >= 2) {
    counts[i] -= 2;
    searchSuit(counts, i, complete, partial + 1, best);
    counts[i] += 2;
  }
  if (i + 1 < SUIT_SIZE && counts[i + 1] > 0) {
    counts[i]--; counts[i + 1]--;
    searchSuit(counts, i, complete, partial + 1, best);
    counts[i]++; counts[i + 1]++;
  }
  if (i + 2 < SUIT_SIZE && counts[i + 2] > 0) {
    counts[i]--; counts[i + 2]--;
    searchSuit(counts, i, complete, partial + 1, best);
    counts[i]++; counts[i + 2]++;
  }
  // Leave one tile of this number unused.
  counts[i]--;
  searchSuit(counts, i, complete, partial, best);
  counts[i]++;
}

function suitBlocks(counts, start) {
  let key = 0;
  for (let i = 0; i < SUIT_SIZE; i++) key = key * 5 + counts[start + i];
  let best = suitCache.get(key);
  if (!best) {
    best = [-1, -1, -1, -1, -1];
    searchSuit(counts.slice(start, start + SUIT_SIZE), 0, 0, 0, best);
    suitCache.set(key, best);
  }
  return best;
}

// Honors never form runs, so each kind stands alone.
function honorBlocks(counts) {
  let complete = 0;
  let partial = 0;
  for (let kind = HONOR_START; kind < KIND_COUNT; kind++) {
    if (counts[kind] >= 3) complete++;
    else if (counts[kind] === 2) partial++;
  }
  return { complete, partial };
}

// Best 2×complete + partial over the three suits and the honors, with at most
// four blocks in total (called melds already use some of the four).
function bestBlockScore(counts, meldCount) {
  let combined = [0, -1, -1, -1, -1];
  for (const start of SUIT_STARTS) {
    const table = suitBlocks(counts, start);
    const next = [-1, -1, -1, -1, -1];
    for (let a = 0; a <= SETS_IN_HAND; a++) {
      if (combined[a] < 0) continue;
      for (let b = 0; a + b <= SETS_IN_HAND; b++) {
        if (table[b] < 0) continue;
        const partial = combined[a] + table[b];
        if (partial > next[a + b]) next[a + b] = partial;
      }
    }
    combined = next;
  }
  const honors = honorBlocks(counts);
  let score = -1;
  for (let m = 0; m <= SETS_IN_HAND; m++) {
    if (combined[m] < 0) continue;
    const complete = m + honors.complete + meldCount;
    if (complete > SETS_IN_HAND) continue;
    const partial = Math.min(combined[m] + honors.partial, SETS_IN_HAND - complete);
    score = Math.max(score, 2 * complete + partial);
  }
  return score;
}

// Four sets and a pair.
export function standardShanten(counts, meldCount = 0) {
  const work = [...counts];
  // Without a pair set aside, pairs count as partial sets.
  let best = 8 - bestBlockScore(work, meldCount);
  for (let kind = 0; kind < KIND_COUNT; kind++) {
    if (work[kind] < 2) continue;
    work[kind] -= 2;
    best = Math.min(best, 7 - bestBlockScore(work, meldCount));
    work[kind] += 2;
  }
  return best;
}

// Seven different pairs (four of a kind is not two pairs).
export function chiitoiShanten(counts) {
  let pairs = 0;
  let kinds = 0;
  for (let kind = 0; kind < KIND_COUNT; kind++) {
    if (counts[kind] > 0) kinds++;
    if (counts[kind] >= 2) pairs++;
  }
  return CHIITOI_PAIRS - 1 - pairs + Math.max(0, CHIITOI_PAIRS - kinds);
}

// One of each terminal and honor, plus a second of any of them.
export function kokushiShanten(counts) {
  let kinds = 0;
  let hasPair = false;
  for (const kind of TERMINAL_HONOR_KINDS) {
    if (counts[kind] > 0) kinds++;
    if (counts[kind] >= 2) hasPair = true;
  }
  return TERMINAL_HONOR_KINDS.length - kinds - (hasPair ? 1 : 0);
}

// -1 = complete hand, 0 = tenpai (one tile away), n = n tiles from tenpai.
export function calculateShanten(counts, meldCount = 0) {
  const standard = standardShanten(counts, meldCount);
  if (meldCount > 0) return standard;
  return Math.min(standard, chiitoiShanten(counts), kokushiShanten(counts));
}

export function isCompleteHand(counts, meldCount = 0) {
  return calculateShanten(counts, meldCount) === SHANTEN_WON;
}

// The kinds that would complete a 13-tile (3n+1) hand. A kind these tiles
// already hold four of is skipped. Tiles locked in melds are not known here:
// a caller that cares whether the wait can still arrive checks those itself.
export function findWaits(counts, meldCount = 0) {
  const waits = [];
  const work = [...counts];
  for (let kind = 0; kind < KIND_COUNT; kind++) {
    if (work[kind] >= 4) continue;
    work[kind]++;
    if (calculateShanten(work, meldCount) === SHANTEN_WON) waits.push(kind);
    work[kind]--;
  }
  return waits;
}

// --- Splitting a complete hand ----------------------------------------------

function extractSets(counts, from, sets, out, head) {
  let i = from;
  while (i < KIND_COUNT && counts[i] === 0) i++;
  if (i >= KIND_COUNT) {
    out.push({ head, sets: sets.map((s) => ({ ...s })) });
    return;
  }
  if (counts[i] >= 3) {
    counts[i] -= 3;
    sets.push({ type: 'triplet', kind: i });
    extractSets(counts, i, sets, out, head);
    sets.pop();
    counts[i] += 3;
  }
  const inSuit = i < HONOR_START && (i % SUIT_SIZE) + 2 < SUIT_SIZE;
  if (inSuit && counts[i + 1] > 0 && counts[i + 2] > 0) {
    counts[i]--; counts[i + 1]--; counts[i + 2]--;
    sets.push({ type: 'run', kind: i });
    extractSets(counts, i, sets, out, head);
    sets.pop();
    counts[i]++; counts[i + 1]++; counts[i + 2]++;
  }
}

// Every way the concealed tiles of a complete hand split into one pair plus
// runs and triplets: [{ head, sets: [{ type: 'run' | 'triplet', kind }] }].
// A run's kind is its lowest tile. Empty when the hand is not four sets and a
// pair (it may still be seven pairs or thirteen orphans).
export function decomposeHand(counts) {
  const out = [];
  const work = [...counts];
  for (let kind = 0; kind < KIND_COUNT; kind++) {
    if (work[kind] < 2) continue;
    work[kind] -= 2;
    extractSets(work, 0, [], out, kind);
    work[kind] += 2;
  }
  return out;
}

export function isSevenPairs(counts) {
  let pairs = 0;
  for (let kind = 0; kind < KIND_COUNT; kind++) {
    if (counts[kind] === 2) pairs++;
    else if (counts[kind] !== 0) return false;
  }
  return pairs === CHIITOI_PAIRS;
}

export function isThirteenOrphans(counts) {
  let total = 0;
  for (let kind = 0; kind < KIND_COUNT; kind++) total += counts[kind];
  if (total !== 14) return false;
  return TERMINAL_HONOR_KINDS.every((kind) => counts[kind] >= 1)
    && TERMINAL_HONOR_KINDS.reduce((sum, kind) => sum + counts[kind], 0) === 14;
}

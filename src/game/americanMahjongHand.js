import { CARD_VARIANTS, HAND_SIZE, MIN_JOKER_GROUP } from './americanMahjongCard.js';
import { JOKER, countAmericanKinds } from './americanMahjongTiles.js';

// Measuring a rack against the card. A player's tiles are the concealed ones
// in the rack plus *exposures*: groups called from a discard and laid face up,
// { kind, tiles } where the tiles are that kind and jokers standing in for it.

export function exposedCount(exposures) {
  return exposures.reduce((sum, exposure) => sum + exposure.tiles.length, 0);
}

// An exposure commits a player: it has to be one whole group of the hand they
// finish with. A concealed hand allows none.
export function allowsExposures(variant, exposures) {
  if (exposures.length === 0) return true;
  if (variant.hand.concealed) return false;
  return exposures.every((exposure) => variant.need[exposure.kind] === exposure.tiles.length);
}

// How many more tiles a rack needs for this variant. `counts` are the
// concealed tiles by kind. Jokers stand in only in groups of three or more.
export function tilesAway(variant, counts, exposures = []) {
  let exact = 0;
  let fillable = 0;
  for (const { kind, count } of variant.groups) {
    if (exposures.some((exposure) => exposure.kind === kind)) continue;
    const short = count - counts[kind];
    if (short <= 0) continue;
    if (count >= MIN_JOKER_GROUP) fillable += short;
    else exact += short;
  }
  return exact + Math.max(0, fillable - counts[JOKER]);
}

// Can the variant still be made, given how many of each tile are out of
// sight (`unseen`: not in this rack, not discarded, not exposed)?
export function isLive(variant, counts, exposures, unseen) {
  let jokersNeeded = 0;
  for (const { kind, count } of variant.groups) {
    if (exposures.some((exposure) => exposure.kind === kind)) continue;
    const short = count - counts[kind];
    if (short <= 0) continue;
    const unobtainable = Math.max(0, short - unseen[kind]);
    if (count >= MIN_JOKER_GROUP) jokersNeeded += unobtainable;
    else if (unobtainable > 0) return false;
  }
  return jokersNeeded <= counts[JOKER] + unseen[JOKER];
}

// The hand these fourteen tiles make, or null. When they fit more than one
// hand, the one worth most.
export function findWin(tiles, exposures = []) {
  if (tiles.length + exposedCount(exposures) !== HAND_SIZE) return null;
  const counts = countAmericanKinds(tiles);
  let best = null;
  for (const variant of CARD_VARIANTS) {
    if (!allowsExposures(variant, exposures)) continue;
    if (tilesAway(variant, counts, exposures) !== 0) continue;
    if (!best || variant.hand.value > best.hand.value) best = variant;
  }
  return best;
}

export function isJokerless(tiles, exposures = []) {
  const noJoker = (list) => list.every((tile) => tile.kind !== JOKER);
  return noJoker(tiles) && exposures.every((exposure) => noJoker(exposure.tiles));
}

// The group sizes a discard of `kind` could be called for: three or more of a
// kind, made from the discard and matching tiles or jokers from the rack, as
// one whole group of a hand the player's exposures still allow.
export function exposureSizes(tiles, exposures, kind) {
  if (kind === JOKER || exposures.some((exposure) => exposure.kind === kind)) return [];
  const counts = countAmericanKinds(tiles);
  const usable = counts[kind] + counts[JOKER];
  const sizes = new Set();
  for (const variant of CARD_VARIANTS) {
    const size = variant.need[kind];
    if (size < MIN_JOKER_GROUP || size - 1 > usable || variant.hand.concealed) continue;
    if (allowsExposures(variant, exposures)) sizes.add(size);
  }
  return [...sizes].sort((a, b) => a - b);
}

// The tiles from the rack that go down with a called discard: the real tiles
// first, jokers for the rest. A real tile is worth nothing anywhere else, and
// an exposed joker can be taken by an opponent.
export function exposureTiles(tiles, kind, size) {
  const fromRack = size - 1;
  const naturals = tiles.filter((tile) => tile.kind === kind).slice(0, fromRack);
  const jokers = tiles.filter((tile) => tile.kind === JOKER).slice(0, fromRack - naturals.length);
  if (naturals.length + jokers.length !== fromRack) {
    throw new Error(`Not enough tiles to expose ${size} of kind ${kind}`);
  }
  return [...naturals, ...jokers];
}

// Each card hand at its closest: [{ hand, variant, away, live }], nearest
// first, then dearest. Hands the exposures rule out are left off. With
// `unseen` counts, hands that can no longer be made sort after those that can.
export function closestHands(tiles, exposures = [], { unseen = null } = {}) {
  const counts = countAmericanKinds(tiles);
  const byHand = new Map();
  for (const variant of CARD_VARIANTS) {
    if (!allowsExposures(variant, exposures)) continue;
    const entry = {
      hand: variant.hand,
      variant,
      away: tilesAway(variant, counts, exposures),
      live: unseen ? isLive(variant, counts, exposures, unseen) : true,
    };
    const held = byHand.get(variant.hand.id);
    if (!held || (entry.live && !held.live) || (entry.live === held.live && entry.away < held.away)) {
      byHand.set(variant.hand.id, entry);
    }
  }
  return [...byHand.values()].sort((a, b) => (
    Number(b.live) - Number(a.live) || a.away - b.away || b.hand.value - a.hand.value
  ));
}

// How a rack fills a variant, group by group in card order:
// { kind, count, exposed, held, jokers, missing }. `held` real tiles and
// `jokers` from the rack, `missing` still to find.
export function variantLayout(variant, tiles, exposures = []) {
  const counts = countAmericanKinds(tiles);
  let jokers = counts[JOKER];
  return variant.groups.map(({ kind, count }) => {
    if (exposures.some((exposure) => exposure.kind === kind)) {
      return { kind, count, exposed: true, held: 0, jokers: 0, missing: 0 };
    }
    const held = Math.min(count, counts[kind]);
    const filled = count >= MIN_JOKER_GROUP ? Math.min(count - held, jokers) : 0;
    jokers -= filled;
    return { kind, count, exposed: false, held, jokers: filled, missing: count - held - filled };
  });
}

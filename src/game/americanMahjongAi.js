import { CARD_VARIANTS, HAND_SIZE } from './americanMahjongCard.js';
import { JOKER, countAmericanKinds } from './americanMahjongTiles.js';
import { allowsExposures, tilesAway, isLive, exposureTiles, exposedCount } from './americanMahjongHand.js';
import {
  AMERICAN_PHASES as P, AMERICAN_ACTIONS as A, CHARLESTON_KINDS as K, PASS_SIZE,
  charlestonStep, unseenCounts,
} from './americanMahjongState.js';
import { getLegalActions } from './americanMahjong.js';

// The computer players. They judge a rack by its *outlook*: every hand on the
// card that can still be made, weighted so that the nearest ones count for
// nearly everything and a dearer hand counts a little more than a cheap one.
// Each choice — what to pass, throw, call or exchange — is the one that
// leaves the best outlook.

// Each tile further from a hand divides what that hand is worth to the rack.
// (Weighing the kinds of missing tile differently, and estimating the odds of
// each arriving, were both tried against this in play and did no better.)
const STEP_WEIGHT = 0.22;
const VALUE_BASE = 25;
// A call shows the table a group and rules out every hand without it, so it
// has to bring the rack within this many tiles of a hand to be worth making.
const CALL_WITHIN = 5;
const NOWHERE = 99;

function assess(counts, exposures, unseen) {
  let outlook = 0;
  let away = NOWHERE;
  for (const variant of CARD_VARIANTS) {
    if (!allowsExposures(variant, exposures)) continue;
    if (!isLive(variant, counts, exposures, unseen)) continue;
    const distance = tilesAway(variant, counts, exposures);
    if (distance < away) away = distance;
    outlook += STEP_WEIGHT ** distance * (variant.hand.value / VALUE_BASE);
  }
  return { outlook, away };
}

// The tile whose loss hurts least, among those allowed to go.
function leastUseful(tiles, exposures, unseen, allowed = () => true) {
  const counts = countAmericanKinds(tiles);
  let best = null;
  const tried = new Set();
  for (const tile of tiles) {
    if (tried.has(tile.kind) || !allowed(tile)) continue;
    tried.add(tile.kind);
    counts[tile.kind]--;
    const { outlook } = assess(counts, exposures, unseen);
    counts[tile.kind]++;
    if (!best || outlook > best.outlook) best = { tile, outlook };
  }
  return best;
}

// Tiles the rack could give away, least useful first.
function spareTiles(tiles, exposures, unseen, count) {
  let rest = [...tiles];
  const spare = [];
  while (spare.length < count) {
    const pick = leastUseful(rest, exposures, unseen, (tile) => tile.kind !== JOKER);
    if (!pick) break;
    spare.push(pick.tile);
    rest = rest.filter((tile) => tile.id !== pick.tile.id);
  }
  return spare;
}

// How many tiles a rack holds that its nearest hand has no use for.
function looseTiles(tiles, exposures, unseen) {
  const { away } = assess(countAmericanKinds(tiles), exposures, unseen);
  const spare = tiles.length - (HAND_SIZE - exposedCount(exposures) - away);
  return Math.max(0, spare);
}

function chooseCharleston(state, seat, offers) {
  const tiles = state.hands[seat];
  const exposures = state.exposures[seat];
  const step = charlestonStep(state);
  const unseen = unseenCounts(state, seat);
  const loose = Math.min(PASS_SIZE, looseTiles(tiles, exposures, unseen));
  if (step.kind === K.VOTE) return { type: A.VOTE, again: loose >= PASS_SIZE };
  if (step.kind === K.OFFER) {
    const most = Math.max(...offers.map((offer) => offer.count));
    return { type: A.OFFER, count: Math.min(loose, most) };
  }
  const [offer] = offers;
  // On a blind pass, tiles the rack wants stay in it.
  const count = Math.max(offer.min, Math.min(offer.max, step.blind ? loose : offer.max));
  return { type: A.PASS_TILES, tileIds: spareTiles(tiles, exposures, unseen, count).map((tile) => tile.id) };
}

function chooseTurn(state, seat, offers) {
  if (offers.some((offer) => offer.type === A.MAHJONG)) return { type: A.MAHJONG };
  const tiles = state.hands[seat];
  const exposures = state.exposures[seat];
  const unseen = unseenCounts(state, seat);
  const now = assess(countAmericanKinds(tiles), exposures, unseen);

  // A joker for a real tile, unless the rack needs that tile as itself.
  for (const offer of offers.filter((o) => o.type === A.EXCHANGE)) {
    const after = tiles.map((tile) => (tile.id === offer.tileId ? { ...tile, kind: JOKER } : tile));
    if (assess(countAmericanKinds(after), exposures, unseen).outlook >= now.outlook) return offer;
  }
  const pick = leastUseful(tiles, exposures, unseen);
  return { type: A.DISCARD, tileId: pick.tile.id };
}

function chooseClaim(state, seat, offers) {
  if (offers.some((offer) => offer.type === A.MAHJONG)) return { type: A.MAHJONG };
  const tiles = state.hands[seat];
  const exposures = state.exposures[seat];
  const unseen = unseenCounts(state, seat);
  const { tile } = state.pending;
  const now = assess(countAmericanKinds(tiles), exposures, unseen);

  let best = null;
  for (const offer of offers.filter((o) => o.type === A.CALL)) {
    const down = exposureTiles(tiles, tile.kind, offer.size);
    const rest = tiles.filter((t) => !down.includes(t));
    const after = assess(countAmericanKinds(rest), [...exposures, { kind: tile.kind, tiles: [tile, ...down] }], unseen);
    // With the tile the rack is one bigger: a step nearer is one tile fewer away.
    if (after.away >= now.away || after.away > CALL_WITHIN) continue;
    if (!best || after.outlook > best.outlook) best = { offer, outlook: after.outlook };
  }
  return best ? best.offer : { type: A.PASS };
}

// The action a computer player takes for `seat`, which must have one to take.
export function chooseAmericanAction(state, seat) {
  const offers = getLegalActions(state, seat);
  if (offers.length === 0) throw new Error(`Seat ${seat} has nothing to do`);
  if (state.phase === P.CHARLESTON) return chooseCharleston(state, seat, offers);
  if (state.phase === P.TURN) return chooseTurn(state, seat, offers);
  return chooseClaim(state, seat, offers);
}

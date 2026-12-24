import { AMERICAN_KIND_COUNT, JOKER, americanKindName } from './americanMahjongTiles.js';
import { cardHand, cardSection } from './americanMahjongCard.js';
import { closestHands } from './americanMahjongHand.js';
import {
  AMERICAN_PHASES as P, AMERICAN_ACTIONS as A, CHARLESTON_KINDS as K, PASS_TO, PASS_SIZE,
  SEAT_COUNT, VOTE_STEP, charlestonStep, unseenCounts,
} from './americanMahjongState.js';

// What the table shows, worked out from the game: wording, tallies and the
// hands nearest to a rack. No React here.

const MINUS = '\u2212';
const GROUP_NAMES = { 3: 'pung', 4: 'kong', 5: 'quint', 6: 'sextet' };
const SIDE_WORDS = { [PASS_TO.RIGHT]: 'right', [PASS_TO.ACROSS]: 'opposite', [PASS_TO.LEFT]: 'left' };

// Where `seat` sits as `viewer` sees it: 0 self, 1 right, 2 across, 3 left.
export function sideOf(seat, viewer) {
  return (seat - viewer + SEAT_COUNT) % SEAT_COUNT;
}

// "on your right", "opposite you", "on your left".
export function sidePhrase(side) {
  return side === PASS_TO.ACROSS ? 'opposite you' : `on your ${SIDE_WORDS[side]}`;
}

export function groupName(size) {
  return GROUP_NAMES[size] ?? `${size} of a kind`;
}

export function formatScore(points) {
  if (points === 0) return '0';
  return `${points > 0 ? '+' : MINUS}${Math.abs(points).toLocaleString('en-US')}`;
}

export function handLabel(state) {
  return `Hand ${state.handCount} of ${state.rules.hands}`;
}

// How many of each kind lie discarded, the one on offer included.
export function discardTally(state) {
  const tally = new Array(AMERICAN_KIND_COUNT).fill(0);
  for (const { tile } of state.discards) tally[tile.kind]++;
  if (state.pending) tally[state.pending.tile.kind]++;
  return tally;
}

const nameOf = (state, seat, viewer) => (seat === viewer ? 'You' : state.players[seat].name);

// One line for the last thing that happened at the table.
export function tableTalk(state, viewer) {
  if (state.phase === P.CHARLESTON || state.phase === P.READY) return '';
  const who = (seat) => nameOf(state, seat, viewer);
  if (state.pending) {
    return `${who(state.pending.from)} threw ${americanKindName(state.pending.tile.kind)}`;
  }
  const said = state.announcement;
  if (said?.type === A.MAHJONG) return `${who(said.seat)} called Mah Jongg`;
  if (said?.type === A.CALL) {
    return `${who(said.seat)} called ${americanKindName(said.kind)} for a ${groupName(said.size)}`;
  }
  if (said?.type === A.EXCHANGE) {
    return `${who(said.seat)} swapped ${americanKindName(said.kind)} for a joker`;
  }
  if (state.result?.type === 'wall') return 'The wall is gone: nobody wins';
  const last = state.discards[state.discards.length - 1];
  return last ? `${who(last.seat)} threw ${americanKindName(last.tile.kind)}` : 'East starts';
}

// What `seat` is being asked in the Charleston: { title, detail, waiting }.
export function charlestonPrompt(state, seat, offers) {
  const step = charlestonStep(state);
  const round = state.charleston.step < VOTE_STEP ? 'First Charleston' : 'Second Charleston';
  const target = (to) => {
    const other = (seat + to) % SEAT_COUNT;
    return `${state.players[other].name}, ${sidePhrase(to)}`;
  };
  if (offers.length === 0) {
    const title = step.kind === K.PASS ? round : 'Charleston';
    return { title, detail: 'Waiting for the others…', waiting: true };
  }
  if (step.kind === K.VOTE) {
    return {
      title: 'Go round again?',
      detail: 'A second Charleston — left, across, right — happens only if all four players want it.',
      waiting: false,
    };
  }
  if (step.kind === K.OFFER) {
    return {
      title: 'Courtesy pass',
      detail: `How many tiles will you swap with ${target(PASS_TO.ACROSS)}? You swap the smaller of your two numbers.`,
      waiting: false,
    };
  }
  if (step.kind === K.COURTESY) {
    const count = offers[0].max;
    return {
      title: 'Courtesy pass',
      detail: `Choose ${count} ${count === 1 ? 'tile' : 'tiles'} to swap with ${target(PASS_TO.ACROSS)}.`,
      waiting: false,
    };
  }
  const blind = step.blind
    ? ' You may pick fewer: the rest are passed on, unseen, from the tiles coming to you.'
    : '';
  return {
    title: round,
    detail: `Pass ${PASS_SIZE} tiles to ${target(step.to)}. Jokers stay.${blind}`,
    waiting: false,
  };
}

// The button that hands over the chosen tiles.
export function passButtonLabel(offer, chosen) {
  if (offer.max === PASS_SIZE && offer.min === 0 && chosen < PASS_SIZE) {
    const blind = PASS_SIZE - chosen;
    return chosen === 0 ? `Pass ${blind} blind` : `Pass ${chosen} + ${blind} blind`;
  }
  return `Pass ${offer.max === offer.min ? offer.max : chosen}`;
}

// The hands nearest the rack of `seat`, counting out what it can see.
export function closestFor(state, seat, limit) {
  const unseen = unseenCounts(state, seat);
  return closestHands(state.hands[seat], state.exposures[seat], { unseen }).slice(0, limit);
}

export function awayLabel(away) {
  if (away === 0) return 'Mah Jongg';
  return away === 1 ? '1 tile away' : `${away} tiles away`;
}

// A card hand in words, for a screen reader: "Runs: FF 1111 2222 3333.
// Any 3 numbers in a row, three suits. Exposed, 35."
export function handInWords(hand) {
  const pattern = hand.pattern.replace(/[abc](?= |$)/g, '');
  const parts = [`${cardSection(hand.section).title}: ${pattern}`];
  if (hand.note) parts.push(hand.note);
  parts.push(`${hand.concealed ? 'Concealed' : 'Exposed'}, ${hand.value}`);
  return `${parts.join('. ')}.`;
}

// The finished hand, for the result sheet.
export function resultSummary(state, viewer) {
  const { result } = state;
  if (result.type !== 'win') {
    return { headline: 'Wall game', how: 'The wall ran out before anyone made a hand. Nothing is paid.' };
  }
  const mine = result.seat === viewer;
  const winner = nameOf(state, result.seat, viewer);
  const headline = mine ? 'Mah Jongg! You win' : `${winner} wins`;
  let how = `${winner} picked the last tile from the wall: everyone pays double.`;
  if (!result.selfPicked) {
    const thrower = result.from === viewer ? 'You' : state.players[result.from].name;
    how = `${thrower} threw the last tile and ${result.from === viewer ? 'pay' : 'pays'} double.`;
  }
  if (result.jokerless) how += ' No jokers in the hand: every payment is doubled.';
  return { headline, how, hand: cardHand(result.handId) };
}

// The winner's fourteen tiles as the card writes the hand: one list of tiles
// per group, exposures as they lie and jokers where they stand in.
export function winningGroups(state) {
  const { seat, groups } = state.result;
  const rack = [...state.hands[seat]];
  const take = (kind) => rack.splice(rack.findIndex((tile) => tile.kind === kind), 1)[0];
  const held = (kind) => rack.some((tile) => tile.kind === kind);
  // Real tiles first, so no group takes a joker another needs less.
  const laid = groups.map(({ kind, count }) => {
    const exposure = state.exposures[seat].find((e) => e.kind === kind);
    if (exposure) return { tiles: [...exposure.tiles], exposed: true, count };
    const tiles = [];
    while (tiles.length < count && held(kind)) tiles.push(take(kind));
    return { tiles, exposed: false, count };
  });
  for (const group of laid) {
    while (group.tiles.length < group.count && held(JOKER)) group.tiles.push(take(JOKER));
  }
  return laid.map(({ tiles, exposed }) => ({ tiles, exposed }));
}

export function placeWord(place) {
  return ['first', 'second', 'third', 'fourth'][place - 1];
}

export function recordLine(record) {
  const [first] = record.places;
  const games = `${record.games} ${record.games === 1 ? 'game' : 'games'} played`;
  return `${games} · first place ${first} ${first === 1 ? 'time' : 'times'}`;
}

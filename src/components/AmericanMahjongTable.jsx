import React, { useMemo, useState } from 'react';
import MahjongTile from './MahjongTile.jsx';
import { CardPattern } from './AmericanMahjongCard.jsx';
import {
  AMERICAN_PHASES as P, AMERICAN_ACTIONS as A, CHARLESTON_KINDS as K, CHARLESTON_STEPS,
  PASS_TO, SEAT_WINDS, seatWindOf, lastDiscard,
} from '../game/americanMahjongState.js';
import {
  sortAmericanTiles, americanKindName, suitKind, windKind, CRAK, BAM, DOT, FLOWER, JOKER,
} from '../game/americanMahjongTiles.js';
import { RED, GREEN, WHITE } from '../game/mahjongTiles.js';
import {
  sideOf, groupName, formatScore, handLabel, discardTally, tableTalk, charlestonPrompt,
  passButtonLabel, awayLabel, handInWords,
} from '../game/americanMahjongView.js';
import { HUMAN_SEAT } from '../hooks/useAmericanMahjong.js';

const NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
// The discards, one cell for each face: a row to a suit, then everything else.
const DISCARD_ROWS = [
  { label: 'Craks', kinds: NUMBERS.map((n) => suitKind(CRAK, n)) },
  { label: 'Bams', kinds: NUMBERS.map((n) => suitKind(BAM, n)) },
  { label: 'Dots', kinds: NUMBERS.map((n) => suitKind(DOT, n)) },
  { label: 'Winds, dragons, flowers and jokers', kinds: [0, 1, 2, 3].map(windKind).concat(RED, GREEN, WHITE, FLOWER, JOKER) },
];
const SIDE_NAMES = { [PASS_TO.RIGHT]: 'right', [PASS_TO.ACROSS]: 'across', [PASS_TO.LEFT]: 'left' };
const STEP_NAMES = { [PASS_TO.RIGHT]: 'Right', [PASS_TO.ACROSS]: 'Across', [PASS_TO.LEFT]: 'Left' };
const NO_DRAFT = { key: null, selectedId: null, picked: [] };
const capital = (word) => word[0].toUpperCase() + word.slice(1);

export function Exposure({ exposure }) {
  const jokers = exposure.tiles.filter((tile) => tile.kind === JOKER).length;
  const label = `${capital(groupName(exposure.tiles.length))} of ${americanKindName(exposure.kind)}`
    + `${jokers > 0 ? `, ${jokers} ${jokers === 1 ? 'joker' : 'jokers'}` : ''}`;
  return (
    <span className="mj-meld" role="img" aria-label={label}>
      {exposure.tiles.map((tile) => <MahjongTile key={tile.id} american tile={tile} aria-hidden label="" />)}
    </span>
  );
}

function SeatRow({ game, seat }) {
  const player = game.players[seat];
  const wind = seatWindOf(game, seat);
  const playing = game.phase === P.TURN && game.turn === seat;
  const rack = game.hands[seat].length;
  const exposures = game.exposures[seat];
  const classes = ['am-seat'];
  if (playing) classes.push('is-turn');
  if (exposures.length > 0) classes.push('has-exposures');
  return (
    <div className={classes.join(' ')}>
      <span
        className={`mj-wind-badge${wind === 0 ? ' is-dealer' : ''}`}
        role="img"
        aria-label={SEAT_WINDS[wind]}
      >
        {SEAT_WINDS[wind][0]}
      </span>
      <span className="am-seat-name">{player.name}</span>
      <span className="am-seat-side">{SIDE_NAMES[sideOf(seat, HUMAN_SEAT)]}</span>
      {playing && <span className="mj-chip">Playing</span>}
      {exposures.length > 0 && (
        <div className="am-seat-exposures" role="group" aria-label={`${player.name}'s exposed tiles`}>
          {exposures.map((exposure, i) => <Exposure key={i} exposure={exposure} />)}
        </div>
      )}
      <span className="am-seat-rack" role="img" aria-label={`${rack} tiles in the rack`}>
        <MahjongTile back aria-hidden label="" />
        <span className="mj-num" aria-hidden>{rack}</span>
      </span>
      <span className="mj-points am-seat-points">{formatScore(player.points)}</span>
    </div>
  );
}

function Discards({ game }) {
  const tally = useMemo(() => discardTally(game), [game]);
  const latest = lastDiscard(game)?.tile.kind ?? null;
  return (
    <div className="am-discards" role="group" aria-label="Discards">
      {DISCARD_ROWS.map((row) => (
        <div key={row.label} className="am-discards-row" role="group" aria-label={row.label}>
          {row.kinds.map((kind) => {
            const count = tally[kind];
            const classes = ['am-cell'];
            if (count === 0) classes.push('is-empty');
            if (kind === latest) classes.push('is-latest');
            return (
              <span
                key={kind}
                className={classes.join(' ')}
                role="img"
                aria-label={`${americanKindName(kind)}: ${count === 0 ? 'none' : count} discarded`}
              >
                <MahjongTile american tile={{ kind }} aria-hidden label="" />
                {count > 1 && <b className="am-cell-count mj-num" aria-hidden>{count}</b>}
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}

// Where the Charleston has got to: the passes in order, the current one marked.
function CharlestonSteps({ game }) {
  const { step, stoppedBy } = game.charleston;
  const cells = CHARLESTON_STEPS.map((entry, index) => ({ entry, index }))
    .filter(({ entry }) => entry.kind === K.PASS || entry.kind === K.COURTESY);
  const stopper = stoppedBy ? stoppedBy.map((seat) => game.players[seat].name).join(' and ') : null;
  return (
    <div className="am-charleston">
      <div className="am-charleston-title">The Charleston</div>
      <ol className="am-charleston-steps">
        {cells.map(({ entry, index }) => {
          // The vote and the offer belong to the pass that follows them.
          const current = index === step || (index === step + 1 && CHARLESTON_STEPS[step].kind !== K.PASS);
          const skipped = stoppedBy && index > 3 && entry.kind === K.PASS;
          const state = skipped ? 'is-skipped' : current ? 'is-current' : index < step ? 'is-done' : '';
          return (
            <li key={entry.id} className={`am-charleston-step ${state}`} aria-current={current ? 'step' : undefined}>
              {entry.kind === K.COURTESY ? 'Courtesy' : STEP_NAMES[entry.to]}
            </li>
          );
        })}
      </ol>
      {stopper && <div className="mj-field-hint">{`${stopper} stopped the second Charleston.`}</div>}
    </div>
  );
}

function turnPrompt({ game, humanTurn, offered, selected }) {
  if (game.phase === P.HAND_OVER || game.phase === P.GAME_OVER) return '';
  if (offered) return 'Take it?';
  if (humanTurn) {
    if (selected) return `Tap ${americanKindName(selected.kind)} again, or Discard, to throw it.`;
    const drawn = game.hands[HUMAN_SEAT].find((tile) => tile.id === game.drawn);
    return drawn ? `You drew ${americanKindName(drawn.kind)}. Pick a tile to throw.` : 'Pick a tile to throw.';
  }
  if (game.phase === P.TURN) return `${game.players[game.turn].name} is playing…`;
  return 'Waiting for the others…';
}

// The table for American Mah Jongg: the three other players, the discards
// (or the Charleston), and the person's own tiles and choices.
export default function AmericanMahjongTable({
  game, legalActions, nearest, onAct, onOpenMenu, onOpenCard, footer,
}) {
  const inCharleston = game.phase === P.CHARLESTON;
  const humanTurn = game.phase === P.TURN && game.turn === HUMAN_SEAT;
  const offered = game.phase === P.CALLS && legalActions.length > 0;

  // Half-made choices belong to one decision. Keyed to it, they are gone the
  // moment the table moves on — with no effect to run a render late. In the
  // Charleston the others choose while the person does, so the key there is
  // the pass, not the move.
  const decisionKey = inCharleston
    ? `${game.handCount}:pass:${game.charleston.step}`
    : `${game.handCount}:${game.phase}:${game.moveCount}`;
  const [draft, setDraft] = useState(NO_DRAFT);
  const { selectedId, picked } = draft.key === decisionKey ? draft : NO_DRAFT;
  const updateDraft = (patch) => setDraft((prev) => ({
    ...(prev.key === decisionKey ? prev : NO_DRAFT), ...patch, key: decisionKey,
  }));

  const hand = game.hands[HUMAN_SEAT];
  const drawnId = humanTurn ? game.drawn : null;
  const shownHand = useMemo(() => {
    const sorted = sortAmericanTiles(hand.filter((tile) => tile.id !== drawnId));
    const drawn = hand.find((tile) => tile.id === drawnId);
    return drawn ? [...sorted, drawn] : sorted;
  }, [hand, drawnId]);

  const byType = (type) => legalActions.filter((action) => action.type === type);
  const passOffer = byType(A.PASS_TILES)[0] ?? null;
  const votes = byType(A.VOTE);
  const offers = byType(A.OFFER);
  const mahjong = byType(A.MAHJONG)[0];
  const exchanges = byType(A.EXCHANGE);
  const calls = byType(A.CALL);
  const pass = byType(A.PASS)[0];
  const discardIds = useMemo(() => new Set(byType(A.DISCARD).map((action) => action.tileId)), [legalActions]);
  const passableIds = useMemo(() => new Set(passOffer ? passOffer.tileIds : []), [passOffer]);
  const received = inCharleston ? game.charleston.received[HUMAN_SEAT] : [];
  const selected = hand.find((tile) => tile.id === selectedId) ?? null;

  const tapTile = (id) => {
    if (passOffer) {
      if (picked.includes(id)) updateDraft({ picked: picked.filter((other) => other !== id) });
      else if (passableIds.has(id) && picked.length < passOffer.max) updateDraft({ picked: [...picked, id] });
      return;
    }
    if (!discardIds.has(id)) return;
    if (id === selectedId) onAct({ type: A.DISCARD, tileId: id });
    else updateDraft({ selectedId: id });
  };
  const usable = (id) => (passOffer ? passableIds.has(id) && passOffer.max > 0 : humanTurn && discardIds.has(id));

  const charleston = inCharleston ? charlestonPrompt(game, HUMAN_SEAT, legalActions) : null;
  const prompt = charleston
    ? charleston.detail
    : turnPrompt({ game, humanTurn, offered, selected });
  const talk = tableTalk(game, HUMAN_SEAT);
  const offeredTile = offered ? game.pending.tile : null;

  let actions = null;
  if (footer) {
    actions = footer;
  } else if (passOffer) {
    const ready = picked.length >= passOffer.min && picked.length <= passOffer.max;
    actions = (
      <button
        className="mj-btn mj-btn--win"
        disabled={!ready}
        onClick={() => onAct({ type: A.PASS_TILES, tileIds: picked })}
      >
        {passButtonLabel(passOffer, picked.length)}
      </button>
    );
  } else if (votes.length > 0) {
    actions = (
      <>
        <button className="mj-btn mj-btn--call" onClick={() => onAct({ type: A.VOTE, again: true })}>Go again</button>
        <button className="mj-btn" onClick={() => onAct({ type: A.VOTE, again: false })}>Stop here</button>
      </>
    );
  } else if (offers.length > 0) {
    actions = offers.map((offer) => (
      <button
        key={offer.count}
        className="mj-btn am-btn--count"
        onClick={() => onAct(offer)}
        aria-label={offer.count === 0 ? 'Swap no tiles' : `Swap ${offer.count}`}
      >
        {offer.count === 0 ? 'None' : <span className="mj-num">{offer.count}</span>}
      </button>
    ));
  } else if (offered) {
    actions = (
      <>
        {mahjong && <button className="mj-btn mj-btn--win" onClick={() => onAct(mahjong)}>Mah Jongg</button>}
        {calls.map((call) => (
          <button key={call.size} className="mj-btn mj-btn--call" onClick={() => onAct(call)}>
            {capital(groupName(call.size))}
          </button>
        ))}
        {pass && <button className="mj-btn" onClick={() => onAct(pass)}>Pass</button>}
      </>
    );
  } else if (humanTurn) {
    actions = (
      <>
        {mahjong && <button className="mj-btn mj-btn--win" onClick={() => onAct(mahjong)}>Mah Jongg</button>}
        {exchanges.map((exchange) => {
          const kind = hand.find((tile) => tile.id === exchange.tileId).kind;
          return (
            <button
              key={`${exchange.seat}-${exchange.index}`}
              className="mj-btn mj-btn--call"
              onClick={() => onAct(exchange)}
            >
              {`Joker for ${americanKindName(kind)}`}
            </button>
          );
        })}
        {selected && (
          <button className="mj-btn" onClick={() => onAct({ type: A.DISCARD, tileId: selected.id })}>Discard</button>
        )}
      </>
    );
  }

  const east = SEAT_WINDS[seatWindOf(game, HUMAN_SEAT)];
  return (
    <>
      <div className="bj-top">
        <div className="am-status">
          <span
            className={`mj-wind-badge${east === 'East' ? ' is-dealer' : ''}`}
            role="img"
            aria-label={`You are ${east}`}
          >
            {east[0]}
          </span>
          <span className="am-status-hand">{handLabel(game)}</span>
          <span className="am-status-wall">
            Wall <b className="mj-num">{game.wall.length}</b>
          </span>
          <span className="am-status-score" role="img" aria-label={`Your score: ${formatScore(game.players[HUMAN_SEAT].points)}`}>
            <span aria-hidden>You</span>
            <b className="mj-points" aria-hidden>{formatScore(game.players[HUMAN_SEAT].points)}</b>
          </span>
          <button className="mj-btn tap-target am-status-btn" onClick={onOpenCard} aria-haspopup="dialog">Card</button>
          <button className="mj-btn tap-target am-status-btn" onClick={onOpenMenu} aria-haspopup="dialog">Menu</button>
        </div>
      </div>

      <div className="bj-middle am-middle">
        <div className="am-seats">
          {[1, 2, 3].map((side) => <SeatRow key={side} game={game} seat={(HUMAN_SEAT + side) % 4} />)}
        </div>
        {inCharleston ? <CharlestonSteps game={game} /> : (
          <div className="am-centre">
            <div className="am-talk" aria-live="polite">{talk}</div>
            <Discards game={game} />
          </div>
        )}
      </div>

      <div className="bj-bottom">
        <div className="mj-own">
          {game.exposures[HUMAN_SEAT].length > 0 && (
            <div className="mj-own-melds" role="group" aria-label="Your exposed tiles">
              {game.exposures[HUMAN_SEAT].map((exposure, i) => <Exposure key={i} exposure={exposure} />)}
            </div>
          )}

          {nearest && (
            <button
              className="am-hint tap-target"
              onClick={onOpenCard}
              aria-haspopup="dialog"
              aria-label={`Nearest hand: ${handInWords(nearest.hand)} ${awayLabel(nearest.away)}. Open the card.`}
            >
              <span className="am-hint-label" aria-hidden>Nearest</span>
              <CardPattern hand={nearest.hand} />
              <span className="am-hint-away" aria-hidden>{awayLabel(nearest.away)}</span>
            </button>
          )}

          <div className="mj-hand">
            <div className="mj-hand-row" role="group" aria-label="Your tiles">
              {shownHand.map((tile) => {
                const live = usable(tile.id);
                const chosen = tile.id === selectedId || picked.includes(tile.id);
                const classes = ['mj-hand-tile'];
                if (chosen) classes.push('is-selected');
                if (tile.id === drawnId) classes.push('is-drawn');
                if (received.includes(tile.id)) classes.push('is-new');
                if ((humanTurn || passOffer) && !live) classes.push('is-blocked');
                const notes = [
                  tile.id === drawnId ? 'just drawn' : null,
                  received.includes(tile.id) ? 'just passed to you' : null,
                ].filter(Boolean);
                return (
                  <button
                    key={tile.id}
                    className={classes.join(' ')}
                    onClick={() => tapTile(tile.id)}
                    disabled={!live}
                    aria-pressed={live ? chosen : undefined}
                    aria-label={[americanKindName(tile.kind), ...notes].join(', ')}
                  >
                    <MahjongTile american tile={tile} aria-hidden label="" />
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mj-prompt am-prompt">
            {charleston && <strong className="am-prompt-title">{charleston.title}</strong>}
            {offeredTile && (
              <span className="am-prompt-tile">
                <MahjongTile american tile={offeredTile} aria-hidden label="" />
                <span>{`${talk}.`}</span>
              </span>
            )}
            <span>{prompt}</span>
          </div>
          <div className="sr-only" aria-live="polite">
            {charleston ? `${charleston.title}. ${prompt}` : prompt}
          </div>
          <div className="mj-actions">{actions}</div>
        </div>
      </div>
    </>
  );
}

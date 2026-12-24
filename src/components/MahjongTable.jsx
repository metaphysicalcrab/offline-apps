import React, { useEffect, useMemo, useRef, useState } from 'react';
import MahjongTile from './MahjongTile.jsx';
import { EAST, WIND_NAMES, sortTiles, tileName, kindName } from '../game/mahjongTiles.js';
import {
  MAHJONG_PHASES, MAHJONG_ACTIONS, MELD_TYPES, SEAT_COUNT,
  seatWindOf, describeWaits, isFuriten, isHandClosed,
} from '../game/mahjongState.js';
import {
  tablePosition, meldLayout, pondRows, roundLabel, callLabel, formatPoints,
} from '../game/mahjongView.js';
import { forcedDiscard } from '../game/mahjong.js';
import { HUMAN_SEAT } from '../hooks/useMahjong.js';

const A = MAHJONG_ACTIONS;
const SEATS = Array.from({ length: SEAT_COUNT }, (_, seat) => seat);
const NO_TILES = new Set();
const NO_DRAFT = { key: null, selectedId: null, riichiMode: false, chooser: null };
// How long a call ("Pon") stays up over the board; matches the mjCall animation.
const CALL_BANNER_MS = 1200;

// A tile's name as it reads inside a sentence.
const spoken = (tile) => tileName(tile).toLowerCase();
const windLetter = (game, seat) => WIND_NAMES[seatWindOf(game, seat) - EAST][0];
const windName = (game, seat) => WIND_NAMES[seatWindOf(game, seat) - EAST];

const MELD_NAMES = {
  [MELD_TYPES.CHI]: 'Run',
  [MELD_TYPES.PON]: 'Triplet',
  [MELD_TYPES.MINKAN]: 'Kan',
  [MELD_TYPES.KAKAN]: 'Kan',
  [MELD_TYPES.ANKAN]: 'Concealed kan',
};

// "East 1": the wind in the display face, the number in plain numerals.
function RoundLabel({ game, className }) {
  const [wind, number] = roundLabel(game).split(' ');
  return <span className={className}>{wind} <span className="mj-num">{number}</span></span>;
}

export function Meld({ meld, owner, indexed }) {
  const shown = meld.tiles.find((t) => t.id !== meld.called) || meld.tiles[0];
  const label = meld.type === MELD_TYPES.CHI
    ? `Run of ${meld.tiles.map((t) => kindName(t.kind)).join(', ')}`
    : `${MELD_NAMES[meld.type]} of ${kindName(shown.kind)}`;
  return (
    <span className="mj-meld" role="group" aria-label={label}>
      {meldLayout(meld, owner).map(({ tile, sideways, back }) => (
        <MahjongTile key={tile.id} tile={tile} back={back} sideways={sideways} indexed={indexed} />
      ))}
    </span>
  );
}

function Pond({ discards, latestId, indexed }) {
  return (
    <div className="mj-pond">
      {pondRows(discards).map((row, i) => (
        <div key={i} className="mj-pond-row">
          {row.map((d) => (
            <MahjongTile
              key={d.tile.id}
              tile={d.tile}
              sideways={d.riichi}
              indexed={indexed}
              className={[
                d.tsumogiri ? 'mj-tile--tsumogiri' : '',
                d.tile.id === latestId ? 'mj-tile--latest' : '',
              ].join(' ').trim()}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

// The most recent discard still lying in a pond.
function latestDiscardId(game) {
  let latest = null;
  for (const pond of game.discards) {
    for (const d of pond) if (!latest || d.order > latest.order) latest = d;
  }
  return latest && latest.calledBy === null ? latest.tile.id : null;
}

function seatSummary(game, seat) {
  const player = game.players[seat];
  return [
    seat === HUMAN_SEAT ? 'You' : player.name,
    `${windName(game, seat)} seat${seat === game.dealer ? ', dealer' : ''}`,
    `${formatPoints(player.points)} points`,
    game.riichi[seat] ? 'in riichi' : null,
  ].filter(Boolean).join(', ');
}

// The square in the middle of the table. The console at its centre names each
// seat on the side facing that player; discards fall in front of it, and each
// opponent's called tiles lie in the corner to their right.
function Board({ game, indexed, banner }) {
  const latestId = latestDiscardId(game);
  const activeSeat = game.phase === MAHJONG_PHASES.TURN ? game.turn : null;
  return (
    <div className="mj-board-wrap">
      <div className="mj-board">
        <div className="mj-centre">
          <RoundLabel game={game} className="mj-centre-round" />
          <span className="mj-centre-wall"><b>{game.wall.length}</b> left</span>
        </div>
        {SEATS.map((seat) => {
          const position = tablePosition(seat, HUMAN_SEAT);
          const player = game.players[seat];
          return (
            <div
              key={seat}
              className={`mj-seat-layer mj-seat-layer--${position}`}
              role="group"
              aria-label={`${seatSummary(game, seat)}. Discards:`}
            >
              <Pond discards={game.discards[seat]} latestId={latestId} indexed={indexed} />
              <div className={`mj-seat-mark${seat === activeSeat ? ' is-turn' : ''}`} aria-hidden>
                <span className="mj-seat-label">
                  <span className={`mj-wind-badge${seat === game.dealer ? ' is-dealer' : ''}`}>{windLetter(game, seat)}</span>
                  <span className="mj-seat-name">{player.name}</span>
                  <span className="mj-points">{formatPoints(player.points)}</span>
                </span>
                {game.riichi[seat]?.accepted && <span className="mj-riichi-stick" />}
              </div>
            </div>
          );
        })}
        {SEATS.filter((seat) => seat !== HUMAN_SEAT && game.melds[seat].length > 0).map((seat) => (
          <div
            key={seat}
            className={`mj-corner mj-corner--${tablePosition(seat, HUMAN_SEAT)}`}
            role="group"
            aria-label={`${game.players[seat].name}'s called tiles`}
          >
            {game.melds[seat].map((meld, i) => <Meld key={i} meld={meld} owner={seat} indexed={indexed} />)}
          </div>
        ))}
        {banner && (
          <div key={banner.key} className={`mj-call mj-call--${tablePosition(banner.seat, HUMAN_SEAT)}`}>
            {banner.label}
          </div>
        )}
      </div>
    </div>
  );
}

// The tiles an option would show: what leaves the hand, then the claimed tile.
function optionTiles(game, action) {
  const hand = game.hands[HUMAN_SEAT];
  if (action.type === A.ANKAN) return { own: hand.filter((t) => t.kind === action.kind), claimed: null };
  if (action.type === A.KAKAN) return { own: hand.filter((t) => t.id === action.tile), claimed: null };
  const own = sortTiles(hand.filter((t) => action.tiles.includes(t.id)));
  return { own, claimed: game.pending.tile };
}

function optionLabel(game, action) {
  const { own, claimed } = optionTiles(game, action);
  const names = own.map(spoken).join(', ');
  if (action.type === A.ANKAN) return `Concealed kan of ${kindName(action.kind).toLowerCase()}`;
  if (action.type === A.KAKAN) return `Add the ${names} to your triplet`;
  return `${callLabel(action.type)} with ${names} and the ${spoken(claimed)}`;
}

function describePrompt({ game, humanTurn, autoDiscard, riichiMode, offered, selected }) {
  if (game.phase === MAHJONG_PHASES.HAND_OVER) return 'The hand is over.';
  if (offered) {
    const { pending } = game;
    const name = game.players[pending.from].name;
    if (pending.window === 'discard') return `${name} discarded the ${spoken(pending.tile)}.`;
    return `${name} is making a kan with the ${spoken(pending.tile)}.`;
  }
  if (humanTurn) {
    if (autoDiscard) return 'Riichi: your draw goes straight back out.';
    if (riichiMode) return selected ? 'Tap it again to declare riichi.' : 'Riichi: choose the tile to discard.';
    return selected ? `Tap the ${spoken(selected)} again to discard it.` : 'Your turn: tap a tile to choose it.';
  }
  if (game.phase === MAHJONG_PHASES.TURN) return `${game.players[game.turn].name} is playing.`;
  return 'Waiting for the other players.';
}

export default function MahjongTable({ game, legalActions, indexed, onAct, onOpenMenu, footer }) {
  const [banner, setBanner] = useState(null);

  // What the player has half-chosen — a tile picked out, riichi armed, a list
  // of ways to call — belongs to one decision. It is kept with that decision's
  // key, so it lapses by itself the moment the table moves on.
  const decisionKey = [
    game.handCount, game.phase, game.turn, game.discardCount, game.kanCount, game.pending?.tile.id ?? '',
  ].join(':');
  const [draft, setDraft] = useState(NO_DRAFT);
  const { selectedId, riichiMode, chooser } = draft.key === decisionKey ? draft : NO_DRAFT;
  const updateDraft = (patch) => setDraft((prev) => ({
    ...(prev.key === decisionKey ? prev : NO_DRAFT), ...patch, key: decisionKey,
  }));
  const setSelectedId = (id) => updateDraft({ selectedId: id });
  const setChooser = (options) => updateDraft({ chooser: options });

  // Show each new call over the board for a moment — but not one that was
  // already on the table when the game was reopened.
  const announcementKey = game.announcement ? `${game.handCount}:${game.announcement.id}` : null;
  const seenAnnouncement = useRef(announcementKey);
  useEffect(() => {
    if (announcementKey === seenAnnouncement.current) return undefined;
    seenAnnouncement.current = announcementKey;
    if (!game.announcement) return undefined;
    setBanner({ key: announcementKey, seat: game.announcement.seat, label: callLabel(game.announcement.type) });
    const timer = setTimeout(() => setBanner(null), CALL_BANNER_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [announcementKey]);

  const hand = game.hands[HUMAN_SEAT];
  const humanTurn = game.phase === MAHJONG_PHASES.TURN && game.turn === HUMAN_SEAT;
  const drawnId = humanTurn ? game.drawn : null;
  const shownHand = useMemo(() => {
    const sorted = sortTiles(hand.filter((t) => t.id !== drawnId));
    const drawn = hand.find((t) => t.id === drawnId);
    return drawn ? [...sorted, drawn] : sorted;
  }, [hand, drawnId]);

  const byType = (type) => legalActions.filter((a) => a.type === type);
  const discardIds = new Set(byType(A.DISCARD).map((a) => a.tile));
  const riichiIds = new Set(byType(A.RIICHI).map((a) => a.tile));
  const tsumo = byType(A.TSUMO)[0];
  const ron = byType(A.RON)[0];
  const pass = byType(A.PASS)[0];
  const kyuushu = byType(A.KYUUSHU)[0];
  const chis = byType(A.CHI);
  const pons = byType(A.PON);
  const kans = [...byType(A.ANKAN), ...byType(A.KAKAN), ...byType(A.KAN)];
  const offered = game.phase === MAHJONG_PHASES.CALLS && legalActions.length > 0;

  // In riichi with nothing to decide, the draw is thrown for the player.
  const autoDiscard = Boolean(forcedDiscard(game, HUMAN_SEAT));
  const activeIds = autoDiscard ? NO_TILES : (riichiMode ? riichiIds : discardIds);
  const selected = hand.find((t) => t.id === selectedId) || null;

  const confirmSelected = () => {
    if (selectedId === null) return;
    onAct({ type: riichiMode ? A.RIICHI : A.DISCARD, tile: selectedId });
  };
  const tapTile = (id) => {
    if (!activeIds.has(id)) return;
    if (id === selectedId) confirmSelected();
    else setSelectedId(id);
  };
  const choose = (options) => {
    if (options.length === 1) onAct(options[0]);
    else setChooser(options);
  };
  const toggleRiichi = () => {
    const entering = !riichiMode;
    updateDraft({ riichiMode: entering, selectedId: entering && riichiIds.size === 1 ? [...riichiIds][0] : null });
  };

  // What the hand is waiting on: as it stands between turns, or as it would
  // be after discarding the chosen tile.
  const waits = useMemo(() => {
    if (game.phase === MAHJONG_PHASES.HAND_OVER) return null;
    const waiting = hand.length % 3 === 1;
    if (!waiting && !selected) return null;
    const rest = waiting ? hand : hand.filter((t) => t !== selected);
    const list = describeWaits(game, HUMAN_SEAT, rest);
    if (list.length === 0) return null;
    const thrown = new Set(game.discards[HUMAN_SEAT].map((d) => d.tile.kind));
    if (selected) thrown.add(selected.kind);
    const furiten = waiting ? isFuriten(game, HUMAN_SEAT) : list.some((w) => thrown.has(w.kind));
    return { list, furiten, left: list.reduce((sum, w) => sum + w.remaining, 0), preview: !waiting };
  }, [game, hand, selected]);
  const yakuless = waits?.list.some((w) => !w.hasYaku);

  const prompt = describePrompt({ game, humanTurn, autoDiscard, riichiMode, offered, selected });
  const waitsLabel = waits
    ? `${waits.preview ? 'Would wait' : 'Waiting'} on ${waits.list.map((w) => kindName(w.kind)).join(', ')}, ${waits.left} left`
      + `${waits.furiten ? '. Furiten: win by self-draw only' : ''}`
    : '';

  let actions = null;
  if (footer) {
    actions = footer;
  } else if (chooser) {
    actions = (
      <>
        {chooser.map((action, i) => {
          const { own, claimed } = optionTiles(game, action);
          return (
            <button key={i} className="mj-btn mj-btn--option" onClick={() => onAct(action)} aria-label={optionLabel(game, action)}>
              {own.map((t) => <MahjongTile key={t.id} tile={t} indexed={indexed} />)}
              {claimed && <span className="mj-option-plus" aria-hidden />}
              {claimed && <MahjongTile tile={claimed} indexed={indexed} className="mj-tile--tsumogiri" />}
            </button>
          );
        })}
        <button className="mj-btn" onClick={() => setChooser(null)}>Back</button>
      </>
    );
  } else if (offered) {
    actions = (
      <>
        {ron && <button className="mj-btn mj-btn--win" onClick={() => onAct(ron)}>Ron</button>}
        {pons.length > 0 && <button className="mj-btn mj-btn--call" onClick={() => choose(pons)}>Pon</button>}
        {chis.length > 0 && <button className="mj-btn mj-btn--call" onClick={() => choose(chis)}>Chi</button>}
        {kans.length > 0 && <button className="mj-btn mj-btn--call" onClick={() => choose(kans)}>Kan</button>}
        {pass && <button className="mj-btn" onClick={() => onAct(pass)}>Pass</button>}
      </>
    );
  } else if (humanTurn) {
    actions = (
      <>
        {tsumo && <button className="mj-btn mj-btn--win" onClick={() => onAct(tsumo)}>Tsumo</button>}
        {riichiIds.size > 0 && (
          <button className="mj-btn mj-btn--call" onClick={toggleRiichi} aria-pressed={riichiMode}>
            {riichiMode ? 'Cancel riichi' : 'Riichi'}
          </button>
        )}
        {!riichiMode && kans.length > 0 && <button className="mj-btn mj-btn--call" onClick={() => choose(kans)}>Kan</button>}
        {!riichiMode && kyuushu && <button className="mj-btn" onClick={() => onAct(kyuushu)}>Redeal</button>}
        {selected && (
          <button className={`mj-btn${riichiMode ? ' mj-btn--win' : ''}`} onClick={confirmSelected}>
            {riichiMode ? 'Declare riichi' : 'Discard'}
          </button>
        )}
      </>
    );
  }

  // Counters from repeated deals, and riichi sticks waiting for the next winner.
  const counts = [
    game.honba > 0 ? `${game.honba} honba` : null,
    game.riichiSticks > 0 ? `${game.riichiSticks} ${game.riichiSticks === 1 ? 'stick' : 'sticks'}` : null,
  ].filter(Boolean).join(' · ');

  return (
    <>
      <div className="bj-top">
        <div className="mj-status">
          <span className="mj-status-dora" role="group" aria-label="Dora indicators">
            <span className="mj-status-dora-label" aria-hidden>Dora</span>
            {game.doraIndicators.map((tile, i) => (
              <MahjongTile key={tile.id} tile={tile} back={i >= game.doraRevealed} indexed={indexed} />
            ))}
          </span>
          <span className="mj-status-counts">{counts}</span>
          <button className="mj-btn tap-target" style={styles.menuBtn} onClick={onOpenMenu} aria-haspopup="dialog">
            Menu
          </button>
        </div>
      </div>

      <div className="bj-middle" style={styles.middle}>
        <Board game={game} indexed={indexed} banner={banner} />
      </div>

      <div className="bj-bottom">
        <div className="mj-own">
          {game.melds[HUMAN_SEAT].length > 0 && (
            <div className="mj-own-melds" role="group" aria-label="Your called tiles">
              {game.melds[HUMAN_SEAT].map((meld, i) => <Meld key={i} meld={meld} owner={HUMAN_SEAT} indexed={indexed} />)}
            </div>
          )}

          <div className="mj-hand">
            <div className="mj-hand-row" role="group" aria-label="Your hand">
              {shownHand.map((tile) => {
                const usable = humanTurn && activeIds.has(tile.id);
                const classes = ['mj-hand-tile'];
                if (tile.id === selectedId) classes.push('is-selected');
                if (tile.id === drawnId) classes.push('is-drawn');
                if (humanTurn && !usable) classes.push('is-blocked');
                return (
                  <button
                    key={tile.id}
                    className={classes.join(' ')}
                    onClick={() => tapTile(tile.id)}
                    disabled={!usable}
                    aria-pressed={usable ? tile.id === selectedId : undefined}
                    aria-label={`${tileName(tile)}${tile.id === drawnId ? ', just drawn' : ''}`}
                  >
                    <MahjongTile tile={tile} indexed={indexed} aria-hidden label="" />
                  </button>
                );
              })}
            </div>
          </div>

          {/* One line: what the hand is waiting on when it is ready, else what to do. */}
          <div className="mj-prompt">
            {waits ? (
              <span className="mj-waits" role="group" aria-label={waitsLabel}>
                <span aria-hidden>{waits.preview ? 'Would wait on' : 'Waiting on'}</span>
                {waits.list.map((w) => (
                  <MahjongTile
                    key={w.kind}
                    tile={{ kind: w.kind, red: false }}
                    indexed={indexed}
                    className={w.hasYaku ? '' : 'is-yakuless'}
                    aria-hidden
                  />
                ))}
                <span aria-hidden>{`· ${waits.left} left`}</span>
                {waits.furiten && <span className="mj-chip mj-chip--warn" aria-hidden>Furiten</span>}
                {!waits.furiten && yakuless && (
                  <span className="mj-chip mj-chip--warn">
                    {isHandClosed(game, HUMAN_SEAT) ? 'Faded: self-draw only' : 'Faded: no yaku'}
                  </span>
                )}
              </span>
            ) : prompt}
          </div>
          <div className="sr-only" aria-live="polite">{prompt}</div>
          <div className="mj-actions">{actions}</div>
        </div>
      </div>
    </>
  );
}

const styles = {
  middle: {
    flex: 1,
    minHeight: 0,
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
  },
  menuBtn: {
    minHeight: 34,
    minWidth: 0,
    padding: '6px 12px',
    fontSize: 12.5,
    fontWeight: 600,
  },
};

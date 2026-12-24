import React, { useEffect, useMemo, useState } from 'react';
import { AMERICAN_PHASES as P, GAME_HANDS } from '../game/americanMahjongState.js';
import { closestFor, recordLine } from '../game/americanMahjongView.js';
import { FLOWER, JOKER, suitKind, windKind, CRAK, BAM, DOT } from '../game/americanMahjongTiles.js';
import { RED, GREEN } from '../game/mahjongTiles.js';
import { useAmericanMahjong, AMERICAN_PACES, HUMAN_SEAT } from '../hooks/useAmericanMahjong.js';
import MahjongTile, { MahjongTileDefs } from './MahjongTile.jsx';
import { Segments } from './MahjongGame.jsx';
import AmericanMahjongTable from './AmericanMahjongTable.jsx';
import CardSheet from './AmericanMahjongCard.jsx';
import { HandResult, FinalStandings } from './AmericanMahjongResult.jsx';

// Long enough to see the last tile land before the result covers the table.
const RESULT_DELAY_MS = 900;
// How many of the nearest hands are worked out for the card sheet.
const NEAREST_COUNT = 4;

const LENGTH_OPTIONS = [
  { value: GAME_HANDS.ROUND, label: '4 hands', hint: 'Everyone is East once.' },
  { value: GAME_HANDS.DOUBLE, label: '8 hands', hint: 'Twice round the table.' },
];
const PACE_OPTIONS = [
  { value: 'relaxed', label: 'Relaxed' },
  { value: 'normal', label: 'Normal' },
  { value: 'fast', label: 'Fast' },
].filter((option) => option.value in AMERICAN_PACES);
const ON_OFF = [{ value: true, label: 'On' }, { value: false, label: 'Off' }];
// A sample for the menu: a crak, a bam, a dot, a wind, two dragons, a flower and a joker.
const SAMPLE_KINDS = [
  suitKind(CRAK, 3), suitKind(BAM, 5), suitKind(DOT, 7), windKind(3), RED, GREEN, FLOWER, JOKER,
];

function Menu({ mahjong, onOpenCard }) {
  const { settings, updateSettings, record, hasSavedGame } = mahjong;
  const start = () => {
    if (hasSavedGame && !confirm('Start a new game? The game in progress will be lost.')) return;
    mahjong.startGame();
  };
  const length = LENGTH_OPTIONS.find((option) => option.value === settings.hands);
  return (
    <div className="bj-middle" style={styles.menuZone}>
      <div className="mj-menu">
        <div>
          <div className="mj-menu-title">Mah Jongg</div>
          <div className="mj-field-hint" style={styles.centered}>
            American rules: jokers, flowers, the Charleston and a card of hands. You against three computer players.
          </div>
        </div>
        <div className="mj-menu-tiles" aria-hidden>
          {SAMPLE_KINDS.map((kind) => <MahjongTile key={kind} american tile={{ kind }} />)}
        </div>

        <Segments
          label="Game length"
          hint={length.hint}
          options={LENGTH_OPTIONS}
          value={settings.hands}
          onChange={(value) => updateSettings({ hands: value })}
        />
        <Segments
          label="The Charleston"
          hint="Before play, everyone passes unwanted tiles: right, across, left."
          options={ON_OFF}
          value={settings.charleston}
          onChange={(value) => updateSettings({ charleston: value })}
        />
        <Segments
          label="Nearest hand"
          hint="Shows which hand on the card your tiles are closest to."
          options={ON_OFF}
          value={settings.hints}
          onChange={(value) => updateSettings({ hints: value })}
        />
        <Segments
          label="Pace"
          options={PACE_OPTIONS}
          value={settings.pace}
          onChange={(value) => updateSettings({ pace: value })}
        />

        <div style={styles.menuButtons}>
          {hasSavedGame && (
            <button className="mj-btn mj-btn--win" style={styles.wide} onClick={mahjong.resumeGame}>
              Resume game
            </button>
          )}
          <button className={`mj-btn${hasSavedGame ? '' : ' mj-btn--win'}`} style={styles.wide} onClick={start}>
            New game
          </button>
          <button className="mj-btn" style={styles.wide} onClick={onOpenCard} aria-haspopup="dialog">
            See the card
          </button>
        </div>

        {record.games > 0 && (
          <div className="mj-field-hint" style={styles.centered}>
            {recordLine(record)}
          </div>
        )}
      </div>
    </div>
  );
}

function TableMenu({ mahjong, onClose, themeStyles }) {
  const { settings, updateSettings } = mahjong;
  useEffect(() => {
    const handleKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const abandon = () => {
    if (!confirm('Abandon this game? It will not count toward your record.')) return;
    mahjong.abandonGame();
  };
  return (
    <div style={{ ...styles.overlay, ...themeStyles?.overlay }} onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Table menu"
        className="mj-sheet"
        style={themeStyles?.modal}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mj-sheet-body">
          <div className="mj-sheet-title">Table</div>
          <Segments
            label="Nearest hand"
            options={ON_OFF}
            value={settings.hints}
            onChange={(value) => updateSettings({ hints: value })}
          />
          <Segments
            label="Pace"
            options={PACE_OPTIONS}
            value={settings.pace}
            onChange={(value) => updateSettings({ pace: value })}
          />
          <div className="mj-field">
            <span className="mj-field-label">This game</span>
            <div className="mj-segments">
              <button className="mj-segment" onClick={mahjong.leaveTable}>Save and leave</button>
              <button className="mj-segment" style={themeStyles?.buttonDanger} onClick={abandon}>Abandon</button>
            </div>
            <span className="mj-field-hint">A game you leave is kept on this device until you come back to it.</span>
          </div>
        </div>
        <div className="mj-sheet-foot">
          <button className="mj-btn mj-btn--win" onClick={onClose} autoFocus>Back to the table</button>
        </div>
      </div>
    </div>
  );
}

export default function AmericanMahjongGame({ themeStyles, audio, haptics }) {
  const mahjong = useAmericanMahjong({ audio, haptics });
  const { game, settings } = mahjong;
  const [showMenu, setShowMenu] = useState(false);
  const [showCard, setShowCard] = useState(false);
  // The result sheet waits a beat after the hand ends, and can be put aside
  // to look at the table.
  const [resultFor, setResultFor] = useState(null);
  const [peeking, setPeeking] = useState(false);

  const handOver = game?.phase === P.HAND_OVER;
  const gameOver = game?.phase === P.GAME_OVER;
  const handCount = game?.handCount ?? null;
  useEffect(() => {
    setPeeking(false);
    if (!handOver) {
      setResultFor(null);
      return undefined;
    }
    const timer = setTimeout(() => setResultFor(handCount), RESULT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [handOver, handCount]);

  useEffect(() => {
    if (!game) setShowMenu(false);
  }, [game]);

  const playing = Boolean(game) && !handOver && !gameOver;
  const nearest = useMemo(
    () => (playing && settings.hints ? closestFor(game, HUMAN_SEAT, NEAREST_COUNT) : null),
    [game, playing, settings.hints],
  );
  const resultReady = handOver && resultFor === handCount;

  return (
    <div className="bj-shell" style={styles.container}>
      <MahjongTileDefs />
      {!game ? (
        <Menu mahjong={mahjong} onOpenCard={() => setShowCard(true)} />
      ) : (
        <>
          <AmericanMahjongTable
            game={game}
            legalActions={mahjong.legalActions}
            nearest={nearest ? nearest[0] : null}
            onAct={mahjong.act}
            onOpenMenu={() => setShowMenu(true)}
            onOpenCard={() => setShowCard(true)}
            footer={resultReady && peeking ? (
              <>
                <button className="mj-btn" onClick={() => setPeeking(false)}>Show the result</button>
                <button className="mj-btn mj-btn--win" onClick={mahjong.continueGame}>Continue</button>
              </>
            ) : null}
          />
          {resultReady && !peeking && (
            <HandResult
              game={game}
              onContinue={mahjong.continueGame}
              onPeek={() => setPeeking(true)}
              themeStyles={themeStyles}
            />
          )}
          {gameOver && (
            <FinalStandings
              game={game}
              record={mahjong.record}
              onNewGame={mahjong.startGame}
              onClose={mahjong.abandonGame}
              themeStyles={themeStyles}
            />
          )}
          {showMenu && !gameOver && (
            <TableMenu mahjong={mahjong} onClose={() => setShowMenu(false)} themeStyles={themeStyles} />
          )}
        </>
      )}
      {showCard && !gameOver && (
        <CardSheet
          nearest={nearest}
          tiles={game ? game.hands[HUMAN_SEAT] : []}
          exposures={game ? game.exposures[HUMAN_SEAT] : []}
          onClose={() => setShowCard(false)}
          themeStyles={themeStyles}
        />
      )}
    </div>
  );
}

const styles = {
  container: {
    display: 'flex',
    flexDirection: 'column',
    flex: 1,
    height: 0,
    width: '100%',
    overflow: 'hidden',
  },
  menuZone: {
    flex: 1,
    minHeight: 0,
    overflowY: 'auto',
    display: 'flex',
    flexDirection: 'column',
  },
  centered: { textAlign: 'center' },
  menuButtons: {
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
    marginTop: 4,
  },
  wide: { width: '100%' },
  overlay: {
    position: 'fixed',
    inset: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 100,
    animation: 'fadeIn 0.2s',
    padding: 12,
  },
};

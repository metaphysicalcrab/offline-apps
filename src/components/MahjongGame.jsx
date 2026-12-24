import React, { useEffect, useState } from 'react';
import { MAHJONG_PHASES, GAME_LENGTHS } from '../game/mahjongState.js';
import { useMahjong, MAHJONG_PACES } from '../hooks/useMahjong.js';
import MahjongTile, { MahjongTileDefs } from './MahjongTile.jsx';
import MahjongTable from './MahjongTable.jsx';
import { HandResult, FinalStandings } from './MahjongResult.jsx';
import { recordLine } from '../game/mahjongView.js';

// Long enough to see the winning tile land before the result covers the table.
const RESULT_DELAY_MS = 900;

const LENGTH_OPTIONS = [
  { value: GAME_LENGTHS.EAST, label: 'East round', hint: 'Four hands or so. About ten minutes.' },
  { value: GAME_LENGTHS.SOUTH, label: 'East + South', hint: 'The full game: two rounds.' },
];
const PACE_OPTIONS = [
  { value: 'relaxed', label: 'Relaxed' },
  { value: 'normal', label: 'Normal' },
  { value: 'fast', label: 'Fast' },
].filter((option) => option.value in MAHJONG_PACES);
const ON_OFF = [{ value: true, label: 'On' }, { value: false, label: 'Off' }];
// A sample for the menu: one tile of each suit, a wind, and the dragons.
const SAMPLE_TILES = [
  { kind: 2, red: false }, { kind: 4, red: true }, { kind: 15, red: false }, { kind: 24, red: false },
  { kind: 27, red: false }, { kind: 31, red: false }, { kind: 32, red: false }, { kind: 33, red: false },
];

export function Segments({ label, hint, options, value, onChange }) {
  return (
    <div className="mj-field" role="group" aria-label={label}>
      <span className="mj-field-label" aria-hidden>{label}</span>
      <div className="mj-segments">
        {options.map((option) => (
          <button
            key={String(option.value)}
            className="mj-segment"
            aria-pressed={option.value === value}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
      {hint && <span className="mj-field-hint">{hint}</span>}
    </div>
  );
}

function Menu({ mahjong }) {
  const { settings, updateSettings, record, hasSavedGame } = mahjong;
  const start = () => {
    if (hasSavedGame && !confirm('Start a new game? The game in progress will be lost.')) return;
    mahjong.startGame();
  };
  const length = LENGTH_OPTIONS.find((option) => option.value === settings.length);
  return (
    <div className="bj-middle" style={styles.menuZone}>
      <div className="mj-menu">
        <div>
          <div className="mj-menu-title">Riichi Mahjong</div>
          <div className="mj-field-hint" style={styles.centered}>
            Japanese rules. You against three computer players.
          </div>
        </div>
        <div className="mj-menu-tiles" aria-hidden>
          {SAMPLE_TILES.filter((tile) => settings.redFives || !tile.red).map((tile) => (
            <MahjongTile key={`${tile.kind}${tile.red}`} tile={tile} indexed={settings.indexed} />
          ))}
        </div>

        <Segments
          label="Game length"
          hint={length.hint}
          options={LENGTH_OPTIONS}
          value={settings.length}
          onChange={(value) => updateSettings({ length: value })}
        />
        <Segments
          label="Red fives"
          hint="One five in each suit is red and worth a bonus, like a dora."
          options={ON_OFF}
          value={settings.redFives}
          onChange={(value) => updateSettings({ redFives: value })}
        />
        <Segments
          label="Numbers on tiles"
          hint="A small digit or wind letter in the corner of each tile."
          options={ON_OFF}
          value={settings.indexed}
          onChange={(value) => updateSettings({ indexed: value })}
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
            label="Numbers on tiles"
            options={ON_OFF}
            value={settings.indexed}
            onChange={(value) => updateSettings({ indexed: value })}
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

export default function MahjongGame({ themeStyles, audio, haptics }) {
  const mahjong = useMahjong({ audio, haptics });
  const { game, settings } = mahjong;
  const [showMenu, setShowMenu] = useState(false);
  // The result sheet waits a beat after the hand ends, and can be put aside
  // to look at the table.
  const [resultFor, setResultFor] = useState(null);
  const [peeking, setPeeking] = useState(false);

  const handOver = game?.phase === MAHJONG_PHASES.HAND_OVER;
  const gameOver = game?.phase === MAHJONG_PHASES.GAME_OVER;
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

  const resultReady = handOver && resultFor === handCount;

  return (
    <div className="bj-shell" style={styles.container}>
      <MahjongTileDefs />
      {!game ? (
        <Menu mahjong={mahjong} />
      ) : (
        <>
          <MahjongTable
            game={game}
            legalActions={mahjong.legalActions}
            indexed={settings.indexed}
            onAct={mahjong.act}
            onOpenMenu={() => setShowMenu(true)}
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
              indexed={settings.indexed}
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

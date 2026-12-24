import React, { useEffect } from 'react';
import MahjongTile from './MahjongTile.jsx';
import { Meld } from './MahjongTable.jsx';
import { sortTiles } from '../game/mahjongTiles.js';
import { DRAW_TYPES } from '../game/mahjongState.js';
import {
  drawDescription, scoreLine, formatPoints, formatDelta, placeName, placeWord, recordLine,
} from '../game/mahjongView.js';
import { HUMAN_SEAT } from '../hooks/useMahjong.js';

export function Sheet({ label, onEscape, themeStyles, children, footer }) {
  useEffect(() => {
    if (!onEscape) return undefined;
    const handleKey = (e) => { if (e.key === 'Escape') onEscape(); };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onEscape]);

  return (
    <div style={{ ...styles.overlay, ...themeStyles?.overlay }}>
      <div role="dialog" aria-modal="true" aria-label={label} className="mj-sheet" style={themeStyles?.modal}>
        <div className="mj-sheet-body">{children}</div>
        <div className="mj-sheet-foot">{footer}</div>
      </div>
    </div>
  );
}

function Indicators({ game, showUra, indexed }) {
  const dora = game.doraIndicators.slice(0, game.doraRevealed);
  const ura = game.uraIndicators.slice(0, game.doraRevealed);
  return (
    <div className="mj-indicators">
      <span role="group" aria-label="Dora indicators">
        <em aria-hidden>Dora</em>
        {dora.map((tile) => <MahjongTile key={tile.id} tile={tile} indexed={indexed} />)}
      </span>
      {showUra && (
        <span role="group" aria-label="Ura dora indicators">
          <em aria-hidden>Ura</em>
          {ura.map((tile) => <MahjongTile key={tile.id} tile={tile} indexed={indexed} />)}
        </span>
      )}
    </div>
  );
}

// Who gained and lost what, with the totals they are left on.
function Ledger({ game }) {
  const { deltas, pointsBefore } = game.result;
  return (
    <div className="mj-ledger" role="table" aria-label="Points">
      {game.players.map((player, seat) => {
        const delta = deltas[seat];
        const tone = delta > 0 ? 'is-up' : delta < 0 ? 'is-down' : '';
        return (
          <React.Fragment key={player.id}>
            <span style={seat === HUMAN_SEAT ? styles.you : undefined}>{player.name}</span>
            <span />
            <span className={`mj-ledger-num ${tone}`}>{formatDelta(delta)}</span>
            <span className="mj-ledger-num">{formatPoints(pointsBefore[seat] + delta)}</span>
          </React.Fragment>
        );
      })}
    </div>
  );
}

function WinBlock({ game, win, indexed }) {
  const mine = win.seat === HUMAN_SEAT;
  const winner = game.players[win.seat].name;
  let how = `${winner} ${mine ? 'win' : 'wins'} by self-draw`;
  if (!win.tsumo) {
    const whose = win.from === HUMAN_SEAT ? 'your' : `${game.players[win.from].name}'s`;
    how = `${winner} ${mine ? 'win' : 'wins'} off ${whose} discard`;
  }
  const bonuses = [
    ['Dora', win.dora],
    ['Red fives', win.aka],
    ['Ura dora', win.ura],
  ].filter(([, count]) => count > 0);
  return (
    <section style={styles.block} aria-label={how}>
      <div style={styles.muted}>{how}</div>
      <div className="mj-win-tiles">
        <span className="mj-meld" role="group" aria-label="Hand">
          {win.hand.map((tile) => <MahjongTile key={tile.id} tile={tile} indexed={indexed} />)}
        </span>
        <span className="mj-meld" role="group" aria-label="Winning tile">
          <MahjongTile tile={win.winTile} indexed={indexed} className="mj-tile--latest" />
        </span>
        {win.melds.map((meld, i) => <Meld key={i} meld={meld} owner={win.seat} indexed={indexed} />)}
      </div>
      <dl className="mj-yaku">
        {win.yaku.map((y) => (
          <React.Fragment key={y.key}>
            <dt>{y.name} <small>{y.english}</small></dt>
            <dd>{y.yakuman ? (y.yakuman > 1 ? 'Double yakuman' : 'Yakuman') : y.han}</dd>
          </React.Fragment>
        ))}
        {win.yakuman === 0 && bonuses.map(([name, count]) => (
          <React.Fragment key={name}>
            <dt>{name}</dt>
            <dd>{count}</dd>
          </React.Fragment>
        ))}
      </dl>
      <div className="mj-score-total">
        <span>{scoreLine(win)}{win.limit && win.yakuman === 0 ? ` · ${win.limit}` : ''}</span>
        <strong>{formatPoints(win.points)}</strong>
      </div>
    </section>
  );
}

function DrawBlock({ game, indexed }) {
  const { result } = game;
  const { title, detail } = drawDescription(result.drawType);
  const exhaustive = result.drawType === DRAW_TYPES.EXHAUSTIVE;
  const declarer = result.seat !== null && result.seat !== undefined ? game.players[result.seat].name : null;
  return (
    <>
      <div>
        <div className="mj-sheet-title">{title}</div>
        <div style={styles.muted}>{declarer && result.drawType === DRAW_TYPES.KYUUSHU ? `${declarer} threw in a hand of nine different terminals and honors.` : detail}</div>
      </div>
      {result.nagashi.map((seat) => (
        <div key={seat} style={styles.note}>
          {`${game.players[seat].name}: nagashi mangan — every discard a terminal or honor, none of them called.`}
        </div>
      ))}
      {exhaustive && game.players.map((player, seat) => (
        <section key={player.id} style={styles.block} aria-label={`${player.name}: ${result.tenpai[seat] ? 'tenpai' : 'not tenpai'}`}>
          <div style={styles.muted}>
            <span style={seat === HUMAN_SEAT ? styles.you : undefined}>{player.name}</span>
            {result.tenpai[seat] ? ' · tenpai' : ' · not tenpai'}
          </div>
          {result.tenpai[seat] && (
            <div className="mj-win-tiles">
              <span className="mj-meld">
                {sortTiles(game.hands[seat]).map((tile) => <MahjongTile key={tile.id} tile={tile} indexed={indexed} />)}
              </span>
              {game.melds[seat].map((meld, i) => <Meld key={i} meld={meld} owner={seat} indexed={indexed} />)}
            </div>
          )}
        </section>
      ))}
    </>
  );
}

// The sheet shown when a hand ends: the winning hand(s) and their value, or
// how the hand was drawn, then the points.
export function HandResult({ game, indexed, onContinue, onPeek, themeStyles }) {
  const { result } = game;
  const won = result.type === 'win';
  return (
    <Sheet
      label={won ? 'Hand won' : 'Hand drawn'}
      themeStyles={themeStyles}
      footer={(
        <>
          <button className="mj-btn" onClick={onPeek}>See the table</button>
          <button className="mj-btn mj-btn--win" onClick={onContinue} autoFocus>Continue</button>
        </>
      )}
    >
      {won ? (
        <>
          <div className="mj-sheet-title">{result.wins.some((w) => w.tsumo) ? 'Tsumo' : 'Ron'}</div>
          {result.wins.map((win) => <WinBlock key={win.seat} game={game} win={win} indexed={indexed} />)}
          <Indicators game={game} showUra={result.showUra} indexed={indexed} />
          {result.sticks.amount > 0 && (
            <div style={styles.note}>
              {`${game.players[result.sticks.seat].name} ${result.sticks.seat === HUMAN_SEAT ? 'collect' : 'collects'} ${formatPoints(result.sticks.amount)} in riichi sticks.`}
            </div>
          )}
        </>
      ) : (
        <DrawBlock game={game} indexed={indexed} />
      )}
      <Ledger game={game} />
    </Sheet>
  );
}

export function FinalStandings({ game, record, onNewGame, onClose, themeStyles }) {
  const { standings } = game.final;
  const mine = standings.find((row) => row.seat === HUMAN_SEAT);
  return (
    <Sheet
      label="Final standings"
      themeStyles={themeStyles}
      onEscape={onClose}
      footer={(
        <>
          <button className="mj-btn" onClick={onClose}>Done</button>
          <button className="mj-btn mj-btn--win" onClick={onNewGame} autoFocus>New game</button>
        </>
      )}
    >
      <div>
        <div className="mj-sheet-title">{`You finished ${placeWord(mine.place)}`}</div>
        <div style={styles.muted}>Final standings</div>
      </div>
      <div className="mj-ledger" role="table" aria-label="Final standings">
        {standings.map((row) => (
          <React.Fragment key={row.seat}>
            <span className="mj-num" style={styles.place}>{placeName(row.place)}</span>
            <span style={row.seat === HUMAN_SEAT ? styles.you : undefined}>{game.players[row.seat].name}</span>
            <span />
            <span className="mj-ledger-num">{formatPoints(row.points)}</span>
          </React.Fragment>
        ))}
      </div>
      <div style={styles.muted}>
        {recordLine(record)}
      </div>
    </Sheet>
  );
}

const styles = {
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
  block: {
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
  },
  muted: { color: 'var(--ink-muted)', fontSize: 13, lineHeight: 1.45 },
  note: { color: 'var(--ink)', fontSize: 13, lineHeight: 1.45 },
  you: { color: 'var(--brass-bright)', fontWeight: 700 },
  place: { color: 'var(--brass)', fontSize: 15 },
};

import React from 'react';
import MahjongTile from './MahjongTile.jsx';
import { Sheet } from './MahjongResult.jsx';
import { CardPattern } from './AmericanMahjongCard.jsx';
import { cardSection } from '../game/americanMahjongCard.js';
import {
  resultSummary, winningGroups, formatScore, handInWords, placeWord, recordLine, handLabel,
} from '../game/americanMahjongView.js';
import { HUMAN_SEAT } from '../hooks/useAmericanMahjong.js';

// Who paid and who was paid, with the scores they are left on.
function Ledger({ game }) {
  const { deltas } = game.result;
  return (
    <div className="mj-ledger" role="table" aria-label="Scores">
      {game.players.map((player, seat) => {
        const delta = deltas[seat];
        const tone = delta > 0 ? 'is-up' : delta < 0 ? 'is-down' : '';
        return (
          <React.Fragment key={player.id}>
            <span style={seat === HUMAN_SEAT ? styles.you : undefined}>{player.name}</span>
            <span />
            <span className={`mj-ledger-num ${tone}`}>{delta === 0 ? '' : formatScore(delta)}</span>
            <span className="mj-ledger-num">{formatScore(player.points)}</span>
          </React.Fragment>
        );
      })}
    </div>
  );
}

function WinningHand({ game, hand }) {
  return (
    <div className="am-win">
      <div className="am-win-line" aria-label={handInWords(hand)}>
        <span className="am-win-section" aria-hidden>{cardSection(hand.section).title}</span>
        <CardPattern hand={hand} />
      </div>
      <div className="am-win-tiles" role="group" aria-label="The winning tiles">
        {winningGroups(game).map((group, i) => (
          <span key={i} className={`am-variant-group${group.exposed ? ' is-down' : ''}`}>
            {group.tiles.map((tile) => <MahjongTile key={tile.id} american tile={tile} />)}
          </span>
        ))}
      </div>
      <div className="mj-score-total">
        <span>{game.result.jokerless ? 'Hand value, doubled for no jokers' : 'Hand value'}</span>
        <strong>{game.result.value}</strong>
      </div>
    </div>
  );
}

export function HandResult({ game, onContinue, onPeek, themeStyles }) {
  const summary = resultSummary(game, HUMAN_SEAT);
  const last = game.handCount >= game.rules.hands;
  return (
    <Sheet
      label={game.result.type === 'win' ? 'Hand won' : 'Wall game'}
      themeStyles={themeStyles}
      footer={(
        <>
          <button className="mj-btn" onClick={onPeek}>See the table</button>
          <button className="mj-btn mj-btn--win" onClick={onContinue} autoFocus>
            {last ? 'Final scores' : 'Next hand'}
          </button>
        </>
      )}
    >
      <div>
        <div className="mj-sheet-title">{summary.headline}</div>
        <div className="mj-field-hint">{`${handLabel(game)} · ${summary.how}`}</div>
      </div>
      {summary.hand && <WinningHand game={game} hand={summary.hand} />}
      <Ledger game={game} />
    </Sheet>
  );
}

export function FinalStandings({ game, record, onNewGame, onClose, themeStyles }) {
  const { standings } = game.final;
  const mine = standings.find((row) => row.seat === HUMAN_SEAT);
  const shared = standings.filter((row) => row.place === mine.place).length > 1;
  return (
    <Sheet
      label="Final standings"
      themeStyles={themeStyles}
      footer={(
        <>
          <button className="mj-btn" onClick={onClose}>Done</button>
          <button className="mj-btn mj-btn--win" onClick={onNewGame} autoFocus>New game</button>
        </>
      )}
    >
      <div>
        <div className="mj-sheet-title">{`You finished ${shared ? 'joint ' : ''}${placeWord(mine.place)}`}</div>
        <div className="mj-field-hint">{`After ${game.rules.hands} hands.`}</div>
      </div>
      <div className="mj-ledger" role="table" aria-label="Final scores">
        {standings.map((row) => (
          <React.Fragment key={row.seat}>
            <span className="mj-num">{row.place}</span>
            <span style={row.seat === HUMAN_SEAT ? styles.you : undefined}>{row.name}</span>
            <span />
            <span className="mj-ledger-num">{formatScore(row.points)}</span>
          </React.Fragment>
        ))}
      </div>
      {record.games > 0 && <div className="mj-field-hint">{recordLine(record)}</div>}
    </Sheet>
  );
}

const styles = {
  you: { fontWeight: 700 },
};

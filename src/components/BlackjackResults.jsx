import React from 'react';
import AddFundsButton from './AddFundsButton.jsx';

export default function BlackjackResults({
  results,
  onNewRound,
  onNewShoe,
  showNewShoe,
  localChips = null,
  onRecharge,
  canRecharge = false,
  rechargeAmount = 500,
  waitingText = 'Waiting for host...',
  themeStyles,
}) {
  if (!results) return null;

  const isBroke = canRecharge && localChips !== null && localChips <= 0;

  return (
    <div style={styles.container}>
      {/* Side by side, wrapping: a full table's results stay a row or two
          instead of a tall stack that squeezes the cards off the screen. */}
      <div style={styles.players}>
      {results.map((player, pi) => (
        <div key={pi} style={styles.playerResult}>
          <div style={{ ...themeStyles?.text, fontSize: 14, fontWeight: 600 }}>
            {player.name}
          </div>
          {player.hands.map((hand, hi) => {
            const color = {
              win: 'var(--win)', blackjack: 'var(--gold)', push: 'var(--neutral)',
              loss: 'var(--loss)', bust: 'var(--loss)', surrender: 'var(--warn)',
            }[hand.result] || 'var(--neutral)';

            const label = {
              win: 'Win', blackjack: 'Blackjack!', push: 'Push',
              loss: 'Loss', bust: 'Bust', surrender: 'Surrender',
            }[hand.result] || '';

            const net = hand.payout - (hand.bet || 0);

            return (
              <div key={hi} style={styles.handResult}>
                <span style={{ color, fontWeight: 700, fontSize: 14 }}>{label}</span>
                <span className="display-num" style={{
                  color: net > 0 ? 'var(--win)' : net < 0 ? 'var(--loss)' : 'var(--neutral)',
                  fontSize: 14,
                }}>
                  {net > 0 ? `+$${net}` : net < 0 ? `-$${Math.abs(net)}` : '$0'}
                </span>
              </div>
            );
          })}
          <div style={{ ...themeStyles?.textMuted, fontSize: 12 }}>
            Balance: ${player.chips}
          </div>
        </div>
      ))}
      </div>

      {isBroke && (
        <div style={{ fontSize: 12, textAlign: 'center', color: 'var(--loss)' }}>
          You're out of chips. Add funds to keep playing.
        </div>
      )}

      <div style={styles.actions}>
        {isBroke && onRecharge && (
          <AddFundsButton
            onAdd={onRecharge}
            defaultAmount={rechargeAmount}
            style={{ ...styles.btn, ...themeStyles?.buttonPrimary }}
            themeStyles={themeStyles}
          />
        )}
        {onNewRound ? (
          <button
            onClick={onNewRound}
            style={{ ...styles.btn, ...themeStyles?.buttonPrimary }}
          >
            {showNewShoe ? 'New Shoe & Deal' : 'Next Hand'}
          </button>
        ) : waitingText ? (
          <div style={{ ...styles.btn, textAlign: 'center', opacity: 0.6, fontSize: 14 }}>
            {waitingText}
          </div>
        ) : null}
      </div>
    </div>
  );
}

const styles = {
  container: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 12,
    padding: '12px 20px',
    width: '100%',
  },
  players: {
    display: 'flex',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: '10px 28px',
    width: '100%',
  },
  playerResult: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 4,
    minWidth: 84,
  },
  handResult: {
    display: 'flex',
    gap: 12,
    alignItems: 'center',
  },
  actions: {
    display: 'flex',
    gap: 8,
    width: '100%',
    maxWidth: 320,
    marginTop: 4,
  },
  btn: {
    flex: 1,
    padding: '14px 20px',
    borderRadius: 12,
    border: 'none',
    fontSize: 16,
    fontWeight: 700,
    cursor: 'pointer',
    textAlign: 'center',
  },
};

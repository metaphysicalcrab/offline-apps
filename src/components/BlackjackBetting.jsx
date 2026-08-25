import React from 'react';
import { CHIP_DENOMINATIONS } from '../constants.js';

// Classic casino colorway: red 5, green 25, black 100, purple 500.
const CHIP_COLORS = {
  5: { bg: '#a8403a', deep: '#7e2b27' },
  25: { bg: '#2e7d52', deep: '#205c3b' },
  100: { bg: '#2b2b35', deep: '#191920' },
  500: { bg: '#6c4e93', deep: '#503a70' },
};

const CHIP_STOCK = '#f2ecda';

function ChipButton({ value, onTap, disabled }) {
  const c = CHIP_COLORS[value];
  return (
    <button
      onClick={() => onTap(value)}
      disabled={disabled}
      style={{
        ...styles.chip,
        // Edge spots — the alternating stripes on a real chip's rim.
        background: `repeating-conic-gradient(${CHIP_STOCK} 0deg 16deg, ${c.bg} 16deg 60deg)`,
        boxShadow: `0 3px 10px rgba(0,0,0,0.35), inset 0 0 0 1px ${c.deep}`,
        opacity: disabled ? 0.35 : 1,
        filter: disabled ? 'grayscale(0.7)' : 'none',
      }}
      aria-label={`Bet $${value}`}
    >
      <span style={{
        ...styles.chipInner,
        background: `radial-gradient(circle at 50% 38%, ${c.bg} 0%, ${c.deep} 100%)`,
      }}>
        <span className="display-num" style={styles.chipValue}>${value}</span>
      </span>
    </button>
  );
}

export default function BlackjackBetting({
  players,
  onPlaceBet,
  onDeal,
  lastBet,
  localPlayerIndex = 0,
  isHost = true,
  onRecharge,
  canRecharge = false,
  rechargeAmount = 500,
  balancePulse = false,
  themeStyles,
}) {
  const player = players[localPlayerIndex] || players[0];
  const currentBet = player?.hands[0]?.bet || 0;
  const allBetsPlaced = players.every(p => p.hands[0]?.bet > 0);
  const isBroke = player.chips <= 0 && currentBet === 0;

  // Chips aren't deducted until the deal, so `player.chips` is the full
  // balance during betting — the whole bet must fit inside it.
  const addChip = (value) => {
    const newBet = currentBet + value;
    if (newBet <= player.chips) {
      onPlaceBet(localPlayerIndex, newBet);
    }
  };

  const handleQuickBet = () => {
    if (lastBet > 0 && lastBet <= player.chips) {
      onPlaceBet(localPlayerIndex, lastBet);
    }
  };

  const handleClear = () => {
    onPlaceBet(localPlayerIndex, 0);
  };

  return (
    <div style={styles.container}>
      <div style={{ ...themeStyles?.textMuted, fontSize: 11, textAlign: 'center', letterSpacing: '0.24em', fontWeight: 600 }}>
        PLACE YOUR BET
      </div>

      <div style={styles.betDisplay}>
        <span className="display-num" style={{ ...themeStyles?.textAccent, fontSize: 36 }}>
          ${currentBet}
        </span>
      </div>

      <div style={styles.chipsRow}>
        {CHIP_DENOMINATIONS.map(val => (
          <ChipButton
            key={val}
            value={val}
            onTap={addChip}
            disabled={player.chips - currentBet < val}
          />
        ))}
      </div>

      <div style={styles.actionsRow}>
        {currentBet > 0 && (
          <button
            onClick={handleClear}
            style={{ ...styles.actionBtn, ...themeStyles?.button }}
          >
            Clear
          </button>
        )}
        {lastBet > 0 && currentBet === 0 && lastBet <= player.chips && (
          <button
            onClick={handleQuickBet}
            style={{ ...styles.actionBtn, ...themeStyles?.button }}
          >
            Rebet ${lastBet}
          </button>
        )}
        {isHost ? (
          <button
            onClick={onDeal}
            disabled={!allBetsPlaced}
            style={{
              ...styles.dealBtn,
              ...(allBetsPlaced ? themeStyles?.buttonPrimary : themeStyles?.button),
              opacity: allBetsPlaced ? 1 : 0.4,
              flex: 1,
            }}
          >
            {allBetsPlaced ? 'Deal' : 'Waiting for bets...'}
          </button>
        ) : (
          <div style={{
            ...themeStyles?.textMuted,
            fontSize: 13,
            textAlign: 'center',
            flex: 1,
            padding: '14px 0',
          }}>
            {currentBet > 0 ? 'Waiting for host to deal...' : 'Place your bet'}
          </div>
        )}
      </div>

      {/* Player bet status (multiplayer) */}
      {players.length > 1 && (
        <div style={styles.betStatusRow}>
          {players.map((p, i) => (
            <div key={i} style={{
              ...styles.betStatusBadge,
              background: p.hands[0]?.bet > 0 ? 'color-mix(in srgb, var(--win) 10%, transparent)' : 'var(--surface)',
              border: p.hands[0]?.bet > 0
                ? '1px solid color-mix(in srgb, var(--win) 32%, transparent)'
                : '1px solid var(--line)',
            }}>
              <span style={{ ...themeStyles?.text, fontSize: 11 }}>{p.name}</span>
              <span style={{
                fontSize: 11,
                fontWeight: 600,
                color: p.hands[0]?.bet > 0 ? 'var(--win)' : 'var(--neutral)',
              }}>
                {p.hands[0]?.bet > 0 ? `$${p.hands[0].bet}` : '...'}
              </span>
            </div>
          ))}
        </div>
      )}

      {isBroke && (
        <div style={{ fontSize: 12, textAlign: 'center', color: 'var(--loss)' }}>
          You're out of chips — add funds to keep playing.
        </div>
      )}

      <div style={styles.balanceRow}>
        <span style={{ ...themeStyles?.textMuted, fontSize: 12 }}>
          Balance:{' '}
          <span
            className={balancePulse ? 'bj-balance-pulse' : undefined}
            style={{
              ...themeStyles?.textAccent,
              fontWeight: 700,
              display: 'inline-block',
              animation: balancePulse ? 'bjBalancePulse 0.6s ease-out' : undefined,
            }}
          >
            ${player.chips}
          </span>
        </span>
        {canRecharge && onRecharge && (
          <button
            onClick={onRecharge}
            style={{
              ...styles.rechargeBtn,
              ...(isBroke ? themeStyles?.buttonPrimary : themeStyles?.button),
            }}
            aria-label={`Add $${rechargeAmount} chips`}
          >
            ＋ Add ${rechargeAmount}
          </button>
        )}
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
    padding: '16px 20px',
    width: '100%',
  },
  betDisplay: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '8px 0',
  },
  chipsRow: {
    display: 'flex',
    gap: 10,
    justifyContent: 'center',
    flexWrap: 'wrap',
  },
  chip: {
    width: 62,
    height: 62,
    borderRadius: '50%',
    border: 'none',
    padding: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    transition: 'transform 0.15s, opacity 0.15s, filter 0.15s',
  },
  chipInner: {
    width: 46,
    height: 46,
    borderRadius: '50%',
    border: '1px dashed rgba(242,236,218,0.55)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipValue: {
    color: '#f2ecda',
    fontSize: 14,
    textShadow: '0 1px 2px rgba(0,0,0,0.4)',
  },
  actionsRow: {
    display: 'flex',
    gap: 8,
    width: '100%',
    maxWidth: 320,
  },
  actionBtn: {
    padding: '12px 20px',
    borderRadius: 12,
    border: 'none',
    fontSize: 15,
    fontWeight: 600,
    cursor: 'pointer',
  },
  dealBtn: {
    padding: '14px 20px',
    borderRadius: 12,
    border: 'none',
    fontSize: 16,
    fontWeight: 700,
    cursor: 'pointer',
    transition: 'opacity 0.2s',
  },
  betStatusRow: {
    display: 'flex',
    gap: 6,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  betStatusBadge: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 2,
    padding: '4px 10px',
    borderRadius: 8,
    minWidth: 60,
  },
  balanceRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    flexWrap: 'wrap',
  },
  rechargeBtn: {
    padding: '6px 12px',
    borderRadius: 10,
    border: 'none',
    fontSize: 12,
    fontWeight: 700,
    cursor: 'pointer',
  },
};

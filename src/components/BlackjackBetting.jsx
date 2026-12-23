import React, { useState } from 'react';
import { CHIP_DENOMINATIONS } from '../constants.js';
import { betPresets } from '../game/amounts.js';
import AmountDialog from './AmountDialog.jsx';
import AddFundsButton from './AddFundsButton.jsx';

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
  awayIds = null,
  allowShortDeal = false,
  onRecharge,
  canRecharge = false,
  rechargeAmount = 500,
  balancePulse = false,
  themeStyles,
}) {
  const [typingBet, setTypingBet] = useState(false);
  const player = players[localPlayerIndex] || players[0];
  const currentBet = player?.hands[0]?.bet || 0;
  // A player whose connection dropped doesn't hold up the deal — the host
  // sits them out if they haven't bet.
  const isAway = (p) => Boolean(awayIds?.has(p.id));
  const allBetsPlaced = currentBet > 0 && players.every(p => p.hands[0]?.bet > 0 || isAway(p));
  // At a shared table the host isn't held hostage by a player who is here but
  // not betting (out of chips, or wandered off): once the host's own bet is
  // in they can deal, and whoever hasn't bet sits that hand out.
  const notIn = players.filter((p, i) => i !== localPlayerIndex && !(p.hands[0]?.bet > 0) && !isAway(p));
  const shortDeal = allowShortDeal && currentBet > 0 && notIn.length > 0;
  const canDeal = allBetsPlaced || shortDeal;
  const dealLabel = allBetsPlaced ? 'Deal'
    : shortDeal ? `Deal without ${notIn.length === 1 ? notIn[0].name : `${notIn.length} players`}`
      : 'Waiting for bets...';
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

      <button
        type="button"
        onClick={() => setTypingBet(true)}
        disabled={player.chips <= 0}
        style={styles.betDisplay}
        aria-haspopup="dialog"
        aria-label={`Your bet: $${currentBet}. Type a custom amount`}
      >
        <span className="display-num" style={{ ...themeStyles?.textAccent, fontSize: 36 }}>
          ${currentBet}
        </span>
        {player.chips > 0 && (
          <span style={styles.betEdit}>
            <PencilIcon />
            Type amount
          </span>
        )}
      </button>

      {typingBet && (
        <AmountDialog
          title="Your bet"
          hint={`You have $${player.chips.toLocaleString('en-US')} to bet.`}
          initialValue={currentBet > 0 ? currentBet : null}
          min={1}
          max={player.chips}
          presets={betPresets(player.chips)}
          confirmLabel="Bet"
          onConfirm={(amount) => onPlaceBet(localPlayerIndex, amount)}
          onClose={() => setTypingBet(false)}
          themeStyles={themeStyles}
        />
      )}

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
            disabled={!canDeal}
            style={{
              ...styles.dealBtn,
              // Dealing someone out is allowed, not encouraged: it keeps the
              // plain button look, and only a full table gets the green one.
              ...(allBetsPlaced ? themeStyles?.buttonPrimary : themeStyles?.button),
              opacity: canDeal ? 1 : 0.4,
              flex: 1,
            }}
          >
            {dealLabel}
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
                {p.hands[0]?.bet > 0 ? `$${p.hands[0].bet}` : isAway(p) ? 'away' : '...'}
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
          <AddFundsButton
            onAdd={onRecharge}
            defaultAmount={rechargeAmount}
            className="tap-target"
            style={{
              ...styles.rechargeBtn,
              ...(isBroke ? themeStyles?.buttonPrimary : themeStyles?.button),
            }}
            themeStyles={themeStyles}
          />
        )}
      </div>
    </div>
  );
}

function PencilIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M11.2 2.3l2.5 2.5L5.4 13.1l-3.1.6.6-3.1z" />
    </svg>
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
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    minWidth: 120,
    minHeight: 44,
    padding: '4px 16px',
    background: 'none',
    border: 'none',
    borderRadius: 12,
    color: 'inherit',
    fontFamily: 'inherit',
    cursor: 'pointer',
  },
  betEdit: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 4,
    fontSize: 11,
    fontWeight: 600,
    letterSpacing: '0.04em',
    color: 'var(--ink-muted)',
    borderBottom: '1px dashed var(--ink-faint)',
    paddingBottom: 1,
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
    minHeight: 32,
    padding: '6px 12px',
    borderRadius: 10,
    border: 'none',
    fontSize: 12,
    fontWeight: 700,
    cursor: 'pointer',
  },
};

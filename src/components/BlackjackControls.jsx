import React from 'react';
import { BLACKJACK_ACTIONS } from '../constants.js';

const ACTION_CONFIG = {
  [BLACKJACK_ACTIONS.HIT]: { label: 'Hit', accent: 'var(--win)' },
  [BLACKJACK_ACTIONS.STAND]: { label: 'Stand', accent: '#5B8FBF' },
  [BLACKJACK_ACTIONS.DOUBLE]: { label: 'Double', accent: 'var(--warn)' },
  [BLACKJACK_ACTIONS.SPLIT]: { label: 'Split', accent: '#9B6BB3' },
  [BLACKJACK_ACTIONS.SURRENDER]: { label: 'Surrender', accent: 'var(--neutral)' },
};

export default function BlackjackControls({
  availableActions,
  onAction,
  hint,
  showHint,
  themeStyles,
  // When the player can't cover a full matching bet, this is the (smaller)
  // amount they'd stake on a "double for less" — used to relabel the button.
  doubleForLessAmount = null,
}) {
  return (
    <div style={styles.container}>
      {/* The strategy suggestion text is shown in the pinned top banner; here we
          only highlight the suggested button so it stays close to the action. */}
      <div style={styles.actionsRow}>
        {availableActions.map(action => {
          const cfg = ACTION_CONFIG[action];
          if (!cfg) return null;
          const isHinted = showHint && hint?.action === action;
          const label =
            action === BLACKJACK_ACTIONS.DOUBLE && doubleForLessAmount != null
              ? `Double $${doubleForLessAmount}`
              : cfg.label;
          return (
            <button
              key={action}
              onClick={() => onAction(action)}
              style={{
                ...styles.btn,
                ...themeStyles?.button,
                ...(isHinted ? styles.hintedBtn : {}),
                flex: action === BLACKJACK_ACTIONS.HIT || action === BLACKJACK_ACTIONS.STAND ? 2 : 1,
              }}
              aria-label={label}
            >
              <span style={{ fontSize: 13.5, fontWeight: 700, letterSpacing: '0.02em' }}>{label}</span>
              <span aria-hidden style={{ ...styles.accentRule, background: cfg.accent }} />
            </button>
          );
        })}
      </div>
    </div>
  );
}

const styles = {
  container: {
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
    padding: '8px 16px 16px',
    width: '100%',
  },
  actionsRow: {
    display: 'flex',
    gap: 8,
    width: '100%',
  },
  btn: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    padding: '13px 8px 10px',
    borderRadius: 12,
    cursor: 'pointer',
    transition: 'all 0.15s',
    minHeight: 54,
  },
  accentRule: {
    display: 'block',
    width: 22,
    height: 3,
    borderRadius: 2,
    opacity: 0.85,
  },
  hintedBtn: {
    boxShadow: '0 0 0 2px var(--brass-soft)',
    background: 'var(--brass-faint)',
  },
};

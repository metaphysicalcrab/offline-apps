import React, { useEffect } from 'react';
import { GAMES, GAME_GROUPS } from '../games.js';

export default function GamePicker({ currentMode, onSelect, onClose, themeStyles }) {
  useEffect(() => {
    const handleKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  return (
    <div style={{ ...styles.overlay, ...themeStyles?.overlay }} onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Choose a game"
        style={{ ...styles.modal, ...themeStyles?.modal }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={styles.header}>
          <span style={{ ...themeStyles?.text, fontFamily: 'var(--font-display)', fontSize: 19, letterSpacing: '0.04em' }}>
            Games
          </span>
          <button onClick={onClose} style={styles.closeBtn} aria-label="Close game picker">×</button>
        </div>

        <div style={styles.content}>
          {GAME_GROUPS.map((group) => (
            <div key={group.id} style={styles.group}>
              <div style={styles.groupLabel}>
                <span style={{ ...themeStyles?.textMuted, fontSize: 11, letterSpacing: '0.22em', fontWeight: 600 }}>
                  {group.label.toUpperCase()}
                </span>
                <span aria-hidden style={styles.groupRule} />
              </div>
              <div className="picker-grid">
                {GAMES.filter((g) => g.group === group.id).map((game) => {
                  const isCurrent = game.id === currentMode;
                  return (
                    <button
                      key={game.id}
                      className="picker-card"
                      onClick={() => onSelect(game.id)}
                      aria-current={isCurrent ? 'true' : undefined}
                      style={{
                        ...styles.card,
                        ...themeStyles?.button,
                        ...(isCurrent ? styles.cardCurrent : {}),
                      }}
                    >
                      <span aria-hidden style={{
                        ...styles.cardGlyph,
                        color: game.glyph === '♥' || game.glyph === '♦' ? 'var(--card-red)' : 'var(--brass)',
                      }}>
                        {game.glyph}
                      </span>
                      <span style={{ ...themeStyles?.text, fontFamily: 'var(--font-display)', fontSize: 16, letterSpacing: '0.03em' }}>
                        {game.name}
                      </span>
                      <span style={{ ...themeStyles?.textMuted, fontSize: 11.5, lineHeight: 1.35 }}>
                        {game.tagline}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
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
    padding: 16,
  },
  modal: {
    width: '100%',
    maxWidth: 560,
    maxHeight: '85dvh',
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '16px 20px 8px',
  },
  closeBtn: {
    background: 'none',
    border: 'none',
    fontSize: 24,
    cursor: 'pointer',
    opacity: 0.5,
    color: 'inherit',
  },
  content: {
    padding: '4px 20px 20px',
    overflowY: 'auto',
    display: 'flex',
    flexDirection: 'column',
    gap: 18,
  },
  group: {
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
  },
  groupLabel: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
  },
  groupRule: {
    flex: 1,
    height: 1,
    background: 'var(--line)',
  },
  card: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: 3,
    padding: '12px 14px',
    borderRadius: 14,
    cursor: 'pointer',
    textAlign: 'left',
    transition: 'all 0.15s',
  },
  cardCurrent: {
    background: 'var(--brass-faint)',
    boxShadow: 'inset 0 0 0 1px var(--brass-soft)',
  },
  cardGlyph: {
    fontSize: 20,
    lineHeight: 1,
  },
};

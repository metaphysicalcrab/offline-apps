import React, { useState, useEffect } from 'react';

const RULE_ROWS = [
  { key: 'deckCount', label: 'Decks in shoe', options: [1, 2, 4, 6, 8], fmt: (v) => `${v}` },
  {
    key: 'dealerStandsSoft17', label: 'Dealer soft 17',
    options: [true, false], fmt: (v) => (v ? 'Stands (S17)' : 'Hits (H17)'),
  },
  {
    key: 'blackjackPays', label: 'Blackjack pays',
    options: [1.5, 1.2], fmt: (v) => (v === 1.5 ? '3:2' : '6:5'),
  },
  {
    key: 'doubleAfterSplit', label: 'Double after split',
    options: [true, false], fmt: (v) => (v ? 'Allowed' : 'No'),
  },
  {
    key: 'resplitLimit', label: 'Split up to',
    options: [2, 3, 4], fmt: (v) => `${v} hands`,
  },
  {
    key: 'surrenderAllowed', label: 'Late surrender',
    options: [true, false], fmt: (v) => (v ? 'Allowed' : 'No'),
  },
  {
    key: 'insuranceAllowed', label: 'Insurance',
    options: [true, false], fmt: (v) => (v ? 'Offered' : 'No'),
  },
];

export default function BlackjackTableRules({ config, onApply, onClose, themeStyles }) {
  const [draft, setDraft] = useState(config);

  useEffect(() => {
    const handleKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const dirty = RULE_ROWS.some((r) => draft[r.key] !== config[r.key]);

  return (
    <div style={{ ...styles.overlay, ...themeStyles?.overlay }} onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Table rules"
        style={{ ...styles.modal, ...themeStyles?.modal }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={styles.header}>
          <span style={{ ...themeStyles?.text, fontFamily: 'var(--font-display)', fontSize: 19, letterSpacing: '0.04em' }}>
            Table Rules
          </span>
          <button onClick={onClose} style={styles.closeBtn} aria-label="Close table rules">×</button>
        </div>

        <div style={styles.content}>
          {RULE_ROWS.map((row) => (
            <div key={row.key} style={styles.ruleRow}>
              <span style={{ ...themeStyles?.text, fontSize: 13.5 }}>{row.label}</span>
              <div style={styles.optionGroup} role="radiogroup" aria-label={row.label}>
                {row.options.map((opt) => {
                  const active = draft[row.key] === opt;
                  return (
                    <button
                      key={String(opt)}
                      role="radio"
                      aria-checked={active}
                      onClick={() => setDraft((d) => ({ ...d, [row.key]: opt }))}
                      style={{
                        ...styles.optionBtn,
                        ...themeStyles?.button,
                        ...(active ? styles.optionActive : {}),
                      }}
                    >
                      {row.fmt(opt)}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          <div style={{ ...themeStyles?.textMuted, fontSize: 11.5, lineHeight: 1.5 }}>
            The strategy advisor, drills, and NPCs follow these rules. Applying
            starts a fresh shoe; your bankroll carries over.
          </div>
        </div>

        <div style={styles.footer}>
          <button onClick={onClose} style={{ ...styles.footBtn, ...themeStyles?.button }}>
            Cancel
          </button>
          <button
            onClick={() => { onApply(draft); onClose(); }}
            disabled={!dirty}
            style={{ ...styles.footBtn, ...themeStyles?.buttonPrimary, flex: 1, opacity: dirty ? 1 : 0.4 }}
          >
            Apply Rules
          </button>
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
    maxWidth: 440,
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
    padding: '4px 20px 12px',
    overflowY: 'auto',
    display: 'flex',
    flexDirection: 'column',
    gap: 14,
  },
  ruleRow: {
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
  },
  optionGroup: {
    display: 'flex',
    gap: 6,
    flexWrap: 'wrap',
  },
  optionBtn: {
    padding: '7px 12px',
    borderRadius: 9,
    fontSize: 12.5,
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'all 0.15s',
  },
  optionActive: {
    boxShadow: '0 0 0 1px var(--brass-soft)',
    background: 'var(--brass-faint)',
    color: 'var(--brass-bright)',
  },
  footer: {
    display: 'flex',
    gap: 8,
    padding: '12px 20px 16px',
  },
  footBtn: {
    padding: '12px 20px',
    borderRadius: 12,
    fontSize: 14,
    fontWeight: 700,
    cursor: 'pointer',
    border: 'none',
  },
};

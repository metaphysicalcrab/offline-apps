import React, { useEffect, useRef, useState } from 'react';
import { parseAmountInput, describeAmountProblem } from '../game/amounts.js';

// A small "type an amount" dialog shared by every money control (bets, bet
// sizing, adding funds). Quick-pick pills cover the common amounts; the field
// takes anything in range. Enter confirms, Escape cancels.
export default function AmountDialog({
  title,
  hint = null,
  initialValue = null,
  min = 1,
  max,
  presets = [],
  confirmLabel = 'Confirm',
  onConfirm,
  onClose,
  themeStyles,
}) {
  const [text, setText] = useState(initialValue != null ? String(initialValue) : '');
  const inputRef = useRef(null);
  // Callers pass a fresh onClose every render; keep the latest without
  // re-running the mount effect.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Once, on open: select the prefilled amount so typing replaces it. This
  // must not re-run while the dialog is up — at a multiplayer table the
  // parent re-renders on every sync, and re-selecting mid-entry would make
  // the next keystroke wipe what was already typed.
  useEffect(() => {
    inputRef.current?.select();
    const handleKey = (e) => { if (e.key === 'Escape') onCloseRef.current(); };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  const amount = parseAmountInput(text);
  const problem = describeAmountProblem(amount, { min, max });
  const isValid = amount !== null && !problem;
  // Don't scold an empty field — only a real out-of-range entry.
  const showProblem = text.trim() !== '' && problem;
  const usablePresets = presets.filter((p) => p.value >= min && p.value <= max);

  const submit = (e) => {
    e.preventDefault();
    if (!isValid) return;
    onConfirm(amount);
    onClose();
  };

  return (
    <div style={{ ...styles.overlay, ...themeStyles?.overlay }} onClick={onClose}>
      <form
        role="dialog"
        aria-modal="true"
        aria-label={title}
        style={{ ...styles.modal, ...themeStyles?.modal }}
        onClick={(e) => e.stopPropagation()}
        onSubmit={submit}
        noValidate
      >
        <div style={styles.header}>
          <span style={{ ...themeStyles?.text, fontFamily: 'var(--font-display)', fontSize: 19, letterSpacing: '0.04em' }}>
            {title}
          </span>
          <button type="button" onClick={onClose} style={styles.closeBtn} aria-label={`Close ${title.toLowerCase()}`}>×</button>
        </div>

        <div style={styles.content}>
          <label
            className="amount-field"
            style={{ ...styles.field, ...(showProblem ? { borderColor: 'var(--danger-line)' } : {}) }}
          >
            <span aria-hidden className="display-num" style={{ ...themeStyles?.textAccent, fontSize: 30 }}>$</span>
            <input
              ref={inputRef}
              className="display-num"
              type="text"
              inputMode="numeric"
              pattern="[0-9,]*"
              autoComplete="off"
              enterKeyHint="done"
              autoFocus
              placeholder="0"
              aria-label={`${title} amount in dollars`}
              aria-invalid={Boolean(showProblem)}
              aria-describedby="amount-dialog-hint"
              value={text}
              onChange={(e) => setText(e.target.value.replace(/[^0-9,]/g, '').slice(0, 9))}
              style={{ ...styles.input, ...themeStyles?.textAccent }}
            />
          </label>

          <div
            id="amount-dialog-hint"
            role={showProblem ? 'alert' : undefined}
            style={{ fontSize: 12, textAlign: 'center', minHeight: 16, color: showProblem ? 'var(--danger-text)' : 'var(--ink-muted)' }}
          >
            {showProblem || hint}
          </div>

          {usablePresets.length > 0 && (
            <div style={styles.presets}>
              {usablePresets.map((p) => {
                const active = amount === p.value;
                return (
                  <button
                    key={p.label}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setText(String(p.value))}
                    style={{ ...styles.presetBtn, ...themeStyles?.button, ...(active ? styles.presetActive : {}) }}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div style={styles.footer}>
          <button type="button" onClick={onClose} style={{ ...styles.footBtn, ...themeStyles?.button }}>
            Cancel
          </button>
          <button
            type="submit"
            disabled={!isValid}
            style={{ ...styles.footBtn, ...themeStyles?.buttonPrimary, flex: 1, opacity: isValid ? 1 : 0.4 }}
          >
            {isValid ? `${confirmLabel} $${amount.toLocaleString('en-US')}` : confirmLabel}
          </button>
        </div>
      </form>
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
    maxWidth: 360,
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
    minWidth: 44,
    minHeight: 44,
    marginRight: -12,
  },
  content: {
    padding: '4px 20px 12px',
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
  },
  field: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    padding: '10px 16px',
    borderRadius: 14,
    background: 'var(--surface)',
    border: '1px solid var(--line-strong)',
    cursor: 'text',
  },
  input: {
    width: '100%',
    minWidth: 0,
    flex: 1,
    background: 'none',
    border: 'none',
    outline: 'none',
    fontSize: 34,
    padding: 0,
    textAlign: 'left',
  },
  presets: {
    display: 'flex',
    gap: 6,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  presetBtn: {
    padding: '10px 14px',
    minHeight: 44,
    borderRadius: 10,
    fontSize: 13,
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'all 0.15s',
  },
  presetActive: {
    boxShadow: '0 0 0 1px var(--brass-soft)',
    background: 'var(--brass-faint)',
    color: 'var(--brass-bright)',
  },
  footer: {
    display: 'flex',
    gap: 8,
    padding: '4px 20px 16px',
  },
  footBtn: {
    padding: '12px 20px',
    minHeight: 44,
    borderRadius: 12,
    fontSize: 14,
    fontWeight: 700,
    cursor: 'pointer',
    border: 'none',
  },
};

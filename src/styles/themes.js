// All colors come from the CSS custom properties in index.css, switched by
// the `data-theme` attribute useTheme sets on <html>. Dark and light share
// one style object; only the variable values differ.
const theme = {
  app: {
    background: 'var(--app-bg)',
    minHeight: '100dvh',
    color: 'var(--ink)',
    display: 'flex',
    flexDirection: 'column',
    paddingTop: 'env(safe-area-inset-top)',
    paddingBottom: 'env(safe-area-inset-bottom)',
  },
  // Layout lives in the .app-header class; only surface styling here.
  header: {},
  text: { color: 'var(--ink)' },
  textMuted: { color: 'var(--ink-muted)' },
  textAccent: { color: 'var(--brass)' },
  button: {
    background: 'var(--surface)',
    color: 'var(--ink)',
    border: '1px solid var(--line)',
  },
  buttonPrimary: {
    background: 'var(--btn-primary-bg)',
    color: '#f6f2e6',
    border: '1px solid rgba(255,255,255,0.16)',
    textShadow: '0 1px 2px rgba(0,0,0,0.25)',
  },
  buttonDanger: {
    background: 'var(--danger-bg)',
    color: 'var(--danger-text)',
    border: '1px solid var(--danger-line)',
  },
  input: {
    background: 'var(--surface)',
    color: 'var(--ink)',
    border: '1px solid var(--line-strong)',
    borderRadius: 10,
    padding: '10px 14px',
    fontSize: 15,
    outline: 'none',
  },
  modal: {
    background: 'var(--modal-bg)',
    borderRadius: 20,
    border: '1px solid var(--line-strong)',
    boxShadow: '0 24px 70px rgba(0,0,0,0.45)',
  },
  cardArea: {},
  history: {
    background: 'var(--history-bg)',
    borderTop: '1px solid var(--line)',
  },
  miniCard: {
    background: 'var(--card-stock)',
    borderRadius: 6,
    boxShadow: '0 2px 8px rgba(0,0,0,0.25)',
  },
  modeButton: {
    background: 'none',
    color: 'var(--ink-muted)',
    border: 'none',
  },
  modeButtonActive: {
    background: 'var(--surface-strong)',
    color: 'var(--brass-bright)',
    border: '1px solid var(--brass-soft)',
  },
  overlay: {
    background: 'var(--overlay)',
  },
  playerBadge: {
    background: 'var(--brass-faint)',
    color: 'var(--brass)',
    border: '1px solid var(--brass-soft)',
  },
  toggleActive: 'var(--pine)',
};

export const darkTheme = theme;
export const lightTheme = theme;

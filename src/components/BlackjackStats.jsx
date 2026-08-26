import React, { useEffect } from 'react';
import { useLocalStorage } from '../hooks/useLocalStorage.js';
import { STORAGE_KEYS } from '../constants.js';

function Sparkline({ points, width = 360, height = 72 }) {
  if (points.length < 2) return null;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const step = width / (points.length - 1);
  const y = (v) => height - 6 - ((v - min) / span) * (height - 12);
  const path = points.map((v, i) => `${i === 0 ? 'M' : 'L'}${(i * step).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const rising = points[points.length - 1] >= points[0];

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      style={{ width: '100%', height: 'auto', display: 'block' }}
      role="img"
      aria-label={`Bankroll over the last ${points.length} rounds, from $${points[0]} to $${points[points.length - 1]}`}
    >
      <path d={path} fill="none" stroke={rising ? 'var(--win)' : 'var(--loss)'} strokeWidth="2" strokeLinejoin="round" />
      <circle cx={(points.length - 1) * step} cy={y(points[points.length - 1])} r="3" fill="var(--brass)" />
    </svg>
  );
}

function StatCell({ label, value, color, themeStyles }) {
  return (
    <div style={styles.statCell}>
      <span className="display-num" style={{ fontSize: 20, color: color || 'var(--ink)' }}>{value}</span>
      <span style={{ ...themeStyles?.textMuted, fontSize: 10.5, letterSpacing: '0.08em' }}>{label}</span>
    </div>
  );
}

export default function BlackjackStats({ stats, roundHistory, onClose, themeStyles }) {
  const [drillStats] = useLocalStorage(STORAGE_KEYS.DRILL_STATS, { attempts: 0, correct: 0, bestStreak: 0 });
  const [countStats] = useLocalStorage(STORAGE_KEYS.COUNT_TRAINER_STATS, { rounds: 0, correct: 0 });
  const [hlBest] = useLocalStorage(STORAGE_KEYS.HIGH_LOW_BEST, 0);

  useEffect(() => {
    const handleKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const chipsSeries = roundHistory.map((r) => r.chips);
  const recentNet = roundHistory.reduce((s, r) => s + r.net, 0);
  const winPct = stats.handsPlayed > 0 ? Math.round((stats.handsWon / stats.handsPlayed) * 100) : null;
  const drillPct = drillStats.attempts > 0 ? Math.round((drillStats.correct / drillStats.attempts) * 100) : null;
  const countPct = countStats.rounds > 0 ? Math.round((countStats.correct / countStats.rounds) * 100) : null;

  return (
    <div style={{ ...styles.overlay, ...themeStyles?.overlay }} onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Statistics"
        style={{ ...styles.modal, ...themeStyles?.modal }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={styles.header}>
          <span style={{ ...themeStyles?.text, fontFamily: 'var(--font-display)', fontSize: 19, letterSpacing: '0.04em' }}>
            Statistics
          </span>
          <button onClick={onClose} style={styles.closeBtn} aria-label="Close statistics">×</button>
        </div>

        <div style={styles.content}>
          <div style={styles.section}>
            <span style={styles.sectionLabel}>BANKROLL — LAST {roundHistory.length || 0} ROUNDS</span>
            {chipsSeries.length >= 2 ? (
              <>
                <Sparkline points={chipsSeries} />
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ ...themeStyles?.textMuted, fontSize: 11 }}>
                    Net over span:{' '}
                    <strong style={{ color: recentNet > 0 ? 'var(--win)' : recentNet < 0 ? 'var(--loss)' : 'var(--neutral)' }}>
                      {recentNet > 0 ? `+$${recentNet}` : recentNet < 0 ? `-$${Math.abs(recentNet)}` : '$0'}
                    </strong>
                  </span>
                  <span className="display-num" style={{ ...themeStyles?.textAccent, fontSize: 13 }}>
                    ${chipsSeries[chipsSeries.length - 1]}
                  </span>
                </div>
              </>
            ) : (
              <span style={{ ...themeStyles?.textMuted, fontSize: 12 }}>
                Play a few rounds to chart your bankroll.
              </span>
            )}
          </div>

          <div style={styles.section}>
            <span style={styles.sectionLabel}>BLACKJACK</span>
            <div style={styles.statGrid}>
              <StatCell label="HANDS" value={stats.handsPlayed} themeStyles={themeStyles} />
              <StatCell label="WIN %" value={winPct === null ? '—' : `${winPct}%`} color="var(--win)" themeStyles={themeStyles} />
              <StatCell label="BLACKJACKS" value={stats.blackjacks} color="var(--gold)" themeStyles={themeStyles} />
              <StatCell label="PUSHES" value={stats.pushes ?? 0} themeStyles={themeStyles} />
            </div>
          </div>

          <div style={styles.section}>
            <span style={styles.sectionLabel}>PRACTICE</span>
            <div style={styles.statGrid}>
              <StatCell label="DRILL ACC." value={drillPct === null ? '—' : `${drillPct}%`} color="var(--brass-bright)" themeStyles={themeStyles} />
              <StatCell label="DRILL STREAK" value={drillStats.bestStreak} themeStyles={themeStyles} />
              <StatCell label="COUNT ACC." value={countPct === null ? '—' : `${countPct}%`} color="var(--brass-bright)" themeStyles={themeStyles} />
              <StatCell label="HIGH-LOW BEST" value={hlBest} themeStyles={themeStyles} />
            </div>
          </div>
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
    padding: '4px 20px 20px',
    overflowY: 'auto',
    display: 'flex',
    flexDirection: 'column',
    gap: 18,
  },
  section: {
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
  },
  sectionLabel: {
    fontSize: 10.5,
    letterSpacing: '0.2em',
    fontWeight: 600,
    color: 'var(--ink-muted)',
  },
  statGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(4, 1fr)',
    gap: 8,
  },
  statCell: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 2,
    padding: '10px 4px',
    borderRadius: 10,
    background: 'var(--surface)',
    border: '1px solid var(--line)',
    textAlign: 'center',
  },
};

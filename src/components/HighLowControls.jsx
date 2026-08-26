import React, { useState, useEffect } from 'react';

export default function HighLowControls({
  currentCard,
  streak,
  bestStreak,
  onGuess,
  lastOutcome,
  drawKey,
  themeStyles,
}) {
  const [flash, setFlash] = useState(null);

  // Keyed on drawKey so two identical outcomes in a row (e.g. wrong, wrong —
  // where both lastOutcome and streak keep the same values) still re-flash.
  useEffect(() => {
    if (!lastOutcome) return;
    setFlash(lastOutcome);
    const timer = setTimeout(() => setFlash(null), 600);
    return () => clearTimeout(timer);
  }, [lastOutcome, drawKey]);

  const btnBase = {
    padding: '10px 24px',
    borderRadius: 12,
    border: 'none',
    fontSize: 15,
    fontWeight: 600,
    cursor: 'pointer',
    flex: 1,
    ...themeStyles?.button,
  };

  return (
    <div style={styles.container}>
      <div style={{
        ...styles.streakBar,
        animation: flash === 'correct' ? 'flashGreen 0.6s' : flash === 'wrong' ? 'flashRed 0.6s' : 'none',
      }}>
        <span style={themeStyles?.textMuted}>Streak</span>
        <span style={{ ...themeStyles?.textAccent, fontFamily: "Georgia, 'Times New Roman', serif", fontSize: 26, fontWeight: 700 }}>{streak}</span>
        <span style={{ ...themeStyles?.textMuted, fontSize: 12 }}>Best: {bestStreak}</span>
        {flash === 'wrong' && (
          <span style={{ color: 'var(--loss)', fontSize: 12, fontWeight: 600, animation: 'slideUp 0.2s ease-out' }}>
            Streak reset!
          </span>
        )}
        {flash === 'correct' && (
          <span style={{ color: 'var(--win)', fontSize: 12, fontWeight: 600, animation: 'slideUp 0.2s ease-out' }}>
            Correct!
          </span>
        )}
      </div>
      <div style={styles.buttons}>
        <button
          style={btnBase}
          onClick={() => onGuess('higher')}
          disabled={!currentCard}
        >
          Higher
        </button>
        <button
          style={btnBase}
          onClick={() => onGuess('lower')}
          disabled={!currentCard}
        >
          Lower
        </button>
      </div>
    </div>
  );
}

const styles = {
  container: {
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
    padding: '0 20px',
    width: '100%',
    maxWidth: 400,
    alignSelf: 'center',
    animation: 'slideUp 0.3s ease-out',
  },
  streakBar: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    padding: '8px 16px',
    borderRadius: 12,
  },
  buttons: {
    display: 'flex',
    gap: 12,
  },
};

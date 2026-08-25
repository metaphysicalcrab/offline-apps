import React, { useState, useEffect, useCallback, useRef } from 'react';
import { getAvailableActions } from '../game/blackjack.js';
import { getOptimalAction, getActionExplanation, getRunningCount } from '../game/blackjackStrategy.js';
import { createShuffledDeck } from '../game/deck.js';
import { useLocalStorage } from '../hooks/useLocalStorage.js';
import { STORAGE_KEYS, SUITS, HAPTIC_PATTERNS, BLACKJACK_ACTIONS } from '../constants.js';
import CardGlyph from './CardGlyph.jsx';

const ACTION_LABELS = {
  [BLACKJACK_ACTIONS.HIT]: 'Hit',
  [BLACKJACK_ACTIONS.STAND]: 'Stand',
  [BLACKJACK_ACTIONS.DOUBLE]: 'Double',
  [BLACKJACK_ACTIONS.SPLIT]: 'Split',
  [BLACKJACK_ACTIONS.SURRENDER]: 'Surrender',
};

let drillCardId = 0;
const dc = (rank) => ({
  rank,
  suit: SUITS[Math.floor(Math.random() * SUITS.length)],
  id: `drill-${drillCardId++}`,
});

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const TEN_RANKS = ['10', 'J', 'Q', 'K'];
const HARD_RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10'];

// Weighted toward the hands people actually miss: pairs, soft totals, and
// the awkward hard 12-17 zone.
function generateDrillHand() {
  const roll = Math.random();
  let cards;
  if (roll < 0.25) {
    const rank = pick(['A', '2', '3', '4', '6', '7', '8', '9', ...TEN_RANKS]);
    cards = [dc(rank), dc(rank === '10' ? pick(TEN_RANKS) : rank)];
    if (rank !== cards[1].rank) cards[1] = dc(rank); // keep true pairs simple
  } else if (roll < 0.55) {
    cards = [dc('A'), dc(pick(['2', '3', '4', '5', '6', '7', '8', '9']))];
  } else if (roll < 0.9) {
    const total = 12 + Math.floor(Math.random() * 6); // hard 12-17
    let a = 0;
    do { a = 2 + Math.floor(Math.random() * 9); } while (total - a < 2 || total - a > 10 || total - a === a);
    const rankOf = (v) => (v === 10 ? pick(TEN_RANKS) : String(a === v ? v : v));
    cards = [dc(rankOf(a)), dc(rankOf(total - a))];
  } else {
    cards = [dc(pick(HARD_RANKS)), dc(pick(['2', '3', '4', '5', '6', '7', '8']))];
    if (cards[0].rank === cards[1].rank) cards[1] = dc(pick(['2', '9']));
  }
  const dealer = dc(pick(['2', '3', '4', '5', '6', '7', '8', '9', ...TEN_RANKS, 'A']));
  return { cards, dealer };
}

function StrategyDrill({ config, themeStyles, audio, haptics }) {
  const [stats, setStats] = useLocalStorage(STORAGE_KEYS.DRILL_STATS, {
    attempts: 0, correct: 0, streak: 0, bestStreak: 0,
  });
  const [spot, setSpot] = useState(generateDrillHand);
  const [feedback, setFeedback] = useState(null); // { chosen, optimal, correct, explanation }
  const timerRef = useRef(null);

  const drillHand = { cards: spot.cards, bet: 10, isDoubled: false, insuranceBet: 0, status: 'playing' };
  const actions = getAvailableActions(drillHand, 1, config, 1000, true);

  const nextSpot = useCallback(() => {
    clearTimeout(timerRef.current);
    setFeedback(null);
    setSpot(generateDrillHand());
  }, []);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  const answer = useCallback((chosen) => {
    if (feedback) return;
    haptics?.vibrate?.(HAPTIC_PATTERNS.tap);
    const optimal = getOptimalAction(spot.cards, spot.dealer, actions, config);
    const correct = chosen === optimal;
    setFeedback({
      chosen,
      optimal,
      correct,
      explanation: getActionExplanation(optimal, spot.cards, spot.dealer),
    });
    setStats((prev) => {
      const streak = correct ? prev.streak + 1 : 0;
      return {
        attempts: prev.attempts + 1,
        correct: prev.correct + (correct ? 1 : 0),
        streak,
        bestStreak: Math.max(prev.bestStreak, streak),
      };
    });
    if (correct) {
      audio?.playSuccess?.();
      haptics?.vibrate?.(HAPTIC_PATTERNS.success);
      timerRef.current = setTimeout(nextSpot, 950);
    } else {
      audio?.playFail?.();
      haptics?.vibrate?.(HAPTIC_PATTERNS.fail);
    }
  }, [spot, actions, config, feedback, audio, haptics, setStats, nextSpot]);

  const accuracy = stats.attempts > 0 ? Math.round((stats.correct / stats.attempts) * 100) : null;

  return (
    <div style={styles.drillArea}>
      <div style={styles.scoreRow}>
        <span style={{ ...themeStyles?.textMuted, fontSize: 11 }}>
          Streak <strong style={{ color: 'var(--brass-bright)', fontSize: 14 }}>{stats.streak}</strong>
        </span>
        <span style={{ ...themeStyles?.textMuted, fontSize: 11 }}>Best {stats.bestStreak}</span>
        <span style={{ ...themeStyles?.textMuted, fontSize: 11 }}>
          Accuracy {accuracy === null ? '—' : `${accuracy}%`}
        </span>
        <span style={{ ...themeStyles?.textMuted, fontSize: 11 }}>{stats.attempts} drilled</span>
      </div>

      <div style={styles.tableau}>
        <div style={styles.handBlock}>
          <span style={styles.handLabel}>DEALER SHOWS</span>
          <CardGlyph card={spot.dealer} width={56} />
        </div>
        <div style={styles.handBlock}>
          <span style={styles.handLabel}>YOUR HAND</span>
          <div style={{ display: 'flex', gap: 6 }}>
            {spot.cards.map((c) => <CardGlyph key={c.id} card={c} width={56} />)}
          </div>
        </div>
      </div>

      <div style={styles.feedbackArea} aria-live="polite">
        {feedback ? (
          <div style={{ textAlign: 'center', animation: 'slideUp 0.2s ease-out' }}>
            <div style={{
              fontSize: 16,
              fontWeight: 700,
              color: feedback.correct ? 'var(--win)' : 'var(--loss)',
            }}>
              {feedback.correct ? '✓ Correct' : `✗ ${ACTION_LABELS[feedback.optimal]} was right`}
            </div>
            <div style={{ ...themeStyles?.textMuted, fontSize: 12, marginTop: 3, maxWidth: 320 }}>
              {feedback.explanation}
            </div>
          </div>
        ) : (
          <span style={{ ...themeStyles?.textMuted, fontSize: 12.5 }}>What's the play?</span>
        )}
      </div>

      <div style={styles.actionsRow}>
        {feedback && !feedback.correct ? (
          <button onClick={nextSpot} style={{ ...styles.actionBtn, ...themeStyles?.buttonPrimary, flex: 1, maxWidth: 220 }}>
            Next Hand
          </button>
        ) : (
          actions.map((a) => (
            <button
              key={a}
              onClick={() => answer(a)}
              disabled={!!feedback}
              style={{
                ...styles.actionBtn,
                ...themeStyles?.button,
                opacity: feedback ? 0.5 : 1,
              }}
            >
              {ACTION_LABELS[a]}
            </button>
          ))
        )}
      </div>
    </div>
  );
}

const COUNT_SPEEDS = [
  { label: 'Relaxed', ms: 1400 },
  { label: 'Casino', ms: 900 },
  { label: 'Pro', ms: 550 },
];
const COUNT_LENGTHS = [10, 20, 40];

function CountingTrainer({ themeStyles, audio, haptics }) {
  const [stats, setStats] = useLocalStorage(STORAGE_KEYS.COUNT_TRAINER_STATS, {
    rounds: 0, correct: 0,
  });
  const [speed, setSpeed] = useState(COUNT_SPEEDS[1]);
  const [length, setLength] = useState(20);
  const [phase, setPhase] = useState('setup'); // 'setup' | 'flashing' | 'answer' | 'result'
  const [cards, setCards] = useState([]);
  const [flashIndex, setFlashIndex] = useState(0);
  const [guess, setGuess] = useState(0);

  useEffect(() => {
    if (phase !== 'flashing') return;
    if (flashIndex >= cards.length) {
      setPhase('answer');
      return;
    }
    audio?.playFlip?.();
    const t = setTimeout(() => setFlashIndex((i) => i + 1), speed.ms);
    return () => clearTimeout(t);
  }, [phase, flashIndex, cards.length, speed.ms, audio]);

  const start = useCallback(() => {
    haptics?.vibrate?.(HAPTIC_PATTERNS.tap);
    setCards(createShuffledDeck().slice(0, length));
    setFlashIndex(0);
    setGuess(0);
    setPhase('flashing');
  }, [length, haptics]);

  const submit = useCallback(() => {
    const actual = getRunningCount(cards);
    const correct = guess === actual;
    haptics?.vibrate?.(correct ? HAPTIC_PATTERNS.success : HAPTIC_PATTERNS.fail);
    if (correct) audio?.playSuccess?.(); else audio?.playFail?.();
    setStats((prev) => ({ rounds: prev.rounds + 1, correct: prev.correct + (correct ? 1 : 0) }));
    setPhase('result');
  }, [cards, guess, audio, haptics, setStats]);

  const actual = getRunningCount(cards);

  if (phase === 'flashing') {
    const card = cards[flashIndex];
    return (
      <div style={styles.countArea}>
        <span style={{ ...themeStyles?.textMuted, fontSize: 11, letterSpacing: '0.2em' }}>
          KEEP THE COUNT — CARD {Math.min(flashIndex + 1, cards.length)} OF {cards.length}
        </span>
        <div style={{ minHeight: 118, display: 'flex', alignItems: 'center' }}>
          {card && <CardGlyph key={card.id} card={card} width={80} />}
        </div>
        <button
          onClick={() => { setPhase('setup'); haptics?.vibrate?.(HAPTIC_PATTERNS.tap); }}
          style={{ ...styles.actionBtn, ...themeStyles?.button }}
        >
          Stop
        </button>
      </div>
    );
  }

  if (phase === 'answer') {
    return (
      <div style={styles.countArea}>
        <span style={{ ...themeStyles?.textMuted, fontSize: 13 }}>What's the running count?</span>
        <div style={styles.stepperRow}>
          <button onClick={() => setGuess((g) => g - 1)} style={{ ...styles.stepBtn, ...themeStyles?.button }} aria-label="Lower">−</button>
          <span className="display-num" style={{ ...themeStyles?.textAccent, fontSize: 38, minWidth: 76, textAlign: 'center' }}>
            {guess > 0 ? `+${guess}` : guess}
          </span>
          <button onClick={() => setGuess((g) => g + 1)} style={{ ...styles.stepBtn, ...themeStyles?.button }} aria-label="Higher">+</button>
        </div>
        <button onClick={submit} style={{ ...styles.actionBtn, ...themeStyles?.buttonPrimary, minWidth: 180 }}>
          Check
        </button>
      </div>
    );
  }

  if (phase === 'result') {
    const correct = guess === actual;
    return (
      <div style={styles.countArea}>
        <div style={{ fontSize: 18, fontWeight: 700, color: correct ? 'var(--win)' : 'var(--loss)' }}>
          {correct ? '✓ Dead on' : '✗ Off the count'}
        </div>
        <div style={{ ...themeStyles?.textMuted, fontSize: 13 }}>
          You said <strong style={{ color: 'var(--ink)' }}>{guess > 0 ? `+${guess}` : guess}</strong>
          {' · '}actual <strong style={{ color: 'var(--brass-bright)' }}>{actual > 0 ? `+${actual}` : actual}</strong>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={() => setPhase('setup')} style={{ ...styles.actionBtn, ...themeStyles?.button }}>
            Settings
          </button>
          <button onClick={start} style={{ ...styles.actionBtn, ...themeStyles?.buttonPrimary }}>
            Run It Again
          </button>
        </div>
      </div>
    );
  }

  // setup
  const pct = stats.rounds > 0 ? Math.round((stats.correct / stats.rounds) * 100) : null;
  return (
    <div style={styles.countArea}>
      <div style={{ ...themeStyles?.textMuted, fontSize: 12.5, textAlign: 'center', maxWidth: 300, lineHeight: 1.5 }}>
        Cards flash one at a time. Keep the Hi-Lo running count
        (2–6 = +1 · 7–9 = 0 · 10–A = −1), then call it.
      </div>
      <div style={styles.settingRow}>
        <span style={styles.handLabel}>SPEED</span>
        <div style={{ display: 'flex', gap: 6 }}>
          {COUNT_SPEEDS.map((s) => (
            <button
              key={s.label}
              onClick={() => setSpeed(s)}
              style={{ ...styles.pickBtn, ...themeStyles?.button, ...(speed.label === s.label ? styles.pickActive : {}) }}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>
      <div style={styles.settingRow}>
        <span style={styles.handLabel}>CARDS</span>
        <div style={{ display: 'flex', gap: 6 }}>
          {COUNT_LENGTHS.map((n) => (
            <button
              key={n}
              onClick={() => setLength(n)}
              style={{ ...styles.pickBtn, ...themeStyles?.button, ...(length === n ? styles.pickActive : {}) }}
            >
              {n}
            </button>
          ))}
        </div>
      </div>
      <button onClick={start} style={{ ...styles.actionBtn, ...themeStyles?.buttonPrimary, minWidth: 200 }}>
        Start Counting
      </button>
      <span style={{ ...themeStyles?.textMuted, fontSize: 11 }}>
        {stats.rounds > 0 ? `${stats.correct}/${stats.rounds} exact (${pct}%)` : 'No runs yet'}
      </span>
    </div>
  );
}

export default function BlackjackPractice({ config, themeStyles, audio, haptics, onBack }) {
  const [tab, setTab] = useState('drill'); // 'drill' | 'count'

  return (
    <div style={styles.container}>
      <div style={styles.topRow}>
        <button onClick={onBack} style={{ ...styles.backBtn, ...themeStyles?.button }} aria-label="Back to lobby">
          ‹ Lobby
        </button>
        <div style={styles.tabs} role="tablist" aria-label="Practice mode">
          {[['drill', 'Strategy Drill'], ['count', 'Counting']].map(([key, label]) => (
            <button
              key={key}
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              style={{
                ...styles.tabBtn,
                ...themeStyles?.button,
                ...(tab === key ? styles.pickActive : {}),
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'drill' ? (
        <StrategyDrill config={config} themeStyles={themeStyles} audio={audio} haptics={haptics} />
      ) : (
        <CountingTrainer themeStyles={themeStyles} audio={audio} haptics={haptics} />
      )}

      <div style={{ ...themeStyles?.textMuted, fontSize: 10.5, textAlign: 'center', padding: '0 24px 14px' }}>
        {tab === 'drill'
          ? `Advice follows your table rules (${config.dealerStandsSoft17 ? 'S17' : 'H17'}, ${config.deckCount} decks${config.surrenderAllowed ? ', surrender' : ''}).`
          : 'Hi-Lo: the count starts at 0 for every fresh run.'}
      </div>
    </div>
  );
}

const styles = {
  container: {
    display: 'flex',
    flexDirection: 'column',
    flex: 1,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  topRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    padding: '8px 16px',
  },
  backBtn: {
    padding: '7px 12px',
    borderRadius: 9,
    fontSize: 12,
    fontWeight: 600,
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  },
  tabs: {
    display: 'flex',
    gap: 6,
    flex: 1,
    justifyContent: 'center',
  },
  tabBtn: {
    padding: '7px 16px',
    borderRadius: 9,
    fontSize: 12.5,
    fontWeight: 600,
    cursor: 'pointer',
  },
  drillArea: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 16,
    flex: 1,
    justifyContent: 'center',
    padding: '10px 16px',
  },
  scoreRow: {
    display: 'flex',
    gap: 16,
    alignItems: 'baseline',
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  tableau: {
    display: 'flex',
    gap: 28,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  handBlock: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 8,
  },
  handLabel: {
    fontSize: 10,
    letterSpacing: '0.2em',
    fontWeight: 600,
    color: 'var(--ink-muted)',
  },
  feedbackArea: {
    minHeight: 52,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionsRow: {
    display: 'flex',
    gap: 8,
    flexWrap: 'wrap',
    justifyContent: 'center',
    width: '100%',
    padding: '0 8px',
  },
  actionBtn: {
    padding: '12px 20px',
    borderRadius: 12,
    fontSize: 14,
    fontWeight: 700,
    cursor: 'pointer',
    border: 'none',
    minWidth: 92,
  },
  countArea: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 18,
    flex: 1,
    justifyContent: 'center',
    padding: '10px 16px',
  },
  settingRow: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 6,
  },
  pickBtn: {
    padding: '8px 16px',
    borderRadius: 10,
    fontSize: 13,
    fontWeight: 600,
    cursor: 'pointer',
  },
  pickActive: {
    boxShadow: '0 0 0 1px var(--brass-soft)',
    background: 'var(--brass-faint)',
    color: 'var(--brass-bright)',
  },
  stepperRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 14,
  },
  stepBtn: {
    width: 56,
    height: 56,
    borderRadius: 14,
    fontSize: 26,
    fontWeight: 700,
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
};

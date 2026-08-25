import React, { useState, useCallback } from 'react';
import { createShuffledDeck } from '../game/deck.js';
import { RTB_PHASES, RTB_PHASE_INFO, checkGuess, sipsForPhase } from '../game/rideTheBus.js';
import { HAPTIC_PATTERNS } from '../constants.js';

const SUIT_GUESSES = ['♠', '♥', '♦', '♣'];

function CardTile({ card, dim }) {
  const isRed = card.suit === '♥' || card.suit === '♦';
  return (
    <div style={{ ...styles.tile, opacity: dim ? 0.55 : 1 }}>
      <span style={{
        color: isRed ? 'var(--card-red)' : 'var(--card-black)',
        fontSize: 17,
        fontWeight: 700,
        fontFamily: ['A', 'J', 'Q', 'K'].includes(card.rank) ? 'var(--font-display)' : "Georgia, 'Times New Roman', serif",
        lineHeight: 1,
      }}>
        {card.rank}
      </span>
      <span style={{ color: isRed ? 'var(--card-red)' : 'var(--card-black)', fontSize: 14, lineHeight: 1 }}>
        {card.suit}
      </span>
    </div>
  );
}

export default function RideTheBusGame({ themeStyles, audio, haptics, turns }) {
  const [screen, setScreen] = useState('setup'); // 'setup' | 'playing' | 'done'
  const [deck, setDeck] = useState([]);
  const [riders, setRiders] = useState([]); // [{ name, cards: [], answers: [{phase, guess, correct, card, detail}] }]
  const [riderIndex, setRiderIndex] = useState(0);
  const [phaseIndex, setPhaseIndex] = useState(0);
  const [lastResult, setLastResult] = useState(null); // { correct, detail, card, sips }

  const playerNames = turns.players.length > 0 ? turns.players : ['You'];

  const handleStart = useCallback(() => {
    setDeck(createShuffledDeck());
    setRiders(playerNames.map((name) => ({ name, cards: [], answers: [] })));
    setRiderIndex(0);
    setPhaseIndex(0);
    setLastResult(null);
    setScreen('playing');
  }, [playerNames]);

  const handleGuess = useCallback((guess) => {
    haptics?.vibrate?.(HAPTIC_PATTERNS.tap);
    const phase = RTB_PHASES[phaseIndex];

    const newDeck = [...deck];
    const card = newDeck.pop();
    audio?.playFlip?.();

    const newRiders = riders.map((r, i) => {
      if (i !== riderIndex) return r;
      const cards = [...r.cards, card];
      const { correct, detail } = checkGuess(phase, guess, cards);
      return {
        ...r,
        cards,
        answers: [...r.answers, { phase, guess, correct, card, detail }],
      };
    });

    const answer = newRiders[riderIndex].answers[phaseIndex];
    if (answer.correct) {
      audio?.playSuccess?.();
      haptics?.vibrate?.(HAPTIC_PATTERNS.success);
    } else {
      audio?.playFail?.();
      haptics?.vibrate?.(HAPTIC_PATTERNS.fail);
    }

    setDeck(newDeck);
    setRiders(newRiders);
    setLastResult({ ...answer, sips: sipsForPhase(phaseIndex) });
  }, [deck, riders, riderIndex, phaseIndex, audio, haptics]);

  const handleNext = useCallback(() => {
    haptics?.vibrate?.(HAPTIC_PATTERNS.tap);
    setLastResult(null);
    if (phaseIndex < RTB_PHASES.length - 1) {
      setPhaseIndex(phaseIndex + 1);
    } else if (riderIndex < riders.length - 1) {
      setRiderIndex(riderIndex + 1);
      setPhaseIndex(0);
    } else {
      setScreen('done');
    }
  }, [phaseIndex, riderIndex, riders.length, haptics]);

  // --- Setup ---
  if (screen === 'setup') {
    return (
      <main className="play-area">
        <div style={styles.centerCol}>
          <div style={{ textAlign: 'center' }}>
            <div aria-hidden style={{ fontSize: 17, letterSpacing: 10, color: 'var(--brass)', paddingLeft: 10 }}>♣♠♥♦</div>
            <div style={{ ...themeStyles?.text, fontFamily: 'var(--font-display)', fontSize: 24, letterSpacing: '0.08em', marginTop: 6 }}>
              Ride the Bus
            </div>
            <div style={{ ...themeStyles?.textMuted, fontSize: 13, marginTop: 4, maxWidth: 300 }}>
              Four calls each: color, higher or lower, inside or outside, then the suit.
              Wrong call — you drink. Right call — you give.
            </div>
          </div>

          <div style={styles.riderList}>
            <span style={{ ...themeStyles?.textMuted, fontSize: 11, letterSpacing: '0.2em', fontWeight: 600 }}>
              RIDERS
            </span>
            {playerNames.map((name, i) => (
              <div key={i} style={{ ...styles.riderBadge, ...themeStyles?.playerBadge }}>{name}</div>
            ))}
            {turns.players.length === 0 && (
              <span style={{ ...themeStyles?.textMuted, fontSize: 11 }}>
                Add players in Settings to ride together
              </span>
            )}
          </div>

          <button onClick={handleStart} style={{ ...styles.bigBtn, ...themeStyles?.buttonPrimary }}>
            Start the Ride
          </button>
        </div>
      </main>
    );
  }

  // --- Done ---
  if (screen === 'done') {
    return (
      <main className="play-area">
        <div style={{ ...styles.centerCol, justifyContent: 'flex-start', paddingTop: 18 }}>
          <div style={{ ...themeStyles?.text, fontFamily: 'var(--font-display)', fontSize: 22, letterSpacing: '0.06em' }}>
            End of the Line
          </div>
          <div style={styles.summaryList}>
            {riders.map((r, i) => {
              const rights = r.answers.filter((a) => a.correct);
              const give = rights.reduce((s, a) => s + sipsForPhase(RTB_PHASES.indexOf(a.phase)), 0);
              const drink = r.answers.filter((a) => !a.correct)
                .reduce((s, a) => s + sipsForPhase(RTB_PHASES.indexOf(a.phase)), 0);
              return (
                <div key={i} style={{ ...styles.summaryRow, ...themeStyles?.button }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                    <span style={{ ...themeStyles?.text, fontSize: 14, fontWeight: 600 }}>{r.name}</span>
                    <span style={{ fontSize: 12 }}>
                      <span style={{ color: 'var(--win)' }}>{rights.length}/4</span>
                      <span style={{ ...themeStyles?.textMuted }}> · give {give} · drink {drink}</span>
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 5 }}>
                    {r.answers.map((a, j) => (
                      <div key={j} style={{ position: 'relative' }}>
                        <CardTile card={a.card} dim={!a.correct} />
                        <span aria-hidden style={{
                          ...styles.markDot,
                          background: a.correct ? 'var(--win)' : 'var(--loss)',
                        }} />
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
          <button onClick={handleStart} style={{ ...styles.bigBtn, ...themeStyles?.buttonPrimary }}>
            Ride Again
          </button>
        </div>
      </main>
    );
  }

  // --- Playing ---
  const rider = riders[riderIndex];
  const phase = RTB_PHASES[phaseIndex];
  const info = RTB_PHASE_INFO[phase];
  const options = phase === 'suit' ? SUIT_GUESSES : info.options;

  return (
    <main className="play-area">
      <div style={styles.centerCol}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ ...themeStyles?.textAccent, fontSize: 12, letterSpacing: '0.2em', fontWeight: 600 }}>
            {rider.name.toUpperCase()} · CALL {phaseIndex + 1} OF 4
          </div>
          <div style={{ ...themeStyles?.text, fontFamily: 'var(--font-display)', fontSize: 21, letterSpacing: '0.05em', marginTop: 6 }}>
            {info.title}
          </div>
          <div style={{ ...themeStyles?.textMuted, fontSize: 13, marginTop: 2 }}>
            {info.prompt}
          </div>
        </div>

        {rider.cards.length > 0 && (
          <div style={{ display: 'flex', gap: 6 }}>
            {rider.cards.map((c, i) => <CardTile key={c.id ?? i} card={c} />)}
          </div>
        )}

        {lastResult ? (
          <div style={styles.resultBlock}>
            <div style={{
              fontSize: 16,
              fontWeight: 700,
              color: lastResult.correct ? 'var(--win)' : 'var(--loss)',
              textAlign: 'center',
            }}>
              {lastResult.correct
                ? `Right — give ${lastResult.sips} sip${lastResult.sips === 1 ? '' : 's'}`
                : `Wrong — drink ${lastResult.sips} sip${lastResult.sips === 1 ? '' : 's'}`}
            </div>
            <div style={{ ...themeStyles?.textMuted, fontSize: 12, textAlign: 'center' }}>
              {lastResult.detail}
            </div>
            <button onClick={handleNext} style={{ ...styles.bigBtn, ...themeStyles?.buttonPrimary }}>
              {phaseIndex < RTB_PHASES.length - 1
                ? 'Next Call'
                : riderIndex < riders.length - 1
                  ? `Pass to ${riders[riderIndex + 1].name}`
                  : 'Finish'}
            </button>
          </div>
        ) : (
          <div style={{
            ...styles.optionsRow,
            ...(phase === 'suit' ? { maxWidth: 300 } : {}),
          }}>
            {options.map((opt) => (
              <button
                key={opt}
                onClick={() => handleGuess(opt)}
                style={{
                  ...styles.optionBtn,
                  ...themeStyles?.button,
                  ...(phase === 'suit' ? {
                    fontSize: 24,
                    color: opt === '♥' || opt === '♦' ? 'var(--card-red)' : 'var(--ink)',
                  } : {}),
                }}
              >
                {phase === 'suit' ? opt : opt.charAt(0).toUpperCase() + opt.slice(1)}
              </button>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}

const styles = {
  centerCol: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 20,
    flex: 1,
    padding: '20px 16px',
  },
  riderList: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 8,
  },
  riderBadge: {
    padding: '6px 16px',
    borderRadius: 20,
    fontSize: 14,
    fontWeight: 600,
  },
  bigBtn: {
    padding: '14px 32px',
    borderRadius: 12,
    border: 'none',
    fontSize: 15,
    fontWeight: 700,
    cursor: 'pointer',
    minWidth: 220,
  },
  optionsRow: {
    display: 'flex',
    gap: 10,
    flexWrap: 'wrap',
    justifyContent: 'center',
    width: '100%',
    maxWidth: 360,
  },
  optionBtn: {
    flex: '1 1 40%',
    minWidth: 120,
    padding: '16px 12px',
    borderRadius: 12,
    fontSize: 15,
    fontWeight: 700,
    cursor: 'pointer',
    transition: 'all 0.15s',
  },
  resultBlock: {
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
    alignItems: 'center',
    animation: 'slideUp 0.25s ease-out',
  },
  tile: {
    width: 44,
    height: 60,
    borderRadius: 7,
    background: 'linear-gradient(150deg, #fffdf6 0%, var(--card-stock) 70%)',
    border: '1px solid rgba(60,45,20,0.14)',
    boxShadow: '0 2px 8px rgba(0,0,0,0.25)',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  markDot: {
    position: 'absolute',
    top: -3,
    right: -3,
    width: 10,
    height: 10,
    borderRadius: '50%',
    border: '1.5px solid var(--felt)',
  },
  summaryList: {
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
    width: '100%',
    maxWidth: 420,
  },
  summaryRow: {
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
    padding: '10px 14px',
    borderRadius: 12,
  },
};

import React, { useState, useCallback } from 'react';
import { createShuffledDeck } from '../game/deck.js';
import {
  classifyHand, payoutFor, VP_PAYTABLE, VP_MIN_BET, VP_MAX_BET, VP_STARTING_CREDITS,
} from '../game/videoPoker.js';
import { useLocalStorage } from '../hooks/useLocalStorage.js';
import { STORAGE_KEYS, HAPTIC_PATTERNS } from '../constants.js';

function PokerCard({ card, held, faceDown, onToggle, canToggle }) {
  const isRed = card && (card.suit === '♥' || card.suit === '♦');
  return (
    <div style={styles.cardSlot}>
      <button
        onClick={onToggle}
        disabled={!canToggle}
        aria-label={card ? `${card.rank}${card.suit}${held ? ', held' : ''}` : 'Card'}
        aria-pressed={canToggle ? held : undefined}
        style={{
          ...styles.pokerCard,
          ...(faceDown ? styles.pokerCardBack : {}),
          ...(held ? styles.pokerCardHeld : {}),
          cursor: canToggle ? 'pointer' : 'default',
        }}
      >
        {!faceDown && card && (
          <>
            <span style={{
              color: isRed ? 'var(--card-red)' : 'var(--card-black)',
              fontSize: 24,
              fontWeight: 700,
              lineHeight: 1,
              fontFamily: ['A', 'J', 'Q', 'K'].includes(card.rank)
                ? 'var(--font-display)'
                : "Georgia, 'Times New Roman', serif",
            }}>
              {card.rank}
            </span>
            <span style={{ color: isRed ? 'var(--card-red)' : 'var(--card-black)', fontSize: 19, lineHeight: 1.2 }}>
              {card.suit}
            </span>
          </>
        )}
        {faceDown && <span style={{ fontSize: 18, color: 'rgba(228,203,146,0.4)' }}>♠</span>}
      </button>
      <span style={{
        ...styles.heldTag,
        opacity: held ? 1 : 0,
      }} aria-hidden>
        HELD
      </span>
    </div>
  );
}

export default function VideoPokerGame({ themeStyles, audio, haptics }) {
  const [credits, setCredits] = useLocalStorage(STORAGE_KEYS.VIDEO_POKER_CREDITS, VP_STARTING_CREDITS);
  const [stats, setStats] = useLocalStorage(STORAGE_KEYS.VIDEO_POKER_STATS, {
    hands: 0, totalBet: 0, totalWon: 0, bestKey: null,
  });
  const [bet, setBet] = useState(VP_MAX_BET);
  const [phase, setPhase] = useState('bet'); // 'bet' | 'draw' | 'result'
  const [deck, setDeck] = useState([]);
  const [hand, setHand] = useState([]);
  const [held, setHeld] = useState([false, false, false, false, false]);
  const [result, setResult] = useState(null); // { key, label, win } | { key: null, win: 0 }

  const canDeal = credits >= bet;

  const handleDeal = useCallback(() => {
    if (!canDeal) return;
    haptics?.vibrate?.(HAPTIC_PATTERNS.tap);
    audio?.playFlip?.();
    const newDeck = createShuffledDeck();
    const dealt = newDeck.splice(newDeck.length - 5, 5);
    setCredits((c) => c - bet);
    setDeck(newDeck);
    setHand(dealt);
    setHeld([false, false, false, false, false]);
    setResult(null);
    setPhase('draw');
  }, [bet, canDeal, audio, haptics, setCredits]);

  const handleToggleHold = useCallback((i) => {
    haptics?.vibrate?.(HAPTIC_PATTERNS.tap);
    setHeld((prev) => prev.map((h, j) => (j === i ? !h : h)));
  }, [haptics]);

  const handleDraw = useCallback(() => {
    haptics?.vibrate?.(HAPTIC_PATTERNS.tap);
    audio?.playFlip?.();
    const newDeck = [...deck];
    const finalHand = hand.map((card, i) => (held[i] ? card : newDeck.pop()));
    const win = (() => {
      const classified = classifyHand(finalHand);
      if (!classified) return { key: null, label: null, win: 0 };
      return { ...classified, win: payoutFor(classified.key, bet) };
    })();

    setDeck(newDeck);
    setHand(finalHand);
    setResult(win);
    setPhase('result');
    if (win.win > 0) {
      setCredits((c) => c + win.win);
      audio?.playSuccess?.();
      haptics?.vibrate?.(HAPTIC_PATTERNS.success);
    }
    setStats((prev) => {
      const bestRow = (key) => VP_PAYTABLE.findIndex((r) => r.key === key);
      const isBetter = win.key !== null &&
        (prev.bestKey === null || bestRow(win.key) < bestRow(prev.bestKey));
      return {
        hands: prev.hands + 1,
        totalBet: prev.totalBet + bet,
        totalWon: prev.totalWon + win.win,
        bestKey: isBetter ? win.key : prev.bestKey,
      };
    });
  }, [deck, hand, held, bet, audio, haptics, setCredits, setStats]);

  const adjustBet = useCallback((delta) => {
    haptics?.vibrate?.(HAPTIC_PATTERNS.tap);
    setBet((b) => Math.min(VP_MAX_BET, Math.max(VP_MIN_BET, b + delta)));
  }, [haptics]);

  const handleRecharge = useCallback(() => {
    haptics?.vibrate?.(HAPTIC_PATTERNS.success);
    audio?.playSuccess?.();
    setCredits((c) => c + VP_STARTING_CREDITS);
  }, [audio, haptics, setCredits]);

  const inHand = phase === 'draw';
  const showCards = hand.length === 5;

  return (
    <div className="bj-shell" style={styles.container}>
      {/* Paytable — pinned top */}
      <div className="bj-top" style={styles.topZone}>
        <div style={styles.paytable} role="table" aria-label="Paytable">
          {VP_PAYTABLE.map((row) => {
            const isWin = result?.key === row.key;
            return (
              <div key={row.key} style={{
                ...styles.payRow,
                ...(isWin ? styles.payRowWin : {}),
              }}>
                <span style={{
                  fontSize: 11,
                  color: isWin ? 'var(--gold)' : 'var(--ink-muted)',
                  fontWeight: isWin ? 700 : 500,
                }}>
                  {row.label}
                </span>
                <span style={styles.payCells}>
                  {row.pays.map((p, i) => (
                    <span key={i} className="display-num" style={{
                      ...styles.payCell,
                      color: i + 1 === bet
                        ? (isWin ? 'var(--gold)' : 'var(--brass-bright)')
                        : 'var(--ink-faint)',
                      background: i + 1 === bet ? 'var(--brass-faint)' : 'none',
                    }}>
                      {p}
                    </span>
                  ))}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Cards — middle */}
      <div className="bj-middle" style={styles.middleZone}>
        <div style={styles.cardsRow}>
          {[0, 1, 2, 3, 4].map((i) => (
            <PokerCard
              key={showCards ? (hand[i].id ?? i) : `empty-${i}`}
              card={showCards ? hand[i] : null}
              faceDown={!showCards}
              held={held[i]}
              canToggle={inHand}
              onToggle={() => handleToggleHold(i)}
            />
          ))}
        </div>

        <div style={styles.messageArea} aria-live="polite">
          {phase === 'result' && result && (
            result.win > 0 ? (
              <span style={{ fontSize: 17, fontWeight: 700, color: 'var(--gold)' }}>
                {result.label} — +{result.win}
              </span>
            ) : (
              <span style={{ ...themeStyles?.textMuted, fontSize: 14 }}>No win — deal again</span>
            )
          )}
          {phase === 'draw' && (
            <span style={{ ...themeStyles?.textMuted, fontSize: 13 }}>
              Tap cards to hold, then draw
            </span>
          )}
          {phase === 'bet' && !canDeal && (
            <span style={{ fontSize: 13, color: 'var(--loss)' }}>
              Out of credits — add more to keep playing
            </span>
          )}
        </div>
      </div>

      {/* Controls — pinned bottom */}
      <div className="bj-bottom" style={styles.bottomZone}>
        <div style={styles.controlsRow}>
          {inHand ? (
            <button onClick={handleDraw} style={{ ...styles.dealBtn, ...themeStyles?.buttonPrimary }}>
              Draw
            </button>
          ) : (
            <>
              <div style={styles.betGroup}>
                <button
                  onClick={() => adjustBet(-1)}
                  disabled={bet <= VP_MIN_BET}
                  style={{ ...styles.stepBtn, ...themeStyles?.button, opacity: bet <= VP_MIN_BET ? 0.4 : 1 }}
                  aria-label="Decrease bet"
                >
                  −
                </button>
                <div style={styles.betReadout}>
                  <span style={{ ...themeStyles?.textMuted, fontSize: 10, letterSpacing: '0.18em' }}>BET</span>
                  <span className="display-num" style={{ ...themeStyles?.textAccent, fontSize: 22 }}>{bet}</span>
                </div>
                <button
                  onClick={() => adjustBet(1)}
                  disabled={bet >= VP_MAX_BET}
                  style={{ ...styles.stepBtn, ...themeStyles?.button, opacity: bet >= VP_MAX_BET ? 0.4 : 1 }}
                  aria-label="Increase bet"
                >
                  +
                </button>
                <button
                  onClick={() => { haptics?.vibrate?.(HAPTIC_PATTERNS.tap); setBet(VP_MAX_BET); }}
                  style={{ ...styles.maxBtn, ...themeStyles?.button, ...(bet === VP_MAX_BET ? styles.maxActive : {}) }}
                >
                  Max
                </button>
              </div>
              {canDeal ? (
                <button onClick={handleDeal} style={{ ...styles.dealBtn, ...themeStyles?.buttonPrimary }}>
                  Deal
                </button>
              ) : (
                <button onClick={handleRecharge} style={{ ...styles.dealBtn, ...themeStyles?.buttonPrimary }}>
                  ＋ Add {VP_STARTING_CREDITS}
                </button>
              )}
            </>
          )}
        </div>

        <div style={styles.statsBar}>
          <span style={{ ...themeStyles?.textMuted, fontSize: 11 }}>
            Credits: <span className="display-num" style={{ ...themeStyles?.textAccent, fontSize: 13 }}>{credits}</span>
          </span>
          <span style={{ ...themeStyles?.textMuted, fontSize: 11 }}>Hands: {stats.hands}</span>
          <span style={{ ...themeStyles?.textMuted, fontSize: 11 }}>
            Best: {stats.bestKey ? VP_PAYTABLE.find((r) => r.key === stats.bestKey)?.label : '—'}
          </span>
          <span style={{
            fontSize: 11,
            color: stats.totalWon - stats.totalBet > 0 ? 'var(--win)'
              : stats.totalWon - stats.totalBet < 0 ? 'var(--loss)' : 'var(--neutral)',
          }}>
            Net: {stats.totalWon - stats.totalBet > 0 ? '+' : ''}{stats.totalWon - stats.totalBet}
          </span>
        </div>
      </div>
    </div>
  );
}

const styles = {
  container: {
    display: 'flex',
    flexDirection: 'column',
    flex: 1,
    height: 0,
    width: '100%',
    overflow: 'hidden',
  },
  topZone: { flexShrink: 0, padding: '8px 12px 0' },
  middleZone: {
    flex: 1,
    overflowY: 'auto',
    minHeight: 0,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    padding: '10px 8px',
  },
  bottomZone: { flexShrink: 0 },
  paytable: {
    display: 'flex',
    flexDirection: 'column',
    gap: 1,
    padding: '8px 12px',
    borderRadius: 12,
    background: 'var(--surface)',
    border: '1px solid var(--line)',
    maxWidth: 460,
    margin: '0 auto',
    width: '100%',
  },
  payRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    padding: '1px 2px',
    borderRadius: 6,
  },
  payRowWin: {
    background: 'var(--brass-faint)',
  },
  payCells: {
    display: 'flex',
    gap: 2,
  },
  payCell: {
    fontSize: 11,
    minWidth: 34,
    textAlign: 'right',
    padding: '1px 4px',
    borderRadius: 4,
  },
  cardsRow: {
    display: 'flex',
    gap: 7,
    justifyContent: 'center',
    flexWrap: 'nowrap',
  },
  cardSlot: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 5,
  },
  pokerCard: {
    width: 62,
    height: 88,
    borderRadius: 9,
    background: 'linear-gradient(150deg, #fffdf6 0%, var(--card-stock) 70%)',
    border: '1px solid rgba(60,45,20,0.14)',
    boxShadow: '0 3px 10px rgba(0,0,0,0.25)',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    padding: 0,
    transition: 'transform 0.15s, box-shadow 0.15s',
  },
  pokerCardBack: {
    background: 'linear-gradient(135deg, #1a472a, #0d2818)',
    border: '1px solid rgba(228,203,146,0.3)',
  },
  pokerCardHeld: {
    transform: 'translateY(-6px)',
    boxShadow: '0 6px 16px rgba(0,0,0,0.35), 0 0 0 2px var(--brass-soft)',
  },
  heldTag: {
    fontSize: 9,
    fontWeight: 700,
    letterSpacing: '0.14em',
    color: 'var(--brass-bright)',
    background: 'var(--brass-faint)',
    border: '1px solid var(--brass-soft)',
    borderRadius: 5,
    padding: '1px 6px',
    transition: 'opacity 0.15s',
  },
  messageArea: {
    minHeight: 26,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    textAlign: 'center',
  },
  controlsRow: {
    display: 'flex',
    gap: 10,
    alignItems: 'center',
    justifyContent: 'center',
    padding: '8px 16px',
    flexWrap: 'wrap',
  },
  betGroup: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
  },
  stepBtn: {
    width: 42,
    height: 42,
    borderRadius: 10,
    fontSize: 20,
    fontWeight: 700,
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  betReadout: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    minWidth: 44,
  },
  maxBtn: {
    padding: '10px 14px',
    borderRadius: 10,
    fontSize: 13,
    fontWeight: 700,
    cursor: 'pointer',
  },
  maxActive: {
    boxShadow: '0 0 0 1px var(--brass-soft)',
    background: 'var(--brass-faint)',
    color: 'var(--brass-bright)',
  },
  dealBtn: {
    padding: '13px 36px',
    borderRadius: 12,
    border: 'none',
    fontSize: 16,
    fontWeight: 700,
    cursor: 'pointer',
    minWidth: 140,
  },
  statsBar: {
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 16,
    padding: '8px 12px',
    borderTop: '1px solid var(--line)',
    flexWrap: 'wrap',
  },
};

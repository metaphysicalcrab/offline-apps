import React, { useRef, useEffect, useState } from 'react';
import { calculateHand, getHandDisplayTotal } from '../game/blackjack.js';
import { HAND_STATUS } from '../constants.js';

// Inject keyframes once
let stylesInjected = false;
function injectAnimationStyles() {
  if (stylesInjected || typeof document === 'undefined') return;
  stylesInjected = true;
  const style = document.createElement('style');
  style.textContent = `
    @keyframes bjCardDeal {
      from { opacity: 0; transform: translateY(-20px) scale(0.9); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }
    @keyframes bjCardFlip {
      0% { transform: rotateY(0deg); }
      50% { transform: rotateY(90deg); }
      100% { transform: rotateY(0deg); }
    }
    @media (prefers-reduced-motion: reduce) {
      .bj-card-animate { animation: none !important; }
    }
  `;
  document.head.appendChild(style);
}

function MiniCard({ card, faceDown, index, isFlipping, totalCards }) {
  useEffect(injectAnimationStyles, []);

  // Less overlap for 2-3 cards, more overlap for 4+ to keep hand compact
  const overlap = totalCards <= 3 ? -14 : -22;

  if (faceDown) {
    return (
      <div
        className="bj-card-animate"
        style={{
          ...cardStyles.card,
          ...cardStyles.cardBack,
          marginLeft: index > 0 ? overlap : 0,
          animation: `bjCardDeal 0.3s ease-out ${index * 0.1}s both`,
        }}
      >
        <span style={{ fontSize: 16, color: 'rgba(255,255,255,0.3)' }}>?</span>
      </div>
    );
  }

  const isRed = card.suit === '♥' || card.suit === '♦';
  return (
    <div
      className="bj-card-animate"
      style={{
        ...cardStyles.card,
        ...cardStyles.cardFace,
        marginLeft: index > 0 ? overlap : 0,
        color: isRed ? 'var(--card-red)' : 'var(--card-black)',
        animation: isFlipping
          ? 'bjCardFlip 0.4s ease-in-out'
          : `bjCardDeal 0.3s ease-out ${index * 0.1}s both`,
      }}
    >
      <span style={{
        ...cardStyles.cardRank,
        // Georgia numerals for digit ranks — Marcellus's "10" reads as "IO".
        fontFamily: ['A', 'J', 'Q', 'K'].includes(card.rank)
          ? 'var(--font-display)'
          : "Georgia, 'Times New Roman', serif",
      }}>{card.rank}</span>
      <span style={cardStyles.cardSuit}>{card.suit}</span>
    </div>
  );
}

export default function BlackjackHand({ hand, isActive, isDealer, hidden, themeStyles, label, handIndex }) {
  const cards = hand.cards || [];
  const showTotal = cards.length > 0 && (!isDealer || !hidden);
  const totalDisplay = showTotal ? getHandDisplayTotal(isDealer && hidden ? [cards[0]] : cards) : '';

  // Track hidden -> revealed transition for flip animation
  const prevHiddenRef = useRef(hidden);
  const [flippingIndex, setFlippingIndex] = useState(null);

  useEffect(() => {
    if (prevHiddenRef.current === true && hidden === false && isDealer) {
      // Dealer hole card just revealed — animate flip on card index 1
      setFlippingIndex(1);
      const timer = setTimeout(() => setFlippingIndex(null), 400);
      return () => clearTimeout(timer);
    }
    prevHiddenRef.current = hidden;
  }, [hidden, isDealer]);

  const statusLabel = {
    [HAND_STATUS.BUST]: 'BUST',
    [HAND_STATUS.BLACKJACK]: 'BJ!',
    [HAND_STATUS.SURRENDER]: 'FOLD',
  }[hand.status];

  const resultLabel = hand.result ? {
    win: 'WIN',
    loss: 'LOSS',
    push: 'PUSH',
    blackjack: 'BLACKJACK!',
    bust: 'BUST',
    surrender: 'SURRENDER',
  }[hand.result] : null;

  const resultColor = hand.result ? {
    win: 'var(--win)',
    blackjack: 'var(--gold)',
    push: 'var(--neutral)',
    loss: 'var(--loss)',
    bust: 'var(--loss)',
    surrender: 'var(--warn)',
  }[hand.result] : null;

  return (
    <div style={{
      ...styles.container,
      ...(isActive ? styles.active : {}),
    }}>
      <div style={styles.labelRow}>
        {label && <span style={{ ...themeStyles?.textMuted, fontSize: 11 }}>{label}</span>}
        {hand.bet > 0 && !isDealer && (
          <span style={{ ...themeStyles?.textAccent, fontSize: 11 }}>
            ${hand.bet}
          </span>
        )}
      </div>

      <div style={styles.cardsRow}>
        {cards.map((card, i) => (
          <MiniCard
            key={card.id ?? i}
            card={card}
            faceDown={isDealer && hidden && i === 1}
            index={i}
            totalCards={cards.length}
            isFlipping={i === flippingIndex}
          />
        ))}
        {cards.length === 0 && (
          <div style={{ ...cardStyles.card, ...cardStyles.cardEmpty }}>
            <span style={{ fontSize: 18, opacity: 0.2 }}>?</span>
          </div>
        )}
      </div>

      <div style={styles.infoRow}>
        {showTotal && (
          <span style={{
            ...themeStyles?.text,
            fontSize: 14,
            fontWeight: 700,
          }}>
            {totalDisplay}
          </span>
        )}
        {statusLabel && !resultLabel && (
          <span style={{
            ...styles.badge,
            background: hand.status === HAND_STATUS.BLACKJACK
              ? 'color-mix(in srgb, var(--gold) 18%, transparent)'
              : 'color-mix(in srgb, var(--loss) 18%, transparent)',
            color: hand.status === HAND_STATUS.BLACKJACK ? 'var(--gold)' : 'var(--loss)',
          }}>
            {statusLabel}
          </span>
        )}
        {resultLabel && (
          <span style={{
            ...styles.badge,
            background: `color-mix(in srgb, ${resultColor} 15%, transparent)`,
            color: resultColor,
          }}>
            {resultLabel}
            {hand.payout > 0 && ` +$${hand.payout}`}
          </span>
        )}
      </div>
    </div>
  );
}

const cardStyles = {
  card: {
    width: 'var(--bj-card-w)',
    height: 'var(--bj-card-h)',
    borderRadius: 8,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 3px 10px rgba(0,0,0,0.25)',
    position: 'relative',
    zIndex: 1,
  },
  cardFace: {
    background: 'linear-gradient(150deg, #fffdf6 0%, var(--card-stock) 70%)',
    border: '1px solid rgba(60,45,20,0.14)',
  },
  cardBack: {
    background: 'linear-gradient(135deg, #1a472a, #0d2818)',
    border: '1px solid rgba(228,203,146,0.3)',
  },
  cardEmpty: {
    background: 'var(--surface)',
    border: '2px dashed var(--line-strong)',
  },
  cardRank: {
    fontFamily: 'var(--font-display)',
    fontSize: 21,
    fontWeight: 700,
    lineHeight: 1,
  },
  cardSuit: {
    fontSize: 16,
    lineHeight: 1,
    marginTop: 2,
  },
};

const styles = {
  container: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 4,
    padding: '8px 4px',
    borderRadius: 12,
    transition: 'all 0.2s',
    minWidth: 80,
  },
  active: {
    background: 'var(--brass-faint)',
    boxShadow: '0 0 0 2px var(--brass-soft)',
  },
  labelRow: {
    display: 'flex',
    gap: 8,
    alignItems: 'center',
    fontSize: 11,
  },
  cardsRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 78,
  },
  infoRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    minHeight: 22,
  },
  badge: {
    fontSize: 10,
    fontWeight: 700,
    padding: '2px 8px',
    borderRadius: 6,
    letterSpacing: 0.5,
  },
};

import React, { useState, useEffect } from 'react';

const CARD_WIDTH = 200;
const CARD_HEIGHT = 300;
const BORDER_RADIUS = 16;

function darken(hex, amt = 40) {
  const n = parseInt(hex.replace('#', ''), 16);
  const r = Math.max(0, (n >> 16) - amt);
  const g = Math.max(0, ((n >> 8) & 0xff) - amt);
  const b = Math.max(0, (n & 0xff) - amt);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

function lighten(hex, amt = 30) {
  const n = parseInt(hex.replace('#', ''), 16);
  const r = Math.min(255, (n >> 16) + amt);
  const g = Math.min(255, ((n >> 8) & 0xff) + amt);
  const b = Math.min(255, (n & 0xff) + amt);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

function CardBackClassic({ color }) {
  return (
    <div style={{ ...styles.back, background: `linear-gradient(135deg, ${color}, ${darken(color)})`, border: `3px solid ${lighten(color)}` }}>
      <div style={styles.backPattern}>
        <div style={styles.backInner}>
          <span style={styles.backSymbol}>&#9824;&#9829;</span>
          <span style={styles.backSymbol}>&#9830;&#9827;</span>
        </div>
      </div>
    </div>
  );
}

function CardBackMinimal({ color }) {
  return (
    <div style={{ ...styles.back, background: color, border: `3px solid ${lighten(color, 20)}` }}>
      <div style={{ fontSize: 40, color: 'rgba(255,255,255,0.15)' }}>&#9824;</div>
    </div>
  );
}

function CardBackOrnate({ color }) {
  return (
    <div style={{ ...styles.back, background: `linear-gradient(135deg, ${color}, ${darken(color)})`, border: `3px solid ${lighten(color)}` }}>
      <div style={{ ...styles.backPattern, borderWidth: 3 }}>
        <div style={{
          width: '80%', height: '80%',
          border: `1px solid rgba(255,255,255,0.15)`,
          borderRadius: 6,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          flexDirection: 'column', gap: 2,
        }}>
          <span style={{ fontSize: 20, color: 'rgba(255,255,255,0.25)', letterSpacing: 4 }}>&#9824;&#9829;&#9830;&#9827;</span>
          <span style={{ fontSize: 14, color: 'rgba(255,255,255,0.2)', fontWeight: 'bold' }}>DRAW</span>
          <span style={{ fontSize: 20, color: 'rgba(255,255,255,0.25)', letterSpacing: 4 }}>&#9827;&#9830;&#9829;&#9824;</span>
        </div>
      </div>
    </div>
  );
}

const BACK_COMPONENTS = {
  classic: CardBackClassic,
  minimal: CardBackMinimal,
  ornate: CardBackOrnate,
};

function CardFace({ card }) {
  const isRed = card.suit === '♥' || card.suit === '♦';
  const color = isRed ? 'var(--card-red)' : 'var(--card-black)';
  const isFaceCard = ['J', 'Q', 'K'].includes(card.rank);
  // Marcellus digits read ambiguously ("10" ≈ "IO"), so numeric ranks use
  // Georgia's numerals; letter ranks keep the display face.
  const indexFont = ['A', 'J', 'Q', 'K'].includes(card.rank)
    ? 'var(--font-display)'
    : "Georgia, 'Times New Roman', serif";

  return (
    <div style={styles.front}>
      <div style={{ ...styles.cornerTop, color, fontFamily: indexFont }}>{card.rank}<br />{card.suit}</div>
      <div style={{ ...styles.center, color }}>
        {isFaceCard ? (
          <>
            <span style={styles.faceRank}>{card.rank}</span>
            <span style={styles.faceSuit}>{card.suit}</span>
          </>
        ) : (
          <span style={styles.pip}>{card.suit}</span>
        )}
      </div>
      <div style={{ ...styles.cornerBottom, color, fontFamily: indexFont }}>{card.rank}<br />{card.suit}</div>
    </div>
  );
}

export default function Card({ card, drawKey, themeStyles, cardBackColor, cardBackStyle }) {
  const [animating, setAnimating] = useState(false);

  useEffect(() => {
    if (!card) return;
    setAnimating(true);
    const timer = setTimeout(() => setAnimating(false), 600);
    return () => clearTimeout(timer);
  }, [drawKey]);

  if (!card) {
    const BackComp = BACK_COMPONENTS[cardBackStyle] || CardBackClassic;
    return (
      <div style={{ ...styles.container, ...themeStyles?.cardArea }}>
        <div style={{ opacity: 0.5, cursor: 'default' }}>
          <BackComp color={cardBackColor || '#1a472a'} />
        </div>
      </div>
    );
  }

  return (
    <div style={{ ...styles.container, ...themeStyles?.cardArea }}>
      <div style={{
        ...styles.cardWrapper,
        animation: animating ? 'flipIn 0.6s ease-out forwards' : 'none',
      }}>
        <CardFace card={card} />
      </div>
    </div>
  );
}

// Export for preview in settings
export function CardBackPreview({ color, style }) {
  const BackComp = BACK_COMPONENTS[style] || CardBackClassic;
  return (
    <div style={{
      transform: 'scale(0.35)',
      transformOrigin: 'top left',
      width: CARD_WIDTH,
      height: CARD_HEIGHT,
      // Pin the preview to phone-size card dimensions regardless of viewport
      '--card-w': `${CARD_WIDTH}px`,
      '--card-h': `${CARD_HEIGHT}px`,
    }}>
      <BackComp color={color || '#1a472a'} />
    </div>
  );
}

const styles = {
  container: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
    minHeight: 'calc(var(--card-h) + 40px)',
  },
  cardWrapper: {
    width: 'var(--card-w)',
    height: 'var(--card-h)',
    position: 'relative',
  },
  front: {
    width: 'var(--card-w)',
    height: 'var(--card-h)',
    borderRadius: BORDER_RADIUS,
    boxShadow: 'var(--card-shadow)',
    background: 'linear-gradient(150deg, #fffdf6 0%, var(--card-stock) 60%, #f1ecdc 100%)',
    border: '1px solid rgba(60,45,20,0.12)',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between',
    padding: '12px 14px',
  },
  back: {
    width: 'var(--card-w)',
    height: 'var(--card-h)',
    borderRadius: BORDER_RADIUS,
    boxShadow: 'var(--card-shadow)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backPattern: {
    width: '85%',
    height: '85%',
    border: '2px solid rgba(255,255,255,0.2)',
    borderRadius: 10,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backInner: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 4,
  },
  backSymbol: {
    fontSize: 28,
    color: 'rgba(255,255,255,0.3)',
    letterSpacing: 8,
  },
  cornerTop: {
    fontSize: 19,
    fontWeight: 700,
    lineHeight: 1.05,
    textAlign: 'center',
    alignSelf: 'flex-start',
    fontFamily: 'var(--font-display)',
  },
  cornerBottom: {
    fontSize: 19,
    fontWeight: 700,
    lineHeight: 1.05,
    textAlign: 'center',
    alignSelf: 'flex-end',
    transform: 'rotate(180deg)',
    fontFamily: 'var(--font-display)',
  },
  center: {
    alignSelf: 'center',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    fontWeight: 'bold',
  },
  pip: {
    fontSize: 76,
    lineHeight: 1,
    textShadow: '0 2px 3px rgba(0,0,0,0.08)',
  },
  faceRank: {
    fontFamily: 'var(--font-display)',
    fontSize: 58,
    lineHeight: 1,
  },
  faceSuit: {
    fontSize: 26,
    lineHeight: 1.2,
  },
};

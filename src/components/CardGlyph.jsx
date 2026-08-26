import React from 'react';

// Small face-up playing card used by the table games (baccarat, hold'em,
// summaries). Width scales the whole card; pass faceDown for the felt back.
export default function CardGlyph({ card, width = 50, faceDown = false, dim = false }) {
  const height = Math.round(width * 1.4);
  if (faceDown || !card) {
    return (
      <div style={{
        ...base(width, height),
        background: 'linear-gradient(135deg, #1a472a, #0d2818)',
        border: '1px solid rgba(228,203,146,0.3)',
        opacity: dim ? 0.55 : 1,
      }}>
        <span style={{ fontSize: width * 0.32, color: 'rgba(228,203,146,0.4)' }}>♠</span>
      </div>
    );
  }

  const isRed = card.suit === '♥' || card.suit === '♦';
  const color = isRed ? 'var(--card-red)' : 'var(--card-black)';
  return (
    <div style={{ ...base(width, height), opacity: dim ? 0.55 : 1 }}>
      <span style={{
        color,
        fontSize: width * 0.38,
        fontWeight: 700,
        lineHeight: 1,
        fontFamily: ['A', 'J', 'Q', 'K'].includes(card.rank)
          ? 'var(--font-display)'
          : "Georgia, 'Times New Roman', serif",
      }}>
        {card.rank}
      </span>
      <span style={{ color, fontSize: width * 0.3, lineHeight: 1.15 }}>{card.suit}</span>
    </div>
  );
}

function base(width, height) {
  return {
    width,
    height,
    borderRadius: Math.max(6, width * 0.14),
    background: 'linear-gradient(150deg, #fffdf6 0%, var(--card-stock) 70%)',
    border: '1px solid rgba(60,45,20,0.14)',
    boxShadow: '0 2px 8px rgba(0,0,0,0.25)',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    flexShrink: 0,
  };
}

import React, { useMemo } from 'react';
import MahjongTile from './MahjongTile.jsx';
import { Sheet } from './MahjongResult.jsx';
import { CARD_HANDS, CARD_SECTIONS, parsePattern, cardSection } from '../game/americanMahjongCard.js';
import { variantLayout } from '../game/americanMahjongHand.js';
import { JOKER } from '../game/americanMahjongTiles.js';
import { awayLabel, handInWords } from '../game/americanMahjongView.js';

// How many of the nearest hands the card sheet spells out in tiles.
const NEAREST_SHOWN = 4;

// A hand as the card prints it. The colour (and underline) of a group is its
// suit: groups that look alike share a suit, groups that differ may not.
export function CardPattern({ hand }) {
  const tokens = useMemo(() => parsePattern(hand.pattern), [hand.pattern]);
  return (
    <span className="am-pattern" aria-hidden>
      {tokens.map((token, i) => (
        <span key={i} className={token.suit ? `am-token am-token--${token.suit}` : 'am-token'}>{token.text}</span>
      ))}
    </span>
  );
}

function CardRow({ hand }) {
  return (
    <li className="am-card-row" aria-label={handInWords(hand)}>
      <CardPattern hand={hand} />
      <span className="am-card-mark" aria-hidden>{hand.concealed ? 'C' : 'X'}</span>
      <span className="am-card-value mj-num" aria-hidden>{hand.value}</span>
      {hand.note && <span className="am-card-note" aria-hidden>{hand.note}</span>}
    </li>
  );
}

// One way of making a hand, in tiles: what the rack holds, where its jokers
// would go, and — faded — what is still missing.
export function VariantTiles({ variant, tiles, exposures }) {
  const layout = variantLayout(variant, tiles, exposures);
  return (
    <span className="am-variant" aria-hidden>
      {layout.map((group) => (
        <span key={group.kind} className={`am-variant-group${group.exposed ? ' is-down' : ''}`}>
          {Array.from({ length: group.count }, (_, i) => {
            const real = group.exposed || i < group.held;
            const joker = !real && i < group.held + group.jokers;
            return (
              <MahjongTile
                key={i}
                american
                tile={{ kind: joker ? JOKER : group.kind }}
                className={real || joker ? '' : 'is-missing'}
              />
            );
          })}
        </span>
      ))}
    </span>
  );
}

function Nearest({ entries, tiles, exposures }) {
  return (
    <section className="am-nearest" aria-label="The hands nearest your tiles">
      <h3 className="am-card-heading">Nearest to your tiles</h3>
      <ul className="am-nearest-list">
        {entries.slice(0, NEAREST_SHOWN).map(({ hand, variant, away, live }) => (
          <li key={hand.id} className="am-nearest-item">
            <div className="am-nearest-line">
              <span>
                <span className="sr-only">{handInWords(hand)}</span>
                <span aria-hidden>{cardSection(hand.section).title}</span>
              </span>
              <span className="am-nearest-away">{live ? awayLabel(away) : 'Tiles gone'}</span>
            </div>
            <VariantTiles variant={variant} tiles={tiles} exposures={exposures} />
          </li>
        ))}
      </ul>
      <p className="am-card-legend">Faded tiles are the ones still to find. A star is one of your jokers.</p>
    </section>
  );
}

// The whole card. With `nearest`, the hands closest to the player's tiles
// come first, laid out in tiles.
export default function CardSheet({ nearest = null, tiles = [], exposures = [], onClose, themeStyles }) {
  return (
    <Sheet
      label="The card"
      onEscape={onClose}
      themeStyles={themeStyles}
      footer={<button className="mj-btn mj-btn--win" onClick={onClose} autoFocus>Close the card</button>}
    >
      <div className="mj-sheet-title">The card</div>
      {nearest && nearest.length > 0 && <Nearest entries={nearest} tiles={tiles} exposures={exposures} />}
      <p className="am-card-legend">
        Fourteen tiles that match one line win. <b>F</b> flower, <b>D</b> dragon, <b>N E W S</b> winds.
        {' '}Groups in one style share a suit; a different style
        {' '}(<span className="am-token am-token--a">plain</span>,
        {' '}<span className="am-token am-token--b">underlined</span>,
        {' '}<span className="am-token am-token--c">double</span>) is a different suit — which suit is up to you.
        {' '}A dragon goes with its suit: Red with Craks, Green with Bams, White with Dots.
        {' '}Jokers fill groups of three or more, never a pair or a single.
        {' '}<b>X</b> may call discards for its groups; <b>C</b> must stay concealed until the last tile.
      </p>
      {CARD_SECTIONS.map((section) => (
        <section key={section.id} className="am-card-section">
          <h3 className="am-card-heading">
            {section.title}
            {section.sub && <span className="am-card-sub">{section.sub}</span>}
          </h3>
          <ul className="am-card-list">
            {CARD_HANDS.filter((hand) => hand.section === section.id).map((hand) => (
              <CardRow key={hand.id} hand={hand} />
            ))}
          </ul>
        </section>
      ))}
    </Sheet>
  );
}

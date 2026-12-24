import React from 'react';
import { GLYPH_PATHS, GLYPH_BOX } from './mahjongGlyphs.js';
import {
  SUITS, RED_FIVE_KINDS, GREEN, RED, EAST,
  suitOf, numberOf, isHonor, isWind, tileName,
} from '../game/mahjongTiles.js';
import {
  AMERICAN_KIND_COUNT, FLOWER, JOKER, americanKindName,
} from '../game/americanMahjongTiles.js';

// Tile faces are drawn once as SVG symbols (MahjongTileDefs) and stamped with
// <use>, so a table of a hundred tiles stays a hundred small nodes. Faces are
// designed on a 60 × 80 grid.
const FACE_W = 60;
const FACE_H = 80;
const VIEW_BOX = `0 0 ${FACE_W} ${FACE_H}`;

const INK = 'var(--tile-ink)';
const RED_INK = 'var(--tile-red)';
const GREEN_INK = 'var(--tile-green)';
const BLUE_INK = 'var(--tile-blue)';
const FACE = 'var(--tile-face)';

const WIND_GLYPHS = ['east', 'south', 'west', 'north'];
const WIND_LETTERS = ['E', 'S', 'W', 'N'];

// With a corner index showing, the art shrinks into the space beside it.
const INDEXED_ART = { x: 9, y: 13, scale: 0.82 };
const INDEX_FONT_SIZE = 19;
// A red five is also marked with a dot, so it does not rest on colour alone:
// in the corner of a plain face, under the digit of an indexed one.
const RED_MARK = { r: 2.6, plain: { cx: 5.5, cy: 6 }, indexed: { cx: 8.2, cy: 23.5 } };

function Glyph({ name, x, y, size, fill }) {
  return <path d={GLYPH_PATHS[name]} fill={fill} transform={`translate(${x} ${y}) scale(${size / GLYPH_BOX})`} />;
}

// --- Characters --------------------------------------------------------------

function ManFace({ number, red }) {
  return (
    <>
      <Glyph name={String(number)} x={14} y={3} size={32} fill={red ? RED_INK : INK} />
      <Glyph name="man" x={10} y={37} size={40} fill={RED_INK} />
    </>
  );
}

// --- Circles -----------------------------------------------------------------

function Dot({ cx, cy, r, color }) {
  return (
    <g>
      <circle cx={cx} cy={cy} r={r} fill={color} />
      <circle cx={cx} cy={cy} r={r * 0.6} fill="none" stroke={FACE} strokeWidth={r * 0.17} />
      <circle cx={cx} cy={cy} r={r * 0.2} fill={FACE} />
    </g>
  );
}

const G = GREEN_INK;
const B = BLUE_INK;
const R = RED_INK;

// [cx, cy, colour] per circle, with the radius they share.
const PIN_LAYOUTS = {
  2: { r: 12, dots: [[30, 23, G], [30, 57, B]] },
  3: { r: 9.5, dots: [[15, 17, B], [30, 40, R], [45, 63, G]] },
  4: { r: 10.5, dots: [[17, 24, B], [43, 24, G], [17, 56, G], [43, 56, B]] },
  5: { r: 9, dots: [[15, 19, B], [45, 19, G], [30, 40, R], [15, 61, G], [45, 61, B]] },
  6: { r: 8.5, dots: [[18, 15, G], [42, 15, G], [18, 44, R], [42, 44, R], [18, 65, R], [42, 65, R]] },
  7: { r: 7, dots: [[13, 11, G], [30, 19, G], [47, 27, G], [19, 47, R], [41, 47, R], [19, 66, R], [41, 66, R]] },
  8: { r: 7.6, dots: [[18, 12, B], [42, 12, B], [18, 31, B], [42, 31, B], [18, 50, B], [42, 50, B], [18, 69, B], [42, 69, B]] },
  9: { r: 7.4, dots: [[12, 17, B], [30, 17, B], [48, 17, B], [12, 40, R], [30, 40, R], [48, 40, R], [12, 63, G], [30, 63, G], [48, 63, G]] },
};

function PinFace({ number, red }) {
  if (number === 1) {
    return (
      <g>
        <circle cx={30} cy={40} r={23} fill={GREEN_INK} />
        <circle cx={30} cy={40} r={17.5} fill="none" stroke={FACE} strokeWidth={2.2} />
        <circle cx={30} cy={40} r={12} fill={FACE} />
        <circle cx={30} cy={40} r={9.5} fill={RED_INK} />
        <circle cx={30} cy={40} r={5.4} fill="none" stroke={FACE} strokeWidth={1.6} />
        <circle cx={30} cy={40} r={1.8} fill={FACE} />
      </g>
    );
  }
  const { r, dots } = PIN_LAYOUTS[number];
  return dots.map(([cx, cy, color]) => (
    <Dot key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} color={red ? RED_INK : color} />
  ));
}

// --- Bamboo ------------------------------------------------------------------

const STICK_W = 6.4;

function Stick({ cx, cy, h, color, rotate = 0 }) {
  const half = STICK_W / 2;
  const slit = h / 2 - 5.6;
  return (
    <g transform={`translate(${cx} ${cy}) rotate(${rotate})`} fill={color}>
      <rect x={-half} y={-h / 2} width={STICK_W} height={h} rx={2} />
      <rect x={-half - 1.1} y={-h / 2} width={STICK_W + 2.2} height={2.4} rx={1.2} />
      <rect x={-half - 1.1} y={-1.3} width={STICK_W + 2.2} height={2.6} rx={1.3} />
      <rect x={-half - 1.1} y={h / 2 - 2.4} width={STICK_W + 2.2} height={2.4} rx={1.2} />
      <rect x={-0.55} y={-h / 2 + 3.4} width={1.1} height={slit} fill={FACE} />
      <rect x={-0.55} y={2.2} width={1.1} height={slit} fill={FACE} />
    </g>
  );
}

// [cx, cy, colour, rotation] per stick, with the height they share.
const SOU_LAYOUTS = {
  2: { h: 26, sticks: [[30, 23, G], [30, 57, G]] },
  3: { h: 26, sticks: [[30, 23, G], [17, 57, G], [43, 57, G]] },
  4: { h: 26, sticks: [[17, 23, G], [43, 23, G], [17, 57, G], [43, 57, G]] },
  5: { h: 24, sticks: [[14, 22, G], [46, 22, G], [30, 40, R], [14, 58, G], [46, 58, G]] },
  6: { h: 26, sticks: [[13, 23, G], [30, 23, G], [47, 23, G], [13, 57, G], [30, 57, G], [47, 57, G]] },
  7: { h: 19, sticks: [[30, 15, R], [13, 40, G], [30, 40, G], [47, 40, G], [13, 65, G], [30, 65, G], [47, 65, G]] },
  8: {
    h: 24,
    sticks: [
      [10, 23, G], [23, 23, G, -24], [37, 23, G, 24], [50, 23, G],
      [10, 57, G], [23, 57, G, 24], [37, 57, G, -24], [50, 57, G],
    ],
  },
  9: {
    h: 19,
    sticks: [
      [13, 15, G], [30, 15, R], [47, 15, G],
      [13, 40, G], [30, 40, R], [47, 40, G],
      [13, 65, G], [30, 65, R], [47, 65, G],
    ],
  },
};

// The one of bamboo is traditionally a bird.
function BirdFace() {
  return (
    <g>
      <path d="M30 50 L15 75 L22 73 L27 62 Z" fill={GREEN_INK} />
      <path d="M30 50 L45 75 L38 73 L33 62 Z" fill={GREEN_INK} />
      <path d="M30 52 L26.5 77 L30 74 L33.5 77 Z" fill={RED_INK} />
      <ellipse cx={30} cy={42} rx={12.5} ry={15.5} fill={GREEN_INK} />
      <path d="M21.5 38 Q30 47 38.5 38" fill="none" stroke={FACE} strokeWidth={1.8} strokeLinecap="round" />
      <path d="M23 45 Q30 53 37 45" fill="none" stroke={FACE} strokeWidth={1.8} strokeLinecap="round" />
      <circle cx={30} cy={20} r={8.5} fill={GREEN_INK} />
      <path d="M37 17.5 L47 20.5 L37 23.5 Z" fill={RED_INK} />
      <circle cx={32.5} cy={18.5} r={2.3} fill={FACE} />
      <circle cx={33} cy={18.5} r={1} fill={INK} />
      <path d="M24 12 L21 4 M29 11 L29 2.5 M34 12 L37 4" stroke={RED_INK} strokeWidth={2.2} strokeLinecap="round" />
    </g>
  );
}

function SouFace({ number, red }) {
  if (number === 1) return <BirdFace />;
  const { h, sticks } = SOU_LAYOUTS[number];
  return sticks.map(([cx, cy, color, rotate]) => (
    <Stick key={`${cx}-${cy}`} cx={cx} cy={cy} h={h} color={red ? RED_INK : color} rotate={rotate} />
  ));
}

// --- Honors ------------------------------------------------------------------

function HonorFace({ kind }) {
  if (isWind(kind)) return <Glyph name={WIND_GLYPHS[kind - EAST]} x={3} y={13} size={54} fill={INK} />;
  if (kind === GREEN) return <Glyph name="green" x={3} y={13} size={54} fill={GREEN_INK} />;
  if (kind === RED) return <Glyph name="red" x={3} y={13} size={54} fill={RED_INK} />;
  // The white dragon is a blank tile; a frame makes it readable on a screen.
  return (
    <g fill="none" stroke={BLUE_INK}>
      <rect x={10} y={13} width={40} height={54} rx={4} strokeWidth={3.4} />
      <rect x={15.5} y={18.5} width={29} height={43} rx={2} strokeWidth={1.2} />
    </g>
  );
}

// --- Flowers and jokers (the American set) -----------------------------------

const PETALS = [0, 72, 144, 216, 288];

function FlowerFace() {
  return (
    <g>
      <path d="M30 46 C29 56 31 64 36 73" fill="none" stroke={GREEN_INK} strokeWidth={3.2} strokeLinecap="round" />
      <path d="M33 62 C41 55 49 56 52 60 C46 66 39 67 33 62 Z" fill={GREEN_INK} />
      {PETALS.map((turn) => (
        <ellipse key={turn} cx={30} cy={17} rx={8} ry={12} fill={RED_INK} transform={`rotate(${turn} 30 31)`} />
      ))}
      <circle cx={30} cy={31} r={6.5} fill={FACE} />
      <circle cx={30} cy={31} r={4} fill={BLUE_INK} />
    </g>
  );
}

// An eight-pointed star: no other face has the shape, so a joker shows at any size.
const STAR_POINTS = Array.from({ length: 16 }, (_, i) => {
  const radius = i % 2 === 0 ? 26 : 11.5;
  const angle = (Math.PI / 8) * i - Math.PI / 2;
  return `${(30 + radius * Math.cos(angle)).toFixed(2)},${(40 + radius * Math.sin(angle)).toFixed(2)}`;
}).join(' ');

function JokerFace() {
  return (
    <g>
      <polygon points={STAR_POINTS} fill={BLUE_INK} />
      <circle cx={30} cy={40} r={9} fill={FACE} />
      <circle cx={30} cy={40} r={5.5} fill={RED_INK} />
    </g>
  );
}

function Face({ kind, red }) {
  if (kind === FLOWER) return <FlowerFace />;
  if (kind === JOKER) return <JokerFace />;
  const suit = suitOf(kind);
  if (suit === SUITS.MAN) return <ManFace number={numberOf(kind)} red={red} />;
  if (suit === SUITS.PIN) return <PinFace number={numberOf(kind)} red={red} />;
  if (suit === SUITS.SOU) return <SouFace number={numberOf(kind)} red={red} />;
  return <HonorFace kind={kind} />;
}

const symbolId = (kind, red) => `mj-face-${kind}${red ? 'r' : ''}`;

// The symbol sheet, for both sets. Render once, anywhere above the tiles that use it.
export function MahjongTileDefs() {
  const faces = [];
  for (let kind = 0; kind < AMERICAN_KIND_COUNT; kind++) {
    faces.push({ kind, red: false });
    if (RED_FIVE_KINDS.includes(kind)) faces.push({ kind, red: true });
  }
  return (
    <svg aria-hidden width="0" height="0" style={{ position: 'absolute' }}>
      <defs>
        {faces.map(({ kind, red }) => (
          <symbol key={symbolId(kind, red)} id={symbolId(kind, red)} viewBox={VIEW_BOX}>
            <Face kind={kind} red={red} />
          </symbol>
        ))}
      </defs>
    </svg>
  );
}

const AMERICAN_INDEX = { [FLOWER]: 'F', [JOKER]: 'J', [RED]: 'R', [GREEN]: 'G' };

// The letter or digit for the corner of a tile, for players who do not read
// the characters. In the riichi set dragons are told apart by colour and get
// none; the American set letters everything but the white dragon's frame.
function indexFor(kind, american) {
  if (american && kind in AMERICAN_INDEX) return AMERICAN_INDEX[kind];
  if (kind >= AMERICAN_KIND_COUNT || kind === FLOWER || kind === JOKER) return null;
  if (!isHonor(kind)) return String(numberOf(kind));
  if (isWind(kind)) return WIND_LETTERS[kind - EAST];
  return null;
}

const INDEX_INK = { [RED]: RED_INK, [GREEN]: GREEN_INK, [JOKER]: BLUE_INK, [FLOWER]: RED_INK };

// One tile. Width comes from the --mj-w custom property of the surroundings.
//   tile      { kind, red } to show face up
//   back      show the back instead
//   indexed   add the corner letter/digit
//   american  a tile of the American set: always lettered, named the American way
//   sideways  turned on its side, as a called tile or a riichi discard is
export default function MahjongTile({
  tile, back = false, indexed = false, american = false, sideways = false, className = '', label, ...rest
}) {
  const classes = ['mj-tile'];
  if (back) classes.push('mj-tile--back');
  if (className) classes.push(className);

  let body = null;
  let name = 'Face-down tile';
  if (!back) {
    const index = indexed || american ? indexFor(tile.kind, american) : null;
    name = american ? americanKindName(tile.kind) : tileName(tile);
    body = (
      <svg viewBox={VIEW_BOX} aria-hidden focusable="false">
        {index ? (
          <>
            <use
              href={`#${symbolId(tile.kind, tile.red)}`}
              x={INDEXED_ART.x}
              y={INDEXED_ART.y}
              width={FACE_W * INDEXED_ART.scale}
              height={FACE_H * INDEXED_ART.scale}
            />
            <text
              className="mj-tile-index"
              x={3.5}
              y={17}
              fontSize={INDEX_FONT_SIZE}
              fill={tile.red ? RED_INK : (american && INDEX_INK[tile.kind]) || INK}
            >
              {index}
            </text>
          </>
        ) : (
          <use href={`#${symbolId(tile.kind, tile.red)}`} width={FACE_W} height={FACE_H} />
        )}
        {tile.red && <circle {...(index ? RED_MARK.indexed : RED_MARK.plain)} r={RED_MARK.r} fill={RED_INK} />}
      </svg>
    );
  }

  const element = (
    <span className={classes.join(' ')} role="img" aria-label={label ?? name} {...rest}>
      {body}
    </span>
  );
  return sideways ? <span className="mj-tile-side">{element}</span> : element;
}

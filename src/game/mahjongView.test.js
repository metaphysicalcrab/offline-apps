import { describe, it, expect } from 'vitest';
import { MELD_TYPES, DRAW_TYPES } from './mahjongState.js';
import {
  tablePosition, meldLayout, pondRows, roundLabel, callLabel, drawDescription, scoreLine,
  formatPoints, formatDelta, placeName, placeWord, recordLine, TABLE_POSITIONS,
} from './mahjongView.js';
import { tiles } from './__fixtures__/mahjongTestKit.js';

const shape = (layout) => layout.map((slot) => (slot.back ? 'b' : slot.sideways ? 's' : 'u')).join('');

describe('tablePosition', () => {
  it('puts the next player to the right, counter-clockwise', () => {
    expect([0, 1, 2, 3].map((seat) => tablePosition(seat, 0))).toEqual([
      TABLE_POSITIONS.SELF, TABLE_POSITIONS.RIGHT, TABLE_POSITIONS.ACROSS, TABLE_POSITIONS.LEFT,
    ]);
    expect(tablePosition(0, 3)).toBe(TABLE_POSITIONS.RIGHT);
    expect(tablePosition(1, 3)).toBe(TABLE_POSITIONS.ACROSS);
  });
});

describe('meldLayout', () => {
  const meld = (type, spec, calledIndex, from, extra = {}) => {
    const held = tiles(spec);
    return { type, tiles: held, called: calledIndex === null ? null : held[calledIndex].id, from, ...extra };
  };

  it('turns the claimed tile toward the player it came from', () => {
    const pon = (from) => meldLayout(meld(MELD_TYPES.PON, '555p', 0, from), 0);
    expect(shape(pon(3))).toBe('suu');
    expect(shape(pon(2))).toBe('usu');
    expect(shape(pon(1))).toBe('uus');
  });

  it('puts a chi tile on the left, whatever its number', () => {
    const chi = meld(MELD_TYPES.CHI, '456m', 2, 3);
    const layout = meldLayout(chi, 0);
    expect(shape(layout)).toBe('suu');
    expect(layout[0].tile.id).toBe(chi.called);
  });

  it('measures the direction from the owner of the meld', () => {
    // Seat 2 calling from seat 1: seat 1 sits to seat 2's left.
    expect(shape(meldLayout(meld(MELD_TYPES.PON, '777z', 1, 1), 2))).toBe('suu');
  });

  it('lays an open kan with one tile turned', () => {
    const kan = (from) => shape(meldLayout(meld(MELD_TYPES.MINKAN, '1111z', 0, from), 0));
    expect([kan(3), kan(2), kan(1)]).toEqual(['suuu', 'usuu', 'uuus']);
  });

  it('lays an added kan with the fourth tile beside the claimed one', () => {
    const held = tiles('2222s');
    const kan = { type: MELD_TYPES.KAKAN, tiles: held, called: held[1].id, added: held[3].id, from: 2 };
    const layout = meldLayout(kan, 0);
    expect(shape(layout)).toBe('ussu');
    expect(layout.slice(1, 3).map((slot) => slot.tile.id)).toEqual([held[1].id, held[3].id]);
  });

  it('hides the ends of a concealed kan', () => {
    expect(shape(meldLayout(meld(MELD_TYPES.ANKAN, '9999m', null, null), 0))).toBe('buub');
  });
});

describe('pondRows', () => {
  const pond = (count, called = []) => Array.from({ length: count }, (_, i) => ({
    tile: { id: i, kind: 0, red: false }, calledBy: called.includes(i) ? 1 : null,
  }));

  it('fills rows of six and lets the last row run on', () => {
    expect(pondRows(pond(4)).map((r) => r.length)).toEqual([4, 0, 0]);
    expect(pondRows(pond(13)).map((r) => r.length)).toEqual([6, 6, 1]);
    expect(pondRows(pond(21)).map((r) => r.length)).toEqual([6, 6, 9]);
  });

  it('leaves out tiles another player took', () => {
    const rows = pondRows(pond(8, [2, 5]));
    expect(rows.map((r) => r.length)).toEqual([6, 0, 0]);
    expect(rows[0].map((d) => d.tile.id)).toEqual([0, 1, 3, 4, 6, 7]);
  });
});

describe('labels', () => {
  it('names the hand in play', () => {
    expect(roundLabel({ roundWind: 0, roundNumber: 0 })).toBe('East 1');
    expect(roundLabel({ roundWind: 1, roundNumber: 3 })).toBe('South 4');
    expect(roundLabel({ roundWind: 2, roundNumber: 1 })).toBe('West 2');
  });

  it('names every call, and refuses one it does not know', () => {
    expect(callLabel('pon')).toBe('Pon');
    expect(callLabel(MELD_TYPES.KAKAN)).toBe('Kan');
    expect(callLabel('riichi')).toBe('Riichi');
    expect(() => callLabel('nope')).toThrow(/Unknown/);
  });

  it('describes every kind of draw', () => {
    for (const type of Object.values(DRAW_TYPES)) {
      expect(drawDescription(type).title).toBeTruthy();
    }
    expect(() => drawDescription('nope')).toThrow(/Unknown/);
  });

  it('sums up a win', () => {
    expect(scoreLine({ yakuman: 0, han: 3, fu: 40 })).toBe('3 han 40 fu');
    expect(scoreLine({ yakuman: 1, han: 13, fu: 30 })).toBe('Yakuman');
    expect(scoreLine({ yakuman: 2, han: 26, fu: 30 })).toBe('Double yakuman');
  });

  it('sums up a record', () => {
    expect(placeName(3)).toBe('3rd');
    expect(placeWord(1)).toBe('first');
    expect(recordLine({ games: 5, places: [2, 1, 1, 1] })).toBe('Games played: 5 · 1st ×2 · 2nd ×1 · 3rd ×1 · 4th ×1');
  });

  it('formats points and changes', () => {
    expect(formatPoints(25000)).toBe('25,000');
    expect(formatDelta(7700)).toBe('+7,700');
    expect(formatDelta(-12000)).toBe('−12,000');
    expect(formatDelta(0)).toBe('±0');
  });
});

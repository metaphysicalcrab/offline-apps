import { describe, it, expect } from 'vitest';
import {
  MAX_PLAYERS, HOST_PLAYER_ID,
  generateRoomCode, normalizeRoomCode, sanitizePlayerName, isValidToken,
  createRoster, joinRoster, setSeatConnected, removeSeat, expireAwaySeats,
  toPlayerList, retryDelayMs,
} from './room.js';

const TOKEN_A = 'token-aaaaaaaa';
const TOKEN_B = 'token-bbbbbbbb';

function seatGuests(count) {
  let roster = createRoster();
  for (let i = 0; i < count; i++) {
    ({ roster } = joinRoster(roster, { token: `token-guest-${i}`, name: `G${i}` }));
  }
  return roster;
}

describe('generateRoomCode', () => {
  it('prefixes the game tag and uses four unambiguous characters', () => {
    for (let i = 0; i < 200; i++) {
      expect(generateRoomCode('BJ')).toMatch(/^BJ-[A-HJ-NP-Z2-9]{4}$/);
    }
  });

  it('is deterministic for a given random source', () => {
    expect(generateRoomCode('HE', () => 0)).toBe('HE-AAAA');
  });
});

describe('normalizeRoomCode', () => {
  it('canonicalizes case, spacing, and a missing dash or prefix', () => {
    expect(normalizeRoomCode('BJ-A3K9', 'BJ')).toBe('BJ-A3K9');
    expect(normalizeRoomCode(' bj-a3k9 ', 'BJ')).toBe('BJ-A3K9');
    expect(normalizeRoomCode('bja3k9', 'BJ')).toBe('BJ-A3K9');
    expect(normalizeRoomCode('a3k9', 'BJ')).toBe('BJ-A3K9');
    expect(normalizeRoomCode('he a3k9', 'HE')).toBe('HE-A3K9');
  });

  it('round-trips every generated code', () => {
    for (let i = 0; i < 200; i++) {
      const code = generateRoomCode('HE');
      expect(normalizeRoomCode(code.toLowerCase(), 'HE')).toBe(code);
    }
  });

  it('rejects codes that cannot exist', () => {
    expect(normalizeRoomCode('', 'BJ')).toBeNull();
    expect(normalizeRoomCode('A3K', 'BJ')).toBeNull();
    expect(normalizeRoomCode('BJ-A3K99', 'BJ')).toBeNull();
    expect(normalizeRoomCode('BJ-A0K9', 'BJ')).toBeNull(); // 0 is never generated
    expect(normalizeRoomCode(null, 'BJ')).toBeNull();
  });

  it('does not accept another game\'s prefix as part of the code', () => {
    // "HE-A3K9" typed into blackjack is six code characters, not a BJ code.
    expect(normalizeRoomCode('HE-A3K9', 'BJ')).toBeNull();
  });
});

describe('sanitizePlayerName', () => {
  it('trims, collapses whitespace, and caps the length', () => {
    expect(sanitizePlayerName('  Gina   Marie  ')).toBe('Gina Marie');
    expect(sanitizePlayerName('x'.repeat(40))).toHaveLength(15);
  });

  it('falls back for empty or non-string names', () => {
    expect(sanitizePlayerName('   ')).toBe('Player');
    expect(sanitizePlayerName(undefined)).toBe('Player');
    expect(sanitizePlayerName({ evil: true })).toBe('Player');
  });
});

describe('isValidToken', () => {
  it('requires a reasonably long string', () => {
    expect(isValidToken(TOKEN_A)).toBe(true);
    expect(isValidToken('short')).toBe(false);
    expect(isValidToken('x'.repeat(65))).toBe(false);
    expect(isValidToken(12345678)).toBe(false);
  });
});

describe('joinRoster', () => {
  it('seats a new guest with a fresh public id', () => {
    const { roster, seat, rejoined } = joinRoster(createRoster(), { token: TOKEN_A, name: 'Gina' });
    expect(rejoined).toBe(false);
    expect(seat).toMatchObject({ token: TOKEN_A, name: 'Gina', connected: true });
    expect(seat.id).toMatch(/^p-[a-z0-9]{8}$/);
    expect(roster.seats).toEqual([seat]);
  });

  it('gives different guests different ids', () => {
    const first = joinRoster(createRoster(), { token: TOKEN_A, name: 'Gina' });
    const second = joinRoster(first.roster, { token: TOKEN_B, name: 'Gus' });
    expect(second.seat.id).not.toBe(first.seat.id);
    expect(second.roster.seats.map(s => s.name)).toEqual(['Gina', 'Gus']);
  });

  it('returns the same seat to a guest who reconnects, without duplicating it', () => {
    const first = joinRoster(createRoster(), { token: TOKEN_A, name: 'Gina' });
    const away = setSeatConnected(first.roster, first.seat.id, false, 1000);
    const back = joinRoster(away, { token: TOKEN_A, name: 'Gina' });
    expect(back.rejoined).toBe(true);
    expect(back.seat.id).toBe(first.seat.id);
    expect(back.seat.connected).toBe(true);
    expect(back.seat.awaySince).toBeNull();
    expect(back.roster.seats).toHaveLength(1);
  });

  it('keeps a returning guest\'s position in seat order', () => {
    const a = joinRoster(createRoster(), { token: TOKEN_A, name: 'Gina' });
    const b = joinRoster(a.roster, { token: TOKEN_B, name: 'Gus' });
    const back = joinRoster(b.roster, { token: TOKEN_A, name: 'Gina' });
    expect(back.roster.seats.map(s => s.name)).toEqual(['Gina', 'Gus']);
  });

  it('remembers the id of a guest whose seat expired', () => {
    const first = joinRoster(createRoster(), { token: TOKEN_A, name: 'Gina' });
    const away = setSeatConnected(first.roster, first.seat.id, false, 1000);
    const expired = expireAwaySeats(away, 1000 + 60_000, 30_000);
    expect(expired.seats).toHaveLength(0);
    const back = joinRoster(expired, { token: TOKEN_A, name: 'Gina' });
    expect(back.rejoined).toBe(true);
    expect(back.seat.id).toBe(first.seat.id);
  });

  it('refuses a new guest when the table is full', () => {
    const full = seatGuests(MAX_PLAYERS - 1); // host takes the remaining place
    expect(joinRoster(full, { token: TOKEN_A, name: 'Late' })).toEqual({ error: 'full' });
  });

  it('still lets a seated guest reconnect to a full table', () => {
    const full = seatGuests(MAX_PLAYERS - 1);
    const back = joinRoster(full, { token: 'token-guest-0', name: 'G0' });
    expect(back.error).toBeUndefined();
    expect(back.roster.seats).toHaveLength(MAX_PLAYERS - 1);
  });

  it('rejects a missing or malformed token', () => {
    expect(joinRoster(createRoster(), { token: 'nope', name: 'Gina' })).toEqual({ error: 'invalid' });
    expect(joinRoster(createRoster(), { name: 'Gina' })).toEqual({ error: 'invalid' });
  });

  it('sanitizes the name it stores', () => {
    const { seat } = joinRoster(createRoster(), { token: TOKEN_A, name: '   ' });
    expect(seat.name).toBe('Player');
  });

  it('does not mutate the roster it was given', () => {
    const roster = createRoster();
    joinRoster(roster, { token: TOKEN_A, name: 'Gina' });
    expect(roster).toEqual({ seats: [], known: {} });
  });
});

describe('setSeatConnected', () => {
  it('stamps when a guest went away and clears it on return', () => {
    const { roster, seat } = joinRoster(createRoster(), { token: TOKEN_A, name: 'Gina' });
    const away = setSeatConnected(roster, seat.id, false, 5000);
    expect(away.seats[0]).toMatchObject({ connected: false, awaySince: 5000 });
    const back = setSeatConnected(away, seat.id, true, 9000);
    expect(back.seats[0]).toMatchObject({ connected: true, awaySince: null });
  });

  it('returns the same roster when nothing changes', () => {
    const { roster, seat } = joinRoster(createRoster(), { token: TOKEN_A, name: 'Gina' });
    expect(setSeatConnected(roster, seat.id, true)).toBe(roster);
    expect(setSeatConnected(roster, 'p-unknown', false)).toBe(roster);
  });

  it('does not reset the away clock when marked away twice', () => {
    const { roster, seat } = joinRoster(createRoster(), { token: TOKEN_A, name: 'Gina' });
    const away = setSeatConnected(roster, seat.id, false, 5000);
    expect(setSeatConnected(away, seat.id, false, 9000)).toBe(away);
  });
});

describe('removeSeat', () => {
  it('removes the seat but remembers the guest by default', () => {
    const { roster, seat } = joinRoster(createRoster(), { token: TOKEN_A, name: 'Gina' });
    const removed = removeSeat(roster, seat.id);
    expect(removed.seats).toHaveLength(0);
    expect(joinRoster(removed, { token: TOKEN_A, name: 'Gina' }).seat.id).toBe(seat.id);
  });

  it('forgets a kicked guest so they return as a new player', () => {
    const { roster, seat } = joinRoster(createRoster(), { token: TOKEN_A, name: 'Gina' });
    const kicked = removeSeat(roster, seat.id, { forget: true });
    const back = joinRoster(kicked, { token: TOKEN_A, name: 'Gina' });
    expect(back.rejoined).toBe(false);
    expect(back.seat.id).not.toBe(seat.id);
  });

  it('ignores unknown ids', () => {
    const roster = createRoster();
    expect(removeSeat(roster, 'p-unknown')).toBe(roster);
  });
});

describe('expireAwaySeats', () => {
  it('drops only guests away longer than the grace period', () => {
    const a = joinRoster(createRoster(), { token: TOKEN_A, name: 'Gina' });
    const b = joinRoster(a.roster, { token: TOKEN_B, name: 'Gus' });
    let roster = setSeatConnected(b.roster, a.seat.id, false, 1000);
    roster = setSeatConnected(roster, b.seat.id, false, 50_000);
    const expired = expireAwaySeats(roster, 61_000, 60_000);
    expect(expired.seats.map(s => s.name)).toEqual(['Gus']);
  });

  it('never drops connected guests and returns the same roster when unchanged', () => {
    const { roster } = joinRoster(createRoster(), { token: TOKEN_A, name: 'Gina' });
    expect(expireAwaySeats(roster, 1e12, 1)).toBe(roster);
  });
});

describe('toPlayerList', () => {
  it('lists the host first and never exposes tokens', () => {
    const a = joinRoster(createRoster(), { token: TOKEN_A, name: 'Gina' });
    const roster = setSeatConnected(a.roster, a.seat.id, false, 1);
    const list = toPlayerList(roster, 'Hank');
    expect(list).toEqual([
      { id: HOST_PLAYER_ID, name: 'Hank', isHost: true, connected: true },
      { id: a.seat.id, name: 'Gina', isHost: false, connected: false },
    ]);
    expect(JSON.stringify(list)).not.toContain(TOKEN_A);
  });
});

describe('retryDelayMs', () => {
  it('backs off and then holds steady', () => {
    const delays = [0, 1, 2, 3, 4, 5, 50].map(retryDelayMs);
    expect(delays).toEqual([500, 1000, 2000, 3000, 5000, 5000, 5000]);
  });
});

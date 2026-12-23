// Multiplayer room rules — pure logic, no React, no PeerJS.
//
// The host owns a *roster* of seats. A seat belongs to a guest's secret
// per-tab `token`, and is published to everyone under a host-assigned public
// `id`. Because identity is the token (not the WebRTC connection), a guest
// whose connection drops, whose phone locks, or who reloads the page comes
// back to the same seat. Tokens never leave the host, so one guest can't
// claim another's seat from the public player list.

export const MAX_PLAYERS = 6;
export const MAX_NAME_LENGTH = 15;
export const HOST_PLAYER_ID = 'host';

// Wire protocol message types.
export const MSG = {
  // guest → host
  JOIN: 'JOIN',
  PLAYER_ACTION: 'PLAYER_ACTION',
  LEAVE: 'LEAVE',
  PONG: 'PONG',
  // host → guest
  WELCOME: 'WELCOME',
  PLAYER_LIST: 'PLAYER_LIST',
  GAME_STATE: 'GAME_STATE',
  PING: 'PING',
  KICKED: 'KICKED',
  ROOM_CLOSED: 'ROOM_CLOSED',
  ROOM_FULL: 'ROOM_FULL',
  REPLACED: 'REPLACED',
};

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no ambiguous chars (0/O, 1/I)
const ROOM_CODE_LENGTH = 4;
const ID_CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789';

function randomString(chars, length, random) {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += chars[Math.floor(random() * chars.length)];
  }
  return out;
}

export function generateRoomCode(tag, random = Math.random) {
  return `${tag}-${randomString(ROOM_CODE_CHARS, ROOM_CODE_LENGTH, random)}`;
}

// Accepts what people actually type or paste: any case, stray spaces, with or
// without the game prefix or the dash ("bj-a3k9", " A3K9 ", "BJA3K9").
// Returns the canonical "TAG-XXXX" code, or null if it can't be one.
export function normalizeRoomCode(input, tag) {
  if (typeof input !== 'string') return null;
  const compact = input.toUpperCase().replace(/[^A-Z0-9]/g, '');
  let body = compact;
  if (compact.length === tag.length + ROOM_CODE_LENGTH && compact.startsWith(tag)) {
    body = compact.slice(tag.length);
  }
  if (body.length !== ROOM_CODE_LENGTH) return null;
  for (const ch of body) {
    if (!ROOM_CODE_CHARS.includes(ch)) return null;
  }
  return `${tag}-${body}`;
}

export function sanitizePlayerName(name) {
  if (typeof name !== 'string') return 'Player';
  const trimmed = name.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME_LENGTH);
  return trimmed || 'Player';
}

export function isValidToken(token) {
  return typeof token === 'string' && token.length >= 8 && token.length <= 64;
}

// ---- Roster (host side) ---------------------------------------------------
// roster = {
//   seats: [{ id, token, name, connected, awaySince }],  // in join order
//   known: { [token]: id },  // every token ever seated (survives expiry, so a
//                            // late returner gets the same id — and chips — back)
// }

export function createRoster() {
  return { seats: [], known: {} };
}

// Seat a joining guest, or hand a returning guest their seat back.
// Returns { roster, seat, rejoined } or { error: 'full' | 'invalid' }.
export function joinRoster(roster, { token, name }, { maxPlayers = MAX_PLAYERS, random = Math.random } = {}) {
  if (!isValidToken(token)) return { error: 'invalid' };
  const cleanName = sanitizePlayerName(name);

  const existing = roster.seats.find(s => s.token === token);
  if (existing) {
    const seat = { ...existing, name: cleanName, connected: true, awaySince: null };
    return {
      roster: { ...roster, seats: roster.seats.map(s => (s === existing ? seat : s)) },
      seat,
      rejoined: true,
    };
  }

  // The host occupies one of the `maxPlayers` places.
  if (roster.seats.length >= maxPlayers - 1) return { error: 'full' };

  let id = roster.known[token];
  const rejoined = Boolean(id);
  if (!id) {
    const taken = new Set(Object.values(roster.known));
    do {
      id = `p-${randomString(ID_CHARS, 8, random)}`;
    } while (taken.has(id));
  }
  const seat = { id, token, name: cleanName, connected: true, awaySince: null };
  return {
    roster: { seats: [...roster.seats, seat], known: { ...roster.known, [token]: id } },
    seat,
    rejoined,
  };
}

export function setSeatConnected(roster, id, connected, now = Date.now()) {
  const seat = roster.seats.find(s => s.id === id);
  if (!seat || seat.connected === connected) return roster;
  const updated = { ...seat, connected, awaySince: connected ? null : now };
  return { ...roster, seats: roster.seats.map(s => (s === seat ? updated : s)) };
}

// `forget: true` (kick) also drops the token → id memory, so the guest would
// come back as a brand-new player rather than resuming the removed seat.
export function removeSeat(roster, id, { forget = false } = {}) {
  const seat = roster.seats.find(s => s.id === id);
  if (!seat) return roster;
  const known = { ...roster.known };
  if (forget) delete known[seat.token];
  return { seats: roster.seats.filter(s => s !== seat), known };
}

// Drop seats whose guest has been away longer than the grace period.
export function expireAwaySeats(roster, now, graceMs) {
  const seats = roster.seats.filter(s => s.connected || now - s.awaySince < graceMs);
  return seats.length === roster.seats.length ? roster : { ...roster, seats };
}

// The player list everyone sees. Tokens are deliberately left out.
export function toPlayerList(roster, hostName) {
  return [
    { id: HOST_PLAYER_ID, name: hostName, isHost: true, connected: true },
    ...roster.seats.map(s => ({ id: s.id, name: s.name, isHost: false, connected: s.connected })),
  ];
}

// Reconnect backoff: quick first retries, then a steady cadence.
const RETRY_DELAYS_MS = [500, 1000, 2000, 3000, 5000];
export function retryDelayMs(attempt) {
  return RETRY_DELAYS_MS[Math.min(attempt, RETRY_DELAYS_MS.length - 1)];
}

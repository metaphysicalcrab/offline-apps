import { useState, useRef, useCallback, useEffect } from 'react';
import {
  MSG, HOST_PLAYER_ID,
  generateRoomCode, normalizeRoomCode, sanitizePlayerName,
  createRoster, joinRoster, setSeatConnected, removeSeat, expireAwaySeats,
  toPlayerList, retryDelayMs,
} from '../game/room.js';

// Lazy-load PeerJS so the offline core never pays for it.
let PeerClass = null;
async function getPeer() {
  if (!PeerClass) {
    const mod = await import('peerjs');
    PeerClass = mod.Peer || mod.default;
  }
  return PeerClass;
}

// --- Timing ---------------------------------------------------------------
const SIGNALING_TIMEOUT_MS = 12000;   // reaching the PeerJS broker
const CONNECT_TIMEOUT_MS = 12000;     // one attempt to open a data channel + handshake
const JOIN_REDIAL_WINDOW_MS = 20000;  // a first join redials a host it found for this long
const HEARTBEAT_INTERVAL_MS = 2000;
const SILENCE_SOFT_MS = 6000;         // show "reconnecting", keep the channel
const SILENCE_HARD_MS = 15000;        // give up on the channel and redial
const RECONNECT_WINDOW_MS = 90000;    // how long a guest keeps redialing on its own
const SEAT_GRACE_MS = 120000;         // how long the host lists an away guest
const SUSPEND_GAP_MS = 5000;          // a timer gap this long means the tab slept
const FLUSH_DELAY_MS = 250;           // let a final message leave before closing
const CREATE_ROOM_ATTEMPTS = 3;       // fresh codes to try on a collision

const SESSION_MAX_AGE_MS = 6 * 60 * 60 * 1000;
const TOKEN_STORAGE_KEY = 'draw-mp-token';
const sessionStorageKey = (tag) => `draw-mp-session-${tag}`;

const PEER_CONFIG = {
  debug: 0,
  config: {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      // Free TURN relay (Open Relay / metered.ca). STUN alone fails when both
      // peers sit behind strict NATs (common on cellular); relaying over
      // 443/tcp also gets through restrictive firewalls. Vercel is never
      // involved — signaling is PeerJS cloud, gameplay is direct WebRTC.
      { urls: 'turn:openrelay.metered.ca:80', username: 'openrelayproject', credential: 'openrelayproject' },
      { urls: 'turn:openrelay.metered.ca:443', username: 'openrelayproject', credential: 'openrelayproject' },
      { urls: 'turn:openrelay.metered.ca:443?transport=tcp', username: 'openrelayproject', credential: 'openrelayproject' },
    ],
  },
};

const MESSAGES = {
  signaling: 'Could not reach the multiplayer server. Check your internet connection and try again.',
  notFound: 'Room not found. Check the code and try again.',
  badCode: 'That doesn’t look like a room code. Codes look like',
  hostUnreachable: 'Found the room but could not connect to the host. Try again — if it keeps failing, one of you may be on a network that blocks direct connections.',
  full: 'That table is full.',
  kicked: 'The host removed you from the table.',
  closed: 'The host closed the table.',
  replaced: 'This seat is now being played from another tab or device.',
  lost: 'Lost connection to the table.',
  rejoinFailed: 'Could not rejoin your table — it may have ended.',
  createFailed: 'Could not create a room. Check your connection and try again.',
  unsupported: 'This browser can’t make the direct connection multiplayer needs.',
};

// --- Per-tab identity & resume --------------------------------------------
// sessionStorage is per tab: it survives a reload (so a guest can resume) but
// isn't shared, so two tabs on one device are two different players.

function readStorage(key) {
  try {
    const raw = sessionStorage.getItem(key);
    return raw === null ? null : JSON.parse(raw);
  } catch {
    return null;
  }
}

function writeStorage(key, value) {
  try {
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, JSON.stringify(value));
  } catch { /* storage unavailable (private mode) — resume just won't work */ }
}

function randomToken() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function getTabToken() {
  let token = readStorage(TOKEN_STORAGE_KEY);
  if (typeof token !== 'string' || token.length < 16) {
    token = randomToken();
    writeStorage(TOKEN_STORAGE_KEY, token);
  }
  return token;
}

function readSavedSession(tag) {
  const saved = readStorage(sessionStorageKey(tag));
  if (!saved || typeof saved.code !== 'string' || typeof saved.name !== 'string') return null;
  if (Date.now() - (saved.at || 0) > SESSION_MAX_AGE_MS) return null;
  return { code: saved.code, name: saved.name };
}

function safeSend(conn, message) {
  try {
    if (conn?.open) conn.send(message);
  } catch { /* channel went away mid-send — the close handler deals with it */ }
}

function safeClose(conn) {
  try { conn?.close(); } catch { /* already closed */ }
}

// Close after a short delay so a just-sent farewell message can flush.
function closeSoon(conn) {
  setTimeout(() => safeClose(conn), FLUSH_DELAY_MS);
}

function destroySoon(peer) {
  if (!peer) return;
  setTimeout(() => {
    try { peer.destroy(); } catch { /* already destroyed */ }
  }, FLUSH_DELAY_MS);
}

// `gameTag` namespaces rooms per game ('BJ' blackjack, 'HE' hold'em, ...) so a
// blackjack code can't land you at a hold'em table.
//
// One hook instance is one seat at one table. The host is authoritative and
// keeps a roster of seats keyed by each guest's secret token (see
// game/room.js), so guests survive dropped connections, locked phones and
// reloads. Every long-lived callback reads the live session from a ref and
// ignores events from sessions that have since been torn down.
export function useMultiplayer(gameTag = 'BJ') {
  const peerPrefix = `draw-${gameTag.toLowerCase()}-`;

  const [role, setRole] = useState(null);               // null | 'host' | 'guest'
  const [roomCode, setRoomCode] = useState(null);
  const [players, setPlayers] = useState([]);
  const [status, setStatus] = useState('idle');         // idle | connecting | connected | reconnecting | disconnected
  const [error, setError] = useState(null);
  const [gameState, setGameState] = useState(null);
  const [myPlayerId, setMyPlayerId] = useState(null);
  const [signalingUp, setSignalingUp] = useState(true); // host: can new players find the room?
  const [canRetry, setCanRetry] = useState(false);      // guest: redial window ran out, table may still exist
  // The guest session this tab should pick back up after a reload. It stops
  // being one as soon as that session ends, so a lobby opened later starts clean.
  const [savedSession, setSavedSession] = useState(() => readSavedSession(gameTag));
  const forgetSession = useCallback(() => {
    writeStorage(sessionStorageKey(gameTag), null);
    setSavedSession(null);
  }, [gameTag]);

  const sessionRef = useRef(null);
  const onActionRef = useRef(null); // Host: callback for player actions

  const isLive = (s) => sessionRef.current === s && !s.closed;

  const clearTimers = (s) => {
    for (const key of ['openTimer', 'attemptTimer', 'retryTimer', 'signalingTimer']) {
      clearTimeout(s[key]);
      s[key] = null;
    }
    clearInterval(s.heartbeat);
    s.heartbeat = null;
  };

  const resetUi = useCallback(() => {
    setRole(null);
    setRoomCode(null);
    setPlayers([]);
    setGameState(null);
    setMyPlayerId(null);
    setSignalingUp(true);
    setCanRetry(false);
  }, []);

  // End the current session. `farewell` tells the other side why (LEAVE /
  // ROOM_CLOSED) so nobody waits out a timeout to learn we're gone.
  const teardown = useCallback(({ farewell = false } = {}) => {
    const s = sessionRef.current;
    sessionRef.current = null;
    if (!s) return;
    s.closed = true;
    clearTimers(s);
    if (farewell) {
      if (s.role === 'host') {
        for (const link of s.links) safeSend(link.conn, { type: MSG.ROOM_CLOSED });
      } else {
        safeSend(s.hostConn, { type: MSG.LEAVE });
      }
      destroySoon(s.peer);
    } else {
      try { s.peer?.destroy(); } catch { /* already destroyed */ }
    }
  }, []);

  const leaveRoom = useCallback(() => {
    teardown({ farewell: true });
    forgetSession();
    resetUi();
    setStatus('idle');
    setError(null);
  }, [teardown, resetUi, forgetSession]);

  // ==========================================================================
  // Host
  // ==========================================================================

  const publishRoster = (s) => {
    const list = toPlayerList(s.roster, s.name);
    setPlayers(list);
    for (const link of s.links) {
      if (link.seatId) safeSend(link.conn, { type: MSG.PLAYER_LIST, players: list });
    }
  };

  const markSeat = (s, seatId, connected) => {
    const next = setSeatConnected(s.roster, seatId, connected);
    if (next === s.roster) return;
    s.roster = next;
    publishRoster(s);
  };

  const handleJoin = (s, link, message) => {
    if (s.kickedTokens.has(message.token)) {
      // Removed while their link was down, so they never heard about it and
      // their device is redialing on its own. Tell them now. (One time only:
      // like any removed player, they can still join again by hand.)
      s.kickedTokens.delete(message.token);
      safeSend(link.conn, { type: MSG.KICKED });
      closeSoon(link.conn);
      return;
    }
    const result = joinRoster(s.roster, { token: message.token, name: message.name });
    if (result.error) {
      if (result.error === 'full') safeSend(link.conn, { type: MSG.ROOM_FULL });
      closeSoon(link.conn);
      return;
    }
    const { seat } = result;
    // The same guest dialing in again (reconnect, or a second tab cloned from
    // the first): the newest connection wins the seat.
    const previous = s.linkBySeat.get(seat.id);
    if (previous && previous !== link) {
      previous.seatId = null;
      safeSend(previous.conn, { type: MSG.REPLACED });
      closeSoon(previous.conn);
    }
    link.seatId = seat.id;
    s.linkBySeat.set(seat.id, link);
    s.roster = result.roster;
    safeSend(link.conn, {
      type: MSG.WELCOME,
      playerId: seat.id,
      players: toPlayerList(s.roster, s.name),
      state: s.lastState,
    });
    publishRoster(s);
  };

  const acceptGuest = (s, conn) => {
    const link = { conn, seatId: null, lastHeard: Date.now() };

    conn.on('open', () => {
      if (!isLive(s)) { safeClose(conn); return; }
      link.lastHeard = Date.now();
      s.links.add(link);
    });

    conn.on('data', (message) => {
      if (!isLive(s) || !message || typeof message.type !== 'string') return;
      link.lastHeard = Date.now();
      if (message.type === MSG.JOIN) {
        handleJoin(s, link, message);
        return;
      }
      if (!link.seatId) return; // nothing else is valid before a JOIN
      markSeat(s, link.seatId, true); // any traffic proves they're back
      if (message.type === MSG.PLAYER_ACTION) {
        onActionRef.current?.(message.action, link.seatId);
      } else if (message.type === MSG.LEAVE) {
        const seatId = link.seatId;
        link.seatId = null;
        s.linkBySeat.delete(seatId);
        s.roster = removeSeat(s.roster, seatId);
        publishRoster(s);
        safeClose(conn);
      }
    });

    conn.on('close', () => {
      s.links.delete(link);
      if (!isLive(s) || !link.seatId) return;
      if (s.linkBySeat.get(link.seatId) === link) {
        s.linkBySeat.delete(link.seatId);
        markSeat(s, link.seatId, false);
      }
    });

    conn.on('error', () => { /* a close event follows; nothing to do here */ });
  };

  const reconnectSignaling = (s) => {
    clearTimeout(s.signalingTimer);
    s.signalingTimer = null;
    if (!isLive(s) || !s.peer || s.peer.destroyed || !s.peer.disconnected) return;
    try {
      s.peer.reconnect();
    } catch { /* raced a state change — the next 'disconnected' retries */ }
    // If the broker never answers, 'disconnected' may not fire again: retry.
    s.signalingTimer = setTimeout(() => {
      if (!isLive(s) || !s.peer || s.peer.destroyed || s.peer.open) return;
      if (!s.peer.disconnected) {
        try { s.peer.disconnect(); } catch { /* fine */ }
      }
      reconnectSignaling(s);
    }, SIGNALING_TIMEOUT_MS);
  };

  const scheduleSignalingReconnect = (s) => {
    if (!isLive(s)) return;
    clearTimeout(s.signalingTimer);
    s.signalingTimer = setTimeout(() => reconnectSignaling(s), retryDelayMs(s.signalingAttempt++));
  };

  // After a suspend the broker socket is often dead without having noticed,
  // which would leave the room unjoinable until the OS finally times it out —
  // so drop it and let the 'disconnected' handler bring up a fresh one.
  const cycleBrokerSocket = (s) => {
    s.cycleOnWake = false;
    // One nap, one cycle: waking fires both the visibility handler and the
    // next (late) heartbeat tick, and a second drop a moment after the first
    // would take the room off the air again just as someone is dialling in.
    const now = Date.now();
    if (now - (s.lastCycleAt || 0) < SUSPEND_GAP_MS) return;
    s.lastCycleAt = now;
    if (s.peer && !s.peer.destroyed && !s.peer.disconnected) {
      try { s.peer.disconnect(); } catch { /* fine */ }
    }
  };

  const hostHeartbeat = (s) => {
    const now = Date.now();
    const slept = now - s.lastTick > SUSPEND_GAP_MS;
    s.lastTick = now;
    if (slept) {
      // The tab was suspended (phone locked / app switched). Don't punish
      // guests for our own nap.
      for (const link of s.links) link.lastHeard = now;
      // A hidden desktop tab isn't suspended, only throttled — its timers
      // can run as rarely as once a minute, so every tick looks like a nap.
      // Cycling a healthy socket each time would keep taking the room off
      // the air; wait until someone is actually looking again.
      if (document.visibilityState === 'hidden') s.cycleOnWake = true;
      else cycleBrokerSocket(s);
    }
    for (const link of [...s.links]) {
      safeSend(link.conn, { type: MSG.PING });
      if (!link.seatId) {
        // Connected but never introduced itself — drop it.
        if (now - link.lastHeard > SILENCE_HARD_MS) safeClose(link.conn);
        continue;
      }
      const silence = now - link.lastHeard;
      if (silence > SILENCE_HARD_MS) safeClose(link.conn);
      else if (silence > SILENCE_SOFT_MS) markSeat(s, link.seatId, false);
    }
    const expired = expireAwaySeats(s.roster, now, SEAT_GRACE_MS);
    if (expired !== s.roster) {
      s.roster = expired;
      publishRoster(s);
    }
  };

  const openHostPeer = (s, Peer, attempt) => {
    const code = generateRoomCode(gameTag);
    const peer = new Peer(peerPrefix + code, PEER_CONFIG);
    s.peer = peer;
    let opened = false;

    const fail = (message) => {
      if (!isLive(s)) return;
      teardown();
      resetUi();
      setStatus('idle');
      setError(message);
    };

    clearTimeout(s.openTimer);
    s.openTimer = setTimeout(() => {
      if (!opened) fail(MESSAGES.signaling);
    }, SIGNALING_TIMEOUT_MS);

    peer.on('open', () => {
      if (!isLive(s) || s.peer !== peer) return;
      clearTimeout(s.signalingTimer);
      s.signalingTimer = null;
      s.signalingAttempt = 0;
      setSignalingUp(true);
      if (opened) return; // a signaling reconnect — the room carries on
      opened = true;
      clearTimeout(s.openTimer);
      s.openTimer = null;
      s.code = code;
      s.lastTick = Date.now();
      s.heartbeat = setInterval(() => hostHeartbeat(s), HEARTBEAT_INTERVAL_MS);
      setRole('host');
      setRoomCode(code);
      setMyPlayerId(HOST_PLAYER_ID);
      setPlayers(toPlayerList(s.roster, s.name));
      setStatus('connected');
      setError(null);
    });

    peer.on('connection', (conn) => {
      if (!isLive(s) || s.peer !== peer) { safeClose(conn); return; }
      acceptGuest(s, conn);
    });

    // The broker socket dropped. The table itself is fine — guests are on
    // direct WebRTC links — but nobody new can find us until we're back.
    peer.on('disconnected', () => {
      if (!isLive(s) || s.peer !== peer || !opened) return;
      setSignalingUp(false);
      scheduleSignalingReconnect(s);
    });

    peer.on('error', (err) => {
      if (!isLive(s) || s.peer !== peer) return;
      if (opened) return; // post-open errors are transient; 'disconnected' handles recovery
      if (err.type === 'unavailable-id' && attempt + 1 < CREATE_ROOM_ATTEMPTS) {
        // Someone else holds that code — roll another.
        try { peer.destroy(); } catch { /* already destroyed */ }
        openHostPeer(s, Peer, attempt + 1);
        return;
      }
      fail(err.type === 'unavailable-id' ? MESSAGES.createFailed : MESSAGES.signaling);
    });
  };

  const createRoom = useCallback(async (playerName) => {
    teardown({ farewell: true });
    const s = {
      role: 'host',
      closed: false,
      name: sanitizePlayerName(playerName),
      peer: null,
      code: null,
      roster: createRoster(),
      links: new Set(),
      linkBySeat: new Map(),
      kickedTokens: new Set(),
      lastState: null,
      signalingAttempt: 0,
      lastTick: Date.now(),
    };
    sessionRef.current = s;
    writeStorage(sessionStorageKey(gameTag), null);
    resetUi();
    setError(null);
    setStatus('connecting');
    try {
      const Peer = await getPeer();
      if (!isLive(s)) return;
      openHostPeer(s, Peer, 0);
    } catch {
      if (!isLive(s)) return;
      teardown();
      setStatus('idle');
      setError(MESSAGES.createFailed);
    }
  }, [teardown, resetUi, gameTag]); // eslint-disable-line react-hooks/exhaustive-deps

  // ==========================================================================
  // Guest
  // ==========================================================================

  // A terminal outcome. Before we were ever seated it's a failed join (back
  // to the form with the reason); after, the table screen shows it.
  const endGuest = (s, message) => {
    if (!isLive(s)) return;
    const wasSeated = s.seated;
    teardown();
    forgetSession();
    setCanRetry(false);
    if (wasSeated) {
      setStatus('disconnected');
    } else {
      resetUi();
      setStatus('idle');
    }
    setError(message);
  };

  const dropHostConn = (s) => {
    const conn = s.hostConn;
    s.hostConn = null;
    clearTimeout(s.attemptTimer);
    s.attemptTimer = null;
    safeClose(conn);
  };

  const scheduleGuestRetry = (s) => {
    if (!isLive(s)) return;
    clearTimeout(s.retryTimer);
    s.retryTimer = setTimeout(() => {
      s.retryTimer = null;
      guestAttempt(s);
    }, retryDelayMs(s.attempt++));
  };

  // An attempt to reach the host failed (`reason`: 'not-found' | 'timeout' |
  // 'signaling' | 'unsupported' | 'lost').
  const guestAttemptFailed = (s, reason) => {
    if (!isLive(s)) return;
    dropHostConn(s);
    const now = Date.now();

    if (!s.seated) {
      // First join. A 'timeout' means the room is there but the dial went
      // nowhere: a lost signaling message or a failed ICE check does that now
      // and then, and a second dial usually lands — so don't make the player
      // retype the code. ('not-found' is final: the broker already holds a
      // dial for about five seconds before reporting it, which covers a host
      // that is mid-way through re-registering.)
      if (reason === 'timeout' && now - s.startedAt < JOIN_REDIAL_WINDOW_MS) {
        scheduleGuestRetry(s);
        return;
      }
      if (reason === 'not-found') endGuest(s, s.resuming ? MESSAGES.rejoinFailed : MESSAGES.notFound);
      else if (reason === 'signaling') endGuest(s, MESSAGES.signaling);
      else if (reason === 'unsupported') endGuest(s, MESSAGES.unsupported);
      else endGuest(s, MESSAGES.hostUnreachable);
      return;
    }

    // We had a seat: keep redialing for a while, then wait for the player.
    if (!s.rejoinDeadline) s.rejoinDeadline = now + RECONNECT_WINDOW_MS;
    if (now > s.rejoinDeadline) {
      clearTimers(s);
      s.gaveUp = true;
      setCanRetry(true);
      setStatus('disconnected');
      setError(MESSAGES.lost);
      return;
    }
    setStatus('reconnecting');
    scheduleGuestRetry(s);
  };

  const handleHostMessage = (s, conn, message) => {
    if (!isLive(s) || s.hostConn !== conn || !message || typeof message.type !== 'string') return;
    s.lastHeard = Date.now();
    switch (message.type) {
      case MSG.WELCOME: {
        clearTimeout(s.attemptTimer);
        s.attemptTimer = null;
        s.seated = true;
        s.welcomed = true;
        s.attempt = 0;
        s.rejoinDeadline = null;
        s.gaveUp = false;
        writeStorage(sessionStorageKey(gameTag), { code: s.code, name: s.name, at: Date.now() });
        setRole('guest');
        setRoomCode(s.code);
        setMyPlayerId(message.playerId);
        setPlayers(Array.isArray(message.players) ? message.players : []);
        // `null` is meaningful: the host is (back) in the lobby.
        setGameState(message.state ?? null);
        setStatus('connected');
        setError(null);
        break;
      }
      case MSG.PLAYER_LIST:
        if (Array.isArray(message.players)) setPlayers(message.players);
        break;
      case MSG.GAME_STATE:
        setGameState(message.state);
        break;
      case MSG.PING:
        safeSend(conn, { type: MSG.PONG });
        break;
      case MSG.KICKED:
        endGuest(s, MESSAGES.kicked);
        break;
      case MSG.ROOM_CLOSED:
        endGuest(s, MESSAGES.closed);
        break;
      case MSG.ROOM_FULL:
        endGuest(s, MESSAGES.full);
        break;
      case MSG.REPLACED:
        endGuest(s, MESSAGES.replaced);
        break;
      default:
        break;
    }
  };

  const openGuestPeer = (s, Peer) => {
    const peer = new Peer(PEER_CONFIG);
    s.peer = peer;
    let everOpened = false;

    clearTimeout(s.openTimer);
    s.openTimer = setTimeout(() => {
      if (!isLive(s) || s.peer !== peer || peer.open) return;
      try { peer.destroy(); } catch { /* already destroyed */ }
      guestAttemptFailed(s, 'signaling');
    }, SIGNALING_TIMEOUT_MS);

    peer.on('open', () => {
      if (!isLive(s) || s.peer !== peer) return;
      everOpened = true;
      clearTimeout(s.openTimer);
      s.openTimer = null;
      guestAttempt(s);
    });

    peer.on('error', (err) => {
      if (!isLive(s) || s.peer !== peer) return;
      if (err.type === 'peer-unavailable') {
        // The broker doesn't know the host (right now).
        if (s.hostConn && !s.welcomed) guestAttemptFailed(s, 'not-found');
      } else if (!everOpened) {
        // PeerJS destroys a peer that fails before its first open.
        clearTimeout(s.openTimer);
        s.openTimer = null;
        guestAttemptFailed(s, err.type === 'browser-incompatible' ? 'unsupported' : 'signaling');
      }
      // Anything else after open is transient: the data channel (if any)
      // keeps working, and a failed dial is caught by the attempt timer.
    });

    // Our broker socket dropped. Irrelevant while the host link is up (it's
    // direct WebRTC); if we were mid-redial, fail fast instead of waiting
    // out the timeout.
    peer.on('disconnected', () => {
      if (!isLive(s) || s.peer !== peer || !everOpened) return;
      if (s.hostConn?.open || s.retryTimer) return;
      clearTimeout(s.openTimer);
      s.openTimer = null;
      guestAttemptFailed(s, 'signaling');
    });
  };

  // One step toward a live, welcomed connection to the host. Safe to call
  // repeatedly: it works out what's missing (peer, broker socket, channel).
  function guestAttempt(s) {
    if (!isLive(s) || s.hostConn) return;
    const { peer } = s;
    if (!peer || peer.destroyed) {
      openGuestPeer(s, s.Peer);
      return;
    }
    if (peer.disconnected) {
      // Our broker socket died (the data channel can outlive it). Bring it
      // back — its 'open' re-enters here.
      try { peer.reconnect(); } catch { /* raced — the timer below retries */ }
      clearTimeout(s.openTimer);
      s.openTimer = setTimeout(() => {
        if (!isLive(s) || s.peer !== peer || peer.open) return;
        try { peer.destroy(); } catch { /* already destroyed */ }
        guestAttemptFailed(s, 'signaling');
      }, SIGNALING_TIMEOUT_MS);
      return;
    }
    if (!peer.open) return; // still opening; its 'open' re-enters here

    const conn = peer.connect(peerPrefix + s.code, { reliable: true });
    if (!conn) {
      guestAttemptFailed(s, 'signaling');
      return;
    }
    s.hostConn = conn;
    s.welcomed = false;

    clearTimeout(s.attemptTimer);
    s.attemptTimer = setTimeout(() => {
      if (isLive(s) && s.hostConn === conn && !s.welcomed) guestAttemptFailed(s, 'timeout');
    }, CONNECT_TIMEOUT_MS);

    conn.on('open', () => {
      if (!isLive(s) || s.hostConn !== conn) { safeClose(conn); return; }
      s.lastHeard = Date.now();
      safeSend(conn, { type: MSG.JOIN, name: s.name, token: s.token });
    });
    conn.on('data', (message) => handleHostMessage(s, conn, message));
    conn.on('close', () => {
      if (isLive(s) && s.hostConn === conn) guestAttemptFailed(s, s.welcomed ? 'lost' : 'timeout');
    });
    conn.on('error', () => { /* a close event or the attempt timer follows */ });
  }

  const guestWatchdog = (s) => {
    const now = Date.now();
    const slept = now - s.lastTick > SUSPEND_GAP_MS;
    s.lastTick = now;
    if (!s.hostConn || !s.welcomed) return;
    // After our own nap, give the channel a fresh window to prove itself.
    if (slept) s.lastHeard = now;
    const silence = now - s.lastHeard;
    if (silence > SILENCE_HARD_MS) guestAttemptFailed(s, 'lost');
    else setStatus(silence > SILENCE_SOFT_MS ? 'reconnecting' : 'connected');
  };

  const joinRoom = useCallback(async (code, playerName, { resuming = false } = {}) => {
    teardown({ farewell: true });
    const normalized = normalizeRoomCode(code, gameTag);
    if (!normalized) {
      resetUi();
      setStatus('idle');
      setError(`${MESSAGES.badCode} ${gameTag}-A3K9.`);
      return;
    }
    const s = {
      role: 'guest',
      closed: false,
      name: sanitizePlayerName(playerName),
      code: normalized,
      token: getTabToken(),
      resuming,
      peer: null,
      Peer: null,
      hostConn: null,
      seated: false,     // have we ever been welcomed at this table?
      welcomed: false,   // has the *current* connection been welcomed?
      gaveUp: false,
      attempt: 0,
      startedAt: Date.now(),
      rejoinDeadline: null,
      lastHeard: Date.now(),
      lastTick: Date.now(),
    };
    sessionRef.current = s;
    resetUi();
    setError(null);
    setStatus('connecting');
    try {
      s.Peer = await getPeer();
      if (!isLive(s)) return;
      s.heartbeat = setInterval(() => guestWatchdog(s), 1000);
      guestAttempt(s);
    } catch {
      endGuest(s, MESSAGES.signaling);
    }
  }, [teardown, resetUi, gameTag]); // eslint-disable-line react-hooks/exhaustive-deps

  // Manual "try again" after the automatic redial window ran out.
  const retry = useCallback(() => {
    const s = sessionRef.current;
    if (!s || s.closed || s.role !== 'guest' || !s.seated || s.hostConn) return;
    s.gaveUp = false;
    setCanRetry(false);
    s.attempt = 0;
    s.rejoinDeadline = Date.now() + RECONNECT_WINDOW_MS;
    if (!s.heartbeat) s.heartbeat = setInterval(() => guestWatchdog(s), 1000);
    setStatus('reconnecting');
    setError(null);
    clearTimeout(s.retryTimer);
    s.retryTimer = null;
    guestAttempt(s);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Coming back to the app (or back online) is the moment to recover — don't
  // make the player wait out a backoff timer.
  useEffect(() => {
    const wake = () => {
      if (document.visibilityState === 'hidden') return;
      const s = sessionRef.current;
      if (!s || s.closed) return;
      if (s.role === 'host') {
        if (s.cycleOnWake) cycleBrokerSocket(s);
        if (s.peer?.disconnected) reconnectSignaling(s);
        return;
      }
      if (!s.seated || s.hostConn) return;
      if (s.gaveUp) {
        retry();
      } else if (s.retryTimer) {
        clearTimeout(s.retryTimer);
        s.retryTimer = null;
        guestAttempt(s);
      }
    };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', wake);
    return () => {
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('online', wake);
    };
  }, [retry]); // eslint-disable-line react-hooks/exhaustive-deps

  // Resume a guest session that was live before a reload. Unmounting (leaving
  // the game) is a real leave; a page reload never runs this cleanup, so the
  // saved session is still there to resume from.
  useEffect(() => {
    if (savedSession) joinRoom(savedSession.code, savedSession.name, { resuming: true });
    return () => {
      teardown({ farewell: true });
      writeStorage(sessionStorageKey(gameTag), null);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ==========================================================================
  // Shared API
  // ==========================================================================

  const broadcastGameState = useCallback((state) => {
    const s = sessionRef.current;
    if (!s || s.closed || s.role !== 'host') return;
    s.lastState = state; // late joiners and reconnecting guests get this in their WELCOME
    for (const link of s.links) {
      if (link.seatId) safeSend(link.conn, { type: MSG.GAME_STATE, state });
    }
  }, []);

  const sendAction = useCallback((action) => {
    const s = sessionRef.current;
    if (!s || s.closed || s.role !== 'guest' || !s.welcomed) return;
    safeSend(s.hostConn, { type: MSG.PLAYER_ACTION, action });
  }, []);

  const setOnAction = useCallback((callback) => {
    onActionRef.current = callback;
  }, []);

  const kickPlayer = useCallback((playerId) => {
    const s = sessionRef.current;
    if (!s || s.closed || s.role !== 'host') return;
    const link = s.linkBySeat.get(playerId);
    if (link) {
      // Tell the guest first so their reconnect logic stands down.
      link.seatId = null;
      s.linkBySeat.delete(playerId);
      safeSend(link.conn, { type: MSG.KICKED });
      closeSoon(link.conn);
    } else {
      // No link to tell them over — catch their next automatic redial.
      const seat = s.roster.seats.find((candidate) => candidate.id === playerId);
      if (seat) s.kickedTokens.add(seat.token);
    }
    s.roster = removeSeat(s.roster, playerId, { forget: true });
    publishRoster(s);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const isHost = role === 'host';
  return {
    isHost,
    // Seated at a table (possibly mid-reconnect) — `connectionStatus` says
    // whether the link is healthy right now.
    inRoom: role !== null,
    isConnecting: status === 'connecting',
    connectionStatus: status,
    canRetry,
    signalingUp,
    roomCode,
    players,
    error,
    gameState,
    myPlayerId,
    savedSession,
    createRoom,
    joinRoom,
    leaveRoom,
    retry,
    broadcastGameState,
    sendAction,
    setOnAction,
    kickPlayer,
  };
}

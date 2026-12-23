import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  HOLDEM_PHASES, HOLDEM_ACTIONS,
  createHoldemGame, startHand, nextHand, getLegalActions, applyAction,
  seatPlayer, unseatPlayer, addChips,
} from '../game/holdem.js';
import { HOST_PLAYER_ID, MAX_PLAYERS } from '../game/room.js';
import { MAX_ADD_FUNDS, isValidAmount } from '../game/amounts.js';
import { getHoldemNPCAction, NPC_PERSONALITIES } from '../game/holdemNpc.js';
import { getRandomNPCName } from '../game/npcPlayer.js';
import { useMultiplayer } from '../hooks/useMultiplayer.js';
import { useLocalStorage } from '../hooks/useLocalStorage.js';
import { STORAGE_KEYS, HAPTIC_PATTERNS } from '../constants.js';
import CardGlyph from './CardGlyph.jsx';
import AmountDialog from './AmountDialog.jsx';
import AddFundsButton from './AddFundsButton.jsx';

const SMALL_BLIND = 5;
const BIG_BLIND = 10;
const STARTING_CHIPS = 1000;
// How long a dropped player's seat waits before it checks/folds for them.
const AWAY_ACTION_DELAY_MS = 5000;
// How long a player who is here has to act before the same happens — long
// enough to think a hand through, short enough that one idle player can't
// hold the table forever.
const TURN_LIMIT_MS = 45000;
const BETTING_PHASES = [
  HOLDEM_PHASES.PREFLOP, HOLDEM_PHASES.FLOP, HOLDEM_PHASES.TURN, HOLDEM_PHASES.RIVER,
];
const BETWEEN_HANDS = [HOLDEM_PHASES.WAITING, HOLDEM_PHASES.HAND_OVER];
const NO_IDS = [];
const PHASE_LABELS = {
  [HOLDEM_PHASES.WAITING]: 'Between hands',
  [HOLDEM_PHASES.PREFLOP]: 'Pre-flop',
  [HOLDEM_PHASES.FLOP]: 'Flop',
  [HOLDEM_PHASES.TURN]: 'Turn',
  [HOLDEM_PHASES.RIVER]: 'River',
  [HOLDEM_PHASES.HAND_OVER]: 'Hand over',
};

const pickPersonality = () => NPC_PERSONALITIES[Math.floor(Math.random() * NPC_PERSONALITIES.length)];

function Seat({ player, isCurrent, isButton, isLocal, isAway, showCards, result, themeStyles }) {
  const status = player.folded ? 'Folded'
    : player.sittingOut ? 'Out'
      : player.allIn ? 'All-in'
        : isAway ? 'Away'
          : null;
  return (
    <div style={{
      ...seatStyles.seat,
      ...(isCurrent ? seatStyles.seatActive : {}),
      opacity: player.folded || player.sittingOut ? 0.55 : 1,
    }}>
      <div style={seatStyles.nameRow}>
        {isButton && <span aria-label="Dealer button" style={seatStyles.buttonBadge}>D</span>}
        <span style={{ ...themeStyles?.text, fontSize: 12, fontWeight: 600 }}>
          {player.name}{isLocal ? ' (You)' : ''}
        </span>
        {status && (
          <span style={{
            fontSize: 9.5,
            fontWeight: 700,
            letterSpacing: '0.08em',
            color: player.allIn ? 'var(--warn)' : 'var(--ink-muted)',
          }}>
            {status.toUpperCase()}
          </span>
        )}
      </div>
      <div style={{ display: 'flex', gap: 3 }}>
        {player.hole.length === 2 ? (
          showCards
            ? player.hole.map((c, i) => <CardGlyph key={c.id ?? i} card={c} width={34} dim={player.folded} />)
            : player.hole.map((_, i) => <CardGlyph key={i} faceDown width={34} dim={player.folded} />)
        ) : (
          <div style={{ height: 48 }} />
        )}
      </div>
      <div style={seatStyles.chipsRow}>
        <span className="display-num" style={{ ...themeStyles?.textAccent, fontSize: 12 }}>
          ${player.chips}
        </span>
        {player.betThisStreet > 0 && (
          <span style={seatStyles.betChip}>${player.betThisStreet}</span>
        )}
      </div>
      {result && (
        <span style={{
          fontSize: 10,
          fontWeight: 700,
          color: result.net > 0 ? 'var(--win)' : result.net < 0 ? 'var(--loss)' : 'var(--neutral)',
        }}>
          {result.net > 0 ? `+$${result.net}` : result.net < 0 ? `-$${Math.abs(result.net)}` : '$0'}
          {result.handName && result.net > 0 ? ` · ${result.handName}` : ''}
        </span>
      )}
    </div>
  );
}

export default function HoldemGame({ themeStyles, audio, haptics, initialJoinCode = null }) {
  const multiplayer = useMultiplayer('HE');
  const [savedChips, setSavedChips] = useLocalStorage(STORAGE_KEYS.HOLDEM_CHIPS, STARTING_CHIPS);
  // A reload while seated at a table lands on the join screen mid-rejoin.
  const resuming = multiplayer.savedSession;
  const [screen, setScreen] = useState(initialJoinCode || resuming ? 'join' : 'menu'); // menu | solo | create | join | room | table
  const [isMultiplayer, setIsMultiplayer] = useState(false);
  const [localId, setLocalId] = useState('you');
  const [game, setGame] = useState(null);
  const [npcCount, setNpcCount] = useState(2);
  const [playerName, setPlayerName] = useState(resuming?.name || '');
  const [joinCode, setJoinCode] = useState(initialJoinCode || resuming?.code || '');
  const [typingSize, setTypingSize] = useState(false);
  const [turnTimeLeft, setTurnTimeLeft] = useState(null);
  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState(null);

  const gameRef = useRef(game);
  gameRef.current = game;

  const isHost = !isMultiplayer || multiplayer.isHost;
  const guestId = isMultiplayer && !multiplayer.isHost ? multiplayer.myPlayerId : null;
  const effectiveLocalId = guestId || localId;
  // Host: last known stack per seat, so a guest who is sat out while away
  // comes back with the chips they left with.
  const chipMemoryRef = useRef(new Map());
  // Host: players who let the clock run out. Until they do something again
  // their seat plays on the short clock, so a player who has wandered off
  // costs the table one long wait, not one per turn. Guests get the list
  // with the table state.
  const [hostIdleIds, setHostIdleIds] = useState([]);
  const markIdle = useCallback((id) => setHostIdleIds((prev) => (prev.includes(id) ? prev : [...prev, id])), []);
  const clearIdle = useCallback((id) => setHostIdleIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : prev)), []);
  // Is this seat's player unreachable right now (dropped, or gone)?
  const isAbsent = useCallback((playerId) => {
    if (playerId === HOST_PLAYER_ID) return false;
    const entry = multiplayer.players.find((p) => p.id === playerId);
    return !entry || entry.connected === false;
  }, [multiplayer.players]);

  // --- Room state routing -------------------------------------------------
  useEffect(() => {
    if (multiplayer.inRoom && multiplayer.roomCode && screen !== 'table') setScreen('room');
  }, [multiplayer.inRoom, multiplayer.roomCode]); // eslint-disable-line react-hooks/exhaustive-deps

  // Guest: any synced state puts us at the table.
  useEffect(() => {
    if (!multiplayer.isHost && multiplayer.gameState) {
      setGame(multiplayer.gameState);
      setScreen('table');
    }
  }, [multiplayer.gameState, multiplayer.isHost]);

  // Host: broadcast every engine-state change.
  useEffect(() => {
    if (!isMultiplayer || !multiplayer.isHost || !game) return;
    multiplayer.broadcastGameState({ ...game, idleIds: hostIdleIds });
  }, [game, hostIdleIds, isMultiplayer, multiplayer.isHost]); // eslint-disable-line react-hooks/exhaustive-deps

  // Host: apply guest actions when it's actually that guest's turn.
  useEffect(() => {
    if (!isMultiplayer || !multiplayer.isHost) return;
    multiplayer.setOnAction((action, playerId) => {
      const g = gameRef.current;
      if (!g || !action) return;
      // Anything a guest sends comes from a tap: they're at the table.
      clearIdle(playerId);
      if (action.type === 'HOLDEM_HERE') return;
      if (action.type === 'HOLDEM_RECHARGE') {
        // A guest topping up their own stack — between hands only.
        if (!BETWEEN_HANDS.includes(g.phase) || !isValidAmount(action.amount, { min: 1, max: MAX_ADD_FUNDS })) return;
        // Functional update: two top-ups landing together must both count.
        setGame((cur) => (cur ? addChips(cur, playerId, action.amount) : cur));
        return;
      }
      if (action.type !== 'HOLDEM_ACTION') return;
      if (g.currentIndex < 0 || g.players[g.currentIndex].id !== playerId) return;
      try {
        setGame(applyAction(g, action.action));
      } catch { /* stale/illegal guest action — drop it */ }
    });
  }, [isMultiplayer, multiplayer.isHost]); // eslint-disable-line react-hooks/exhaustive-deps

  // --- QR for the host's room --------------------------------------------
  useEffect(() => {
    if (!(multiplayer.inRoom && multiplayer.isHost && multiplayer.roomCode)) {
      setQrDataUrl(null);
      return;
    }
    let cancelled = false;
    import('qrcode-generator').then((mod) => {
      if (cancelled) return;
      const qrcode = mod.default || mod;
      const qr = qrcode(0, 'M');
      qr.addData(`${window.location.origin}/?join=${multiplayer.roomCode}`);
      qr.make();
      setQrDataUrl(qr.createDataURL(5, 4));
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [multiplayer.inRoom, multiplayer.isHost, multiplayer.roomCode]);

  // --- NPC autoplay (authoritative side only) ------------------------------
  useEffect(() => {
    if (!game || !isHost) return;
    if (!BETTING_PHASES.includes(game.phase) || game.currentIndex < 0) return;
    const actor = game.players[game.currentIndex];
    if (!actor?.isNPC) return;
    const snapshotIndex = game.currentIndex;
    const snapshotPhase = game.phase;
    const timer = setTimeout(() => {
      const cur = gameRef.current;
      if (!cur || cur.currentIndex !== snapshotIndex || cur.phase !== snapshotPhase) return;
      try {
        const action = getHoldemNPCAction(cur, cur.players[cur.currentIndex].personality);
        setGame(applyAction(cur, action));
      } catch { /* NPC hit a race — the next effect pass retries */ }
    }, 900 + Math.random() * 800);
    return () => clearTimeout(timer);
  }, [game, isHost]);

  // --- The turn clock -----------------------------------------------------
  // Every human at a shared table plays on a clock: 45 seconds if they're here,
  // a few seconds if their connection has dropped. When it runs out the seat
  // checks if it can and folds if it can't, so neither a locked phone nor an
  // idle player freezes everyone else. The host's clock is the one that
  // counts; guests run the same countdown for display only. (A guest who
  // reloads mid-turn sees it start over; the host's doesn't.)
  const currentActorId = game && game.currentIndex >= 0 ? game.players[game.currentIndex]?.id : null;
  const onTheClock = Boolean(
    isMultiplayer && game && currentActorId && BETTING_PHASES.includes(game.phase)
    && !game.players[game.currentIndex].isNPC,
  );
  const idleIds = !isMultiplayer ? NO_IDS : multiplayer.isHost ? hostIdleIds : (game?.idleIds ?? NO_IDS);
  const currentActorAbsent = onTheClock && isAbsent(currentActorId);
  const shortClock = currentActorAbsent || (onTheClock && idleIds.includes(currentActorId));
  useEffect(() => {
    if (!onTheClock) {
      setTurnTimeLeft(null);
      return undefined;
    }
    const limitMs = shortClock ? AWAY_ACTION_DELAY_MS : TURN_LIMIT_MS;
    // Read off the wall clock: a tab in the background gets few timer ticks.
    const startedAt = Date.now();
    const show = () => setTurnTimeLeft(Math.max(0, Math.ceil((limitMs - (Date.now() - startedAt)) / 1000)));
    show();
    const interval = setInterval(show, 1000);
    const snapshotIndex = game.currentIndex;
    const snapshotPhase = game.phase;
    const timer = multiplayer.isHost ? setTimeout(() => {
      const cur = gameRef.current;
      if (!cur || cur.currentIndex !== snapshotIndex || cur.phase !== snapshotPhase) return;
      const canCheck = getLegalActions(cur).some((a) => a.type === HOLDEM_ACTIONS.CHECK);
      try {
        setGame(applyAction(cur, { type: canCheck ? HOLDEM_ACTIONS.CHECK : HOLDEM_ACTIONS.FOLD }));
        // Here but not playing: remember it. (A dropped player needs no
        // note — they are back on the full clock the moment they return.)
        if (!currentActorAbsent) markIdle(cur.players[snapshotIndex].id);
      } catch { /* raced a real action — nothing to do */ }
    }, limitMs) : null;
    return () => {
      clearInterval(interval);
      if (timer) clearTimeout(timer);
    };
  }, [onTheClock, shortClock, currentActorAbsent, game?.currentIndex, game?.phase, multiplayer.isHost]); // eslint-disable-line react-hooks/exhaustive-deps

  // The raise dialog belongs to the turn it was opened on. Left "open" in
  // state when that turn ends under it (the clock ran out, the link dropped),
  // it would pop up by itself the next time the action came round.
  useEffect(() => {
    setTypingSize(false);
  }, [game?.currentIndex, game?.phase, multiplayer.connectionStatus]);

  // --- Persist the solo bankroll at hand end ------------------------------
  useEffect(() => {
    if (!game || game.phase !== HOLDEM_PHASES.HAND_OVER) return;
    const me = game.players.find((p) => p.id === effectiveLocalId);
    const myResult = game.results?.perPlayer.find((r) => game.players[r.index].id === effectiveLocalId);
    if (!isMultiplayer && me) setSavedChips(me.chips);
    if (myResult) {
      if (myResult.net > 0) {
        audio?.playSuccess?.();
        haptics?.vibrate?.(HAPTIC_PATTERNS.success);
      } else if (myResult.net < 0) {
        haptics?.vibrate?.(HAPTIC_PATTERNS.fail);
      }
    }
  }, [game?.phase]); // eslint-disable-line react-hooks/exhaustive-deps

  // --- Flows ---------------------------------------------------------------
  const handleStartSolo = useCallback(() => {
    haptics?.vibrate?.(HAPTIC_PATTERNS.tap);
    const names = [];
    const players = [{ id: 'you', name: 'You', chips: savedChips > 0 ? savedChips : STARTING_CHIPS }];
    for (let i = 0; i < npcCount; i++) {
      const name = getRandomNPCName(['You', ...names]);
      names.push(name);
      players.push({
        id: `npc-${i}`, name, chips: STARTING_CHIPS, isNPC: true,
      });
    }
    let g = createHoldemGame({
      players, smallBlind: SMALL_BLIND, bigBlind: BIG_BLIND,
      buttonIndex: Math.floor(Math.random() * players.length),
    });
    g = { ...g, players: g.players.map((p) => (p.isNPC ? { ...p, personality: pickPersonality() } : p)) };
    setIsMultiplayer(false);
    setLocalId('you');
    setGame(startHand(g));
    setScreen('table');
    audio?.playShuffle?.();
  }, [npcCount, savedChips, audio, haptics]);

  const handleStartMultiplayer = useCallback(() => {
    haptics?.vibrate?.(HAPTIC_PATTERNS.tap);
    const players = multiplayer.players
      .filter((p) => p.connected !== false)
      .slice(0, MAX_PLAYERS)
      .map((p) => ({ id: p.id, name: p.name, chips: STARTING_CHIPS }));
    if (players.length < 2) return;
    chipMemoryRef.current = new Map();
    const g = createHoldemGame({
      players, smallBlind: SMALL_BLIND, bigBlind: BIG_BLIND,
      buttonIndex: Math.floor(Math.random() * players.length),
    });
    setIsMultiplayer(true);
    setLocalId(HOST_PLAYER_ID);
    setGame(startHand(g));
    setScreen('table');
    audio?.playShuffle?.();
  }, [multiplayer.players, audio, haptics]);

  // Guests flip into multiplayer mode the moment synced state arrives.
  useEffect(() => {
    if (multiplayer.gameState && !multiplayer.isHost) setIsMultiplayer(true);
  }, [multiplayer.gameState, multiplayer.isHost]);

  const act = useCallback((action) => {
    haptics?.vibrate?.(HAPTIC_PATTERNS.tap);
    if (isMultiplayer && !multiplayer.isHost) {
      multiplayer.sendAction({ type: 'HOLDEM_ACTION', action });
      return;
    }
    const g = gameRef.current;
    if (!g) return;
    clearIdle(HOST_PLAYER_ID);
    try {
      setGame(applyAction(g, action));
    } catch { /* raced an NPC timer — ignore */ }
  }, [isMultiplayer, multiplayer, haptics, clearIdle]);

  // "I'm back" after running out the clock.
  const handleImBack = useCallback(() => {
    haptics?.vibrate?.(HAPTIC_PATTERNS.tap);
    if (isMultiplayer && !multiplayer.isHost) multiplayer.sendAction({ type: 'HOLDEM_HERE' });
    else clearIdle(HOST_PLAYER_ID);
  }, [isMultiplayer, multiplayer, haptics, clearIdle]);

  const handleNextHand = useCallback(() => {
    haptics?.vibrate?.(HAPTIC_PATTERNS.tap);
    const current = gameRef.current;
    let g = current.phase === HOLDEM_PHASES.WAITING ? current : nextHand(current);
    if (isMultiplayer && multiplayer.isHost) {
      // Reseat between hands: sit out anyone who's away or gone (keeping
      // their stack on file) and deal in everyone who's here.
      for (const p of g.players) {
        if (p.id !== HOST_PLAYER_ID) chipMemoryRef.current.set(p.id, p.chips);
      }
      for (const p of [...g.players]) {
        if (isAbsent(p.id)) g = unseatPlayer(g, p.id);
      }
      for (const mp of multiplayer.players) {
        if (mp.isHost || mp.connected === false) continue;
        g = seatPlayer(g, {
          id: mp.id, name: mp.name, chips: chipMemoryRef.current.get(mp.id) ?? STARTING_CHIPS,
        });
      }
    }
    // NPCs quietly rebuy; the human uses the recharge button instead.
    g = {
      ...g,
      players: g.players.map((p) => (
        p.isNPC && p.chips === 0 ? { ...p, chips: STARTING_CHIPS, sittingOut: false } : p
      )),
    };
    if (g.players.filter((p) => p.chips > 0).length < 2) {
      // Not enough players to deal — the table idles until someone returns
      // or adds chips.
      setGame(g);
      return;
    }
    setGame(startHand(g));
    audio?.playShuffle?.();
  }, [audio, haptics, isMultiplayer, multiplayer.isHost, multiplayer.players, isAbsent]);

  const handleRecharge = useCallback((amount = STARTING_CHIPS) => {
    const g = gameRef.current;
    if (!g || !BETWEEN_HANDS.includes(g.phase)) return;
    if (isMultiplayer && !multiplayer.isHost) {
      // The host owns the table's chips — ask it.
      if (multiplayer.connectionStatus !== 'connected') return;
      multiplayer.sendAction({ type: 'HOLDEM_RECHARGE', amount });
    } else {
      setGame((cur) => (cur ? addChips(cur, effectiveLocalId, amount) : cur));
    }
    haptics?.vibrate?.(HAPTIC_PATTERNS.success);
    audio?.playSuccess?.();
  }, [audio, haptics, effectiveLocalId, isMultiplayer, multiplayer]);

  const leaveTable = useCallback(() => {
    const me = gameRef.current?.players.find((p) => p.id === effectiveLocalId);
    if (!isMultiplayer && me) setSavedChips(me.chips);
    multiplayer.leaveRoom();
    setGame(null);
    setHostIdleIds([]);
    setIsMultiplayer(false);
    setScreen('menu');
  }, [isMultiplayer, multiplayer, effectiveLocalId, setSavedChips]);

  const handleLeave = useCallback(() => {
    if (game && BETTING_PHASES.includes(game.phase) && !confirm('Leave the table?')) return;
    leaveTable();
  }, [game, leaveTable]);

  const presentCount = multiplayer.players.filter((p) => p.connected !== false).length;

  // --- Screens -------------------------------------------------------------
  if (screen === 'menu') {
    return (
      <div style={styles.centerWrap}>
        <div style={styles.menuCard}>
          <div style={{ textAlign: 'center' }}>
            <div aria-hidden style={{ fontSize: 17, letterSpacing: 10, color: 'var(--brass)', paddingLeft: 10 }}>♠♣</div>
            <div style={{ ...themeStyles?.text, fontFamily: 'var(--font-display)', fontSize: 24, letterSpacing: '0.08em', marginTop: 6 }}>
              Hold'em
            </div>
            <div style={{ ...themeStyles?.textMuted, fontSize: 13, marginTop: 2 }}>
              No-limit, blinds ${SMALL_BLIND}/${BIG_BLIND}
            </div>
          </div>
          <button onClick={() => setScreen('solo')} style={{ ...styles.menuBtn, ...themeStyles?.buttonPrimary }}>
            <span aria-hidden style={styles.menuGlyph}>♠</span>
            <div>
              <div style={{ fontWeight: 700, fontSize: 15 }}>Play Solo</div>
              <div style={{ fontSize: 11, opacity: 0.75 }}>Take on NPC opponents</div>
            </div>
          </button>
          <button onClick={() => setScreen('create')} style={{ ...styles.menuBtn, ...themeStyles?.button }}>
            <span aria-hidden style={{ ...styles.menuGlyph, color: 'var(--card-red)' }}>♥</span>
            <div>
              <div style={{ fontWeight: 700, fontSize: 15 }}>Create Room</div>
              <div style={{ fontSize: 11, opacity: 0.75 }}>Host a table your friends can join</div>
            </div>
          </button>
          <button onClick={() => setScreen('join')} style={{ ...styles.menuBtn, ...themeStyles?.button }}>
            <span aria-hidden style={styles.menuGlyph}>♣</span>
            <div>
              <div style={{ fontWeight: 700, fontSize: 15 }}>Join Room</div>
              <div style={{ fontSize: 11, opacity: 0.75 }}>Enter a room code</div>
            </div>
          </button>
        </div>
      </div>
    );
  }

  if (screen === 'solo') {
    return (
      <div style={styles.centerWrap}>
        <div style={styles.menuCard}>
          <div style={{ ...themeStyles?.text, fontFamily: 'var(--font-display)', fontSize: 20, letterSpacing: '0.05em', textAlign: 'center' }}>
            Table Setup
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
            <span style={{ ...themeStyles?.textMuted, fontSize: 11, letterSpacing: '0.2em', fontWeight: 600 }}>OPPONENTS</span>
            <div style={{ display: 'flex', gap: 6 }}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  onClick={() => setNpcCount(n)}
                  style={{
                    ...styles.countBtn,
                    ...themeStyles?.button,
                    ...(npcCount === n ? styles.countActive : {}),
                  }}
                  aria-pressed={npcCount === n}
                >
                  {n}
                </button>
              ))}
            </div>
            <span style={{ ...themeStyles?.textMuted, fontSize: 11 }}>
              Your bankroll: <span className="display-num" style={{ color: 'var(--brass)' }}>${savedChips > 0 ? savedChips : STARTING_CHIPS}</span>
            </span>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={() => setScreen('menu')} style={{ ...styles.actionBtn, ...themeStyles?.button }}>
              Back
            </button>
            <button onClick={handleStartSolo} style={{ ...styles.actionBtn, ...themeStyles?.buttonPrimary, flex: 1 }}>
              Deal Me In
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (screen === 'create' || screen === 'join') {
    return (
      <div style={styles.centerWrap}>
        <div style={styles.menuCard}>
          <div style={{ ...themeStyles?.text, fontSize: 16, fontWeight: 600, textAlign: 'center' }}>
            {screen === 'create' ? 'Create Room' : 'Join Room'}
          </div>
          <input
            type="text"
            placeholder="Your name"
            value={playerName}
            onChange={(e) => setPlayerName(e.target.value)}
            style={{ ...themeStyles?.input, width: '100%', minHeight: 44 }}
            maxLength={15}
            autoFocus
          />
          {screen === 'join' && (
            <input
              type="text"
              placeholder="Room code (e.g. HE-A3K9)"
              aria-label="Room code"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              style={{ ...themeStyles?.input, width: '100%', minHeight: 44, letterSpacing: 2, textAlign: 'center' }}
              maxLength={9}
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
            />
          )}
          {multiplayer.error && (
            <div style={styles.errorMsg} role="alert">{multiplayer.error}</div>
          )}
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              onClick={() => { setScreen('menu'); multiplayer.leaveRoom(); }}
              style={{ ...styles.actionBtn, ...themeStyles?.button }}
            >
              Back
            </button>
            <button
              onClick={() => (screen === 'create'
                ? multiplayer.createRoom(playerName.trim())
                : multiplayer.joinRoom(joinCode.trim(), playerName.trim()))}
              disabled={multiplayer.isConnecting || !playerName.trim() || (screen === 'join' && !joinCode.trim())}
              style={{
                ...styles.actionBtn,
                ...themeStyles?.buttonPrimary,
                flex: 1,
                opacity: (multiplayer.isConnecting || !playerName.trim()) ? 0.4 : 1,
              }}
            >
              {multiplayer.isConnecting ? 'Connecting...' : (screen === 'create' ? 'Create' : 'Join')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Lost the table for good (removed, host closed it, or reconnecting gave up)
  if (multiplayer.inRoom && multiplayer.connectionStatus === 'disconnected' && screen !== 'table') {
    return (
      <div style={styles.centerWrap}>
        <div style={styles.menuCard}>
          <div style={styles.errorMsg} role="alert">
            {multiplayer.error || 'Disconnected from the table.'}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {multiplayer.canRetry && (
              <button onClick={multiplayer.retry} style={{ ...styles.actionBtn, ...themeStyles?.buttonPrimary, flex: 1 }}>
                Try Again
              </button>
            )}
            <button onClick={leaveTable} style={{ ...styles.actionBtn, ...themeStyles?.button, flex: 1 }}>
              Back
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (screen === 'room') {
    return (
      <div style={styles.centerWrap}>
        <div style={styles.menuCard}>
          <div style={{ ...themeStyles?.text, fontSize: 14, fontWeight: 600, textAlign: 'center' }}>
            {multiplayer.isHost ? 'Your Table' : 'Joined Table'}
          </div>
          {multiplayer.connectionStatus === 'reconnecting' && (
            <div style={{ ...themeStyles?.textMuted, fontSize: 12, textAlign: 'center' }} role="status">
              Reconnecting to the host…
            </div>
          )}
          {multiplayer.isHost && !multiplayer.signalingUp && (
            <div style={{ ...themeStyles?.textMuted, fontSize: 12, textAlign: 'center' }} role="status">
              Reconnecting to the server — new players can join again in a moment.
            </div>
          )}
          <button
            type="button"
            style={styles.codeBtn}
            onClick={() => {
              navigator.clipboard?.writeText(multiplayer.roomCode).catch(() => {});
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
            aria-label={`Copy room code ${multiplayer.roomCode}`}
          >
            <span style={{ ...themeStyles?.textMuted, fontSize: 10, letterSpacing: '0.24em', fontWeight: 600 }}>ROOM CODE</span>
            <span className="display-num" style={{ ...themeStyles?.textAccent, fontSize: 34, letterSpacing: 6 }}>
              {multiplayer.roomCode}
            </span>
            <span style={{ ...themeStyles?.textMuted, fontSize: 11 }}>{copied ? 'Copied!' : 'Tap to copy'}</span>
          </button>
          {qrDataUrl && (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
              <img src={qrDataUrl} alt={`QR code to join room ${multiplayer.roomCode}`} style={styles.qrImg} />
              <span style={{ ...themeStyles?.textMuted, fontSize: 11 }}>Scan to join</span>
            </div>
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ ...themeStyles?.textMuted, fontSize: 11 }}>
              Players ({multiplayer.players.length}/{MAX_PLAYERS})
            </span>
            {multiplayer.players.map((p) => (
              <div
                key={p.id}
                style={{ ...styles.playerBadge, ...themeStyles?.playerBadge, opacity: p.connected === false ? 0.55 : 1 }}
              >
                <span>{p.name}</span>
                {p.isHost && <span style={{ fontSize: 10, opacity: 0.6 }}>(Host)</span>}
                {p.id === multiplayer.myPlayerId && !p.isHost && <span style={{ fontSize: 10, opacity: 0.6 }}>(You)</span>}
                {p.connected === false && <span style={{ fontSize: 10, opacity: 0.8 }}>reconnecting…</span>}
                {multiplayer.isHost && !p.isHost && (
                  <button
                    onClick={() => multiplayer.kickPlayer(p.id)}
                    className="tap-target"
                    style={styles.kickBtn}
                    aria-label={`Remove ${p.name}`}
                  >
                    ×
                  </button>
                )}
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {multiplayer.isHost ? (
              <button
                onClick={handleStartMultiplayer}
                disabled={presentCount < 2}
                style={{
                  ...styles.actionBtn,
                  ...themeStyles?.buttonPrimary,
                  flex: 1,
                  opacity: presentCount < 2 ? 0.4 : 1,
                }}
              >
                {presentCount < 2 ? 'Waiting for players...' : 'Start Game'}
              </button>
            ) : (
              <div style={{ ...themeStyles?.textMuted, fontSize: 13, textAlign: 'center', flex: 1, padding: '12px 0' }}>
                Waiting for host to start...
              </div>
            )}
            <button onClick={leaveTable} style={{ ...styles.actionBtn, ...themeStyles?.buttonDanger }}>
              Leave
            </button>
          </div>
        </div>
      </div>
    );
  }

  // --- Table ----------------------------------------------------------------
  if (!game) return null;

  const myIndex = game.players.findIndex((p) => p.id === effectiveLocalId);
  const me = myIndex >= 0 ? game.players[myIndex] : null;
  const linkStatus = isMultiplayer ? multiplayer.connectionStatus : 'connected';
  const isMySeatsTurn = game.currentIndex === myIndex && BETTING_PHASES.includes(game.phase);
  // A guest whose link is down can't reach the host; buttons would do nothing.
  const isMyTurn = isMySeatsTurn && linkStatus === 'connected';
  // ...so what stays on screen is dimmed and taken out of reach until the
  // link is back (or for good, once the table has closed). The row is keyed
  // on the link too: remounting it closes an add-funds dialog that was open
  // when the link dropped, which would otherwise be stranded under the dimming.
  const frozen = linkStatus === 'connected' ? {} : { inert: '', style: { opacity: 0.45, pointerEvents: 'none' } };
  const legal = isMyTurn ? getLegalActions(game) : [];
  const handOver = game.phase === HOLDEM_PHASES.HAND_OVER;
  const betweenHands = BETWEEN_HANDS.includes(game.phase);
  // In a room the next hand reseats from who's actually here, so a guest who
  // was sat out while away (leaving the host alone at the table) can be dealt
  // back in as soon as they return.
  const canDeal = isMultiplayer
    ? multiplayer.players.filter((p) => p.connected !== false).length >= 2
    : game.players.length >= 2;
  const showAll = handOver && game.results?.perPlayer.some((r) => r.handName);
  const currentActor = game.currentIndex >= 0 ? game.players[game.currentIndex] : null;
  const resultFor = (i) => (handOver ? game.results?.perPlayer.find((r) => r.index === i) : null);

  const callEntry = legal.find((a) => a.type === HOLDEM_ACTIONS.CALL);
  const betEntry = legal.find((a) => a.type === HOLDEM_ACTIONS.BET);
  const raiseEntry = legal.find((a) => a.type === HOLDEM_ACTIONS.RAISE);
  const sizeEntry = betEntry || raiseEntry;

  // Bet-size presets: min, half pot, full pot, all-in — clamped and deduped.
  const sizePresets = sizeEntry ? (() => {
    const potNow = game.pot + (callEntry?.amount || 0);
    const base = betEntry ? 0 : game.currentBet;
    const targets = [
      { label: 'Min', total: sizeEntry.min },
      { label: '½ Pot', total: base + Math.round(potNow / 2) },
      { label: 'Pot', total: base + potNow },
      { label: 'All-in', total: sizeEntry.max },
    ];
    const seen = new Set();
    return targets
      .map((t) => ({ ...t, total: Math.max(sizeEntry.min, Math.min(sizeEntry.max, Math.round(t.total))) }))
      .filter((t) => (seen.has(t.total) ? false : seen.add(t.total)));
  })() : [];

  return (
    <div className="bj-shell" style={styles.container}>
      {/* Opponents — pinned top */}
      <div className="bj-top" style={styles.topZone}>
        <div style={styles.tableBar}>
          <button onClick={handleLeave} style={{ ...styles.smallBtn, ...themeStyles?.button }} aria-label="Back to lobby">
            ‹ Lobby
          </button>
          <span style={{ ...themeStyles?.textMuted, fontSize: 11 }}>
            {linkStatus === 'reconnecting' ? 'Reconnecting…'
              : linkStatus === 'disconnected' ? 'Disconnected'
                : PHASE_LABELS[game.phase] || ''}
            {isMultiplayer && multiplayer.roomCode ? ` · ${multiplayer.roomCode}` : ''}
          </span>
          <span style={{ ...themeStyles?.textMuted, fontSize: 11, display: 'flex', gap: 8 }}>
            <span>Blinds ${game.smallBlind}/${game.bigBlind}</span>
            {turnTimeLeft !== null && linkStatus === 'connected' && (
              <span
                className="display-num"
                style={{ fontWeight: 700, minWidth: 22, textAlign: 'right', color: turnTimeLeft <= 10 ? 'var(--loss)' : 'var(--warn)' }}
                title="Time left to act"
              >
                {turnTimeLeft}s
              </span>
            )}
          </span>
        </div>
        <div style={styles.opponentsRow}>
          {game.players.map((p, i) => (
            i === myIndex ? null : (
              <Seat
                key={p.id ?? i}
                player={p}
                isCurrent={i === game.currentIndex}
                isButton={i === game.buttonIndex}
                isLocal={false}
                isAway={isMultiplayer && !p.isNPC && (isAbsent(p.id) || idleIds.includes(p.id))}
                showCards={showAll && !p.folded}
                result={resultFor(i)}
                themeStyles={themeStyles}
              />
            )
          ))}
        </div>
      </div>

      {/* Board — middle */}
      <div className="bj-middle" style={styles.middleZone}>
        <div style={styles.potRow}>
          <span style={{ ...themeStyles?.textMuted, fontSize: 10, letterSpacing: '0.22em', fontWeight: 600 }}>POT</span>
          <span className="display-num" style={{ ...themeStyles?.textAccent, fontSize: 26 }}>${game.pot}</span>
        </div>
        <div style={styles.boardRow}>
          {[0, 1, 2, 3, 4].map((i) => (
            game.community[i]
              ? <CardGlyph key={game.community[i].id ?? i} card={game.community[i]} width={52} />
              : <div key={`b-${i}`} style={styles.boardSlot} />
          ))}
        </div>
        {linkStatus === 'disconnected' && (
          <div style={styles.lostBox} role="alert">
            <div style={{ ...themeStyles?.text, fontSize: 14, fontWeight: 600, textAlign: 'center' }}>
              {multiplayer.error || 'Disconnected from the table.'}
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
              {multiplayer.canRetry && (
                <button onClick={multiplayer.retry} style={{ ...styles.actionBtn, ...themeStyles?.buttonPrimary }}>
                  Try Again
                </button>
              )}
              <button onClick={leaveTable} style={{ ...styles.actionBtn, ...themeStyles?.button }}>
                Return to Lobby
              </button>
            </div>
          </div>
        )}
        {linkStatus === 'connected' && me && idleIds.includes(me.id) && (
          <div style={styles.lostBox} role="status">
            <div style={{ ...themeStyles?.text, fontSize: 14, fontWeight: 600, textAlign: 'center' }}>
              You ran out of time
            </div>
            <div style={{ ...themeStyles?.textMuted, fontSize: 12, textAlign: 'center' }}>
              Your seat checks or folds for you until you’re back.
            </div>
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <button onClick={handleImBack} style={{ ...styles.actionBtn, ...themeStyles?.buttonPrimary }}>
                I’m back
              </button>
            </div>
          </div>
        )}
        <div style={styles.messageArea} aria-live="polite">
          {isMultiplayer && !me && linkStatus !== 'disconnected' ? (
            <span style={{ ...themeStyles?.textMuted, fontSize: 13 }}>
              You’re in — you’ll be dealt in on the next hand.
            </span>
          ) : handOver && game.results ? (
            <div style={{ textAlign: 'center', animation: 'slideUp 0.25s ease-out' }}>
              <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--gold)' }}>
                {(() => {
                  const names = game.results.winners.length > 0
                    ? game.results.winners.map((i) => game.players[i].name)
                    : [game.players[game.results.perPlayer.find((r) => r.payout > 0)?.index]?.name];
                  const label = names.join(' & ');
                  const verb = names.length > 1 || label === 'You' ? 'take' : 'takes';
                  return `${label} ${verb} the pot`;
                })()}
              </span>
              {game.results.winners.length > 0 && game.results.perPlayer.find((r) => r.index === game.results.winners[0])?.handName && (
                <div style={{ ...themeStyles?.textMuted, fontSize: 12, marginTop: 2 }}>
                  {game.results.perPlayer.find((r) => r.index === game.results.winners[0]).handName}
                </div>
              )}
            </div>
          ) : game.phase === HOLDEM_PHASES.WAITING ? (
            <span style={{ ...themeStyles?.textMuted, fontSize: 13 }}>
              {game.players.filter((p) => p.chips > 0).length < 2
                ? 'Waiting for another player with chips…'
                : 'Ready for the next hand.'}
            </span>
          ) : currentActor && !isMySeatsTurn && linkStatus !== 'disconnected' ? (
            <span style={{ ...themeStyles?.textMuted, fontSize: 13 }}>
              {currentActor.name} is thinking...
            </span>
          ) : null}
        </div>
      </div>

      {/* My seat + actions — pinned bottom */}
      <div className="bj-bottom" style={styles.bottomZone}>
        {me && (
          <div style={styles.mySeatRow}>
            <div style={{ display: 'flex', gap: 5 }}>
              {me.hole.length === 2
                ? me.hole.map((c, i) => <CardGlyph key={c.id ?? i} card={c} width={58} dim={me.folded} />)
                : [0, 1].map((i) => <CardGlyph key={i} faceDown width={58} />)}
            </div>
            <div style={styles.myInfo}>
              <span style={{ ...themeStyles?.text, fontSize: 13, fontWeight: 600 }}>
                {me.name}
                {myIndex === game.buttonIndex && <span aria-label="Dealer button" style={{ ...seatStyles.buttonBadge, marginLeft: 6 }}>D</span>}
              </span>
              <span className="display-num" style={{ ...themeStyles?.textAccent, fontSize: 18 }}>${me.chips}</span>
              {me.betThisStreet > 0 && (
                <span style={{ ...themeStyles?.textMuted, fontSize: 11 }}>In for ${me.betThisStreet}</span>
              )}
              {(() => {
                const r = resultFor(myIndex);
                return r ? (
                  <span style={{
                    fontSize: 12,
                    fontWeight: 700,
                    color: r.net > 0 ? 'var(--win)' : r.net < 0 ? 'var(--loss)' : 'var(--neutral)',
                  }}>
                    {r.net > 0 ? `+$${r.net}` : r.net < 0 ? `-$${Math.abs(r.net)}` : 'Push'}
                  </span>
                ) : null;
              })()}
            </div>
          </div>
        )}

        {betweenHands ? (
          <div key={linkStatus === 'connected' ? 'live' : 'frozen'} {...frozen} style={{ ...styles.actionsRow, ...frozen.style }}>
            {me && (
              <AddFundsButton
                onAdd={handleRecharge}
                defaultAmount={STARTING_CHIPS}
                style={{ ...styles.actionBtn, ...(me.chips === 0 ? themeStyles?.buttonPrimary : themeStyles?.button) }}
                themeStyles={themeStyles}
              />
            )}
            {isHost ? (
              <button
                onClick={handleNextHand}
                disabled={!canDeal}
                style={{ ...styles.actionBtn, ...themeStyles?.buttonPrimary, flex: 1, maxWidth: 260, opacity: canDeal ? 1 : 0.4 }}
              >
                {!canDeal ? 'Waiting for players…' : handOver ? 'Next Hand' : 'Deal'}
              </button>
            ) : linkStatus !== 'disconnected' ? (
              <span style={{ ...themeStyles?.textMuted, fontSize: 13, padding: '12px 0' }}>
                Waiting for host...
              </span>
            ) : null}
          </div>
        ) : isMyTurn ? (
          <>
            <div style={styles.actionsRow}>
              <button onClick={() => act({ type: HOLDEM_ACTIONS.FOLD })} style={{ ...styles.actionBtn, ...themeStyles?.button }}>
                Fold
              </button>
              {legal.some((a) => a.type === HOLDEM_ACTIONS.CHECK) && (
                <button onClick={() => act({ type: HOLDEM_ACTIONS.CHECK })} style={{ ...styles.actionBtn, ...themeStyles?.buttonPrimary, flex: 1 }}>
                  Check
                </button>
              )}
              {callEntry && (
                <button onClick={() => act({ type: HOLDEM_ACTIONS.CALL })} style={{ ...styles.actionBtn, ...themeStyles?.buttonPrimary, flex: 1 }}>
                  Call ${callEntry.amount}
                </button>
              )}
            </div>
            {sizePresets.length > 0 && (
              <div style={styles.sizesRow}>
                <span style={{ ...themeStyles?.textMuted, fontSize: 10, letterSpacing: '0.16em', fontWeight: 600, alignSelf: 'center' }}>
                  {betEntry ? 'BET' : 'RAISE TO'}
                </span>
                {sizePresets.map((t) => (
                  <button
                    key={t.label}
                    onClick={() => act({ type: (betEntry ? HOLDEM_ACTIONS.BET : HOLDEM_ACTIONS.RAISE), amount: t.total })}
                    style={{ ...styles.sizeBtn, ...themeStyles?.button }}
                  >
                    {t.label} <span className="display-num" style={{ color: 'var(--brass-bright)' }}>${t.total}</span>
                  </button>
                ))}
                {sizeEntry.max > sizeEntry.min && (
                  <button
                    onClick={() => setTypingSize(true)}
                    style={{ ...styles.sizeBtn, ...themeStyles?.button }}
                    aria-haspopup="dialog"
                    aria-label={betEntry ? 'Type a custom bet' : 'Type a custom raise'}
                  >
                    Custom
                  </button>
                )}
              </div>
            )}
            {typingSize && sizeEntry && (
              <AmountDialog
                title={betEntry ? 'Your bet' : 'Raise to'}
                hint={`Between $${sizeEntry.min.toLocaleString('en-US')} and $${sizeEntry.max.toLocaleString('en-US')}.`}
                min={sizeEntry.min}
                max={sizeEntry.max}
                presets={sizePresets.map((t) => ({ label: `${t.label} · $${t.total}`, value: t.total }))}
                confirmLabel={betEntry ? 'Bet' : 'Raise to'}
                onConfirm={(amount) => act({ type: (betEntry ? HOLDEM_ACTIONS.BET : HOLDEM_ACTIONS.RAISE), amount })}
                onClose={() => setTypingSize(false)}
                themeStyles={themeStyles}
              />
            )}
          </>
        ) : (
          <div style={{ ...styles.actionsRow, minHeight: 52 }}>
            <span style={{ ...themeStyles?.textMuted, fontSize: 12 }}>
              {me?.folded ? 'Folded — sit tight'
                : isMySeatsTurn ? (linkStatus === 'reconnecting' ? 'Your turn — reconnecting…' : '')
                : currentActor && linkStatus !== 'disconnected' ? `Waiting for ${currentActor.name}...` : ''}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

const seatStyles = {
  seat: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 4,
    padding: '7px 10px',
    borderRadius: 12,
    background: 'var(--surface)',
    border: '1px solid var(--line)',
    minWidth: 92,
    transition: 'box-shadow 0.2s, background 0.2s',
  },
  seatActive: {
    background: 'var(--brass-faint)',
    boxShadow: '0 0 0 2px var(--brass-soft)',
  },
  nameRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 5,
  },
  buttonBadge: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: 15,
    height: 15,
    borderRadius: '50%',
    background: 'var(--brass)',
    color: '#1c1608',
    fontSize: 9,
    fontWeight: 800,
  },
  chipsRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
  },
  betChip: {
    fontSize: 10,
    fontWeight: 700,
    color: 'var(--gold)',
    background: 'color-mix(in srgb, var(--gold) 14%, transparent)',
    borderRadius: 6,
    padding: '1px 6px',
  },
};

const styles = {
  container: {
    display: 'flex',
    flexDirection: 'column',
    flex: 1,
    height: 0,
    width: '100%',
    overflow: 'hidden',
  },
  topZone: { flexShrink: 0 },
  middleZone: {
    flex: 1,
    overflowY: 'auto',
    minHeight: 0,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    padding: '8px 8px',
  },
  bottomZone: { flexShrink: 0, borderTop: '1px solid var(--line)' },
  centerWrap: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
    padding: '20px 16px',
    overflowY: 'auto',
  },
  menuCard: {
    display: 'flex',
    flexDirection: 'column',
    gap: 12,
    width: '100%',
    maxWidth: 340,
  },
  menuBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    padding: '14px 16px',
    borderRadius: 14,
    border: 'none',
    cursor: 'pointer',
    textAlign: 'left',
    transition: 'all 0.15s',
    fontSize: 14,
  },
  menuGlyph: {
    fontSize: 22,
    width: 28,
    textAlign: 'center',
    flexShrink: 0,
  },
  countBtn: {
    width: 44,
    height: 44,
    borderRadius: 10,
    fontSize: 16,
    fontWeight: 700,
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  countActive: {
    boxShadow: '0 0 0 1px var(--brass-soft)',
    background: 'var(--brass-faint)',
    color: 'var(--brass-bright)',
  },
  actionBtn: {
    minHeight: 44,
    padding: '12px 20px',
    borderRadius: 12,
    fontSize: 14,
    fontWeight: 700,
    cursor: 'pointer',
    border: 'none',
  },
  smallBtn: {
    padding: '6px 10px',
    borderRadius: 9,
    fontSize: 11.5,
    fontWeight: 600,
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  },
  errorMsg: {
    fontSize: 13,
    color: 'var(--danger-text)',
    textAlign: 'center',
    padding: '6px 12px',
    background: 'var(--danger-bg)',
    borderRadius: 8,
  },
  codeBtn: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 2,
    padding: '12px 0',
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    color: 'inherit',
    fontFamily: 'inherit',
    width: '100%',
  },
  qrImg: {
    width: 148,
    height: 148,
    borderRadius: 10,
    background: '#fff',
    imageRendering: 'pixelated',
  },
  playerBadge: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    padding: '8px 12px',
    borderRadius: 10,
    fontSize: 14,
  },
  tableBar: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    padding: '6px 12px',
  },
  opponentsRow: {
    display: 'flex',
    gap: 8,
    justifyContent: 'center',
    flexWrap: 'wrap',
    padding: '2px 8px 8px',
  },
  potRow: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 0,
  },
  boardRow: {
    display: 'flex',
    gap: 6,
    justifyContent: 'center',
  },
  boardSlot: {
    width: 52,
    height: 73,
    borderRadius: 8,
    border: '2px dashed var(--line-strong)',
    background: 'var(--surface)',
  },
  kickBtn: {
    background: 'none',
    border: 'none',
    fontSize: 18,
    cursor: 'pointer',
    opacity: 0.5,
    marginLeft: 'auto',
    color: 'inherit',
  },
  lostBox: {
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
    padding: '14px 16px',
    margin: '0 12px',
    borderRadius: 12,
    background: 'var(--danger-bg)',
    border: '1px solid var(--danger-line)',
  },
  messageArea: {
    minHeight: 40,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mySeatRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    padding: '10px 16px 4px',
  },
  myInfo: {
    display: 'flex',
    flexDirection: 'column',
    gap: 2,
  },
  actionsRow: {
    display: 'flex',
    gap: 8,
    justifyContent: 'center',
    alignItems: 'center',
    padding: '8px 16px',
    flexWrap: 'wrap',
  },
  sizesRow: {
    display: 'flex',
    gap: 6,
    justifyContent: 'center',
    flexWrap: 'wrap',
    padding: '0 16px 12px',
  },
  sizeBtn: {
    minHeight: 44,
    padding: '9px 12px',
    borderRadius: 10,
    fontSize: 12,
    fontWeight: 600,
    cursor: 'pointer',
  },
};

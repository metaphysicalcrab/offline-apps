import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  HOLDEM_PHASES, HOLDEM_ACTIONS,
  createHoldemGame, startHand, nextHand, getLegalActions, applyAction,
} from '../game/holdem.js';
import { getHoldemNPCAction, NPC_PERSONALITIES } from '../game/holdemNpc.js';
import { getRandomNPCName } from '../game/npcPlayer.js';
import { useMultiplayer } from '../hooks/useMultiplayer.js';
import { useLocalStorage } from '../hooks/useLocalStorage.js';
import { STORAGE_KEYS, HAPTIC_PATTERNS } from '../constants.js';
import CardGlyph from './CardGlyph.jsx';

const SMALL_BLIND = 5;
const BIG_BLIND = 10;
const STARTING_CHIPS = 1000;
const BETTING_PHASES = [
  HOLDEM_PHASES.PREFLOP, HOLDEM_PHASES.FLOP, HOLDEM_PHASES.TURN, HOLDEM_PHASES.RIVER,
];
const PHASE_LABELS = {
  [HOLDEM_PHASES.PREFLOP]: 'Pre-flop',
  [HOLDEM_PHASES.FLOP]: 'Flop',
  [HOLDEM_PHASES.TURN]: 'Turn',
  [HOLDEM_PHASES.RIVER]: 'River',
  [HOLDEM_PHASES.HAND_OVER]: 'Hand over',
};

const pickPersonality = () => NPC_PERSONALITIES[Math.floor(Math.random() * NPC_PERSONALITIES.length)];

function Seat({ player, isCurrent, isButton, isLocal, showCards, result, themeStyles }) {
  const status = player.folded ? 'Folded'
    : player.sittingOut ? 'Out'
      : player.allIn ? 'All-in'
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
  const [screen, setScreen] = useState(initialJoinCode ? 'join' : 'menu'); // menu | solo | create | join | room | table
  const [isMultiplayer, setIsMultiplayer] = useState(false);
  const [localId, setLocalId] = useState('you');
  const [game, setGame] = useState(null);
  const [npcCount, setNpcCount] = useState(2);
  const [playerName, setPlayerName] = useState('');
  const [joinCode, setJoinCode] = useState(initialJoinCode || '');
  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState(null);

  const gameRef = useRef(game);
  gameRef.current = game;

  const isHost = !isMultiplayer || multiplayer.isHost;
  const guestId = isMultiplayer && !multiplayer.isHost ? multiplayer.myPeerId : null;
  const effectiveLocalId = guestId || localId;

  // --- Room state routing -------------------------------------------------
  useEffect(() => {
    if (multiplayer.isConnected && multiplayer.roomCode && screen !== 'table') setScreen('room');
  }, [multiplayer.isConnected, multiplayer.roomCode]); // eslint-disable-line react-hooks/exhaustive-deps

  // Guest: any synced state puts us at the table.
  useEffect(() => {
    if (isMultiplayerRefSafe() && !multiplayer.isHost && multiplayer.gameState) {
      setGame(multiplayer.gameState);
      setScreen('table');
    }
    function isMultiplayerRefSafe() { return multiplayer.isConnected || multiplayer.gameState; }
  }, [multiplayer.gameState, multiplayer.isHost, multiplayer.isConnected]);

  // Host: broadcast every engine-state change.
  useEffect(() => {
    if (!isMultiplayer || !multiplayer.isHost || !game) return;
    multiplayer.broadcastGameState(game);
  }, [game, isMultiplayer, multiplayer.isHost]); // eslint-disable-line react-hooks/exhaustive-deps

  // Host: apply guest actions when it's actually that guest's turn.
  useEffect(() => {
    if (!isMultiplayer || !multiplayer.isHost) return;
    multiplayer.setOnAction((action, peerId) => {
      const g = gameRef.current;
      if (!g || action.type !== 'HOLDEM_ACTION') return;
      if (g.currentIndex < 0 || g.players[g.currentIndex].id !== peerId) return;
      try {
        setGame(applyAction(g, action.action));
      } catch { /* stale/illegal guest action — drop it */ }
    });
  }, [isMultiplayer, multiplayer.isHost]); // eslint-disable-line react-hooks/exhaustive-deps

  // --- QR for the host's room --------------------------------------------
  useEffect(() => {
    if (!(multiplayer.isConnected && multiplayer.isHost && multiplayer.roomCode)) {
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
  }, [multiplayer.isConnected, multiplayer.isHost, multiplayer.roomCode]);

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
    const players = multiplayer.players.map((p) => ({
      id: p.isHost ? 'host' : p.id,
      name: p.name,
      chips: STARTING_CHIPS,
    }));
    if (players.length < 2) return;
    const g = createHoldemGame({
      players, smallBlind: SMALL_BLIND, bigBlind: BIG_BLIND,
      buttonIndex: Math.floor(Math.random() * players.length),
    });
    setIsMultiplayer(true);
    setLocalId('host');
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
    try {
      setGame(applyAction(g, action));
    } catch { /* raced an NPC timer — ignore */ }
  }, [isMultiplayer, multiplayer, haptics]);

  const handleNextHand = useCallback(() => {
    haptics?.vibrate?.(HAPTIC_PATTERNS.tap);
    let g = nextHand(gameRef.current);
    // NPCs quietly rebuy; the human uses the recharge button instead.
    g = {
      ...g,
      players: g.players.map((p) => (
        p.isNPC && p.chips === 0 ? { ...p, chips: STARTING_CHIPS, sittingOut: false } : p
      )),
    };
    if (g.players.filter((p) => p.chips > 0).length < 2) {
      setGame(g);
      return;
    }
    setGame(startHand(g));
    audio?.playShuffle?.();
  }, [audio, haptics]);

  const handleRecharge = useCallback(() => {
    haptics?.vibrate?.(HAPTIC_PATTERNS.success);
    audio?.playSuccess?.();
    const g = gameRef.current;
    if (!g) return;
    setGame({
      ...g,
      players: g.players.map((p) => (
        p.id === effectiveLocalId ? { ...p, chips: p.chips + STARTING_CHIPS, sittingOut: false } : p
      )),
    });
  }, [audio, haptics, effectiveLocalId]);

  const handleLeave = useCallback(() => {
    if (game && BETTING_PHASES.includes(game.phase) && !confirm('Leave the table?')) return;
    const me = game?.players.find((p) => p.id === effectiveLocalId);
    if (!isMultiplayer && me) setSavedChips(me.chips);
    multiplayer.leaveRoom();
    setGame(null);
    setIsMultiplayer(false);
    setScreen('menu');
  }, [game, isMultiplayer, multiplayer, effectiveLocalId, setSavedChips]);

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
            style={{ ...themeStyles?.input, width: '100%' }}
            maxLength={15}
            autoFocus
          />
          {screen === 'join' && (
            <input
              type="text"
              placeholder="Room code (e.g. HE-A3K9)"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              style={{ ...themeStyles?.input, width: '100%', letterSpacing: 2, textAlign: 'center' }}
              maxLength={7}
            />
          )}
          {multiplayer.error && (
            <div style={styles.errorMsg}>{multiplayer.error}</div>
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

  if (screen === 'room') {
    return (
      <div style={styles.centerWrap}>
        <div style={styles.menuCard}>
          <div style={{ ...themeStyles?.text, fontSize: 14, fontWeight: 600, textAlign: 'center' }}>
            {multiplayer.isHost ? 'Your Table' : 'Joined Table'}
          </div>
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
              Players ({multiplayer.players.length}/6)
            </span>
            {multiplayer.players.map((p, i) => (
              <div key={i} style={{ ...styles.playerBadge, ...themeStyles?.playerBadge }}>
                <span>{p.name}</span>
                {p.isHost && <span style={{ fontSize: 10, opacity: 0.6 }}>(Host)</span>}
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {multiplayer.isHost ? (
              <button
                onClick={handleStartMultiplayer}
                disabled={multiplayer.players.length < 2}
                style={{
                  ...styles.actionBtn,
                  ...themeStyles?.buttonPrimary,
                  flex: 1,
                  opacity: multiplayer.players.length < 2 ? 0.4 : 1,
                }}
              >
                {multiplayer.players.length < 2 ? 'Waiting for players...' : 'Start Game'}
              </button>
            ) : (
              <div style={{ ...themeStyles?.textMuted, fontSize: 13, textAlign: 'center', flex: 1, padding: '12px 0' }}>
                Waiting for host to start...
              </div>
            )}
            <button onClick={handleLeave} style={{ ...styles.actionBtn, ...themeStyles?.buttonDanger }}>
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
  const isMyTurn = game.currentIndex === myIndex && BETTING_PHASES.includes(game.phase);
  const legal = isMyTurn ? getLegalActions(game) : [];
  const handOver = game.phase === HOLDEM_PHASES.HAND_OVER;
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
            {PHASE_LABELS[game.phase] || ''}
            {isMultiplayer && multiplayer.roomCode ? ` · ${multiplayer.roomCode}` : ''}
          </span>
          <span style={{ ...themeStyles?.textMuted, fontSize: 11 }}>
            Blinds ${game.smallBlind}/${game.bigBlind}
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
        <div style={styles.messageArea} aria-live="polite">
          {handOver && game.results ? (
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
          ) : currentActor && !isMyTurn ? (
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

        {handOver ? (
          <div style={styles.actionsRow}>
            {me && me.chips === 0 && (
              <button onClick={handleRecharge} style={{ ...styles.actionBtn, ...themeStyles?.button }}>
                ＋ Add ${STARTING_CHIPS}
              </button>
            )}
            {isHost ? (
              <button onClick={handleNextHand} style={{ ...styles.actionBtn, ...themeStyles?.buttonPrimary, flex: 1, maxWidth: 260 }}>
                Next Hand
              </button>
            ) : (
              <span style={{ ...themeStyles?.textMuted, fontSize: 13, padding: '12px 0' }}>
                Waiting for host...
              </span>
            )}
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
              </div>
            )}
          </>
        ) : (
          <div style={{ ...styles.actionsRow, minHeight: 52 }}>
            <span style={{ ...themeStyles?.textMuted, fontSize: 12 }}>
              {me?.folded ? 'Folded — sit tight' : currentActor ? `Waiting for ${currentActor.name}...` : ''}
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
    padding: '9px 12px',
    borderRadius: 10,
    fontSize: 12,
    fontWeight: 600,
    cursor: 'pointer',
  },
};

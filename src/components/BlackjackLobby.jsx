import React, { useState, useEffect } from 'react';
import { getRandomNPCName } from '../game/npcPlayer.js';
import { MAX_PLAYERS } from '../game/room.js';
import BlackjackTableRules from './BlackjackTableRules.jsx';
import BlackjackPractice from './BlackjackPractice.jsx';
import BlackjackStats from './BlackjackStats.jsx';

export default function BlackjackLobby({
  multiplayer,
  onStartSolo,
  onStartMultiplayer,
  themeStyles,
  initialJoinCode = null,
  game,
  audio,
  haptics,
}) {
  // Guest: auto-transition when host starts the game
  useEffect(() => {
    if (!multiplayer.isHost && multiplayer.gameState) {
      onStartMultiplayer({ isHost: false });
    }
  }, [multiplayer.gameState, multiplayer.isHost]);
  // null, 'solo', 'create', 'join', 'practice' — a scanned QR deep-links
  // straight into the join flow with the code prefilled, and a reload while
  // seated at a table lands here mid-rejoin.
  const resuming = multiplayer.savedSession;
  const [mode, setMode] = useState(initialJoinCode || resuming ? 'join' : null);
  const [playerName, setPlayerName] = useState(resuming?.name || '');
  const [joinCode, setJoinCode] = useState(initialJoinCode || resuming?.code || '');
  const [copied, setCopied] = useState(false);
  const [npcPlayers, setNpcPlayers] = useState([]);
  const [showTableRules, setShowTableRules] = useState(false);
  const [showStats, setShowStats] = useState(false);

  // Scan-to-join QR for the host's room (lazy-loaded with the multiplayer flow).
  const [qrDataUrl, setQrDataUrl] = useState(null);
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

  const addNPC = () => {
    if (npcPlayers.length >= 5) return;
    const existingNames = ['You', ...npcPlayers];
    const name = getRandomNPCName(existingNames);
    setNpcPlayers([...npcPlayers, name]);
  };

  const removeNPC = (index) => {
    setNpcPlayers(npcPlayers.filter((_, i) => i !== index));
  };

  const handleStartWithNPCs = () => {
    onStartSolo(npcPlayers);
  };

  const handleCreate = () => {
    if (!playerName.trim()) return;
    multiplayer.createRoom(playerName.trim());
  };

  const handleJoin = () => {
    if (!playerName.trim() || !joinCode.trim()) return;
    multiplayer.joinRoom(joinCode.trim(), playerName.trim());
  };

  // Lost the room for good (kicked, host closed it, or reconnecting gave up)
  if (multiplayer.inRoom && multiplayer.connectionStatus === 'disconnected') {
    return (
      <div style={styles.container}>
        <div style={styles.card}>
          <div style={styles.errorMsg} role="alert">
            {multiplayer.error || 'Disconnected from the room.'}
          </div>
          <div style={styles.actions}>
            {multiplayer.canRetry && (
              <button
                onClick={multiplayer.retry}
                style={{ ...styles.btn, ...themeStyles?.buttonPrimary, flex: 1 }}
              >
                Try Again
              </button>
            )}
            <button
              onClick={multiplayer.leaveRoom}
              style={{ ...styles.btn, ...themeStyles?.button, flex: 1 }}
            >
              Back
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Connected to room — show lobby
  if (multiplayer.inRoom && multiplayer.roomCode) {
    return (
      <div style={styles.container}>
        <div style={styles.card}>
          <div style={{ ...themeStyles?.text, fontSize: 14, fontWeight: 600, textAlign: 'center' }}>
            {multiplayer.isHost ? 'Your Room' : 'Joined Room'}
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
            style={styles.codeDisplay}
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
            <span style={{ ...themeStyles?.textMuted, fontSize: 11 }}>
              {copied ? 'Copied!' : 'Tap to copy'}
            </span>
          </button>

          {qrDataUrl && (
            <div style={styles.qrWrap}>
              <img src={qrDataUrl} alt={`QR code to join room ${multiplayer.roomCode}`} style={styles.qrImg} />
              <span style={{ ...themeStyles?.textMuted, fontSize: 11 }}>Scan to join</span>
            </div>
          )}

          <div style={styles.playersList}>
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

          <div style={styles.actions}>
            {multiplayer.isHost && multiplayer.players.length >= 1 && (
              <button
                onClick={() => onStartMultiplayer({ isHost: true })}
                style={{ ...styles.btn, ...themeStyles?.buttonPrimary, flex: 1 }}
              >
                Start Game
              </button>
            )}
            {!multiplayer.isHost && (
              <div style={{ ...themeStyles?.textMuted, fontSize: 13, textAlign: 'center', flex: 1, padding: '12px 0' }}>
                Waiting for host to start...
              </div>
            )}
            <button
              onClick={multiplayer.leaveRoom}
              style={{ ...styles.btn, ...themeStyles?.buttonDanger }}
            >
              Leave
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Create/Join flow
  if (mode === 'create' || mode === 'join') {
    return (
      <div style={styles.container}>
        <div style={styles.card}>
          <div style={{ ...themeStyles?.text, fontSize: 16, fontWeight: 600, textAlign: 'center' }}>
            {mode === 'create' ? 'Create Room' : 'Join Room'}
          </div>

          <input
            type="text"
            placeholder="Your name"
            value={playerName}
            onChange={(e) => setPlayerName(e.target.value)}
            style={{ ...styles.input, ...themeStyles?.input }}
            maxLength={15}
            autoFocus
          />

          {mode === 'join' && (
            <input
              type="text"
              placeholder="Room code (e.g. BJ-A3K9)"
              aria-label="Room code"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              style={{ ...styles.input, ...themeStyles?.input, letterSpacing: 2, textAlign: 'center' }}
              maxLength={9}
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
            />
          )}

          {multiplayer.error && (
            <div style={styles.errorMsg} role="alert">
              {multiplayer.error}
            </div>
          )}

          <div style={styles.actions}>
            <button
              onClick={() => { setMode(null); multiplayer.leaveRoom(); }}
              style={{ ...styles.btn, ...themeStyles?.button }}
            >
              Back
            </button>
            <button
              onClick={mode === 'create' ? handleCreate : handleJoin}
              disabled={multiplayer.isConnecting || !playerName.trim() || (mode === 'join' && !joinCode.trim())}
              style={{
                ...styles.btn,
                ...themeStyles?.buttonPrimary,
                flex: 1,
                opacity: (multiplayer.isConnecting || !playerName.trim()) ? 0.4 : 1,
              }}
            >
              {multiplayer.isConnecting
                ? 'Connecting...'
                : (mode === 'create' ? 'Create' : 'Join')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Solo setup flow — configure NPCs
  if (mode === 'solo') {
    return (
      <div style={styles.container}>
        <div style={styles.card}>
          <div style={{ ...themeStyles?.text, fontSize: 16, fontWeight: 600, textAlign: 'center' }}>
            Table Setup
          </div>
          <div style={{ ...themeStyles?.textMuted, fontSize: 12, textAlign: 'center' }}>
            Add AI players to simulate a full table
          </div>

          <div style={styles.playersList}>
            <span style={{ ...themeStyles?.textMuted, fontSize: 11 }}>
              Players ({1 + npcPlayers.length}/6)
            </span>
            <div style={{ ...styles.playerBadge, ...themeStyles?.playerBadge }}>
              <span>You</span>
              <span style={{ fontSize: 10, opacity: 0.6 }}>(Player)</span>
            </div>
            {npcPlayers.map((name, i) => (
              <div key={i} style={{ ...styles.playerBadge, ...themeStyles?.playerBadge }}>
                <span>{name}</span>
                <span style={{ fontSize: 10, opacity: 0.6 }}>(NPC)</span>
                <button
                  onClick={() => removeNPC(i)}
                  className="tap-target"
                    style={styles.kickBtn}
                  aria-label={`Remove ${name}`}
                >
                  ×
                </button>
              </div>
            ))}
          </div>

          {npcPlayers.length < 5 && (
            <button
              onClick={addNPC}
              style={{ ...styles.addNpcBtn, ...themeStyles?.button }}
              aria-label="Add NPC player"
            >
              + Add NPC
            </button>
          )}

          <div style={styles.actions}>
            <button
              onClick={() => { setMode(null); setNpcPlayers([]); }}
              style={{ ...styles.btn, ...themeStyles?.button }}
            >
              Back
            </button>
            <button
              onClick={handleStartWithNPCs}
              style={{ ...styles.btn, ...themeStyles?.buttonPrimary, flex: 1 }}
            >
              Start Game
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Practice hub (strategy drill + counting trainer)
  if (mode === 'practice') {
    return (
      <BlackjackPractice
        config={game.config}
        themeStyles={themeStyles}
        audio={audio}
        haptics={haptics}
        onBack={() => setMode(null)}
      />
    );
  }

  // Main lobby menu
  return (
    <div style={styles.container}>
      <div style={styles.card}>
        <div style={{ textAlign: 'center' }}>
          <div aria-hidden style={{ fontSize: 17, letterSpacing: 10, color: 'var(--brass)', paddingLeft: 10 }}>
            ♠♥♦♣
          </div>
          <div style={{ ...themeStyles?.text, fontFamily: 'var(--font-display)', fontSize: 24, letterSpacing: '0.08em', marginTop: 6 }}>
            Blackjack
          </div>
          <div style={{ ...themeStyles?.textMuted, fontSize: 13, marginTop: 2 }}>
            Casino practice with full rules
          </div>
        </div>

        <button
          onClick={() => setMode('solo')}
          style={{ ...styles.menuBtn, ...themeStyles?.buttonPrimary }}
        >
          <span aria-hidden style={styles.menuGlyph}>♠</span>
          <div>
            <div style={{ fontWeight: 700, fontSize: 15 }}>Play Solo</div>
            <div style={{ fontSize: 11, opacity: 0.75 }}>Practice with optional NPC players</div>
          </div>
        </button>

        <button
          onClick={() => setMode('create')}
          style={{ ...styles.menuBtn, ...themeStyles?.button }}
        >
          <span aria-hidden style={{ ...styles.menuGlyph, color: 'var(--card-red)' }}>♥</span>
          <div>
            <div style={{ fontWeight: 700, fontSize: 15 }}>Create Room</div>
            <div style={{ fontSize: 11, opacity: 0.75 }}>Host a table your friends can join</div>
          </div>
        </button>

        <button
          onClick={() => setMode('join')}
          style={{ ...styles.menuBtn, ...themeStyles?.button }}
        >
          <span aria-hidden style={styles.menuGlyph}>♣</span>
          <div>
            <div style={{ fontWeight: 700, fontSize: 15 }}>Join Room</div>
            <div style={{ fontSize: 11, opacity: 0.75 }}>Enter a room code</div>
          </div>
        </button>

        <button
          onClick={() => setMode('practice')}
          style={{ ...styles.menuBtn, ...themeStyles?.button }}
        >
          <span aria-hidden style={{ ...styles.menuGlyph, color: 'var(--card-red)' }}>♦</span>
          <div>
            <div style={{ fontWeight: 700, fontSize: 15 }}>Practice</div>
            <div style={{ fontSize: 11, opacity: 0.75 }}>Strategy drills and card counting</div>
          </div>
        </button>

        <div style={styles.subRow}>
          <button
            onClick={() => setShowTableRules(true)}
            style={{ ...styles.subBtn, ...themeStyles?.button }}
          >
            Table Rules · {game.config.dealerStandsSoft17 ? 'S17' : 'H17'} · {game.config.deckCount} decks
          </button>
          <button
            onClick={() => setShowStats(true)}
            style={{ ...styles.subBtn, ...themeStyles?.button }}
          >
            Stats
          </button>
        </div>
      </div>

      {showTableRules && (
        <BlackjackTableRules
          config={game.config}
          onApply={game.updateConfig}
          onClose={() => setShowTableRules(false)}
          themeStyles={themeStyles}
        />
      )}

      {showStats && (
        <BlackjackStats
          stats={game.stats}
          roundHistory={game.roundHistory}
          onClose={() => setShowStats(false)}
          themeStyles={themeStyles}
        />
      )}
    </div>
  );
}

const styles = {
  container: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
    padding: '20px 16px',
  },
  card: {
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
  input: {
    width: '100%',
    minHeight: 44,
    boxSizing: 'border-box',
  },
  btn: {
    padding: '12px 20px',
    borderRadius: 12,
    border: 'none',
    fontSize: 15,
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'all 0.15s',
  },
  actions: {
    display: 'flex',
    gap: 8,
    marginTop: 4,
  },
  codeDisplay: {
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
  playersList: {
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
  },
  playerBadge: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    padding: '8px 12px',
    borderRadius: 10,
    fontSize: 14,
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
  errorMsg: {
    fontSize: 13,
    color: 'var(--danger-text)',
    textAlign: 'center',
    padding: '6px 12px',
    background: 'var(--danger-bg)',
    borderRadius: 8,
  },
  menuGlyph: {
    fontSize: 22,
    width: 28,
    textAlign: 'center',
    flexShrink: 0,
  },
  subRow: {
    display: 'flex',
    gap: 8,
    marginTop: 2,
  },
  subBtn: {
    flex: 1,
    padding: '10px 12px',
    borderRadius: 10,
    fontSize: 12,
    fontWeight: 600,
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  },
  qrWrap: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 4,
  },
  qrImg: {
    width: 148,
    height: 148,
    borderRadius: 10,
    background: '#fff',
    imageRendering: 'pixelated',
  },
  addNpcBtn: {
    padding: '10px 16px',
    borderRadius: 10,
    border: '1px dashed currentColor',
    background: 'none',
    fontSize: 13,
    fontWeight: 600,
    cursor: 'pointer',
    opacity: 0.7,
    transition: 'all 0.15s',
  },
};

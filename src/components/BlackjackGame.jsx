import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { GAME_PHASE, BLACKJACK_ACTIONS, HAND_STATUS, BLACKJACK_RECHARGE_AMOUNT, HAPTIC_PATTERNS } from '../constants.js';
import { HOST_PLAYER_ID } from '../game/room.js';
import { MAX_ADD_FUNDS } from '../game/amounts.js';
import { useBlackjack } from '../hooks/useBlackjack.js';
import { useMultiplayer } from '../hooks/useMultiplayer.js';
import { getOptimalAction, getActionExplanation } from '../game/blackjackStrategy.js';
import { needsNewShoe, getAvailableActions as getAvailableActionsRaw } from '../game/blackjack.js';
import { getNPCAction, getNPCActionDelay, getNPCBet } from '../game/npcPlayer.js';
import BlackjackHand from './BlackjackHand.jsx';
import BlackjackBetting from './BlackjackBetting.jsx';
import BlackjackControls from './BlackjackControls.jsx';
import BlackjackResults from './BlackjackResults.jsx';
import BlackjackRules from './BlackjackRules.jsx';
import BlackjackStrategy from './BlackjackStrategy.jsx';
import BlackjackLobby from './BlackjackLobby.jsx';

function getSerializableState(game) {
  return {
    shoe: game.shoe,
    phase: game.phase,
    dealer: game.dealer,
    players: game.players,
    currentPlayerIndex: game.currentPlayerIndex,
    dealtCards: game.dealtCards,
    results: game.results,
    message: game.message,
    config: game.config,
    insuranceDecided: game.insuranceDecided,
  };
}

const TURN_TIMEOUT_MS = 30000;
// A player whose connection dropped gets a short clock so one locked phone
// doesn't freeze the table for everyone else.
const AWAY_TURN_TIMEOUT_MS = 5000;
// How long the table waits on insurance answers before moving on.
const INSURANCE_TIMEOUT_MS = 20000;

const ACTION_LABELS = {
  hit: 'Hit', stand: 'Stand', double: 'Double', split: 'Split', surrender: 'Surrender',
};

// Distinct celebratory buzz for a natural blackjack — a touch richer than the
// standard "success" pattern used for an ordinary winning round.
const BLACKJACK_HAPTIC = [12, 30, 12, 30, 40];

// Inject keyframes for the top helper banner and balance pulse once.
let bjGameStylesInjected = false;
function injectGameStyles() {
  if (bjGameStylesInjected || typeof document === 'undefined') return;
  bjGameStylesInjected = true;
  const style = document.createElement('style');
  style.textContent = `
    @keyframes bjBannerIn {
      from { opacity: 0; transform: translateY(-8px); }
      to { opacity: 1; transform: translateY(0); }
    }
    @keyframes bjBalancePulse {
      0% { transform: scale(1); }
      40% { transform: scale(1.18); }
      100% { transform: scale(1); }
    }
    @media (prefers-reduced-motion: reduce) {
      .bj-banner, .bj-balance-pulse { animation: none !important; }
    }
  `;
  document.head.appendChild(style);
}

export default function BlackjackGame({ themeStyles, audio, haptics, initialJoinCode = null }) {
  const multiplayer = useMultiplayer();
  const [isMultiplayer, setIsMultiplayer] = useState(false);
  // Which seat is ours: the host assigns every guest a stable id that
  // survives reconnects ('host' for the host itself).
  const localPlayerId = isMultiplayer ? multiplayer.myPlayerId : null;
  // Guests are passive mirrors of the host's state — they must not run the
  // dealer/resolve timers locally.
  const game = useBlackjack(isMultiplayer && !multiplayer.isHost, localPlayerId);
  const [hintMode, setHintMode] = useState('off'); // 'off' | 'before' | 'after'
  const [feedback, setFeedback] = useState(null);
  const optimalActionRef = useRef(null);
  const [showCount, setShowCount] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [showStrategy, setShowStrategy] = useState(false);
  const [inLobby, setInLobby] = useState(true);
  // A join link opens the lobby on its join form once. Coming back from a
  // table, the lobby opens on its menu rather than on a code that is spent.
  const [joinLinkCode, setJoinLinkCode] = useState(initialJoinCode);
  useEffect(() => {
    if (!inLobby) setJoinLinkCode(null);
  }, [inLobby]);
  const [turnTimeLeft, setTurnTimeLeft] = useState(null);
  const [balancePulse, setBalancePulse] = useState(false);

  useEffect(injectGameStyles, []);

  // Refs for stable access in callbacks
  const gameRef = useRef(game);
  gameRef.current = game;
  const middleZoneRef = useRef(null);
  const playerRefs = useRef([]);

  // Derived state
  const localPlayerIndex = isMultiplayer
    ? game.players.findIndex(p => p.id === localPlayerId)
    : game.players.findIndex(p => !p.isNPC);
  const hasNPCs = game.players.some(p => p.isNPC);
  const currentPlayer = game.players[game.currentPlayerIndex];
  const activeHand = currentPlayer?.hands[currentPlayer.activeHandIndex];
  const isPlayerTurn = game.phase === GAME_PHASE.PLAYER_TURN;
  const isLocalPlayerTurn = isPlayerTurn && game.currentPlayerIndex === localPlayerIndex;
  const isHost = !isMultiplayer || multiplayer.isHost;
  // A guest whose link is down can't reach the host; buttons would do nothing.
  const canAct = isHost || multiplayer.connectionStatus === 'connected';
  // ...so everything tappable on the table is dimmed and taken out of reach
  // until the link is back (or for good, once the table has closed).
  const frozen = canAct ? {} : { inert: '', style: { opacity: 0.45, pointerEvents: 'none' } };
  // The frozen parts remount when the link drops or returns, which closes an
  // amount dialog that was open at that moment — otherwise it would be left
  // on screen, dimmed and dead, with no way to dismiss it on a phone.
  const frozenKey = canAct ? 'live' : 'frozen';
  // Connected to the table but not dealt in yet (joined mid-hand).
  const isSpectating = isMultiplayer && localPlayerIndex === -1;
  // Seats nobody is playing right now: the connection dropped (the host keeps
  // the seat warm), or the player left mid-hand and their cards are still out.
  const awayIds = useMemo(() => {
    if (!isMultiplayer || multiplayer.players.length === 0) return new Set();
    const here = new Set(multiplayer.players.filter(p => p.connected !== false).map(p => p.id));
    return new Set(game.players.filter(p => p.id && !p.isNPC && !here.has(p.id)).map(p => p.id));
  }, [isMultiplayer, multiplayer.players, game.players]);
  const currentPlayerIsAway = isPlayerTurn && awayIds.has(currentPlayer?.id);
  // Host: last known stack per seat, so a guest who drops out and comes back
  // later sits down with the chips they left with.
  const chipMemoryRef = useRef(new Map());

  // --- Host: broadcast game state on changes ---
  useEffect(() => {
    if (!isMultiplayer || !multiplayer.isHost) return;
    multiplayer.broadcastGameState(getSerializableState(game));
  }, [game.phase, game.currentPlayerIndex, game.players, game.dealer, game.results, isMultiplayer, multiplayer.isHost]);

  // --- Host: handle remote player actions ---
  useEffect(() => {
    if (!isMultiplayer || !multiplayer.isHost) return;
    multiplayer.setOnAction((action, peerId) => {
      const g = gameRef.current;
      const playerIndex = g.players.findIndex(p => p.id === peerId);
      if (playerIndex === -1) return;

      if (!action || typeof action.type !== 'string') return;

      // Every action goes to the reducer addressed by seat id, not by the
      // index found above: that index comes from the last render, and the
      // reducer resolves the seat again against the state it applies to.
      const send = (type, extra = {}) => g.dispatch({ type, seatId: peerId, ...extra });

      // Betting phase: any player can bet (0 clears the bet)
      if (action.type === 'PLACE_BET') {
        if (g.phase !== GAME_PHASE.BETTING) return;
        if (!Number.isInteger(action.amount) || action.amount < 0) return;
        send('PLACE_BET', { amount: action.amount });
        return;
      }

      // A guest topping up their own stack
      if (action.type === 'RECHARGE') {
        if (!Number.isInteger(action.amount) || action.amount < 1 || action.amount > MAX_ADD_FUNDS) return;
        send('RECHARGE', { amount: action.amount });
        return;
      }

      if (action.type === 'TAKE_INSURANCE' || action.type === 'DECLINE_INSURANCE') {
        send(action.type);
        return;
      }

      // Play actions: only on this player's own turn. (The reducer checks
      // again against the state it actually applies to, which is what stops a
      // tap that arrives late or twice.)
      if (g.phase !== GAME_PHASE.PLAYER_TURN || playerIndex !== g.currentPlayerIndex) return;
      const handIndex = g.players[playerIndex].activeHandIndex;
      if (['HIT', 'STAND', 'DOUBLE', 'SPLIT', 'SURRENDER'].includes(action.type)) send(action.type, { handIndex });
    });
  }, [isMultiplayer, multiplayer.isHost]);

  // --- Host: sync multiplayer player list to game state ---
  useEffect(() => {
    if (!isMultiplayer || !multiplayer.isHost || game.phase !== GAME_PHASE.BETTING) return;

    // Remove players who left (or whose seat expired after a long absence)
    // first, so a full table has room for whoever is taking their place.
    for (const gp of game.players) {
      if (gp.id && gp.id !== HOST_PLAYER_ID && !multiplayer.players.some(mp => mp.id === gp.id)) {
        game.removePlayer(gp.id);
      }
    }
    // Seat players who are here and not yet dealt in (new arrivals, and
    // anyone who was sat out while away), with the stack they left with.
    for (const mp of multiplayer.players) {
      if (mp.isHost || mp.connected === false) continue;
      if (!game.players.some(p => p.id === mp.id)) {
        game.addPlayer(mp.name, mp.id, false, chipMemoryRef.current.get(mp.id));
      }
    }
  }, [multiplayer.players, isMultiplayer, multiplayer.isHost, game.phase]);

  // --- Host: remember every seat's stack between hands ---
  useEffect(() => {
    if (!isMultiplayer || !multiplayer.isHost || game.phase !== GAME_PHASE.BETTING) return;
    for (const gp of game.players) {
      if (gp.id && gp.id !== HOST_PLAYER_ID) chipMemoryRef.current.set(gp.id, gp.chips);
    }
  }, [game.players, game.phase, isMultiplayer, multiplayer.isHost]);

  // --- Guest: sync state from host ---
  useEffect(() => {
    if (!isMultiplayer || multiplayer.isHost || !multiplayer.gameState) return;
    game.dispatch({ type: 'SYNC_STATE', state: multiplayer.gameState });
  }, [multiplayer.gameState, isMultiplayer, multiplayer.isHost]);

  // --- Multiplayer turn clock ---
  // The host's clock is the one that counts: when it runs out, the host
  // stands for the player. Guests run the same countdown for display only, so
  // the player on the clock can see it coming. (A guest who reloads mid-turn
  // sees it start over; the host's doesn't.)
  useEffect(() => {
    if (!isMultiplayer || !isPlayerTurn) {
      setTurnTimeLeft(null);
      return;
    }

    const limitMs = currentPlayerIsAway ? AWAY_TURN_TIMEOUT_MS : TURN_TIMEOUT_MS;
    // Read off the wall clock rather than counted down tick by tick: a tab in
    // the background gets few ticks, and would come back showing time that
    // has already run out.
    const startedAt = Date.now();
    const show = () => setTurnTimeLeft(Math.max(0, Math.ceil((limitMs - (Date.now() - startedAt)) / 1000)));
    show();
    const interval = setInterval(show, 1000);

    const timeout = multiplayer.isHost ? setTimeout(() => {
      const g = gameRef.current;
      if (g.phase === GAME_PHASE.PLAYER_TURN) {
        const pi = g.currentPlayerIndex;
        const hi = g.players[pi].activeHandIndex;
        g.stand(pi, hi);
      }
    }, limitMs) : null;

    return () => {
      clearInterval(interval);
      if (timeout) clearTimeout(timeout);
    };
    // The active hand is part of "whose turn": a split gives the same seat a
    // second hand, and it needs its own clock or the table waits forever.
  }, [game.currentPlayerIndex, currentPlayer?.activeHandIndex, game.phase, isMultiplayer, multiplayer.isHost, isPlayerTurn, currentPlayerIsAway]);

  // --- NPC auto-play during player turn ---
  useEffect(() => {
    if (game.phase !== GAME_PHASE.PLAYER_TURN) return;
    const cp = game.players[game.currentPlayerIndex];
    if (!cp?.isNPC) return;
    const hand = cp.hands[cp.activeHandIndex];
    if (hand.status !== HAND_STATUS.PLAYING) return;

    const actions = game.getAvailableActions(
      hand, cp.hands.length, cp.chips,
      hand.cards.length === 2 && !hand.isDoubled,
    );
    if (actions.length === 0) return;

    const action = getNPCAction(hand, game.dealer.cards[0], actions, game.config);
    const delay = getNPCActionDelay();

    const timer = setTimeout(() => {
      const g = gameRef.current;
      const pi = g.currentPlayerIndex;
      const hi = g.players[pi]?.activeHandIndex ?? 0;
      switch (action) {
        case BLACKJACK_ACTIONS.HIT: g.hit(pi, hi); break;
        case BLACKJACK_ACTIONS.STAND: g.stand(pi, hi); break;
        case BLACKJACK_ACTIONS.DOUBLE: g.double(pi, hi); break;
        case BLACKJACK_ACTIONS.SPLIT: g.split(pi, hi); break;
        case BLACKJACK_ACTIONS.SURRENDER: g.surrender(pi, hi); break;
      }
    }, delay);

    return () => clearTimeout(timer);
  }, [game.phase, game.currentPlayerIndex, game.players]);

  // --- Multiplayer insurance (host): everyone answers for themselves, but
  // the table doesn't wait forever — absent players decline immediately and
  // slow ones when the clock runs out. (NPCs never insure; the reducer
  // doesn't wait on them.)
  useEffect(() => {
    if (!isMultiplayer || !multiplayer.isHost || game.phase !== GAME_PHASE.INSURANCE) return;
    game.players.forEach((p, i) => {
      if (awayIds.has(p.id) && !game.insuranceDecided?.includes(i)) game.declineInsurance(i);
    });
  }, [game.phase, game.insuranceDecided, awayIds, isMultiplayer, multiplayer.isHost]);
  useEffect(() => {
    if (!isMultiplayer || !multiplayer.isHost || game.phase !== GAME_PHASE.INSURANCE) return;
    const timer = setTimeout(() => gameRef.current.declineInsurance(), INSURANCE_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [game.phase, isMultiplayer, multiplayer.isHost]);

  // Auto-dismiss feedback after 3 seconds
  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => setFeedback(null), 3000);
    return () => clearTimeout(timer);
  }, [feedback]);

  // Clear feedback only when a new round begins. (Previously this cleared on
  // every phase change, which wiped after-mode feedback the instant the last
  // player acted — the action advanced straight to the dealer's turn before
  // the banner could be seen.)
  useEffect(() => {
    if (game.phase === GAME_PHASE.BETTING) setFeedback(null);
  }, [game.phase]);

  // Haptic feedback on the round outcome for the local player: a celebratory
  // buzz for a natural, success for a net win, fail for a net loss, nothing on
  // a push. The vibrate helper self-guards on the user's haptics setting.
  useEffect(() => {
    if (game.phase !== GAME_PHASE.ROUND_OVER || !game.results) return;
    const res = game.results[localPlayerIndex];
    if (!res) return;
    let net = 0;
    let hadBlackjack = false;
    for (const h of res.hands) {
      net += (h.payout || 0) - (h.bet || 0);
      if (h.result === 'blackjack') hadBlackjack = true;
    }
    if (net > 0) haptics?.vibrate?.(hadBlackjack ? BLACKJACK_HAPTIC : HAPTIC_PATTERNS.success);
    else if (net < 0) haptics?.vibrate?.(HAPTIC_PATTERNS.fail);
  }, [game.phase]);

  // Auto-scroll to active player
  useEffect(() => {
    if (game.phase !== GAME_PHASE.PLAYER_TURN) return;
    const el = playerRefs.current[game.currentPlayerIndex];
    if (el && middleZoneRef.current) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [game.currentPlayerIndex, game.phase]);

  // Get available actions for current hand
  const availableActions = isPlayerTurn && activeHand
    ? game.getAvailableActions(
        activeHand,
        currentPlayer.hands.length,
        currentPlayer.chips,
        activeHand.cards.length === 2 && !activeHand.isDoubled,
      )
    : [];

  // Compute optimal action (needed for both 'before' and 'after' modes)
  const computedHint = isPlayerTurn && activeHand && game.dealer.cards.length > 0
    ? (() => {
        const action = getOptimalAction(activeHand.cards, game.dealer.cards[0], availableActions, game.config);
        const explanation = getActionExplanation(action, activeHand.cards, game.dealer.cards[0]);
        return { action, explanation };
      })()
    : null;

  // Store in ref for 'after' mode comparison
  if (computedHint) {
    optimalActionRef.current = computedHint;
  }

  // Only expose hint for display in 'before' mode
  const hint = hintMode === 'before' ? computedHint : null;

  const handleAction = useCallback((action) => {
    haptics?.vibrate?.(HAPTIC_PATTERNS.tap);

    // After-mode feedback: compare action to stored optimal
    if (hintMode === 'after' && optimalActionRef.current) {
      const { action: optimalAction, explanation } = optimalActionRef.current;
      setFeedback({
        takenAction: action,
        optimalAction,
        explanation,
        isCorrect: action === optimalAction,
      });
    }

    // Guest: send to host
    if (isMultiplayer && !multiplayer.isHost) {
      multiplayer.sendAction({ type: action.toUpperCase() });
      return;
    }

    // Host / solo: dispatch locally
    const pi = game.currentPlayerIndex;
    const hi = currentPlayer.activeHandIndex;

    switch (action) {
      case BLACKJACK_ACTIONS.HIT:
        game.hit(pi, hi);
        audio?.playFlip();
        break;
      case BLACKJACK_ACTIONS.STAND:
        game.stand(pi, hi);
        break;
      case BLACKJACK_ACTIONS.DOUBLE:
        game.double(pi, hi);
        audio?.playFlip();
        break;
      case BLACKJACK_ACTIONS.SPLIT:
        game.split(pi, hi);
        audio?.playFlip();
        break;
      case BLACKJACK_ACTIONS.SURRENDER:
        game.surrender(pi, hi);
        break;
    }
  }, [game, currentPlayer, audio, haptics, isMultiplayer, multiplayer, hintMode]);

  const handlePlaceBet = useCallback((playerIndex, amount) => {
    haptics?.vibrate?.(HAPTIC_PATTERNS.tap);
    if (isMultiplayer && !multiplayer.isHost) {
      multiplayer.sendAction({ type: 'PLACE_BET', amount });
      game.rememberBet(amount);
      return;
    }
    game.placeBet(playerIndex, amount);
  }, [game, haptics, isMultiplayer, multiplayer]);

  const handleInsurance = useCallback((accept) => {
    haptics?.vibrate?.(HAPTIC_PATTERNS.tap);
    if (isMultiplayer && !multiplayer.isHost) {
      multiplayer.sendAction({ type: accept ? 'TAKE_INSURANCE' : 'DECLINE_INSURANCE' });
      return;
    }
    if (accept) game.takeInsurance(localPlayerIndex >= 0 ? localPlayerIndex : 0);
    // At a shared table a decline is only ours; solo it settles the offer.
    else game.declineInsurance(isMultiplayer ? localPlayerIndex : undefined);
  }, [game, haptics, isMultiplayer, multiplayer, localPlayerIndex]);

  const handleDeal = useCallback(() => {
    haptics?.vibrate?.(HAPTIC_PATTERNS.tap);
    if (isMultiplayer && multiplayer.isHost) {
      // Anyone who hasn't bet sits this hand out — away, or just not
      // playing this one — and is dealt back in, with their chips, at the
      // next round of betting.
      for (const p of game.players) {
        if (p.id && p.id !== HOST_PLAYER_ID && !(p.hands[0]?.bet > 0)) game.removePlayer(p.id);
      }
    }
    game.deal();
    audio?.playFlip();
  }, [game, audio, haptics, isMultiplayer, multiplayer.isHost]);

  const handleNewRound = useCallback(() => {
    haptics?.vibrate?.(HAPTIC_PATTERNS.tap);
    game.newRound();
  }, [game, haptics]);

  const handleRecharge = useCallback((amount = BLACKJACK_RECHARGE_AMOUNT) => {
    // Recharge tops up the local human's stack. The host/solo player mutates
    // game state directly; a guest asks the host, who owns the table's chips.
    if (isMultiplayer && !multiplayer.isHost) {
      if (localPlayerIndex < 0 || multiplayer.connectionStatus !== 'connected') return;
      multiplayer.sendAction({ type: 'RECHARGE', amount });
      game.noteBuyIn(amount);
    } else {
      game.recharge(localPlayerIndex >= 0 ? localPlayerIndex : 0, amount);
    }
    setBalancePulse(true);
    audio?.playSuccess?.();
    haptics?.vibrate?.(HAPTIC_PATTERNS.success);
  }, [game, localPlayerIndex, isMultiplayer, multiplayer, audio, haptics]);

  // Clear the balance pulse once the animation has played.
  useEffect(() => {
    if (!balancePulse) return;
    const timer = setTimeout(() => setBalancePulse(false), 600);
    return () => clearTimeout(timer);
  }, [balancePulse]);

  const handleStartSolo = useCallback((npcNames = []) => {
    setIsMultiplayer(false);
    for (const name of npcNames) {
      game.addPlayer(name, null, true);
    }
    // Place initial NPC bets (subsequent rounds handled by NEW_ROUND)
    setTimeout(() => {
      const g = gameRef.current;
      g.players.forEach((p, i) => {
        if (p.isNPC && p.hands[0]?.bet === 0) {
          g.placeBet(i, getNPCBet(p.chips));
        }
      });
    }, 0);
    setInLobby(false);
  }, [game]);

  const handleStartMultiplayer = useCallback(({ isHost: startAsHost }) => {
    setIsMultiplayer(true);

    if (startAsHost) {
      // Seat 0 is the host, under the name they gave the room (guests would
      // otherwise see a stranger called "You"). The broadcast effect picks
      // the new state up as soon as it lands.
      const me = multiplayer.players.find(p => p.isHost);
      game.setPlayerIdentity(0, HOST_PLAYER_ID, me?.name);
      chipMemoryRef.current = new Map();
      multiplayer.players.forEach(p => {
        if (!p.isHost && p.connected !== false) game.addPlayer(p.name, p.id);
      });
    }

    setInLobby(false);
  }, [game, multiplayer]);

  const leaveTable = useCallback(() => {
    game.reset();
    multiplayer.leaveRoom();
    setIsMultiplayer(false);
    setInLobby(true);
  }, [game, multiplayer]);

  const handleLeaveTable = useCallback(() => {
    if (game.phase !== GAME_PHASE.BETTING || confirm('Leave the table?')) leaveTable();
  }, [game.phase, leaveTable]);

  const showNewShoe = needsNewShoe(game.shoe, game.config.deckCount, game.config.cutCardPercent);

  if (inLobby) {
    return (
      <BlackjackLobby
        multiplayer={multiplayer}
        onStartSolo={handleStartSolo}
        onStartMultiplayer={handleStartMultiplayer}
        themeStyles={themeStyles}
        initialJoinCode={joinLinkCode}
        game={game}
        audio={audio}
        haptics={haptics}
      />
    );
  }

  const localPlayer = game.players[localPlayerIndex] || game.players[0];

  return (
    <div className="bj-shell" style={styles.container}>
      {/* === TOP ZONE — pinned === */}
      <div className="bj-top" style={styles.topZone}>
        {/* Top bar */}
        <div style={styles.topBar}>
          <div style={styles.topBarLeft}>
            <button
              onClick={handleLeaveTable}
              style={{ ...styles.textBtn, ...themeStyles?.button }}
              aria-label="Back to lobby"
            >
              ‹ Lobby
            </button>
            <button
              onClick={() => setShowRules(true)}
              style={{ ...styles.textBtn, ...themeStyles?.button }}
              aria-label="Rules"
            >
              Rules
            </button>
            <button
              onClick={() => setShowStrategy(true)}
              style={{ ...styles.textBtn, ...themeStyles?.button }}
              aria-label="Strategy chart"
            >
              Chart
            </button>
          </div>
          <div style={styles.topBarRight}>
            <button
              onClick={() => setHintMode(m => m === 'off' ? 'before' : m === 'before' ? 'after' : 'off')}
              style={{ ...styles.textBtn, ...themeStyles?.button, ...(hintMode !== 'off' ? styles.toggleActive : {}) }}
              aria-label="Cycle hint mode"
            >
              Hints · {hintMode === 'off' ? 'Off' : hintMode === 'before' ? 'Before' : 'After'}
            </button>
            <button
              onClick={() => setShowCount(c => !c)}
              style={{ ...styles.textBtn, ...themeStyles?.button, ...(showCount ? styles.toggleActive : {}) }}
              aria-label="Toggle count"
              aria-pressed={showCount}
            >
              Count · {showCount ? 'On' : 'Off'}
            </button>
          </div>
        </div>

        {/* Helper banner — pinned at top so it's always visible regardless of
            scroll position or where you sit in the turn order. Shows after-mode
            feedback when present, otherwise the before-mode strategy hint. */}
        {feedback ? (
          <div
            key="feedback"
            className="bj-banner"
            style={{
              ...styles.helperBanner,
              background: feedback.isCorrect ? 'rgba(76,175,121,0.14)' : 'rgba(224,101,90,0.13)',
              border: `1px solid ${feedback.isCorrect ? 'rgba(76,175,121,0.35)' : 'rgba(224,101,90,0.35)'}`,
            }}
          >
            <span style={{
              fontSize: 14,
              fontWeight: 700,
              color: feedback.isCorrect ? 'var(--win)' : 'var(--loss)',
            }}>
              {feedback.isCorrect ? '✓ Correct' : '✗ Suboptimal'}
            </span>
            {!feedback.isCorrect && (
              <span style={{ fontSize: 12, color: 'var(--warn)' }}>
                Optimal: {ACTION_LABELS[feedback.optimalAction]} — {feedback.explanation}
              </span>
            )}
          </div>
        ) : (hintMode === 'before' && hint) ? (
          <div
            key="hint"
            className="bj-banner"
            style={{
              ...styles.helperBanner,
              background: 'var(--brass-faint)',
              border: '1px solid var(--brass-soft)',
            }}
          >
            <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--gold)' }}>
              {ACTION_LABELS[hint.action]}
            </span>
            <span style={{ fontSize: 12, color: 'var(--gold)', opacity: 0.85 }}>
              {hint.explanation}
            </span>
          </div>
        ) : null}

        {/* Connection status bar (multiplayer only) */}
        {isMultiplayer && (
          <div style={styles.connectionBar}>
            <span style={{
              display: 'inline-block',
              width: 8,
              height: 8,
              borderRadius: '50%',
              background: multiplayer.connectionStatus === 'connected' ? 'var(--win)'
                : multiplayer.connectionStatus === 'reconnecting' ? 'var(--warn)' : 'var(--loss)',
            }} />
            <span style={{ ...themeStyles?.textMuted, fontSize: 11 }} role="status">
              {multiplayer.connectionStatus === 'connected'
                ? `Room: ${multiplayer.roomCode}`
                : multiplayer.connectionStatus === 'reconnecting' ? 'Reconnecting…' : 'Disconnected'}
            </span>
            <span style={{ ...themeStyles?.textMuted, fontSize: 11 }}>
              {multiplayer.players.length} player{multiplayer.players.length !== 1 ? 's' : ''}
            </span>
            {isPlayerTurn && isMultiplayer && canAct && turnTimeLeft !== null && (
              <span style={{
                fontSize: 11,
                fontWeight: 700,
                color: turnTimeLeft <= 10 ? 'var(--loss)' : 'var(--warn)',
              }}>
                {turnTimeLeft}s
              </span>
            )}
          </div>
        )}

        {/* Multiplayer error overlay */}
        {isMultiplayer && multiplayer.connectionStatus === 'disconnected' && (
          <div style={styles.errorOverlay} role="alert">
            <div style={{ ...themeStyles?.text, fontSize: 14, fontWeight: 600, textAlign: 'center' }}>
              {multiplayer.error || 'Disconnected from the table.'}
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              {multiplayer.canRetry && (
                <button
                  onClick={multiplayer.retry}
                  style={{ ...styles.insuranceBtn, ...themeStyles?.buttonPrimary }}
                >
                  Try Again
                </button>
              )}
              <button
                onClick={leaveTable}
                style={{ ...styles.insuranceBtn, ...themeStyles?.button }}
              >
                Return to Lobby
              </button>
            </div>
          </div>
        )}

        {/* Joined mid-hand: watching until the next deal */}
        {isSpectating && multiplayer.connectionStatus !== 'disconnected' && (
          <div style={{ ...themeStyles?.textMuted, fontSize: 12, textAlign: 'center', padding: '4px 0' }} role="status">
            You’re in — you’ll be dealt in on the next hand.
          </div>
        )}

        {/* Running count display */}
        {showCount && (
          <div style={styles.countBar}>
            <span style={{ fontSize: 12, color: 'var(--neutral)' }}>
              RC: <strong style={{ color: game.runningCount >= 0 ? 'var(--win)' : 'var(--loss)' }}>{game.runningCount > 0 ? '+' : ''}{game.runningCount}</strong>
            </span>
            <span style={{ fontSize: 12, color: 'var(--neutral)' }}>
              TC: <strong style={{ color: game.trueCount >= 0 ? 'var(--win)' : 'var(--loss)' }}>{game.trueCount > 0 ? '+' : ''}{game.trueCount}</strong>
            </span>
            <span style={{ fontSize: 12, color: 'var(--neutral)' }}>
              Decks: {game.decksRemaining}
            </span>
          </div>
        )}

        {/* Dealer hand — hide empty placeholder during betting */}
        {game.phase !== GAME_PHASE.BETTING && (
          <div style={styles.dealerArea}>
            <BlackjackHand
              hand={game.dealer.cards.length > 0 ? { cards: game.dealer.cards, status: HAND_STATUS.PLAYING } : { cards: [], status: HAND_STATUS.PLAYING }}
              isDealer
              hidden={game.dealer.hidden}
              themeStyles={themeStyles}
              label="Dealer"
            />
          </div>
        )}
      </div>

      {/* === MIDDLE ZONE — scrollable === */}
      <div ref={middleZoneRef} className="bj-middle" style={styles.middleZone}>
        {/* Insurance prompt */}
        {game.phase === GAME_PHASE.INSURANCE && isMultiplayer
          && (isSpectating || game.insuranceDecided?.includes(localPlayerIndex)) && (
          <div style={{ ...themeStyles?.textMuted, fontSize: 13, textAlign: 'center', padding: 12 }} role="status">
            Dealer shows an Ace — waiting on insurance decisions…
          </div>
        )}
        {game.phase === GAME_PHASE.INSURANCE
          && !(isMultiplayer && (isSpectating || game.insuranceDecided?.includes(localPlayerIndex))) && (
          <div {...frozen} style={{ ...styles.insurancePrompt, ...frozen.style }}>
            <div style={{ ...themeStyles?.text, fontSize: 14, fontWeight: 600, textAlign: 'center' }}>
              Dealer shows Ace — Insurance?
            </div>
            <div style={{ ...themeStyles?.textMuted, fontSize: 12, textAlign: 'center' }}>
              Cost: ${Math.floor(localPlayer.hands[0].bet / 2)} (pays 2:1 if dealer has blackjack)
            </div>
            <div style={styles.insuranceActions}>
              <button
                onClick={() => handleInsurance(false)}
                style={{ ...styles.insuranceBtn, ...themeStyles?.button }}
              >
                No Thanks
              </button>
              <button
                onClick={() => handleInsurance(true)}
                style={{ ...styles.insuranceBtn, ...themeStyles?.buttonPrimary }}
              >
                Take Insurance
              </button>
            </div>
            {hintMode === 'before' && (
              <div style={{ fontSize: 11, color: 'var(--gold)', textAlign: 'center' }}>
                Basic strategy: never take insurance
              </div>
            )}
          </div>
        )}

        {/* Player hands — compact during betting, full during play */}
        {game.phase === GAME_PHASE.BETTING ? (
          <div style={styles.compactPlayers}>
            {game.players.map((player, pi) => (
              <div key={pi} style={{
                ...styles.compactPlayerChip,
                ...(pi === localPlayerIndex ? styles.compactPlayerChipLocal : {}),
              }}>
                <span style={{ ...themeStyles?.textMuted, fontSize: 12 }}>
                  {player.name}
                  {pi === localPlayerIndex && (hasNPCs || isMultiplayer) && player.name !== 'You' ? ' (You)' : ''}
                  {player.isNPC && <span style={{ fontSize: 10, opacity: 0.5 }}> NPC</span>}
                  {awayIds.has(player.id) && <span style={{ fontSize: 10, opacity: 0.6 }}> · away</span>}
                </span>
                <span style={{ ...themeStyles?.textAccent, fontSize: 11 }}>${player.chips}</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="bj-players" style={styles.playersArea}>
            {game.players.map((player, pi) => (
              <div key={pi} ref={el => playerRefs.current[pi] = el} className="bj-player" style={{
                ...styles.playerSection,
                ...((isMultiplayer || hasNPCs) && pi === localPlayerIndex ? styles.localPlayerSection : {}),
              }}>
                <div style={{ ...themeStyles?.textMuted, fontSize: 11, textAlign: 'center' }}>
                  {player.name}
                  {pi === localPlayerIndex && (hasNPCs || isMultiplayer) && player.name !== 'You' ? ' (You)' : ''}
                  {player.isNPC && <span style={{ marginLeft: 4, fontSize: 10, opacity: 0.5 }}>NPC</span>}
                  {awayIds.has(player.id) && <span style={{ marginLeft: 4, fontSize: 10, opacity: 0.6 }}>· away</span>}
                  {player.hands.length > 1 ? ` — Hand ${player.activeHandIndex + 1}/${player.hands.length}` : ''}
                  {(isMultiplayer || player.isNPC) && <span style={{ marginLeft: 6, fontSize: 11, opacity: 0.6 }}>${player.chips}</span>}
                </div>
                <div style={styles.handsRow}>
                  {player.hands.map((hand, hi) => (
                    <BlackjackHand
                      key={hi}
                      hand={hand}
                      isActive={isPlayerTurn && pi === game.currentPlayerIndex && hi === player.activeHandIndex}
                      themeStyles={themeStyles}
                      label={player.hands.length > 1 ? `Hand ${hi + 1}` : null}
                      handIndex={hi}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* NPC thinking indicator */}
        {isPlayerTurn && !isLocalPlayerTurn && !isMultiplayer && currentPlayer?.isNPC && (
          <div style={{ textAlign: 'center', padding: 16 }}>
            <span style={{ ...themeStyles?.textMuted, fontSize: 14 }}>
              {currentPlayer.name} is thinking...
            </span>
          </div>
        )}

        {/* Dealer playing indicator */}
        {(game.phase === GAME_PHASE.DEALER_TURN || game.phase === GAME_PHASE.RESOLVING) && (
          <div style={{ textAlign: 'center', padding: 16 }}>
            <span style={{ ...themeStyles?.textMuted, fontSize: 14 }}>
              Dealer playing...
            </span>
          </div>
        )}
      </div>

      {/* === BOTTOM ZONE — pinned === */}
      <div className="bj-bottom" style={styles.bottomZone}>
        {/* Betting phase */}
        {game.phase === GAME_PHASE.BETTING && !isSpectating && (
          <div key={frozenKey} {...frozen}>
            <BlackjackBetting
              players={game.players}
              onPlaceBet={handlePlaceBet}
              onDeal={handleDeal}
              lastBet={game.lastBet}
              localPlayerIndex={localPlayerIndex >= 0 ? localPlayerIndex : 0}
              isHost={isHost}
              awayIds={awayIds}
              allowShortDeal={isMultiplayer}
              onRecharge={handleRecharge}
              canRecharge
              rechargeAmount={BLACKJACK_RECHARGE_AMOUNT}
              balancePulse={balancePulse}
              themeStyles={themeStyles}
            />
          </div>
        )}

        {/* Whose turn it is — pinned, so it shows however long the table is */}
        {isPlayerTurn && !isLocalPlayerTurn && isMultiplayer && multiplayer.connectionStatus !== 'disconnected' && (
          <div style={{ textAlign: 'center', padding: 16 }} role="status">
            <span style={{ ...themeStyles?.textMuted, fontSize: 14 }}>
              Waiting for {game.players[game.currentPlayerIndex]?.name}...
            </span>
          </div>
        )}

        {/* Player controls — only show when it's the local player's turn */}
        {isLocalPlayerTurn && !canAct && multiplayer.connectionStatus === 'reconnecting' && (
          <div style={{ textAlign: 'center', padding: 16 }}>
            <span style={{ ...themeStyles?.textMuted, fontSize: 14 }}>
              Your turn — reconnecting…
            </span>
          </div>
        )}
        {isLocalPlayerTurn && canAct && availableActions.length > 0 && (
          <BlackjackControls
            availableActions={availableActions}
            onAction={handleAction}
            hint={hint}
            showHint={hintMode === 'before'}
            themeStyles={themeStyles}
            doubleForLessAmount={
              activeHand && currentPlayer.chips < activeHand.bet
                ? currentPlayer.chips
                : null
            }
          />
        )}

        {/* Results */}
        {game.phase === GAME_PHASE.ROUND_OVER && (
          <div key={frozenKey} {...frozen}>
            <BlackjackResults
              results={game.results}
              onNewRound={isHost ? handleNewRound : undefined}
              waitingText={multiplayer.connectionStatus === 'disconnected' ? null : undefined}
              showNewShoe={showNewShoe}
              localChips={localPlayer?.chips ?? 0}
              onRecharge={handleRecharge}
              canRecharge={!isSpectating}
              rechargeAmount={BLACKJACK_RECHARGE_AMOUNT}
              themeStyles={themeStyles}
            />
          </div>
        )}

        {/* Stats bar */}
        <div style={styles.statsBar}>
          <span style={{ ...themeStyles?.textMuted, fontSize: 11 }}>
            Played: {game.stats.handsPlayed}
          </span>
          <span style={{ ...themeStyles?.textMuted, fontSize: 11 }}>
            Won: {game.stats.handsWon}
          </span>
          <span style={{ ...themeStyles?.textMuted, fontSize: 11 }}>
            BJ: {game.stats.blackjacks}
          </span>
          <span style={{ ...themeStyles?.textMuted, fontSize: 11 }}>
            {game.stats.handsPlayed > 0
              ? `Win%: ${Math.round((game.stats.handsWon / game.stats.handsPlayed) * 100)}%`
              : 'Win%: —'}
          </span>
          {/* Not dealt in: no stack of their own to report (localPlayer falls
              back to seat 0 so the rest of the table can render). */}
          {!isSpectating && (() => {
            const net = (localPlayer?.chips ?? 0) - game.totalBuyIn;
            return (
              <span style={{ fontSize: 11, color: net > 0 ? 'var(--win)' : net < 0 ? 'var(--loss)' : 'var(--neutral)' }}>
                Net: {net > 0 ? `+$${net}` : net < 0 ? `-$${Math.abs(net)}` : '$0'}
              </span>
            );
          })()}
        </div>
      </div>

      {/* Rules modal */}
      {showRules && (
        <BlackjackRules
          onClose={() => setShowRules(false)}
          themeStyles={themeStyles}
        />
      )}

      {/* Strategy chart modal */}
      {showStrategy && (
        <BlackjackStrategy
          onClose={() => setShowStrategy(false)}
          themeStyles={themeStyles}
          rules={game.config}
        />
      )}
    </div>
  );
}

const styles = {
  container: {
    display: 'flex',
    flexDirection: 'column',
    flex: 1,
    height: 0,
    width: '100%',
    overflow: 'hidden',
  },
  topZone: {
    flexShrink: 0,
  },
  middleZone: {
    flex: 1,
    overflowY: 'auto',
    WebkitOverflowScrolling: 'touch',
    minHeight: 0,
  },
  bottomZone: {
    flexShrink: 0,
  },
  topBar: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '4px 12px',
  },
  topBarLeft: {
    display: 'flex',
    gap: 4,
  },
  topBarRight: {
    display: 'flex',
    gap: 4,
  },
  textBtn: {
    fontSize: 11.5,
    fontWeight: 600,
    letterSpacing: '0.03em',
    padding: '6px 10px',
    borderRadius: 9,
    cursor: 'pointer',
    transition: 'all 0.15s',
    whiteSpace: 'nowrap',
  },
  toggleActive: {
    boxShadow: '0 0 0 1px var(--brass-soft)',
    background: 'var(--brass-faint)',
    color: 'var(--brass-bright)',
  },
  connectionBar: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: '4px 12px',
    background: 'var(--surface)',
    borderRadius: 8,
    margin: '0 12px 4px',
  },
  errorOverlay: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    padding: '16px 20px',
    margin: '0 16px',
    background: 'var(--danger-bg)',
    borderRadius: 12,
    border: '1px solid var(--danger-line)',
  },
  countBar: {
    display: 'flex',
    justifyContent: 'center',
    gap: 16,
    padding: '4px 12px',
    background: 'var(--surface)',
    borderRadius: 8,
    margin: '0 12px',
  },
  dealerArea: {
    display: 'flex',
    justifyContent: 'center',
    padding: '8px 0',
    minHeight: 100,
  },
  compactPlayers: {
    display: 'flex',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 6,
    padding: '8px 12px',
  },
  compactPlayerChip: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    padding: '4px 12px',
    borderRadius: 16,
    background: 'var(--surface)',
  },
  compactPlayerChipLocal: {
    background: 'var(--brass-faint)',
    boxShadow: '0 0 0 1px var(--brass-soft)',
  },
  // Layout comes from the .bj-players class (responsive: column on phones,
  // row of seats on wide screens) — keep this free of layout properties.
  playersArea: {},
  playerSection: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 4,
  },
  localPlayerSection: {
    background: 'var(--brass-faint)',
    borderRadius: 12,
    padding: '4px 8px',
  },
  handsRow: {
    display: 'flex',
    gap: 8,
    justifyContent: 'center',
    flexWrap: 'wrap',
  },
  insurancePrompt: {
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
    padding: '12px 20px',
    margin: '0 16px',
    background: 'var(--brass-faint)',
    borderRadius: 12,
    border: '1px solid var(--brass-soft)',
  },
  insuranceActions: {
    display: 'flex',
    gap: 8,
  },
  insuranceBtn: {
    flex: 1,
    minHeight: 44,
    padding: '10px 16px',
    borderRadius: 10,
    border: 'none',
    fontSize: 14,
    fontWeight: 600,
    cursor: 'pointer',
  },
  helperBanner: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: '8px 16px',
    margin: '4px 12px',
    borderRadius: 8,
    textAlign: 'center',
    animation: 'bjBannerIn 0.2s ease-out',
  },
  statsBar: {
    display: 'flex',
    justifyContent: 'center',
    gap: 16,
    padding: '8px 12px',
    borderTop: '1px solid var(--line)',
  },
};

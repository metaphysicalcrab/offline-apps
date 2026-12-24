import { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import { STORAGE_KEYS, HAPTIC_PATTERNS } from '../constants.js';
import { useLocalStorage } from './useLocalStorage.js';
import { shuffleDeck } from '../game/deck.js';
import {
  createMahjongGame, startHand, MAHJONG_PHASES, MAHJONG_ACTIONS, MAHJONG_STATE_VERSION,
  GAME_LENGTHS, SEAT_COUNT,
} from '../game/mahjongState.js';
import { getLegalActions, applyAction, seatsToAct, forcedDiscard } from '../game/mahjong.js';
import { nextHand } from '../game/mahjongSettlement.js';
import { chooseMahjongAction } from '../game/mahjongAi.js';

export const HUMAN_SEAT = 0;

// How long the computer players take, as a multiple of the normal pace.
export const MAHJONG_PACES = { relaxed: 1.6, normal: 1, fast: 0.45 };

export const DEFAULT_MAHJONG_SETTINGS = {
  length: GAME_LENGTHS.SOUTH,
  redFives: true,
  indexed: true,
  pace: 'normal',
};

const EMPTY_RECORD = { games: 0, places: [0, 0, 0, 0] };
const NPC_NAMES = ['Aiko', 'Daichi', 'Emi', 'Haru', 'Kenji', 'Mika', 'Ren', 'Sora', 'Yumi'];

// Pacing, in milliseconds at normal pace.
const NPC_TURN_MS = 800; // a computer player's draw-and-discard
const NPC_CALL_MS = 700; // before a computer player claims a tile, so the discard is seen first
const NPC_PASS_MS = 40; // a computer player letting a tile go: no visible pause
const AUTO_DISCARD_MS = 650; // in riichi, the drawn tile goes straight back out

const A = MAHJONG_ACTIONS;
const CALL_ACTIONS = [A.CHI, A.PON, A.KAN, A.ANKAN, A.KAKAN];

// A saved game is only picked up again if this version of the engine wrote it
// and there is still something to play.
function resumableGame(saved) {
  if (!saved || typeof saved !== 'object') return null;
  if (saved.version !== MAHJONG_STATE_VERSION) return null;
  if (!Array.isArray(saved.players) || saved.players.length !== SEAT_COUNT) return null;
  const playing = [MAHJONG_PHASES.TURN, MAHJONG_PHASES.CALLS, MAHJONG_PHASES.HAND_OVER];
  return playing.includes(saved.phase) ? saved : null;
}

function cleanSettings(stored) {
  const settings = { ...DEFAULT_MAHJONG_SETTINGS, ...(stored && typeof stored === 'object' ? stored : {}) };
  if (!Object.values(GAME_LENGTHS).includes(settings.length)) settings.length = DEFAULT_MAHJONG_SETTINGS.length;
  if (!(settings.pace in MAHJONG_PACES)) settings.pace = DEFAULT_MAHJONG_SETTINGS.pace;
  settings.redFives = Boolean(settings.redFives);
  settings.indexed = Boolean(settings.indexed);
  return settings;
}

function cleanRecord(stored) {
  const valid = stored && Number.isInteger(stored.games) && Array.isArray(stored.places)
    && stored.places.length === SEAT_COUNT && stored.places.every(Number.isInteger);
  return valid ? stored : EMPTY_RECORD;
}

// The move the table makes on its own next, if any: a computer player's
// action, or the forced discard of a human hand in riichi.
export function automaticMove(game) {
  if (game.phase === MAHJONG_PHASES.TURN) {
    const seat = game.turn;
    if (game.players[seat].isNPC) {
      return { seat, action: chooseMahjongAction(game, seat), delay: NPC_TURN_MS };
    }
    const forced = forcedDiscard(game, seat);
    return forced ? { seat, action: forced, delay: AUTO_DISCARD_MS } : null;
  }
  if (game.phase === MAHJONG_PHASES.CALLS) {
    // A discard the person could take is theirs to answer first. Otherwise a
    // computer player's stronger claim would close the offer while they were
    // still deciding, and tell them what it held before they chose.
    const waiting = seatsToAct(game);
    if (waiting.length === 0 || waiting.some((s) => !game.players[s].isNPC)) return null;
    const seat = waiting[0];
    const action = chooseMahjongAction(game, seat);
    return { seat, action, delay: action.type === A.PASS ? NPC_PASS_MS : NPC_CALL_MS };
  }
  return null;
}

// Riichi mahjong for one person against three computer players: holds the
// game, paces the computer players, and keeps the game in localStorage so it
// survives a reload or a visit to another game.
export function useMahjong({ audio, haptics }) {
  const [saved, setSaved] = useLocalStorage(STORAGE_KEYS.MAHJONG_GAME, null);
  const [storedSettings, setStoredSettings] = useLocalStorage(STORAGE_KEYS.MAHJONG_SETTINGS, DEFAULT_MAHJONG_SETTINGS);
  const [storedRecord, setStoredRecord] = useLocalStorage(STORAGE_KEYS.MAHJONG_RECORD, EMPTY_RECORD);
  // Sitting at the table. A saved game waits on the menu until it is resumed.
  const [seated, setSeated] = useState(false);

  const settings = useMemo(() => cleanSettings(storedSettings), [storedSettings]);
  const record = useMemo(() => cleanRecord(storedRecord), [storedRecord]);
  const resumable = useMemo(() => resumableGame(saved), [saved]);
  const game = seated ? saved : null;

  const gameRef = useRef(game);
  gameRef.current = game;
  const feedbackRef = useRef({ audio, haptics });
  feedbackRef.current = { audio, haptics };

  const commit = useCallback((next) => {
    gameRef.current = next;
    setSaved(next);
  }, [setSaved]);

  const perform = useCallback((seat, action) => {
    const current = gameRef.current;
    const next = applyAction(current, seat, action);
    const { audio: sound, haptics: buzz } = feedbackRef.current;

    if (action.type === A.DISCARD || action.type === A.RIICHI || CALL_ACTIONS.includes(action.type)) {
      sound?.playFlip?.();
      if (seat === HUMAN_SEAT) buzz?.vibrate?.(HAPTIC_PATTERNS.tap);
    }
    if (next.phase === MAHJONG_PHASES.HAND_OVER && next.result.type === 'win') {
      const delta = next.result.deltas[HUMAN_SEAT];
      if (next.result.wins.some((w) => w.seat === HUMAN_SEAT)) {
        sound?.playSuccess?.();
        buzz?.vibrate?.(HAPTIC_PATTERNS.success);
      } else if (delta < 0) {
        sound?.playFail?.();
        buzz?.vibrate?.(HAPTIC_PATTERNS.fail);
      }
    }
    commit(next);
  }, [commit]);

  // Drive the computer players.
  const pace = MAHJONG_PACES[settings.pace];
  useEffect(() => {
    if (!game) return undefined;
    const move = automaticMove(game);
    if (!move) return undefined;
    const timer = setTimeout(() => perform(move.seat, move.action), move.delay * pace);
    return () => clearTimeout(timer);
  }, [game, pace, perform]);

  const legalActions = useMemo(() => (game ? getLegalActions(game, HUMAN_SEAT) : []), [game]);

  // A second tap can land before the table has redrawn; only moves that are
  // still on offer go through.
  const act = useCallback((action) => {
    const offered = getLegalActions(gameRef.current, HUMAN_SEAT);
    if (!offered.some((legal) => JSON.stringify(legal) === JSON.stringify(action))) return;
    perform(HUMAN_SEAT, action);
  }, [perform]);

  const startGame = useCallback(() => {
    const names = shuffleDeck(NPC_NAMES);
    const players = [
      { id: 'you', name: 'You', isNPC: false },
      ...[0, 1, 2].map((i) => ({ id: `npc-${i}`, name: names[i], isNPC: true })),
    ];
    const fresh = createMahjongGame({ players, length: settings.length, redFives: settings.redFives });
    feedbackRef.current.audio?.playShuffle?.();
    feedbackRef.current.haptics?.vibrate?.(HAPTIC_PATTERNS.shuffle);
    commit(startHand(fresh));
    setSeated(true);
  }, [commit, settings.length, settings.redFives]);

  const resumeGame = useCallback(() => {
    if (resumable) setSeated(true);
  }, [resumable]);

  // Back to the menu; the game stays saved.
  const leaveTable = useCallback(() => setSeated(false), []);

  const abandonGame = useCallback(() => {
    commit(null);
    setSeated(false);
  }, [commit]);

  // From a finished hand to the next deal, or to the final standings.
  const continueGame = useCallback(() => {
    const next = nextHand(gameRef.current);
    if (next.phase === MAHJONG_PHASES.GAME_OVER) {
      const place = next.final.standings.find((row) => row.seat === HUMAN_SEAT).place;
      setStoredRecord((prev) => {
        const base = cleanRecord(prev);
        return { games: base.games + 1, places: base.places.map((n, i) => (i === place - 1 ? n + 1 : n)) };
      });
      if (place === 1) {
        feedbackRef.current.audio?.playSuccess?.();
        feedbackRef.current.haptics?.vibrate?.(HAPTIC_PATTERNS.success);
      }
    } else {
      feedbackRef.current.audio?.playShuffle?.();
      feedbackRef.current.haptics?.vibrate?.(HAPTIC_PATTERNS.shuffle);
    }
    commit(next);
  }, [commit, setStoredRecord]);

  const updateSettings = useCallback((patch) => {
    setStoredSettings((prev) => cleanSettings({ ...cleanSettings(prev), ...patch }));
  }, [setStoredSettings]);

  return {
    game,
    legalActions,
    settings,
    updateSettings,
    record,
    hasSavedGame: resumable !== null,
    startGame,
    resumeGame,
    leaveTable,
    abandonGame,
    continueGame,
    act,
  };
}

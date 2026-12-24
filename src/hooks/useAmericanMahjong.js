import { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import { STORAGE_KEYS, HAPTIC_PATTERNS } from '../constants.js';
import { useLocalStorage } from './useLocalStorage.js';
import { shuffleDeck } from '../game/deck.js';
import {
  createAmericanGame, startHand, AMERICAN_PHASES as P, AMERICAN_ACTIONS as A,
  AMERICAN_STATE_VERSION, GAME_HANDS, DEFAULT_GAME_HANDS, SEAT_COUNT,
} from '../game/americanMahjongState.js';
import {
  getLegalActions, isLegalAction, applyAction, seatsToAct, nextHand,
} from '../game/americanMahjong.js';
import { chooseAmericanAction } from '../game/americanMahjongAi.js';

export const HUMAN_SEAT = 0;

// How long the computer players take, as a multiple of the normal pace.
export const AMERICAN_PACES = { relaxed: 1.6, normal: 1, fast: 0.45 };

export const DEFAULT_AMERICAN_SETTINGS = {
  hands: DEFAULT_GAME_HANDS,
  charleston: true,
  hints: true,
  pace: 'normal',
};

const EMPTY_RECORD = { games: 0, places: [0, 0, 0, 0] };
const NPC_NAMES = ['Ada', 'Bea', 'Cora', 'Edie', 'Gus', 'Hal', 'Ida', 'Lou', 'Mae', 'Sal'];

// Pacing, in milliseconds at normal pace.
const NPC_TURN_MS = 850; // a computer player's draw-and-discard
const NPC_EXCHANGE_MS = 700; // taking a joker, so the swap is seen before the discard
const NPC_CALL_MS = 700; // before a computer player claims a tile, so the discard is seen first
const NPC_PASS_MS = 40; // a computer player letting a tile go: no visible pause
const NPC_CHARLESTON_MS = 120; // choosing tiles to pass, while the person chooses theirs

// A saved game is only picked up again if this version of the engine wrote it
// and there is still something to play.
function resumableGame(saved) {
  if (!saved || typeof saved !== 'object') return null;
  if (saved.version !== AMERICAN_STATE_VERSION) return null;
  if (!Array.isArray(saved.players) || saved.players.length !== SEAT_COUNT) return null;
  const playing = [P.CHARLESTON, P.TURN, P.CALLS, P.HAND_OVER];
  return playing.includes(saved.phase) ? saved : null;
}

function cleanSettings(stored) {
  const settings = { ...DEFAULT_AMERICAN_SETTINGS, ...(stored && typeof stored === 'object' ? stored : {}) };
  if (!Object.values(GAME_HANDS).includes(settings.hands)) settings.hands = DEFAULT_AMERICAN_SETTINGS.hands;
  if (!(settings.pace in AMERICAN_PACES)) settings.pace = DEFAULT_AMERICAN_SETTINGS.pace;
  settings.charleston = Boolean(settings.charleston);
  settings.hints = Boolean(settings.hints);
  return settings;
}

function cleanRecord(stored) {
  const valid = stored && Number.isInteger(stored.games) && Array.isArray(stored.places)
    && stored.places.length === SEAT_COUNT && stored.places.every(Number.isInteger);
  return valid ? stored : EMPTY_RECORD;
}

// The move the table makes on its own next, if any: a computer player's.
export function automaticMove(game) {
  const waiting = seatsToAct(game);
  const npcs = waiting.filter((seat) => game.players[seat].isNPC);
  if (npcs.length === 0) return null;
  const [seat] = npcs;
  if (game.phase === P.CHARLESTON) {
    // Everyone chooses at once and nobody sees a choice before the tiles
    // move, so the computer players need not wait for the person.
    return { seat, action: chooseAmericanAction(game, seat), delay: NPC_CHARLESTON_MS };
  }
  if (game.phase === P.TURN) {
    const action = chooseAmericanAction(game, seat);
    return { seat, action, delay: action.type === A.EXCHANGE ? NPC_EXCHANGE_MS : NPC_TURN_MS };
  }
  // A discard the person could take is theirs to answer first. Otherwise a
  // computer player's stronger claim would close the offer while they were
  // still deciding, and tell them what it held before they chose.
  if (npcs.length < waiting.length) return null;
  const action = chooseAmericanAction(game, seat);
  return { seat, action, delay: action.type === A.PASS ? NPC_PASS_MS : NPC_CALL_MS };
}

// American Mah Jongg for one person against three computer players: holds the
// game, paces the computer players, and keeps the game in localStorage so it
// survives a reload or a visit to another game.
export function useAmericanMahjong({ audio, haptics }) {
  const [saved, setSaved] = useLocalStorage(STORAGE_KEYS.AMERICAN_MAHJONG_GAME, null);
  const [storedSettings, setStoredSettings] = useLocalStorage(
    STORAGE_KEYS.AMERICAN_MAHJONG_SETTINGS, DEFAULT_AMERICAN_SETTINGS,
  );
  const [storedRecord, setStoredRecord] = useLocalStorage(STORAGE_KEYS.AMERICAN_MAHJONG_RECORD, EMPTY_RECORD);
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

    if ([A.DISCARD, A.CALL, A.EXCHANGE].includes(action.type)) {
      sound?.playFlip?.();
      if (seat === HUMAN_SEAT) buzz?.vibrate?.(HAPTIC_PATTERNS.tap);
    }
    if (current.phase === P.CHARLESTON && seat === HUMAN_SEAT) buzz?.vibrate?.(HAPTIC_PATTERNS.tap);
    // Tiles changing hands in the Charleston.
    if (current.phase === P.CHARLESTON && next.charleston.step !== current.charleston.step) {
      sound?.playShuffle?.();
    }
    if (next.phase === P.HAND_OVER && next.result.type === 'win') {
      if (next.result.seat === HUMAN_SEAT) {
        sound?.playSuccess?.();
        buzz?.vibrate?.(HAPTIC_PATTERNS.success);
      } else {
        sound?.playFail?.();
        buzz?.vibrate?.(HAPTIC_PATTERNS.fail);
      }
    }
    commit(next);
  }, [commit]);

  // Drive the computer players.
  const pace = AMERICAN_PACES[settings.pace];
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
    if (!isLegalAction(gameRef.current, HUMAN_SEAT, action)) return;
    perform(HUMAN_SEAT, action);
  }, [perform]);

  const startGame = useCallback(() => {
    const names = shuffleDeck(NPC_NAMES);
    const players = [
      { id: 'you', name: 'You', isNPC: false },
      ...[0, 1, 2].map((i) => ({ id: `npc-${i}`, name: names[i], isNPC: true })),
    ];
    const fresh = createAmericanGame({ players, hands: settings.hands, charleston: settings.charleston });
    feedbackRef.current.audio?.playShuffle?.();
    feedbackRef.current.haptics?.vibrate?.(HAPTIC_PATTERNS.shuffle);
    commit(startHand(fresh));
    setSeated(true);
  }, [commit, settings.hands, settings.charleston]);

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
    if (next.phase === P.GAME_OVER) {
      const { place } = next.final.standings.find((row) => row.seat === HUMAN_SEAT);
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

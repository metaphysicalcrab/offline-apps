import React, { useState, useCallback } from 'react';
import { GAME_MODES, HAPTIC_PATTERNS } from './constants.js';
import { useDeck } from './hooks/useDeck.js';
import { useGameMode } from './hooks/useGameMode.js';
import { useTurnTracker } from './hooks/useTurnTracker.js';
import { useAudio } from './hooks/useAudio.js';
import { useHaptics } from './hooks/useHaptics.js';
import { useShake } from './hooks/useShake.js';
import { useTheme } from './hooks/useTheme.js';
import { useAppearance } from './hooks/useAppearance.js';
import Card from './components/Card.jsx';
import DeckControls from './components/DeckControls.jsx';
import GameModeSelector from './components/GameModeSelector.jsx';
import HighLowControls from './components/HighLowControls.jsx';
import KingsCupOverlay from './components/KingsCupOverlay.jsx';
import TurnTracker from './components/TurnTracker.jsx';
import CardHistory from './components/CardHistory.jsx';
import SettingsPanel from './components/SettingsPanel.jsx';
import RulesEditor from './components/RulesEditor.jsx';
import ActiveRulesList from './components/ActiveRulesList.jsx';
import HowToPlay from './components/HowToPlay.jsx';
import BlackjackGame from './components/BlackjackGame.jsx';

export default function App() {
  const { theme, themeStyles, toggleTheme } = useTheme();
  const deck = useDeck();
  const gameMode = useGameMode();
  const turns = useTurnTracker();
  const audio = useAudio();
  const haptics = useHaptics();
  const appearance = useAppearance();

  const [showSettings, setShowSettings] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [showHowToPlay, setShowHowToPlay] = useState(false);
  const [lastOutcome, setLastOutcome] = useState(null);

  const handleDraw = useCallback(() => {
    const result = deck.draw();
    if (!result) return;

    audio.playFlip();
    haptics.vibrate(HAPTIC_PATTERNS.tap);
    turns.nextTurn();

    if (gameMode.mode === GAME_MODES.KINGS_CUP) {
      gameMode.handleKingsCupDraw(result.card);
    }
  }, [deck.draw, audio, haptics, turns, gameMode]);

  const handleHighLowGuess = useCallback((guess) => {
    const result = deck.draw();
    if (!result) return;

    audio.playFlip();
    haptics.vibrate(HAPTIC_PATTERNS.tap);
    turns.nextTurn();

    if (result.prevCard) {
      const hlResult = gameMode.handleHighLowGuess(guess, result.prevCard, result.card);
      setLastOutcome(hlResult.outcome);
      if (hlResult.outcome === 'correct') {
        audio.playSuccess();
        haptics.vibrate(HAPTIC_PATTERNS.success);
      } else {
        audio.playFail();
        haptics.vibrate(HAPTIC_PATTERNS.fail);
      }
    }
  }, [deck.draw, audio, haptics, turns, gameMode]);

  const handleShuffle = useCallback(() => {
    deck.shuffle();
    audio.playShuffle();
    haptics.vibrate(HAPTIC_PATTERNS.shuffle);
    gameMode.resetModeState();
    setLastOutcome(null);
  }, [deck.shuffle, audio, haptics, gameMode]);

  const { shakeEnabled, setShakeEnabled, requestShakePermission } = useShake(handleShuffle);

  const handleReset = useCallback(() => {
    deck.reset();
    gameMode.resetModeState();
    setLastOutcome(null);
  }, [deck.reset, gameMode]);

  return (
    <div style={{
      ...themeStyles.app,
      fontFamily: appearance.fontFamily,
      ...(gameMode.mode === GAME_MODES.BLACKJACK ? { height: '100dvh', maxHeight: '100dvh', overflow: 'hidden' } : {}),
    }}>
      <header className="app-header" style={themeStyles.header}>
        <div className="brand" aria-label="Draw">
          DRAW<span className="brand-suit">♠</span>
        </div>
        <div className="header-actions">
          <button className="icon-btn" onClick={() => setShowHowToPlay(true)} aria-label="How to play">
            <HelpIcon />
          </button>
          <button className="icon-btn" onClick={toggleTheme} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}>
            {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
          </button>
          <button className="icon-btn" onClick={() => setShowSettings(true)} aria-label="Settings">
            <SettingsIcon />
          </button>
        </div>
        <GameModeSelector
          mode={gameMode.mode}
          setMode={gameMode.setMode}
          hasActiveState={gameMode.activeRules?.length > 0 || gameMode.streak > 0 || gameMode.kingCount > 0}
          themeStyles={themeStyles}
        />
      </header>

      {gameMode.mode === GAME_MODES.BLACKJACK ? (
        <BlackjackGame
          themeStyles={themeStyles}
          audio={audio}
          haptics={haptics}
        />
      ) : (
        <main className="play-area">
          <TurnTracker
            players={turns.players}
            currentPlayer={turns.currentPlayer}
            currentIndex={turns.currentIndex}
            addPlayer={turns.addPlayer}
            removePlayer={turns.removePlayer}
            themeStyles={themeStyles}
          />

          <Card
            card={deck.currentCard}
            drawKey={deck.drawKey}
            themeStyles={themeStyles}
            cardBackColor={appearance.cardBackColor}
            cardBackStyle={appearance.cardBackStyle}
          />

          {gameMode.mode === GAME_MODES.KINGS_CUP && (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, padding: '0 20px', marginBottom: 8, width: '100%' }}>
              <KingsCupOverlay
                card={deck.currentCard}
                kingCount={gameMode.kingCount}
                customRules={gameMode.customRules}
                currentPlayer={turns.currentPlayer}
                onAddRule={gameMode.addActiveRule}
                themeStyles={themeStyles}
              />
              <ActiveRulesList
                rules={gameMode.activeRules}
                onRemove={gameMode.removeActiveRule}
                themeStyles={themeStyles}
              />
            </div>
          )}

          {gameMode.mode === GAME_MODES.HIGH_LOW && (
            <HighLowControls
              currentCard={deck.currentCard}
              streak={gameMode.streak}
              bestStreak={gameMode.bestStreak}
              onGuess={handleHighLowGuess}
              lastOutcome={lastOutcome}
              drawKey={deck.drawKey}
              themeStyles={themeStyles}
            />
          )}

          <DeckControls
            cardsRemaining={deck.cardsRemaining}
            canUndo={!!deck.currentCard}
            onDraw={handleDraw}
            onUndo={deck.undo}
            onShuffle={handleShuffle}
            onReset={handleReset}
            themeStyles={themeStyles}
          />

          <CardHistory history={deck.history} themeStyles={themeStyles} />
        </main>
      )}

      {showSettings && (
        <SettingsPanel
          muted={audio.muted}
          setMuted={audio.setMuted}
          hapticsEnabled={haptics.hapticsEnabled}
          setHapticsEnabled={haptics.setHapticsEnabled}
          shakeEnabled={shakeEnabled}
          setShakeEnabled={setShakeEnabled}
          requestShakePermission={requestShakePermission}
          theme={theme}
          toggleTheme={toggleTheme}
          players={turns.players}
          addPlayer={turns.addPlayer}
          removePlayer={turns.removePlayer}
          onResetAll={handleReset}
          onEditRules={() => { setShowSettings(false); setShowRules(true); }}
          onClose={() => setShowSettings(false)}
          themeStyles={themeStyles}
          appearance={appearance}
        />
      )}

      {showRules && (
        <RulesEditor
          customRules={gameMode.customRules}
          onSave={gameMode.saveRules}
          onReset={gameMode.resetRules}
          onClose={() => setShowRules(false)}
          themeStyles={themeStyles}
        />
      )}

      {showHowToPlay && (
        <HowToPlay
          mode={gameMode.mode}
          onClose={() => setShowHowToPlay(false)}
          themeStyles={themeStyles}
        />
      )}
    </div>
  );
}

const iconProps = {
  width: 19,
  height: 19,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
};

function HelpIcon() {
  return (
    <svg {...iconProps}>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.3 9.2a2.8 2.8 0 0 1 5.4 1c0 1.8-2.7 2.3-2.7 4" />
      <circle cx="12" cy="17.4" r="0.4" fill="currentColor" stroke="none" />
    </svg>
  );
}

function SunIcon() {
  return (
    <svg {...iconProps}>
      <circle cx="12" cy="12" r="4.2" />
      <path d="M12 2.5v2.4M12 19.1v2.4M2.5 12h2.4M19.1 12h2.4M5 5l1.7 1.7M17.3 17.3 19 19M5 19l1.7-1.7M17.3 6.7 19 5" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg {...iconProps}>
      <path d="M20 13.5A8.3 8.3 0 0 1 10.5 4 8.5 8.5 0 1 0 20 13.5Z" />
    </svg>
  );
}

function SettingsIcon() {
  return (
    <svg {...iconProps}>
      <path d="M4 7.5h9M17 7.5h3M4 16.5h3M11 16.5h9" />
      <circle cx="15" cy="7.5" r="2" />
      <circle cx="9" cy="16.5" r="2" />
    </svg>
  );
}

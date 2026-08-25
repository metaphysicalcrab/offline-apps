import React from 'react';
import { GAME_MODES } from '../constants.js';

const modes = [
  { key: GAME_MODES.FREE_DRAW, label: 'Free Draw' },
  { key: GAME_MODES.KINGS_CUP, label: "King's Cup" },
  { key: GAME_MODES.HIGH_LOW, label: 'High-Low' },
  { key: GAME_MODES.BLACKJACK, label: 'Blackjack' },
];

export default function GameModeSelector({ mode, setMode, hasActiveState }) {
  const handleModeChange = (newMode) => {
    if (newMode === mode) return;
    if (hasActiveState && !confirm('Switch mode? This will reset your current progress.')) return;
    setMode(newMode);
  };

  return (
    <div className="mode-tabs" role="tablist" aria-label="Game mode">
      {modes.map((m) => (
        <button
          key={m.key}
          className="mode-tab"
          onClick={() => handleModeChange(m.key)}
          role="tab"
          aria-selected={mode === m.key}
        >
          {m.label}
        </button>
      ))}
    </div>
  );
}

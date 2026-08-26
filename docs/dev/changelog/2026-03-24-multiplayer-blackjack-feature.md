---
title: Multiplayer blackjack feature
date: 2026-03-24
author: metaphysicalcrab
related: [../decisions/2026-03-24-peerjs-webrtc-multiplayer.md, ../decisions/2026-03-24-blackjack-lobby-pattern.md]
---

**Focus:** Full blackjack game mode with multi-device multiplayer and casino practice tools

- Added BLACKJACK game mode with full casino rules (6-deck shoe, split/re-split up to 4, double down, insurance, surrender)
- Built pure game logic engine (`src/game/blackjack.js`) and basic strategy engine (`src/game/blackjackStrategy.js`)
- Created `useBlackjack` hook with useReducer state machine (betting → dealing → insurance → player turn → dealer turn → resolve)
- Built 8 new UI components: BlackjackGame, BlackjackHand, BlackjackBetting, BlackjackControls, BlackjackResults, BlackjackRules, BlackjackStrategy, BlackjackLobby
- Added practice tools: real-time optimal play hints, Hi-Lo card counting display (running count + true count), basic strategy chart (hard/soft/pairs), comprehensive rules breakdown with casino etiquette
- Added PeerJS (WebRTC) for multi-device multiplayer via room codes — host-authoritative model, no backend needed
- Stats tracking: hands played, win rate, blackjacks, persisted to localStorage
- Decisions made: DEC-002 (PeerJS for multiplayer), DEC-003 (lobby pattern)

---
title: NPC multiplayer for solo blackjack
date: 2026-03-25
status: accepted
spec:
tags: [blackjack, npc, feature]
author: metaphysicalcrab
id: PRO-001
related: []
---

**Summary:** Add AI-controlled NPC players to the solo blackjack table to simulate a real casino environment with multiple players.

**Motivation:** Solo blackjack is 1v1 against the dealer, which doesn't capture the feel of a real casino table. NPCs add visual activity, affect shoe depletion, and make practice more immersive.

**Outcome:** Implemented. NPCs use `isNPC` flag on existing player model. Leverage `getOptimalAction()` from strategy engine for NPC decisions (~90% accuracy). Auto-bet proportional to chips with randomization. Staggered delays for visual realism. Seat order randomizes each round. Configurable 0-5 NPCs from lobby. New file `src/game/npcPlayer.js`, changes to useBlackjack.js reducer, BlackjackLobby.jsx, and BlackjackGame.jsx.

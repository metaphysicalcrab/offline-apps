---
title: Texas Hold'em (NPCs + multi-device multiplayer)
date: 2026-08-25
status: accepted
spec: ../specs/plans/2026-08-25-suite-expansion.md
tags: [casino, game-mode, holdem, multiplayer, npc]
author: metaphysicalcrab
related: [2026-08-25-video-poker.md, ../decisions/2026-03-24-host-authoritative-state-sync.md]
---

**Summary:** No-limit Texas Hold'em at one table: blinds, four betting streets (preflop/flop/turn/river) with check/call/bet/raise/fold, all-ins with side pots, showdown via the shared poker evaluator (best 5 of 7). Solo vs. NPC opponents (hand-strength + position heuristic with looseness personalities) or multi-device via the existing host-authoritative PeerJS pattern and lobby. Reuses cards, chips, seat panels, and turn timeout.

**Motivation:** The marquee use of the multiplayer infrastructure and the most-requested casino game genre; every building block (evaluator from Video Poker, sync from Blackjack, NPC pattern) exists by the time this lands. Largest single feature — built last, engine-first with tests.

**Outcome:** Implemented 2026-08-25. `src/game/holdem.js` + `holdemNpc.js` (19 tests: blinds, min-raise, short all-in non-reopening, side pots, splits) + `HoldemGame.jsx`: solo vs 1-5 personality NPCs, host-authoritative multiplayer over `useMultiplayer('HE')` with QR/deep-link join, sizing presets, showdown reveals, persistent solo bankroll.

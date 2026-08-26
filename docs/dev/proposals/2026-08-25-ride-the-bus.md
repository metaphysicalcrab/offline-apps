---
title: Ride the Bus (party game mode)
date: 2026-08-25
status: accepted
spec: ../specs/plans/2026-08-25-suite-expansion.md
tags: [party, game-mode, ride-the-bus]
author: metaphysicalcrab
related: []
---

**Summary:** The classic four-phase pregame guessing game as a new Party mode: each player answers (1) red or black, (2) higher or lower than their first card, (3) inside or outside their first two, (4) suit. Wrong = drink; right = give a drink (phase number = sips). Pass-the-phone multiplayer via the existing turn tracker; a "bus rounds" summary at the end.

**Motivation:** The natural companion to King's Cup for the party audience, and its logic is an extension of High-Low mechanics the app already has (card comparison, guess feedback, streaks).

**Outcome:** Implemented 2026-08-25. `src/game/rideTheBus.js` (26 tests) + `RideTheBusGame.jsx`: four calls with tie-drinks rules, pass-the-phone via the turn tracker, 2/4/6/8 sips, end-of-line summary with per-card marks.

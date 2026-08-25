---
title: Vitest test suite for the pure game engines
date: 2026-08-25
status: accepted
spec: ../specs/plans/2026-08-25-suite-expansion.md
tags: [testing, vitest, game-logic]
author: metaphysicalcrab
related: [../learnings/2026-08-25-soft-hand-flag-inverted.md]
---

**Summary:** Add Vitest (dev dependency) and unit tests for every module in `src/game/` — existing (blackjack, blackjackStrategy, deck, kingsCupRules, npcPlayer) and all new engines added by the suite expansion. `npm test` runs them; new engines are built test-first.

**Motivation:** The 2026-08-25 review found four money-math bugs in pure functions ([soft-hand flag inverted](../learnings/2026-08-25-soft-hand-flag-inverted.md), split-21 paid 3:2, insurance paid 1:1, wrong strategy cells) that a small test file would have caught immediately. `src/game/` has zero React dependencies — the easiest possible code to test — and every new game multiplies the risk.

**Outcome:** Implemented 2026-08-25. Vitest wired as `npm test`; 330 tests across 10 files - 5 backfilled over the existing engines (blackjack, strategy, deck, kingsCup, npcPlayer) and 5 covering the new ones (pokerEval, videoPoker, baccarat, rideTheBus, holdem). New engines were built test-first by parallel agents against explicit API contracts.

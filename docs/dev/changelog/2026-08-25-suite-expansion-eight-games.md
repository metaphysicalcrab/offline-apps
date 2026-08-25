---
title: Suite expansion — twelve proposals shipped, four new games, tests, hardened multiplayer
date: 2026-08-25
author: metaphysicalcrab
related: [../specs/plans/2026-08-25-suite-expansion.md, ../proposals/2026-08-25-texas-holdem.md, ../proposals/2026-08-25-multiplayer-hardening.md, ../features/game-registry.md]
---

**Focus:** Proposal, plan, and same-day build of the full suite expansion — all twelve 2026-08-25 proposals implemented.

- **Foundations:** Vitest (`npm test`, 330 tests across 10 engine files — 5 backfilled, 5 new, new engines built test-first by parallel agents against explicit contracts); game registry + picker replacing the tab strip (8 games, Party/Casino groups); `GameModeSelector` retired.
- **Multiplayer hardened & validated:** Open Relay TURN added to ICE (fixes strict-NAT/cellular failures — the flakiness previously blamed on Vercel, which only serves static files); per-game room tags (`BJ-`/`HE-`); scan-to-join QR on host screens; `/?join=CODE` deep link prefix-routes to the right game. Verified live: two browser sessions through the real PeerJS cloud — create, deep-link join, bet round-trip guest→host→broadcast.
- **Blackjack practice depth:** Table Rules screen (decks, S17/H17, 3:2 vs 6:5, DAS, resplit, surrender, insurance; APPLY_CONFIG keeps the bankroll); H17 strategy overlay so advisor/NPCs/drills/chart follow the configured rules (also corrected the S17 base: 11 vs A hits); Practice hub with weighted strategy drills and a Hi-Lo counting trainer; Stats dashboard with a bankroll sparkline from a new 200-round ring buffer.
- **New games:** Ride the Bus (party, pass-the-phone, tie-drinks rules); Video Poker (9/6 Jacks or Better on a new shared poker evaluator); Baccarat (full tableau — all 80 banker rows tested — with road strip); Texas Hold'em (no-limit engine with side pots and short-all-in rules, personality NPCs, solo + host-authoritative multiplayer).
- All verified in-browser at phone and desktop sizes: full hands played in Hold'em (bet → fold-win → payout), Video Poker (pair of aces paid), Baccarat (banker-0 draw tableau), Ride the Bus, drill scoring, table-rules editor.
- Docs: 12 proposals with outcomes, 6 feature docs, plan in specs/plans, architecture/stack refreshed.

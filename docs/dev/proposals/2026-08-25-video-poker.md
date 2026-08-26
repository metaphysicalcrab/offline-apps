---
title: Video Poker — Jacks or Better
date: 2026-08-25
status: accepted
spec: ../specs/plans/2026-08-25-suite-expansion.md
tags: [casino, game-mode, video-poker, poker-evaluator]
author: metaphysicalcrab
related: [2026-08-25-texas-holdem.md]
---

**Summary:** Single-player 9/6 Jacks or Better: bet 1–5 credits, deal five cards, tap cards to hold, draw, get paid per the paytable (royal 800/4000-at-max-bet down to jacks-or-better 1:1). Requires a 5-card poker hand evaluator (`src/game/pokerEval.js`) — built rank-complete so Hold'em can reuse it for 7-card evaluation. Credits persist to localStorage.

**Motivation:** Pure-logic, offline-perfect casino game with a natural fit for the practice identity; the hand evaluator it forces into existence is the foundation Hold'em needs anyway.

**Outcome:** Implemented 2026-08-25. `pokerEval.js` (30 tests, shared 5/7-card evaluator) + `videoPoker.js` (8 tests, 9/6 paytable with high-pair qualifier) + `VideoPokerGame.jsx`: hold/draw flow, live paytable highlighting, persistent credits and stats.

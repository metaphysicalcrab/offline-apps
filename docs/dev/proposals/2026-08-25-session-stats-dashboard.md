---
title: Session stats dashboard
date: 2026-08-25
status: accepted
spec: ../specs/plans/2026-08-25-suite-expansion.md
tags: [stats, blackjack, localstorage]
author: metaphysicalcrab
related: []
---

**Summary:** A stats screen (from the blackjack lobby) showing bankroll over time (sparkline from a localStorage ring buffer of round results), win/loss/push/blackjack breakdown, doubles and splits won, and drill performance (strategy accuracy, counting accuracy). High-Low best streaks fold in.

**Motivation:** The app already tracks hands/wins/blackjacks but shows them as one cramped bar. Practice tools deserve a progress view — seeing accuracy trend upward is the retention loop for the casino-practice audience.

**Outcome:** Implemented 2026-08-25. `BlackjackStats.jsx` with an SVG bankroll sparkline fed by a 200-round ring buffer recorded in useBlackjack at ROUND_OVER, plus blackjack, drill, counting, and High-Low stat tiles.

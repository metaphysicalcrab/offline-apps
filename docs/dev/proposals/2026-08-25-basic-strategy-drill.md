---
title: Basic strategy drill mode
date: 2026-08-25
status: accepted
spec: ../specs/plans/2026-08-25-suite-expansion.md
tags: [blackjack, practice, drills]
author: metaphysicalcrab
related: [2026-08-25-card-counting-trainer.md]
---

**Summary:** Flashcard-style deliberate practice in a "Practice" hub inside the blackjack lobby: a random player hand vs. dealer upcard appears, the player picks Hit/Stand/Double/Split/Surrender, gets instant right/wrong with the explanation, and builds a scored streak. Weighting favors hands people actually miss (soft totals, pairs, surrender spots). Uses the live table-rules config so drills match the configured game.

**Motivation:** The in-game hint system teaches passively during play; drills are how basic strategy actually gets memorized. The strategy engine, explanation text, and feedback UI all exist — this is mostly one new screen.

**Outcome:** Implemented 2026-08-25 inside `BlackjackPractice.jsx`: weighted hand generator (pairs/softs/hard 12-17), instant feedback with explanations, streak + accuracy persisted to DRILL_STATS, advice follows the configured table rules.

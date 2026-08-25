---
title: Blackjack table rules screen (+ H17 strategy variants)
date: 2026-08-25
status: accepted
spec: ../specs/plans/2026-08-25-suite-expansion.md
tags: [blackjack, config, strategy]
author: metaphysicalcrab
related: [../decisions/2026-06-06-dealer-peeks-us-rules.md]
---

**Summary:** A "Table Rules" screen in the blackjack lobby exposing the already-persisted `BLACKJACK_CONFIG` (deck count, dealer soft-17 behavior, blackjack payout, double-after-split, resplit limit, surrender, insurance, starting chips). The strategy engine gains rule-awareness: H17 chart deviations (e.g. surrender 15/17 vs A, soft 18/19 doubles) apply when the dealer hits soft 17, so the advisor, drills, and NPCs stay correct under any configured rules.

**Motivation:** The config object already lives in localStorage with no UI to edit it. Players practicing for a specific casino need that casino's rules — and the advisor must not give S17 advice at an H17 table (the class of bug just fixed in reverse).

**Outcome:** Implemented 2026-08-25. `BlackjackTableRules.jsx` edits the persisted config (decks, S17/H17, 3:2 vs 6:5, DAS, resplit, surrender, insurance) via a new APPLY_CONFIG reducer case that keeps the bankroll; `getOptimalAction` gained an H17 deviation overlay (11/15/17 vs A, soft 18 vs 2, soft 19 vs 6, 8-8 vs A surrender) and every advisor/NPC/chart call site passes the live rules.

---
title: Card counting trainer
date: 2026-08-25
status: accepted
spec: ../specs/plans/2026-08-25-suite-expansion.md
tags: [blackjack, practice, counting]
author: metaphysicalcrab
related: [2026-08-25-basic-strategy-drill.md]
---

**Summary:** A Hi-Lo counting drill in the blackjack Practice hub: cards flash one at a time at a configurable speed (and count of cards), the player keeps the running count mentally, then enters their final count and gets checked. Tracks accuracy and best speed over time.

**Motivation:** The Hi-Lo values and deck engine already exist (`getHiLoValue`, `createShoe`); the in-game count display shows the answer rather than training the skill. Deliberate counting practice is the other half of the app's casino-practice identity.

**Outcome:** Implemented 2026-08-25 inside `BlackjackPractice.jsx`: three speeds (Relaxed/Casino/Pro), 10/20/40-card runs, stepper answer entry, exact-count accuracy persisted to COUNT_TRAINER_STATS.

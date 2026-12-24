---
title: An offer on screen could be withdrawn by a computer player answering first
date: 2026-12-24
severity: medium
tags: [mahjong, timers, npc, ux]
author: metaphysicalcrab
related: [../features/riichi-mahjong.md, 2026-08-25-guest-instances-must-not-run-authoritative-timers.md]
---

**What happened:** The browser run failed once with a button that disappeared between being found and being pressed: "Pass", during a claim window. It looked like a flaky test. It was the game: a person offered a chi could have the offer vanish under their finger about 0.7 s later, replaced by an opponent's "Pon".

**Root cause:** Two reasonable pieces that did not fit. The engine closes a claim window as soon as nobody still to answer could outrank the best claim made — correct, a pon beats a chi whatever the chi player says. And the hook let the computer players answer on their own timers while the person was still looking at their buttons. So a computer player's pon closed the window without the person, and also told them what that opponent held before they had chosen.

**Fix:** In `automaticMove`, the computer players do not answer a claim window while a person still has to. The person answers first; then the others, in turn. Covered by `src/hooks/useMahjong.test.js`.

**Prevention:** A test step that fails because a control went away is evidence about the product before it is evidence about the test: ask who else can change that screen, and on what clock. In any game where the app plays some seats, the order in which automated seats and people act is a rule of its own and deserves a test.

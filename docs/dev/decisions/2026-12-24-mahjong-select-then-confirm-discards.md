---
title: Mahjong hand tiles — tap to pick out, tap again to throw
date: 2026-12-24
status: accepted
tags: [mahjong, ui, touch-targets, accessibility]
author: metaphysicalcrab
related: [../features/riichi-mahjong.md, ../questions/2026-12-23-should-the-shared-toolbar-buttons-grow-to-44px.md]
---

**Context:** The design ruleset asks for touch targets of at least 44px. A mahjong hand is fourteen tiles in one row; on a 390px-wide phone each is about 25px wide. A discard cannot be taken back, and it is the most frequent action in the game.

**Options considered:**
1. **Two rows of seven, each tile 44px+** — Pros: meets the rule / Cons: breaks the one thing every mahjong player expects (a sorted hand read left to right, the drawn tile apart at the end) and costs a row of height the board needs.
2. **A horizontally scrolling hand** — Pros: big tiles / Cons: the hand is never visible whole; scrolling and tapping fight each other.
3. **Landscape only** — Pros: how mahjong apps are usually laid out / Cons: the rest of the app is portrait (the manifest locks it).
4. **One tap discards, tiles as they fit** — Pros: fastest / Cons: a 25px target and an irreversible action.
5. **One row; the first tap picks a tile out, a second tap on it — or the full-size Discard button — throws it (chosen)** — Pros: a mis-tap costs nothing, it only moves the selection; the confirming control is a normal 44px button; the picked tile lifts and the prompt names it; choosing a tile also previews what the hand would then wait on / Cons: two taps per discard.

**Decision:** Option 5, as a deliberate, bounded exception to the 44px rule: hand tiles are as wide as fourteen fit (about 25px on a 390px phone, capped at 46px), their tap area is stretched above and below the tile to about 50px tall, and no irreversible action hangs on a single tap of one. Every other control in the game — calls, riichi, pass, continue, menu options — is 44px or more.

**Consequences:** The pattern is specific to the hand. Riichi uses the same two steps (enter riichi mode, pick the tile, confirm). When a person in riichi has nothing to decide, the tiles are not tappable at all and the draw is thrown for them. If one-tap discards are wanted later they should be an opt-in setting, not the default.

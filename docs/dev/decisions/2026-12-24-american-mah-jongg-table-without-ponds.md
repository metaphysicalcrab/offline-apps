---
title: American Mah Jongg table — a tally of discards by face, and the nearest hand shown
date: 2026-12-24
status: accepted
tags: [mahjong, american, ui, layout]
author: metaphysicalcrab
related: [../features/american-mah-jongg.md, 2026-12-24-mahjong-select-then-confirm-discards.md, ../learnings/2026-12-24-a-grid-sized-by-width-alone-was-cut-off-on-short-screens.md]
---

**Context:** The riichi table is a square board with four ponds, because in riichi *who* threw *what, when* decides what is safe and what a player may win on. American Mah Jongg has no such rule. What a player needs from the discards is different: how many of a tile are gone, since that decides whether a hand on the card can still be made. The game also asks something riichi does not — reading a card of 47 hands against a rack — and the screen is a phone.

**Options considered:**
1. **Reuse the riichi board with four ponds** — Pros: familiar from the other game, shows who threw what / Cons: spends the middle of the screen on order and ownership, which the rules do not use, and leaves counting ("how many 3 Bams are out?") to the player across four piles of up to twenty-odd tiles each.
2. **One pile in throwing order, as on a real table** — Pros: true to the physical game / Cons: unreadable after thirty tiles on a phone; counting is still by eye.
3. **One grid of every face with a count (chosen)** — a 4 × 9 grid: Craks, Bams, Dots, then winds, dragons, flower and joker. A face nobody has thrown is dimmed; a thrown one is lit with a badge from 2 up; the latest is ringed, and a line of text says who threw it. Pros: the count a player needs is read at a glance; the layout never grows / Cons: order and ownership are not shown.

**Decision:** Option 3. The three other players are rows (side by side on a wide screen), each with seat wind, tiles in the rack, score and exposed groups — the exposures are the part of another player's game that matters here, since a joker in them can be taken. Above the rack, a line names the hand on the card nearest to the player's tiles and how far off it is; it opens the card, where the four nearest hands are laid out in tiles showing which are held, which a joker covers and which are still to find. The hint can be switched off ("Nearest hand") at the menu or the table.

**Consequences:** The table shares riichi's tile, rack, button and sheet styles but none of its board layout. If multi-device play is ever added, who-threw-what may matter more socially than it does against computer players; the talk line is where that would grow.

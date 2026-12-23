---
title: Should the app-wide header and table-toolbar buttons grow to 44px?
date: 2026-12-23
status: open
tags: [ui, touch-targets, accessibility, design]
author: metaphysicalcrab
related: [../rulesets/ai-collab.md, ../features/multiplayer-rooms.md]
---

**Question:** A phone-size pass over every multiplayer screen measured the tap targets. The ones that belong to multiplayer and custom amounts were brought up to 44px (see the changelog for 2026-12-23, second pass). What is left is shared chrome that every game uses:

| Control | Size at 390px wide |
|---|---|
| Header icons (How to play, theme, Settings) | 38 × 38 |
| Game picker | 362 × 37 |
| Table toolbar: "‹ Lobby", Rules, Chart, Hints, Count | 54–86 × 28 |

The project rule is 44px. Should these grow, and if so how — taller rows (costs vertical space on every game's table, which is already tight on a phone with three or more blackjack hands), or the same look with a larger invisible hit area (the `.tap-target` class added in this pass does exactly that, but the toolbar buttons sit 6px apart, so their hit areas would overlap)?

**Why it's open:** It is a design decision for the whole app, not a multiplayer fix, and it changes the look of every game. It was deliberately left out of the multiplayer pass.

**How to answer it:** Try the toolbar at 44px tall on a 390 × 844 screen with a five-seat blackjack table and decide whether the lost 16px matters; or regroup the five toolbar buttons (for example Rules / Chart / Hints / Count behind one "Table" menu) so fewer, larger buttons fit.

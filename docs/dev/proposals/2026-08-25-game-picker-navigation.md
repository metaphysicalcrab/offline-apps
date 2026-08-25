---
title: Game picker navigation — scale the shell from 4 modes to 8+
date: 2026-08-25
status: accepted
spec: ../specs/plans/2026-08-25-suite-expansion.md
tags: [navigation, ux, design]
author: metaphysicalcrab
related: [../decisions/2026-08-25-card-room-design-system.md]
---

**Summary:** Replace the 4-tab segmented control with a game picker: the header shows the current game's name; tapping it opens an overlay grid of game cards grouped **Party** (Free Draw, King's Cup, High-Low, Ride the Bus) and **Casino** (Blackjack, Video Poker, Baccarat, Hold'em). Games register in a central registry (name, group, component) so adding a game is one entry.

**Motivation:** The suite expansion doubles the game count; eight tabs don't fit a phone header and a scrolling tab strip hides games. A grouped picker matches the two audiences (party vs. practice) and gives each game room for a proper name and one-liner in the Card Room visual language.

**Outcome:** Implemented 2026-08-25. Registry in `src/games.js` (8 games, party/casino groups, tableLayout flag), `GamePicker.jsx` overlay grid, header game-switch button replacing the tab strip; `GameModeSelector.jsx` deleted.

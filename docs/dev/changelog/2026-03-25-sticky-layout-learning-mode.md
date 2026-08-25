---
title: Sticky layout + learning mode for blackjack
date: 2026-03-25
author: metaphysicalcrab
related: []
---

**Focus:** Improve mobile UX and add post-action feedback for learning basic strategy

- Restructured BlackjackGame layout into 3 zones: pinned top (dealer), scrollable middle (player hands), pinned bottom (controls/betting/stats)
- Dealer hand and action buttons now always visible on mobile without scrolling
- Replaced binary hints toggle (ON/OFF) with 3-way hint mode: OFF / BEFORE / AFTER
- AFTER mode shows green/red feedback after each action, comparing player choice to basic strategy optimal play
- Feedback auto-dismisses after 3 seconds and clears on phase changes

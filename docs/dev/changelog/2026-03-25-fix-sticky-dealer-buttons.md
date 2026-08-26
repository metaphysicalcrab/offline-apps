---
title: Fix sticky dealer/buttons not working
date: 2026-03-25
author: metaphysicalcrab
related: [../learnings/2026-03-25-minheight-breaks-nested-flex-scroll.md]
---

**Focus:** Fix the 3-zone layout so dealer hand and action buttons are truly pinned

- Root cause: App container used `minHeight: 100dvh` which allowed it to grow beyond viewport, breaking flex height constraints
- Fix: When in Blackjack mode, override app container to `height: 100dvh; overflow: hidden` so the 3-zone flex layout is properly constrained
- Dealer hand stays visible at top, action buttons stay pinned at bottom, only player hands scroll

---
title: Auto-scroll to active player
date: 2026-03-25
author: metaphysicalcrab
related: []
---

**Focus:** Reduce scrolling fatigue by auto-scrolling to the active player's hand

- Added refs to middle zone and player sections
- useEffect scrolls active player into view (smooth, centered) when turn changes
- Works for both local and NPC players during play phase

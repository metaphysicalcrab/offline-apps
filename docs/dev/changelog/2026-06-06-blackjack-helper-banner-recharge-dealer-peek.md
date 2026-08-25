---
title: "Blackjack: top helper banner, mid-game recharge, dealer peek"
date: 2026-06-06
author: metaphysicalcrab
related: [../decisions/2026-06-06-dealer-peeks-us-rules.md]
---

**Focus:** UX visibility fix, a way to top up funds, and a rules-correctness fix

- Moved the strategy helper/feedback banner into the pinned top zone so it's always visible regardless of scroll position or seat in the turn order
- Fixed after-mode feedback being wiped instantly when the last player acted — feedback now persists (cleared only when a new betting round begins) and auto-dismisses after 3s
- Added mid-game recharge: "＋ Add $500" button in betting plus a broke-state prompt in betting and results; only the host/solo player can recharge
- Added session net P&L to the stats bar (current chips − total buy-in, tracked in-memory and reset on table leave)
- Dealer now peeks for blackjack (US rules) so players can't hit/double/split into a dealer natural — see DEC-005
- Visual polish: banner slide-in animation and a balance pulse on top-up (both respect prefers-reduced-motion)
- Decisions made: DEC-005 (dealer peek)

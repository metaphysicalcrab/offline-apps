---
title: "Blackjack: haptic feedback"
date: 2026-06-06
author: metaphysicalcrab
related: []
---

**Focus:** Wire the previously-unused haptics into the blackjack table (mobile polish)

- `haptics` was passed into BlackjackGame but never used despite the infra existing in every other mode
- Added tap haptics on player actions (hit/stand/double/split/surrender), chip taps/bets, deal, insurance, next hand, and recharge
- Added round-outcome haptics for the local player: success on a net win, fail on a net loss, a distinct celebratory buzz on a natural blackjack, nothing on a push
- All routed through the existing `vibrate` helper, which self-guards on the user's haptics-enabled setting and `navigator.vibrate` support

---
title: Multiplayer guest instances ran the host's dealer/resolve timers
date: 2026-08-25
severity: high
tags: [multiplayer, peerjs, react, state-sync]
author: metaphysicalcrab
related: [../decisions/2026-03-24-host-authoritative-state-sync.md]
---

**What happened:** `useBlackjack`'s auto-advance effects (`DEALER_PLAY` after 500ms in DEALER_TURN, `RESOLVE` after 300ms in RESOLVING) keyed purely off local `state.phase`. A guest's synced copy of the host state hit those phases too, so guests independently re-ran dealer play and resolution, racing with incoming `SYNC_STATE` broadcasts — a stale local `RESOLVE` firing after a `ROUND_OVER` sync re-paid winnings on the guest's display until the next broadcast.

**Root cause:** In a host-authoritative design, replicas must be passive, but the hook had no concept of authority; and the reducer cases didn't guard their entry phase, so duplicate/stale dispatches were accepted.

**Fix:** `useBlackjack(isPassive)` skips both timers for guests, and `DEALER_PLAY`/`RESOLVE` are no-ops unless the state is exactly in the phase they advance from (defense in depth).

**Prevention:** When state is mirrored from an authority, audit every effect that *dispatches* — each one either runs only on the authority or is idempotent under replays. Phase-transition reducer cases should always validate the phase they transition from.

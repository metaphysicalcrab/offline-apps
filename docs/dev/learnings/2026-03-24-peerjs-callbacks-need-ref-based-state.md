---
title: PeerJS state sync needs ref-based access in callbacks
date: 2026-03-24
severity: medium
tags: [peerjs, react, hooks, stale-closure]
author: metaphysicalcrab
id: L-001
related: [../decisions/2026-03-24-host-authoritative-state-sync.md]
---

**What happened:** The `setOnAction` callback registered with PeerJS captures stale game state via closure, causing actions to be dispatched against outdated state.

**Root cause:** React hooks capture values at render time. PeerJS callbacks registered once don't re-capture updated state.

**Fix:** Use `useRef` to hold current game state (`gameRef.current = game`) and access via ref inside callbacks. The `setOnAction` callback reads from `gameRef.current` instead of the closure-captured `game`.

**Prevention:** Always use refs for values accessed in long-lived callbacks (WebSocket handlers, PeerJS data handlers, timers).

**Category:** Gotcha · **Time lost:** ~15 min

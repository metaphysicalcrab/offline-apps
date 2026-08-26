---
title: PeerJS default cloud server hangs silently when unreachable
date: 2026-03-25
severity: critical
tags: [peerjs, multiplayer, timeout, ux]
author: metaphysicalcrab
id: L-002
related: []
---

**What happened:** Clicking "Join" or "Create" in multiplayer lobby did nothing — no error, no loading, no feedback.

**Root cause:** `new Peer()` with no config uses the free PeerJS cloud server (`0.peerjs.com`). When unreachable, `peer.on('open')` never fires and there was no timeout. Combined with no loading state, users saw zero feedback.

**Fix:** Added explicit STUN server config, 8-second connection timeout that destroys the peer and shows an error, and `isConnecting` state for UI feedback.

**Prevention:** Always add connection timeouts for external service dependencies. Always show loading states for async connection operations.

**Category:** Bug · **Related:** PeerJS ^1.5.5, `src/hooks/useMultiplayer.js`

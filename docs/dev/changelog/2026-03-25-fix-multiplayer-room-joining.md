---
title: Fix multiplayer room joining
date: 2026-03-25
author: metaphysicalcrab
related: [../learnings/2026-03-25-peerjs-cloud-server-hangs-silently.md, ../learnings/2026-03-25-peerjs-guest-identity-requires-peer-id.md]
---

**Focus:** Fix three bugs preventing multiplayer blackjack from working

- Added PeerJS peer config with explicit STUN servers and 8-second connection timeout (was silently hanging forever when signaling server unreachable)
- Added `isConnecting` state + "Connecting..." button feedback in lobby (was showing no loading indicator)
- Fixed guest player ID resolution: guests now use their actual PeerJS peer ID instead of picking the first non-host player (was broken with 2+ guests)
- Expanded error handling for PeerJS error types (network, server-error, unavailable-id)
- Learnings logged: L-002, L-003

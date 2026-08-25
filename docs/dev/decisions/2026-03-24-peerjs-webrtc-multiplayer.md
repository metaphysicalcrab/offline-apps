---
title: PeerJS (WebRTC) for multi-device multiplayer
date: 2026-03-24
status: accepted
tags: [multiplayer, peerjs, webrtc, dependencies]
author: metaphysicalcrab
id: DEC-002
related: []
---

**Context:** Need multi-device play without a backend server (Vercel static hosting).

**Options considered:**
1. **PeerJS (WebRTC)** — Pros: No backend, free signaling server, works cross-network / Cons: Requires internet for signaling, PeerJS cloud dependency
2. **WebSocket server** — Pros: More reliable / Cons: Requires backend infrastructure, hosting costs
3. **Local-only same device** — Pros: Zero complexity / Cons: Not true multi-device

**Decision:** PeerJS with lazy-loading (dynamic import) so offline single-player still works. Host-authoritative model where one device manages game state.

**Consequences:** Added `peerjs` as production dependency (~115KB gzipped, code-split). Multiplayer requires internet for initial connection but could theoretically work on LAN. Single-player remains fully offline.

---
title: A dropped PeerJS broker socket silently makes a room unjoinable
date: 2026-12-23
severity: critical
tags: [peerjs, multiplayer, webrtc, reconnect, mobile]
author: metaphysicalcrab
related: [2026-03-25-peerjs-cloud-server-hangs-silently.md, ../decisions/2026-12-23-token-seats-and-reconnect-protocol.md]
---

**What happened:** "Multiplayer doesn't work" in practice: a host creates a room, switches apps to text the code (or the screen locks), and friends get "Could not connect to host" / "Room not found" even though the host's screen still shows the room. Players already at the table kept playing, which made it look random. Reproduced on the old code by closing the host's signaling WebSocket and then joining: join failed every time.

**Root cause:** A PeerJS peer has two independent links — the WebSocket to the broker (needed only to *set up* connections) and the WebRTC data channels (the game itself). Mobile browsers kill the WebSocket whenever the tab is backgrounded. PeerJS answers that with a `'disconnected'` event and does nothing else; the peer stays registered nowhere, so its ID (the room code) can no longer be dialled. The hook never called `peer.reconnect()`. The same hole on the guest side: `peer.connect()` on a disconnected peer returns `undefined` and emits a `'disconnected'` error, which crashed the old reconnect code (`Cannot read properties of undefined (reading 'on')`).

**Fix:** `useMultiplayer` now treats the broker socket as a separately monitored link: on `'disconnected'` it calls `peer.reconnect()` with backoff (and immediately on `visibilitychange` / `online`), keeps the same peer ID (PeerJS re-registers with the same token), and surfaces `signalingUp` so the lobby can say "new players can join again in a moment". Guests check `peer.disconnected` before dialling and reconnect the socket first.

**Prevention:** With PeerJS, never equate "the peer object exists" with "reachable". Handle `'disconnected'` on every peer, and test with the socket cut (`e2e/harness.mjs` → `dropSignaling()`; scenarios BJ2, BJ7).

**Category:** Bug

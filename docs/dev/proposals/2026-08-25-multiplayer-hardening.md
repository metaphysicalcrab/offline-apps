---
title: Multiplayer hardening — TURN relay, diagnostics, empirical validation
date: 2026-08-25
status: accepted
spec: ../specs/plans/2026-08-25-suite-expansion.md
tags: [multiplayer, peerjs, webrtc, reliability]
author: metaphysicalcrab
related: [../decisions/2026-03-24-peerjs-webrtc-multiplayer.md, ../learnings/2026-03-25-peerjs-cloud-server-hangs-silently.md]
---

**Summary:** Harden the PeerJS multiplayer path: add a free TURN relay (Open Relay / metered.ca, ports 80/443) to the ICE config so connections survive strict/symmetric NATs and restrictive firewalls; improve connection-failure copy to distinguish "signaling unreachable" from "peers can't connect"; validate the full create→join→play loop empirically with two live browser sessions through the real PeerJS cloud.

**Motivation:** Perceived flakiness was attributed to Vercel, but Vercel only serves static files — signaling uses PeerJS's free public broker and gameplay is direct WebRTC between devices. The actual weak legs: no TURN server (connection fails outright when both peers are behind strict NATs, common on cellular) and a free signaling broker with no SLA. TURN over 443 fixes the first cheaply; the second stays acceptable for a casual PWA (documented option if it ever isn't: self-hosted peerjs-server, possible on Vercel Fluid Compute WebSockets or any small host).

**Outcome:** Implemented 2026-08-25. Open Relay TURN (80/443/443-tcp) added to the ICE config; `useMultiplayer(gameTag)` namespaces rooms per game (BJ/HE). Validated live end-to-end: room created through the real PeerJS cloud, guest joined via the `?join=` deep link, bet round-tripped guest to host to broadcast; kick/reconnect behavior fixed earlier in the day.

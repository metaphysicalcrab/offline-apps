---
title: Host-authoritative state sync for multiplayer
date: 2026-03-24
status: accepted
tags: [multiplayer, peerjs, state-sync, architecture]
author: metaphysicalcrab
id: DEC-004
related: [2026-03-24-peerjs-webrtc-multiplayer.md, 2026-03-24-blackjack-lobby-pattern.md]
---

**Context:** Need to sync blackjack game state across devices connected via PeerJS WebRTC.

**Options considered:**
1. **Host-authoritative (full state broadcast)** — Pros: Simple, no desync possible, host validates all actions / Cons: More bandwidth (full state each update), single point of failure
2. **Action replay (broadcast actions only)** — Pros: Less bandwidth / Cons: Desync risk, harder to debug, need deterministic random
3. **CRDT / eventual consistency** — Pros: Resilient to network issues / Cons: Massive overkill for a turn-based game

**Decision:** Host-authoritative with full state broadcast. The host runs the `useBlackjack` reducer as source of truth. Guests send actions to host, host dispatches locally and broadcasts the resulting state via `SYNC_STATE`. Guests replace their local state wholesale.

**Consequences:** If host disconnects, game ends for all players (acceptable for casual PWA). State payloads include the shoe array (~300 cards) which is larger than necessary but simplifies the protocol. Guest actions have slight network latency but blackjack is turn-based so this is imperceptible.

---
title: Token-keyed seats, a welcome handshake and heartbeats for multiplayer rooms
date: 2026-12-23
status: accepted
tags: [multiplayer, peerjs, reconnect, identity, architecture]
author: metaphysicalcrab
related: [2026-03-24-host-authoritative-state-sync.md, 2026-03-24-peerjs-webrtc-multiplayer.md, ../learnings/2026-12-23-peerjs-broker-drop-makes-room-unjoinable.md, ../learnings/2026-12-23-player-identity-must-not-be-the-connection-id.md, ../features/multiplayer-rooms.md]
---

**Context:** Multiplayer connected on a good day and fell apart on a normal one: a backgrounded host became unjoinable, any reconnect or reload cost a guest their seat and chips, a vanished host went unnoticed, and a guest who dropped mid-hand froze the table. All of it traced back to the room layer having no notion of *who* a connection belongs to or *whether* it is still alive. DEC-004 (host-authoritative, full-state broadcast) stays as is — this decision is about the room underneath it.

**Options considered:**
1. **Patch each symptom in the existing hook** — Pros: small diffs / Cons: the hook keyed everything by peer ID and had one timer-less code path per failure; the fixes interact (identity × reconnect × heartbeat) and can't be reasoned about separately.
2. **Stable seats + explicit protocol on top of PeerJS (chosen)** — host issues player IDs keyed by a per-tab secret; a `JOIN` → `WELCOME` handshake carries roster and current state; `PING`/`PONG` heartbeats detect dead links; both sides re-establish whatever link is missing. Pros: every failure maps to one rule; rules are pure and unit-testable (`src/game/room.js`) / Cons: a real protocol to maintain; the hook grew.
3. **Replace PeerJS (own signaling server, or a hosted realtime service)** — Pros: no free-broker dependency, could survive host loss / Cons: a backend, against DEC-002 and the "no backend" premise; not needed to make rooms reliable.

**Decision:** Option 2.

- **Identity:** each tab holds a random secret token in `sessionStorage`. The host's roster maps token → public seat ID (`p-xxxxxxxx`; the host is `host`). Same token ⇒ same seat, across re-dials and reloads. Tokens are never broadcast.
- **Handshake:** guest sends `JOIN {name, token}`; host answers `WELCOME {playerId, players, state}` (or `ROOM_FULL`). A second connection for an occupied seat replaces the first, which is told `REPLACED`.
- **Liveness:** host pings every 2s. Guest: 6s of silence shows "Reconnecting…", 15s drops the channel and redials. Host: a silent or closed link marks the seat *away* (kept for 120s), not removed.
- **Recovery:** the broker socket and the game channel are monitored separately; each is rebuilt with backoff, and immediately on `visibilitychange`/`online`. A first join redials a host it has found for 20s before reporting failure; a seated guest redials for 90s, then offers "Try Again". A guest's room/name survive a reload and resume automatically.
- **Explicit endings:** `LEAVE`, `KICKED`, `ROOM_CLOSED` are messages, so "the host closed the table" is never confused with a bad connection, and a kicked player doesn't auto-rejoin.
- **Away players don't block the table:** they are skipped at the deal (chips remembered) and auto-stood / auto-folded after 5s if their turn comes up.

**Consequences:** The hook's public API changed (`inRoom`, `connectionStatus`, `canRetry`, `signalingUp`, `myPlayerId`, `savedSession`, `retry`; `isConnected`/`myPeerId`/`broadcast` removed) and both games were updated to it. Host loss still ends the game (DEC-004 unchanged) — but guests are now told, and a host whose *connection* blips keeps the room. Timing constants live at the top of `useMultiplayer.js`; the e2e suite depends on their order of magnitude, not exact values. Hooks still have no unit tests — the room layer is validated end to end instead (see the e2e decision).

---
title: Multiplayer made reliable and validated end to end; typed custom amounts
date: 2026-12-23
author: metaphysicalcrab
related: [../decisions/2026-12-23-token-seats-and-reconnect-protocol.md, ../decisions/2026-12-23-multiplayer-e2e-local-peerserver.md, ../features/multiplayer-rooms.md, ../features/custom-amounts.md, ../runbooks/multiplayer-e2e.md, ../learnings/2026-12-23-peerjs-broker-drop-makes-room-unjoinable.md]
---

**Focus:** "Get the multiplayer working, and test and validate that it does" — plus typed custom amounts for bets and added funds.

- **Reproduced first.** A probe against the old build (real browsers, real WebRTC, local signaling): the happy path worked, but a host whose broker socket dropped was unjoinable, a guest reload or reconnect lost the seat and chips, a combined signaling + link drop threw uncaught errors, and a vanished host went unnoticed.
- **Room layer rebuilt** (`src/game/room.js` + `useMultiplayer.js`): host-issued stable player IDs keyed by a per-tab secret token; `JOIN`/`WELCOME` handshake carrying roster and current state; ping/pong heartbeat; broker socket and game channel repaired independently with backoff and on wake/online; guest session resume after reload; first-join redial; explicit `LEAVE` / `KICKED` / `ROOM_CLOSED` / `ROOM_FULL` / `REPLACED`.
- **Game-side fixes found along the way:** guests saw the host as "You"; stats counted every seat's hands; a guest's bankroll and saved bet were overwritten by table state; guests couldn't add funds (a broke guest blocked the deal); "Clear" was rejected by the reducer; a late bet could wipe a dealt hand; guests kept their own table rules instead of the host's; one player's insurance answer closed the offer for everyone. Away players no longer block the deal or stall a hand (Blackjack and Hold'em); late joiners are dealt in on the next hand; Hold'em gained between-hands seating and top-ups.
- **Typed custom amounts:** shared `AmountDialog` / `AddFundsButton` — Blackjack bet and add funds, Hold'em custom raise and add funds, Baccarat custom chip and add funds. Video Poker left as is (fixed 1–5 coin bets).
- **Validation:** `npm test` 395 passing (was 330; new: room rules, amounts, Hold'em seating, blackjack reducer incl. insurance). New `npm run test:e2e`: 20 scenarios / 155 checks across 2–3 browser contexts on the production build — sync, late join, reload, link death, offline/return, away turns, host close/vanish, kick, duplicate tab, per-player insurance, dead first dial, QR/deep link, Hold'em chip conservation.
- **Seen once, not explained:** during one full run a Hold'em guest's first dial failed to connect; 120 targeted joins afterwards did not reproduce it. First joins now redial for 20s instead of failing on a single dead attempt (BJ16 forces that path).
- **Not validated here:** the public PeerJS broker and the Open Relay TURN relay (the sandbox can't carry WebSocket or TURN traffic), and Safari/iOS. Metered's docs suggest the shared TURN login may have been retired — logged as an [open question](../questions/2026-12-23-are-the-public-turn-credentials-still-valid.md) with a two-phone check.

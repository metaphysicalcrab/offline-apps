---
title: Validate multiplayer end to end — real browsers, real WebRTC, local signaling
date: 2026-12-23
status: accepted
tags: [testing, e2e, multiplayer, playwright, webrtc]
author: metaphysicalcrab
related: [2026-12-23-token-seats-and-reconnect-protocol.md, ../runbooks/multiplayer-e2e.md, ../learnings/2026-12-23-testing-webrtc-in-headless-containers.md]
---

**Context:** "Does multiplayer work" had only ever been answered by hand, once, on a good network. The failures that matter — sockets dying, reloads, players vanishing mid-hand — are exactly the ones nobody reproduces manually, and the hook layer has no unit tests.

**Options considered:**
1. **Unit-test the hook with a mocked PeerJS** — Pros: fast / Cons: the bugs were in how PeerJS actually behaves (silent `'disconnected'`, `connect()` returning `undefined`, events that never fire); a mock encodes our assumptions about that, which is what was wrong.
2. **Browser tests against the real PeerJS cloud** — Pros: the real thing / Cons: needs internet, flaky by nature, can't cut one device's socket, hammers a free public service.
3. **Browser tests, real WebRTC, local PeerServer bridged in (chosen)** — several isolated browser contexts run the unmodified production build; requests to `0.peerjs.com` are routed to a PeerServer started by the test process. Pros: deterministic, offline, and the test owns each device's links so it can break them / Cons: Chromium only; doesn't exercise NAT traversal, TURN, or the cloud broker itself.

**Decision:** Option 3. `e2e/harness.mjs` provides devices with `dropSignaling()`, `killGameLink()`, `goOffline()`/`comeOnline()`, `breakNextLink()`; `e2e/multiplayer.e2e.mjs` holds the scenarios (23 at the time of writing; `npm run test:e2e`). Pure room rules get ordinary Vitest tests (`src/game/room.test.js`).

**Consequences:** Passing scenarios are not a proof: an independent code review after the suite was green still found reducer cases that accepted out-of-turn actions, a heads-up re-seat deadlock and a dialog bug — each now has a test, but the lesson is to pair the suite with review for anything touching the action path. `playwright` and `peer` are dev dependencies; contributors need a Chromium (`npx playwright install chromium`). The suite takes ~4 minutes because several scenarios wait out real timeouts. It is not wired into `npm test` or CI. What it cannot tell us — whether the public broker and TURN relay are healthy, and how Safari behaves — still needs a check on real devices.

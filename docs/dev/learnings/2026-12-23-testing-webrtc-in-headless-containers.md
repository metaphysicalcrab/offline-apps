---
title: Testing PeerJS/WebRTC for real in a headless container
date: 2026-12-23
severity: medium
tags: [testing, e2e, webrtc, peerjs, playwright]
author: metaphysicalcrab
related: [../decisions/2026-12-23-multiplayer-e2e-local-peerserver.md, ../runbooks/multiplayer-e2e.md]
---

**What happened:** Building the multiplayer e2e suite hit a string of environment gotchas, each of which looks like an app bug at first.

- **`peer` server:** `PeerServer({ port })` binds `::` and dies with `EAFNOSUPPORT` where there is no IPv6 — pass `host: '127.0.0.1'`. Its return value is an Express app; the `http.Server` you need for shutdown is the callback argument.
- **Chromium hides local IPs behind mDNS names**, which don't resolve in a container, so ICE never completes. Launch with `--disable-features=WebRtcHideLocalIpsWithMdns --allow-loopback-in-peer-connection`.
- **Don't point the app at the test server — bridge it.** `context.route` + `context.routeWebSocket` forward `0.peerjs.com` to the local PeerServer, so the production build runs unmodified, and the test can cut one device's socket on demand.
- **PeerJS creates throwaway `RTCPeerConnection`s** to probe browser features. A test hook that "breaks the next connection" must key on negotiation (`setLocalDescription`), not construction.
- **`pc.close()` fires no events on the side that calls it.** PeerJS doesn't notice; only an application-level timeout or heartbeat does. (Good for simulating a dial that goes nowhere.)
- **Inside a PeerJS `error` handler, `peer.destroyed` is still false** even when PeerJS is about to destroy the peer (it emits first). Track "did this peer ever open" yourself.
- **Insurance needs a known shoe.** The shoe is shuffled once at startup with `Math.random`; pinning `Math.random` to one value during boot makes the shuffle a fixed permutation, and the suite searches for a value whose opening deal has the dealer showing an Ace (`stackedInsuranceShoe`).
- **Service workers must be blocked** in the test contexts, or a cached build answers instead of the one under test.

**Prevention:** Follow [the runbook](../runbooks/multiplayer-e2e.md); keep new scenarios on the harness helpers rather than re-deriving any of the above.

**Category:** Gotcha

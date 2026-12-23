---
title: "Can't be tested from here" stood in the docs without ever being tried
date: 2026-12-23
severity: medium
tags: [testing, multiplayer, peerjs, sandbox, process]
author: metaphysicalcrab
related: [2026-12-23-testing-webrtc-in-headless-containers.md, ../runbooks/multiplayer-e2e.md, ../questions/2026-12-23-are-the-public-turn-credentials-still-valid.md]
---

**What happened:** Through three merged pull requests, the changelog, the runbook and the open TURN question all said the public PeerJS broker could not be exercised from the cloud sandbox the work was done in, because its outbound proxy "does not carry WebSockets". Every end-to-end run therefore used a local PeerServer in the broker's place, and "works on the live site" was reported with that caveat each time. When the owner pushed on it, the host was allowed in the environment's network settings and tried: the WebSocket to `wss://0.peerjs.com` opened first time, and a full game on the live site through the real broker passed. The check took about a minute.

**Root cause:** The limit came from the sandbox's general documentation ("the proxy does not support WebSocket upgrades"), was taken as fact, and was written into project docs as if observed. Two different things were also folded into one: the host not being on the allow-list (true, and one approval away from fixed) and the proxy being unable to carry the protocol (not true here).

**Fix:** `E2E_SIGNALING=real` on the walkthrough — live site, real broker, nothing rerouted. Docs corrected to say what was actually run.

**Rule of thumb:** A limit you have not hit yourself is a hypothesis. Before writing "cannot be tested here" into a changelog or telling someone so, make the one attempt that would show it, and say which of "not allowed" and "not possible" it is. A stand-in server is a fine default for a repeatable suite; it is not a reason to skip the single real run.

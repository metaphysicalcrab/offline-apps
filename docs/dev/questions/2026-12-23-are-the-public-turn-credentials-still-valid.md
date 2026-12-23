---
title: Are the shared Open Relay TURN credentials still valid — and is the public PeerJS broker good enough?
date: 2026-12-23
status: open
tags: [multiplayer, webrtc, turn, peerjs, infrastructure]
author: metaphysicalcrab
related: [../proposals/2026-08-25-multiplayer-hardening.md, ../features/multiplayer-rooms.md, ../runbooks/multiplayer-e2e.md]
---

**Question:** `useMultiplayer.js` relays through `openrelay.metered.ca` with the old shared `openrelayproject` / `openrelayproject` credentials. Metered's Open Relay page now describes an account-based service (free sign-up, your own API key / credentials, 20 GB a month) and no longer advertises the shared login. Do the shared credentials still allocate relays? If they don't, players whose networks can't connect directly (typically phone-on-cellular ↔ phone-on-cellular, some office/school Wi-Fi) will get "Found the room but could not connect to the host" no matter how solid the room layer is.

Second, smaller: signaling still depends on the free public PeerJS broker (`0.peerjs.com`), which its maintainers describe as best-effort and ask busy apps not to rely on.

**Why it's open:** The TURN half cannot be checked by the automated suite: every browser it drives is on one machine, so the game link is loopback and never asks for a relay. It was found by reading Metered's current docs, not by a failed connection.

**Partly answered (2026-12-23):** the broker half. The two-tab walkthrough was run against the live site with the real broker (`E2E_SIGNALING=real`, see the runbook): rooms are created, found by code and rejoined after drops, 60/60 checks on two runs. That shows it works today, not that a best-effort free service will stay up.

**How to answer it:**
1. Two phones, both on cellular data (Wi-Fi off), different carriers if possible. Host on one, join on the other. If that connects and plays, a relay is working (direct connections between two carrier NATs almost never succeed).
2. Or in desktop Chrome: open `chrome://webrtc-internals`, start a game, and look for a `relay` candidate in the ICE candidate list. No `relay` candidates ⇒ the TURN login is being refused.

**If the answer is "no":** create a free Metered account, and replace the three `turn:` entries in `PEER_CONFIG.config.iceServers` (`src/hooks/useMultiplayer.js`) with the URLs and credentials from its dashboard. TURN credentials for a browser app are public by nature; rotate them from the dashboard if abused. If the broker becomes the problem instead, the `peer` package already used by the e2e suite is the self-hosted replacement (`host`/`port`/`path` in `PEER_CONFIG`).

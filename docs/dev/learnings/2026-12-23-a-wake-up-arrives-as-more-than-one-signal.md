---
title: Coming back to a background tab fires more than one "I just woke up" signal
date: 2026-12-23
severity: low
tags: [multiplayer, peerjs, visibility, timers, background-tab]
author: metaphysicalcrab
related: [2026-12-23-playwright-keeps-background-tabs-awake.md, 2026-12-23-peerjs-broker-drop-makes-room-unjoinable.md, ../features/multiplayer-rooms.md, ../runbooks/multiplayer-e2e.md]
---

**What happened:** A soak test left a hosting tab genuinely in the background (real Chrome, a second tab in front) for 6.5 minutes with nobody else at the table. Good news first: the room stayed joinable the whole time — the tab got about 5 timer ticks in 5 seconds instead of 50, the broker socket was never dropped, and a guest joining while the host tab was still hidden was seated in 0.4s. The surprise came when the host tab was brought back to the front: the host dropped and reopened its broker socket **twice** within a second.

**Root cause:** Two independent things notice a wake-up. The `visibilitychange` handler cycles the socket if a nap was noted while hidden, and the next heartbeat tick — late, because the tab was throttled — sees a gap of more than 5s since the previous tick and concludes, again, that the tab has just slept. Each is right on its own; together they take the room off the air twice in a row, exactly when a friend who was waiting for the host to "come back" is likely to dial.

**Fix:** `cycleBrokerSocket` ignores a second request within `SUSPEND_GAP_MS` of the last one — one nap, one cycle. BJ23 simulates the hidden tab and the clock gap and counts the host's broker connections.

**Rule of thumb:** When recovery is triggered from several places (a visibility event, an `online` event, a watchdog tick), make the recovery step itself idempotent for a short window rather than trying to make the triggers mutually exclusive.

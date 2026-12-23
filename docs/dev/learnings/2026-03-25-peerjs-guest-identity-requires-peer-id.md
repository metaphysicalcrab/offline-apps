---
title: PeerJS guest identity requires exposing peer ID
date: 2026-03-25
severity: high
tags: [peerjs, multiplayer, identity]
author: metaphysicalcrab
id: L-003
related: [2026-03-24-peerjs-callbacks-need-ref-based-state.md]
---

**What happened:** With 2+ guests in multiplayer blackjack, every guest controlled the same player. The guest player ID resolution used `multiplayer.players.find(p => !p.isHost && p.id)?.id` which always returns the first non-host player.

**Root cause:** The hook didn't expose the guest's own PeerJS peer ID. Without it, there was no way to distinguish which player "I" am.

**Fix:** Added `myPeerId` state to `useMultiplayer`, set from `peer.id` in the `open` handler. Guests use this directly as their `localPlayerId`.

**Prevention:** When building multiplayer identity systems, always expose the local player's unique ID from the connection layer.

**Category:** Bug

> **Update 2026-12-23:** the peer ID turned out to be the wrong identity — it changes on every reconnect. `myPeerId` is gone; the host now issues stable player IDs (`myPlayerId`). See [Player identity must not be the connection ID](2026-12-23-player-identity-must-not-be-the-connection-id.md).

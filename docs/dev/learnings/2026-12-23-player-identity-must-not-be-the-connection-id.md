---
title: Player identity must not be the connection (peer) ID
date: 2026-12-23
severity: high
tags: [peerjs, multiplayer, identity, reconnect]
author: metaphysicalcrab
related: [2026-03-25-peerjs-guest-identity-requires-peer-id.md, ../decisions/2026-12-23-token-seats-and-reconnect-protocol.md]
---

**What happened:** Any reconnect cost a guest their seat. A reload, a network change or a re-dial produced a new PeerJS peer ID, and because the game keyed seats by peer ID the host saw a brand-new player: chips reset to the starting stack, the old seat lingered or was removed mid-hand, and the returning player was dealt in as a stranger. (L-003 fixed "which seat is mine" by exposing the peer ID — correct for one connection, wrong across connections.)

**Root cause:** A peer ID names a *connection attempt*, not a person. Nothing survived a reconnect that the host could recognise.

**Fix:** The host now hands out stable public player IDs. Each tab keeps a secret random token in `sessionStorage`; a guest sends it in `JOIN`, and the host's roster (`src/game/room.js`) maps token → seat ID, so the same tab always gets the same seat back (`rejoined: true`). The token is never broadcast — other guests only see public IDs — so a seat can't be claimed by copying an ID off the wire. The hook exposes `myPlayerId` (replaces `myPeerId`).

**Prevention:** Key anything that must outlive a connection (seat, chips, turn) by an identity the *application* issues. `sessionStorage` is the right scope for it: it survives reload but isn't shared between tabs, so two tabs are two players (and a duplicated tab takes the seat over cleanly — scenario BJ13).

**Category:** Bug

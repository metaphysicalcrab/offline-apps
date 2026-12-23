---
title: A seat index looked up outside the reducer can point at someone else by the time the action applies
date: 2026-12-23
severity: medium
tags: [react, reducer, multiplayer, blackjack, race]
author: metaphysicalcrab
related: [2026-12-23-late-guest-actions-need-phase-guards.md, ../features/multiplayer-rooms.md, ../decisions/2026-12-23-token-seats-and-reconnect-protocol.md]
---

**What happened:** Found by reading, not by a failed game. The blackjack host handled a guest's message by finding the guest's seat in the last rendered state (`players.findIndex(p => p.id === peerId)`) and dispatching `PLACE_BET` / `RECHARGE` / insurance / play actions with that *index*. `useReducer` applies queued actions one after another, so if a `REMOVE_PLAYER` for an earlier seat was already queued in the same tick (a seat expiring, the host removing someone), every seat after it had shifted down by one by the time the guest's action ran — and the bet or top-up landed on the neighbour.

**Root cause:** The same shape as the phase-guard learning: the handler validates against a snapshot, the reducer applies to something newer. There the stale fact was the phase; here it was the position of a seat in an array. Positions are not identities.

**Fix:** Actions dispatched on a remote player's behalf now carry the seat's id (`seatId`), and `blackjackReducer` resolves the index again against the state it is actually applying to; if the seat is gone the action is dropped. Local actions (no `seatId`) are untouched. Unit tests in `src/hooks/useBlackjack.test.js` ("actions addressed by seat id") replay the shifted-seat order directly.

**Rule of thumb:** Anything that crosses the wire should name *who*, not *where*. Resolve "where" inside the reducer.

---
title: Late guest actions need phase guards in the reducer, not just in the UI
date: 2026-12-23
severity: high
tags: [multiplayer, blackjack, state-machine, state-sync]
author: metaphysicalcrab
related: [2026-08-25-guest-instances-must-not-run-authoritative-timers.md, ../decisions/2026-03-24-host-authoritative-state-sync.md]
---

**What happened:** Four multiplayer bugs with one shape. (1) A guest's chip tap that crossed the host's "Deal" on the wire arrived during the hand; `PLACE_BET` had no phase check and replaced the guest's dealt hand with an empty one. (2) "Clear" sends a bet of 0, which the reducer rejected (`amount <= 0`), so a guest could never un-bet and the host could never deal without them. (3) Insurance was resolved by whoever answered first — one player's "No Thanks" closed the offer for the whole table. (4) Found in review, after the first three were fixed: `HIT`/`STAND`/`DOUBLE`/`SPLIT`/`SURRENDER` had no guards at all. A Stand arriving after a bust turned the bust into a standing hand (paid as a win if the total beat the dealer); a late action on the results screen pushed the phase back to the dealer's turn, replaying the dealer and paying everyone twice; two Stands in one burst skipped the next player; a `SPLIT` during betting crashed the host.

**Root cause:** The UI hides controls by phase, and in solo play that's enough: an action can't be dispatched from a screen that isn't showing. Over a network the action is dispatched *later* than it was chosen, by a host whose state has moved on. This is the second time unguarded reducer cases have bitten multiplayer (see the 2026-08-25 guest-timers learning).

**Fix:** `PLACE_BET` is valid only in `BETTING`, only for whole non-negative amounts within the stack (0 = clear). Insurance tracks `insuranceDecided` per seat; the peek happens once every human has answered, a second answer from the same seat is ignored, and the host closes the offer for absent players immediately and for idle ones after 20s. Play actions go through one `canPlay(state, action, move)` check: player-turn phase, the seat and hand whose turn it is, hand still in play, and the move actually on offer under the table rules. The host's action handler validates the same things before dispatching — but only the reducer check is race-proof, because the handler reads the last *rendered* state and two messages can arrive before a re-render. Unit tests in `src/hooks/useBlackjack.test.js`; e2e BJ12, BJ14, BJ15.

**Prevention:** Every reducer case that a remote player can trigger states the phase(s) it is legal in and returns `state` unchanged otherwise — validate in the reducer, against the state the action is applied to, not in the caller. When adding a multiplayer action, write the "arrives one phase late" and "arrives twice" tests first. Fixing the cases that were noticed is not the same as auditing all of them: the fourth bug sat next to the first three and was only caught by an independent review.

**Category:** Bug

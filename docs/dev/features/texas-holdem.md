---
title: Texas Hold'em
updated: 2026-12-23
tags: [casino, game-mode, poker, multiplayer, npc]
related: [../proposals/2026-08-25-texas-holdem.md, poker-evaluator.md, multiplayer-rooms.md, custom-amounts.md, ../decisions/2026-03-24-host-authoritative-state-sync.md]
---

## Purpose

No-limit Hold'em at one table: solo against 1–5 NPC personalities, or multi-device via PeerJS rooms.

## Key files

| File | Role |
|---|---|
| `src/game/holdem.js` | Pure engine: blinds, streets, min-raise/all-in rules, side pots, showdown |
| `src/game/holdemNpc.js` | Heuristic NPC (hand strength × position, tight/loose/aggressive) |
| `src/components/HoldemGame.jsx` | Menu/room/table screens, action bar, sync wiring |

## How it works

The engine is immutable-state functional (`startHand`/`applyAction`/`getLegalActions`/`nextHand`); `applyAction` auto-advances streets, runs the board out when everyone is all-in, and resolves side pots by commitment level (odd chips to the earliest seat left of the button). Short all-ins never reopen betting. The UI drives NPCs with delayed timers on the authoritative side only, mirrors state to guests via `useMultiplayer('HE')` full-state broadcasts (seats are keyed by the room's stable player IDs; the host validates turn order), and offers bet sizing as Min / ½ Pot / Pot / All-in presets plus a typed **Custom** amount. Solo bankroll persists (`HOLDEM_CHIPS`).

Seating only changes between hands (`seatPlayer` / `unseatPlayer` / `addChips` in the engine, all no-ops mid-hand): a late joiner watches and is dealt in on the next hand, a player who is away when the next hand starts sits it out with their stack remembered (the host's deal button waits — "Waiting for players…" — until at least two players are present), and anyone can top up between hands ("＋ Add funds").

## Extension points / gotchas

- Multiplayer broadcasts include every player's hole cards (same trade-off as blackjack's shoe, DEC-004) — fine for casual play, not for money games.
- Every human at a shared table plays on a clock the whole table can see: 45s if they are here, 5s if their connection is *away*. When it runs out the seat checks if it can and folds if it can't. A player who lets the full clock run out is marked idle — shown as away, on the 5s clock — until they act, top up, or tap "I'm back". Solo play has no clock.
- Blinds are fixed 5/10; escalation (tournament mode) would live in `nextHand`.

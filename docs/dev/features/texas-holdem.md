---
title: Texas Hold'em
updated: 2026-08-25
tags: [casino, game-mode, poker, multiplayer, npc]
related: [../proposals/2026-08-25-texas-holdem.md, poker-evaluator.md, ../decisions/2026-03-24-host-authoritative-state-sync.md]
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

The engine is immutable-state functional (`startHand`/`applyAction`/`getLegalActions`/`nextHand`); `applyAction` auto-advances streets, runs the board out when everyone is all-in, and resolves side pots by commitment level (odd chips to the earliest seat left of the button). Short all-ins never reopen betting. The UI drives NPCs with delayed timers on the authoritative side only, mirrors state to guests via `useMultiplayer('HE')` full-state broadcasts (host maps `peerId → seat` and validates turn order), and offers bet sizing as Min / ½ Pot / Pot / All-in presets. Solo bankroll persists (`HOLDEM_CHIPS`).

## Extension points / gotchas

- Multiplayer broadcasts include every player's hole cards (same trade-off as blackjack's shoe, DEC-004) — fine for casual play, not for money games.
- No turn timeout yet in multiplayer hold'em (blackjack has one); a stalled guest stalls the hand.
- Blinds are fixed 5/10; escalation (tournament mode) would live in `nextHand`.

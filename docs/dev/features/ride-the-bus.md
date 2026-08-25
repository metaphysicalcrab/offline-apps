---
title: Ride the Bus
updated: 2026-08-25
tags: [party, game-mode]
related: [../proposals/2026-08-25-ride-the-bus.md]
---

## Purpose

Four-call party guessing game (red/black, high/low, in/out, suit) with pass-the-phone multiplayer and sip bookkeeping.

## Key files

| File | Role |
|---|---|
| `src/game/rideTheBus.js` | Pure rules: `checkGuess(phase, guess, cards)`, `sipsForPhase`, phase metadata |
| `src/components/RideTheBusGame.jsx` | Setup → per-rider calls → summary screens |

## How it works

Riders come from the shared turn tracker (`useTurnTracker` players; solo "You" fallback). One shuffled 52-card deck per game; each rider draws 4 cards across the phases. Ties on high/low and in/out edges count as wrong ("ties drink"). Sips scale 2/4/6/8 by phase. The summary shows each rider's cards with win/loss dots and give/drink totals.

## Extension points / gotchas

- Part 2 of the traditional game (the pyramid / actually "riding the bus") is not implemented — the summary screen is the natural hook for it.
- All state is component-local; nothing persists.

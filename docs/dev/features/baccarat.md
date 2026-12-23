---
title: Baccarat
updated: 2026-12-23
tags: [casino, game-mode]
related: [../proposals/2026-08-25-baccarat.md, custom-amounts.md]
---

## Purpose

Punto banco with the full drawing tableau, three bet spots (Player 1:1 / Banker 0.95:1 / Tie 8:1), and a big-road result strip.

## Key files

| File | Role |
|---|---|
| `src/game/baccarat.js` | `playRound(shoe)` (complete tableau), `resolveBet`, values/totals |
| `src/components/BaccaratGame.jsx` | Bet spots, chip picker, hands, scoreboard |

## How it works

8-deck shoe (reuses `createShoe`), reshuffled at 20% remaining. `playRound` is fully deterministic given the shoe — naturals stop the deal, the player draws on 0–5, and the banker follows the third-card table (all 80 rows unit-tested). Ties push Player/Banker stakes. The chip picker has a **Custom** chip (type any amount; each tap on a spot adds it), and an empty bankroll is refilled through the shared "＋ Add funds" dialog. Bankroll persists (`BACCARAT_CHIPS`); the last 60 outcomes persist for the road strip (`BACCARAT_HISTORY`).

## Extension points / gotchas

- Side bets (Player/Banker pair) would slot into `BET_SPOTS` + `resolveBet`.
- The road strip is a flat sequence, not a true big-road grid with derived roads.

---
title: Video Poker
updated: 2026-08-25
tags: [casino, game-mode, poker]
related: [../proposals/2026-08-25-video-poker.md, poker-evaluator.md]
---

## Purpose

Full-pay (9/6) Jacks or Better: bet 1–5 credits, deal, hold, draw once, get paid per the paytable.

## Key files

| File | Role |
|---|---|
| `src/game/videoPoker.js` | Paytable, `classifyHand` (high-pair qualifier), `payoutFor` |
| `src/game/pokerEval.js` | Shared 5-card evaluator (see poker-evaluator.md) |
| `src/components/VideoPokerGame.jsx` | Machine UI: paytable, hold/draw, credits |

## How it works

Fresh shuffled 52 per hand; `classifyHand` maps `evaluateFive` categories to paytable keys, paying pairs only from Jacks up (`tiebreak[0] >= 11`). The max-bet royal pays 4000 (vs 250/coin otherwise). Credits and stats persist (`VIDEO_POKER_CREDITS`, `VIDEO_POKER_STATS`); broke players recharge +200.

## Extension points / gotchas

- Alternate paytables (8/5, Bonus Poker, Deuces Wild) are one `VP_PAYTABLE` + classifier variant away.
- A hold-strategy hint engine would mirror the blackjack trainer pattern.

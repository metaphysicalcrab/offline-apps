---
title: Poker evaluator
updated: 2026-08-25
tags: [system, poker, game-logic]
related: [video-poker.md, texas-holdem.md]
---

## Purpose

Shared poker hand ranking for Video Poker (5-card) and Hold'em showdowns (best 5 of 7).

## Key files

| File | Role |
|---|---|
| `src/game/pokerEval.js` | `evaluateFive`, `bestOfSeven`, `compareHands`, `HAND_RANKS`/`HAND_NAMES` |

## How it works

`evaluateFive` classifies by count-shape + flush/straight detection (wheel plays ace-low as a 5-high straight; royal is its own rank) and packs category + ordered tiebreak values into a single base-15 `score`, so any two hands compare with one number. `bestOfSeven` brute-forces the 21 five-card subsets — trivial at this scale.

## Extension points / gotchas

- Poker values ace-high (A=14) internally — deliberately not `RANK_VALUES` from constants.js, which is ace-low for High-Low/King's Cup.
- Lowball/hi-lo variants would need a second scoring function; don't overload `score`.

---
title: Blackjack practice & table rules
updated: 2026-08-25
tags: [blackjack, practice, drills, stats]
related: [../proposals/2026-08-25-basic-strategy-drill.md, ../proposals/2026-08-25-card-counting-trainer.md, ../proposals/2026-08-25-blackjack-table-rules-ui.md, ../proposals/2026-08-25-session-stats-dashboard.md]
---

## Purpose

The deliberate-practice layer around blackjack: strategy drills, Hi-Lo counting training, configurable table rules, and a stats dashboard.

## Key files

| File | Role |
|---|---|
| `src/components/BlackjackPractice.jsx` | Practice hub: strategy drill + counting trainer tabs |
| `src/components/BlackjackTableRules.jsx` | Rule editor over the persisted BLACKJACK_SETTINGS |
| `src/components/BlackjackStats.jsx` | Bankroll sparkline + blackjack/drill/counting tiles |
| `src/game/blackjackStrategy.js` | Rule-aware `getOptimalAction(..., rules)` with H17 overlay |

## How it works

The drill generates decision-rich spots (25% pairs / 30% soft / 35% hard 12–17), asks for the play against the *configured* rules, and explains misses; accuracy and streaks persist (`DRILL_STATS`). The counting trainer flashes N cards at a chosen speed and checks the exact Hi-Lo running count (`COUNT_TRAINER_STATS`). Table-rule changes dispatch `APPLY_CONFIG` (fresh shoe, bankroll kept) and flow to the advisor, NPCs, drills, and the chart modal (which renders H17 deviations when configured). The stats sparkline reads a 200-round ring buffer written at ROUND_OVER (`BLACKJACK_ROUND_HISTORY`).

## Extension points / gotchas

- H17 deviations live in `H17_OVERRIDES` keyed `<hard|soft>-<total>-<dealerIdx>`; extend there, not in the base tables (base = S17).
- The drill trusts `getAvailableActions`, so rule changes (e.g. no surrender) automatically reshape both the buttons and the correct answer.

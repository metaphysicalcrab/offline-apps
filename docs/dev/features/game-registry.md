---
title: Game registry & picker
updated: 2026-12-24
tags: [system, navigation, shell]
related: [../proposals/2026-08-25-game-picker-navigation.md]
---

## Purpose

One place to register a game; the header switcher, picker overlay, and App routing all derive from it.

## Key files

| File | Role |
|---|---|
| `src/games.js` | `GAMES` (id, name, tagline, group, glyph, tableLayout), `GAME_GROUPS`, `getGame` |
| `src/components/GamePicker.jsx` | Card grid overlay, one section per group (Party, Casino, Tiles) |
| `src/App.jsx` | Header game-switch button + per-mode component routing |

## How it works

`GAME_MODES` ids stay the persistence keys; the registry adds display metadata. `tableLayout: true` makes App lock the shell to `100dvh` for pinned-zone casino tables. Adding a game = one registry entry + one component branch in App (+ a HowToPlay entry). A new *kind* of game gets its own entry in `GAME_GROUPS`; the picker lays the groups out in that order (Tiles was added for Mahjong, and now holds two games: Riichi Mahjong and Mah Jongg, the American game).

## Extension points / gotchas

- The `?join=<CODE>` deep link routes by room-code prefix (`HE-` → hold'em, else blackjack) in App — extend that mapping when another game gets rooms.
- The mode-switch confirm only guards party-mode state (King's Cup rules, streaks); table games keep their own state alive while mounted only.

---
title: Riichi Mahjong
updated: 2026-12-24
tags: [tiles, game-mode, mahjong, npc, solo]
related: [american-mah-jongg.md, ../decisions/2026-12-24-riichi-mahjong-rule-set.md, ../decisions/2026-12-24-mahjong-tiles-as-embedded-svg-outlines.md, ../decisions/2026-12-24-mahjong-select-then-confirm-discards.md, ../proposals/2026-12-24-mahjong-multi-device-rooms.md, ../runbooks/mahjong-checks.md, game-registry.md]
---

## Purpose

Four-player Japanese (riichi) mahjong: one person against three computer players, a whole game (East round, or East + South) with full scoring. Solo only — there are no multi-device rooms for it yet ([proposal](../proposals/2026-12-24-mahjong-multi-device-rooms.md)).

## Key files

| File | Role |
|---|---|
| `src/game/mahjongTiles.js` | The 136 tiles (kind 0–33, id = kind × 4 + copy, red fives), names, sorting, dora succession |
| `src/game/mahjongHand.js` | Hand shapes: standard / seven pairs / thirteen orphans decomposition, shanten, waits |
| `src/game/mahjongYaku.js` | Every yaku and yakuman, fu, and picking the best reading of a hand |
| `src/game/mahjongScore.js` | Han/fu → points, limits, who pays whom (tsumo, ron, pao, honba), noten payments |
| `src/game/mahjongState.js` | Game and hand state, dealing, furiten, tenpai, waits hints, win context |
| `src/game/mahjong.js` | The rules of play: `getLegalActions`, `applyAction`, `seatsToAct`, `forcedDiscard`; calls and their priority, kans, riichi, abortive draws |
| `src/game/mahjongSettlement.js` | `nextHand`: dealer rotation, honba, game end, final standings |
| `src/game/mahjongAi.js` | `chooseMahjongAction`: the computer players |
| `src/game/mahjongView.js` | Pure presentation helpers: seat positions, meld and pond layout, labels |
| `src/hooks/useMahjong.js` | Holds the game, paces the computer players, saves/resumes via localStorage, keeps the record |
| `src/components/MahjongGame.jsx` | Menu, table menu, result timing |
| `src/components/MahjongTable.jsx` | The table: board, ponds, hand, prompt, action bar |
| `src/components/MahjongResult.jsx` | Hand result and final standings sheets |
| `src/components/MahjongTile.jsx` + `mahjongGlyphs.js` | Tile faces as an SVG sprite; kanji as embedded outlines |
| `src/game/__fixtures__/mahjongTestKit.js` | Test helpers: tile notation (`'123m 0p 55z'`), rigged walls, action shorthands |
| `src/game/__fixtures__/mahjongReference.json` | 318 hands and 300 shanten cases scored by an independent calculator |
| `e2e/mahjong.e2e.mjs` | Browser check: six rigged scenes and three whole games through the UI |

## How it works

**Engine.** State is one plain JSON-serialisable object; `applyAction(state, seat, action)` returns the next state and throws `Illegal…` for anything `getLegalActions` would not offer. Phases: `turn` (a seat has 14 tiles and must act) → `calls` (a discard or kan can be claimed; `pending.options` lists what each seat may do) → back to `turn`, or `handOver` with a `result`, then `nextHand` → the next deal or `gameOver` with `final.standings`. Actions: `discard` / `riichi` / `kakan` carry a tile id, `ankan` a kind, `chi` / `pon` the two tile ids used from the hand, and `kan` / `ron` / `tsumo` / `pass` / `kyuushu` nothing.

A claim window closes as soon as nobody still to answer could outrank — or, for ron, join — the best claim made (ron > pon/kan > chi). Wins are scored by trying every decomposition of the hand and every way the winning tile could complete it, keeping the highest-paying reading.

**Computer players** (`mahjongAi.js`) discard to minimise shanten, break ties on tile acceptance and dora, fold towards safe tiles (genbutsu, then suji and honors already seen) against a riichi when their own hand is far from ready, call only when the call gives a yaku or keeps one, and declare riichi when the wait has live tiles. A little random jitter keeps three opponents from playing identically.

**Hook.** `useMahjong` stores the whole game under `card-app-mj-game` after every action, so closing the app mid-hand loses nothing; a saved game waits on the menu ("Resume game") rather than resuming by itself. `automaticMove(game)` decides what the table does unprompted — a computer player's turn or answer, or the forced discard of a person in riichi — and one timer runs it after a pause scaled by the pace setting. In a claim window the computer players wait until the person has answered. `act` drops any action that is no longer legal (double taps).

**Table.** The board is a square sized in container-query units. The four ponds are one layout rotated into place (`.mj-seat-layer--N`); the console in the middle names each seat on the edge facing that player, with riichi sticks in front; opponents' called tiles sit in the corner to each player's right. Tiles are an HTML body sized by `--mj-w` with the face drawn from an SVG `<symbol>` sprite.

## Rules in force

See the [rule-set decision](../decisions/2026-12-24-riichi-mahjong-rule-set.md). In short: red fives (optional), open tanyao, 25,000 start / 30,000 to finish, multiple ron, pao, all four abortive draws, nagashi mangan, no kuikae, West-round overtime, bust ends the game.

## Extension points / gotchas

- **Settings** live in `card-app-mj-settings` (`length`, `redFives`, `indexed`, `pace`); length and red fives apply to the next new game, the other two at once. The record (`card-app-mj-record`) counts games and finishing places.
- **State changes need a version bump.** `MAHJONG_STATE_VERSION` gates resuming: a saved game from another version is ignored rather than loaded into code that does not understand it.
- **Half-made choices are keyed to the decision.** The selected tile, riichi mode and the list of ways to call are stored with a key built from the game state and read back only while that key still matches — see the [learning](../learnings/2026-12-24-ui-state-reset-by-an-effect-is-one-render-late.md).
- **Shared with [American Mah Jongg](american-mah-jongg.md):** `MahjongTile` (which also draws that game's flower and joker, and takes an `american` prop for its lettering), the `Sheet` from `MahjongResult.jsx`, `Segments` from `MahjongGame.jsx`, and the `.mj-*` tile, rack, button and sheet styles. A change to any of them needs both browser runs.
- **Tile art is generated.** `mahjongGlyphs.js` comes from `scripts/extract-mahjong-glyphs.py`; do not edit it by hand.
- **Adding a yaku:** add it to the table in `mahjongYaku.js`, detect it in the matching block, add a hand-written case to `mahjongYaku.test.js`, and regenerate the reference fixture if the reference calculator knows it.
- **Multi-device play** would follow the host-authoritative pattern, but hands must stay hidden: see the proposal.
- The computer players are heuristic, not strong: they do not read discards beyond riichi safety, never aim for specific yaku, and do not push or fold by score situation.

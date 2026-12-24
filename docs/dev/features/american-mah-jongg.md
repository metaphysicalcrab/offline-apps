---
title: American Mah Jongg
updated: 2026-12-24
tags: [tiles, game-mode, mahjong, american, npc, solo]
related: [../decisions/2026-12-24-american-mah-jongg-rules-and-an-original-card.md, ../decisions/2026-12-24-american-mah-jongg-table-without-ponds.md, ../learnings/2026-12-24-counting-tiles-away-beat-estimating-the-odds.md, ../learnings/2026-12-24-a-grid-sized-by-width-alone-was-cut-off-on-short-screens.md, ../runbooks/mahjong-checks.md, riichi-mahjong.md, game-registry.md]
---

## Purpose

American-style Mah Jongg — Craks, Bams, Dots, winds, dragons, flowers and jokers, the Charleston, and a card of hands — for one person against three computer players. It sits next to [Riichi Mahjong](riichi-mahjong.md) in the Tiles group as "Mah Jongg"; the two share the tile component and nothing else. Solo only.

## Key files

| File | Role |
|---|---|
| `src/game/americanMahjongTiles.js` | The 152 tiles: kinds 0–33 as in riichi, plus `FLOWER` (34) and `JOKER` (35), eight of each; suits, each suit's dragon, names, sorting |
| `src/game/americanMahjongCard.js` | The card: `CARD_SECTIONS`, `CARD_HANDS` (47 hands in pattern notation) and `CARD_VARIANTS` (every concrete way to make each — 631) |
| `src/game/americanMahjongHand.js` | Matching tiles to the card: `findWin`, `tilesAway`, `isLive`, `allowsExposures`, what may be exposed, `closestHands`, `variantLayout` |
| `src/game/americanMahjongState.js` | Game and hand state, phases, actions, the Charleston's steps, dealing, `unseenCounts` |
| `src/game/americanMahjong.js` | The rules of play: `getLegalActions`, `isLegalAction`, `applyAction`, `seatsToAct`, `nextHand`, `getStandings` |
| `src/game/americanMahjongAi.js` | `chooseAmericanAction`: the computer players |
| `src/game/americanMahjongView.js` | Pure presentation helpers: prompts, table talk, the discard tally, result wording |
| `src/hooks/useAmericanMahjong.js` | Holds the game, paces the computer players (`automaticMove`), saves/resumes, keeps the record |
| `src/components/AmericanMahjongGame.jsx` | Menu, table menu, result timing |
| `src/components/AmericanMahjongTable.jsx` | The table: status bar, the three other players, discards, Charleston steps, rack, prompt, actions |
| `src/components/AmericanMahjongCard.jsx` | The card sheet, and a hand laid out in tiles against the player's rack |
| `src/components/AmericanMahjongResult.jsx` | Hand result and final standings sheets |
| `src/components/MahjongTile.jsx` | Shared with riichi; draws the flower and the joker, and with `american` always letters the corner |
| `src/game/__fixtures__/americanMahjongTestKit.js` | Test helpers: tile notation (`'1c 2b 3d E R F J 3b*4'`), rigged walls, action shorthands |
| `e2e/american-mahjong.e2e.mjs` | Browser check: seven scenes and three whole games through the UI |

## How it works

**The card.** A hand is a line of groups: `FF 1111a 2222b 3333c`. A letter is a suit — `a`, `b` and `c` are always three different suits, and which is which is the player's choice; `D` is the dragon that goes with that suit; `X` is any one wind; `any: 'run'` lets the numbers shift and `any: 'like'` makes them any one number. At load each hand is expanded into *variants*: every assignment of suits, shifts and winds, as a list of groups (`{ kind, count }`) and a 36-long `need` array. Everything else works on variants. No variant uses one kind of tile in two groups — a test holds the card to that, and the matcher relies on it.

**Matching.** `tilesAway(variant, counts, exposures)` is the number of tiles still missing, jokers filling only groups of three or more (`MIN_JOKER_GROUP`). `allowsExposures` says whether a variant can still be made with what the seat has laid down (each exposure must be exactly one whole group of it; a concealed hand allows none). `isLive` adds whether enough of the missing tiles are still unseen. `findWin` wants exactly fourteen tiles, exposures included, and returns the dearest hand they make.

**Engine.** One JSON-serialisable state, the same shape of API as riichi: `getLegalActions(state, seat)` lists what a seat may do, `applyAction` returns the next state and throws `Illegal…` otherwise. Phases: `charleston` → `turn` ⇄ `calls` → `hand_over` → (`nextHand`) the next deal or `game_over`. During the Charleston every seat that has not answered the current step is in `seatsToAct`; the step's offer is a template (`{ type: 'pass_tiles', min, max, tileIds }`) rather than every combination. A blind pass is resolved when the step closes: a seat that picked fewer than three makes up the rest from the tiles arriving, without them touching its rack.

A discard opens a claim window only for seats that can use it. A seat that can win is offered Mah Jongg and not the exposure; otherwise it is offered each size of group (pung, kong, quint) that some hand its exposures still allow would take, and that it can fill — real tiles are laid before jokers. Mah Jongg outranks a group; ties go to the seat next in turn. A thrown joker cannot be claimed, and once the wall is empty a discard can only be taken for Mah Jongg. On their own turn a seat may swap a tile for the joker standing in for it in any exposure, as often as it can.

**Paying.** The winner collects the hand's value from each player — double from the one who threw the tile, double from everyone if it was drawn — and all of it doubled again for a hand with no jokers, except in Singles & Pairs. A wall game pays nothing. Scores start at nought and always sum to nought. East moves on after every hand; a game is four or eight hands.

**Computer players** (`americanMahjongAi.js`) score a rack by its *outlook*: the sum, over every variant still live and allowed by their exposures, of `0.22^tilesAway × value / 25`. Passing, discarding, calling and exchanging are each decided by which choice leaves the best outlook; a call must also bring the rack closer and within five tiles of a hand. They vote for a second Charleston when they hold three or more tiles no near hand wants.

**Hook.** As for riichi: the whole game is written to `card-app-am-game` after every action; a saved game waits on the menu. `automaticMove` has the computer players choose their Charleston tiles at once (nobody sees a choice before the tiles move), play their turns after a pause, and in a claim window wait until the person has answered.

**Table.** No ponds: the three other players are rows (side by side on a wide screen) showing wind, rack count, score and exposed groups; the discards are one 4 × 9 grid of every face with a count of how many have been thrown, the latest ringed. Above the rack a line names the nearest hand and how many tiles away it is, and opens the card, where the four nearest hands are laid out in tiles — held, joker, or still to find. See the [table decision](../decisions/2026-12-24-american-mah-jongg-table-without-ponds.md).

## Rules in force

See the [rules decision](../decisions/2026-12-24-american-mah-jongg-rules-and-an-original-card.md). The card is the app's own, not any league's.

## Extension points / gotchas

- **Changing the card.** Edit `CARD_HANDS`; the tests check that every hand is fourteen tiles with a unique id, that every variant can be built from the 152 tiles without repeating a kind across groups, that Singles & Pairs hands have no group a joker could fill and that every Quints hand has a quint. Values were set from measured difficulty (see the decision) — a new hand needs a value on the same scale, and a card with more variants costs the matcher and the computer players time in proportion.
- **State changes need a version bump** (`AMERICAN_STATE_VERSION`): a saved game from another version is ignored.
- **Settings** live in `card-app-am-settings` (`hands`, `charleston`, `hints`, `pace`); game length and the Charleston apply to the next new game, hints and pace at once. The record (`card-app-am-record`) counts games and finishing places.
- **Half-made choices are keyed to the decision** — the picked tiles belong to one Charleston step or one move — for the reason in the [riichi learning](../learnings/2026-12-24-ui-state-reset-by-an-effect-is-one-render-late.md).
- **The discard grid is sized by the height it is given**, not only the width — see the [learning](../learnings/2026-12-24-a-grid-sized-by-width-alone-was-cut-off-on-short-screens.md).
- **The rack shares riichi's exception to the 44px rule**: tap a tile to pick it out, tap again or press Discard to throw it ([decision](../decisions/2026-12-24-mahjong-select-then-confirm-discards.md)).
- **No dead hands.** The engine only offers what is legal, so a player cannot expose a group no hand allows or declare a false Mah Jongg; the table rules for a dead hand are therefore not modelled.
- The computer players do not read the other racks: they neither hold back a tile someone visibly needs nor switch hands because one has been made impossible by another player's exposures, beyond counting what is unseen.

---
title: Check Mahjong (both games) — unit tests, the browser runs, and regenerating generated files
updated: 2026-12-24
tags: [testing, e2e, mahjong]
related: [../features/riichi-mahjong.md, ../features/american-mah-jongg.md, ../learnings/2026-12-24-hand-written-mahjong-expectations-were-wrong-more-often-than-the-engine.md, ../learnings/2026-12-24-ui-state-reset-by-an-effect-is-one-render-late.md]
---

## When to use

Before merging anything that touches `src/game/mahjong*.js`, `src/hooks/useMahjong.js` or the `Mahjong*.jsx` components (Riichi Mahjong), or `src/game/americanMahjong*.js`, `src/hooks/useAmericanMahjong.js` or the `AmericanMahjong*.jsx` components (American Mah Jongg).

`MahjongTile.jsx`, the `Sheet` in `MahjongResult.jsx`, `Segments` in `MahjongGame.jsx` and the `.mj-*` styles are used by both games: after changing any of them, do both browser runs.

## Prerequisites

- `npm install`
- For the browser run: a Chromium for Playwright (`npx playwright install chromium`, once per machine). No internet needed.

## Steps

1. **Unit tests:** `npm test`. The mahjong files are `src/game/mahjong*.test.js` and `src/hooks/useMahjong.test.js`; `npx vitest run src/game/mahjong` runs just the engine.
2. **Browser run:** `npm run test:e2e:mahjong` — builds, then drives the production build in Chromium (~2 minutes). It prints one line per check and exits non-zero if any failed:
   - six *scenes*, each starting from a rigged deal: riichi and the win, a chi with three ways to make it, ron and the result sheet, a choice of two kans, the wall running out, the last hand of a game;
   - three *whole games* played by a scripted player making arbitrary legal choices — two on a phone-size screen, one on a desktop — including a reload mid-game.
3. **Replaying a failure:** the first line prints the seed. `node e2e/mahjong.e2e.mjs <seed>` (uses the existing `dist/`) replays the same shuffles and the same choices.

## American Mah Jongg

1. **Unit tests:** `npx vitest run src/game/american src/hooks/useAmericanMahjong` runs just this game (129 tests, one of which has four computer players play three whole games with every tile and point accounted for after each move).
2. **Browser run:** `npm run test:e2e:american-mahjong` — builds, then drives the production build in Chromium (~2 minutes):
   - seven *scenes*: the whole Charleston by hand (three passes, a blind pass, the vote, the courtesy pass); a kong called with jokers and a joker taken back from it; Mah Jongg on a discard, with the result sheet and the next hand; a jokerless Mah Jongg from the wall; the wall running out; the last hand and the standings; the card and the nearest-hand hint;
   - three *whole games* (two on a phone-size screen, one on a desktop) with a reload mid-game, checking that the final scores sum to nought.
3. **Replaying a failure:** `node e2e/american-mahjong.e2e.mjs <seed>` deals the same tiles. The scripted player's choices can still land differently from run to run (two runs of the same seed threw 173 and 143 tiles), so a whole-game failure may take a few tries to see again; a scene is the dependable way to pin one down.
4. **Writing a scene:** build the state with `americanMahjongTestKit.js` — `deal({ dealer, hands: ['F*2 1c*4 …', '', '', '3d'], draws: '…' })`; a rack left empty or short is filled with tiles that match nothing the rig names. Notation: `1c 2b 3d` (Crak, Bam, Dot), `E S W N`, `R G Wh`, `F`, `J`, `3b*4` for four.
5. **After changing the card or the computer players**, measure as well as test: the self-play loop in `americanMahjongAi.test.js` ("four computer players") is the pattern — run it for a thousand hands in a scratch script and count how often each hand on the card is won and how many hands end in a wall game. The card's values came from that count ([decision](../decisions/2026-12-24-american-mah-jongg-rules-and-an-original-card.md)); there is no committed script for it.

## Regenerating generated files

- **Reference fixture** (`src/game/__fixtures__/mahjongReference.json`): `pip install mahjong`, then `python3 scripts/generate-mahjong-fixtures.py [hands] [shanten cases] [seed]`. Needed only when the fixture should cover something new; the committed file was made with the script's defaults.
- **Tile glyphs** (`src/components/mahjongGlyphs.js`): `pip install fonttools brotli`, then `python3 scripts/extract-mahjong-glyphs.py path/to/KaiseiTokumin-ExtraBold.woff2`. Needed only to change the lettering.

## Limits

- The whole-game player throws tiles at random, so it almost never reaches riichi or a win by itself (in either game); those paths are covered by the scenes. A new kind of situation needs a new scene.
- The run caps every timer at 25 ms. It checks order and outcome, not pacing or animation.
- Chromium only. Not wired into `npm test` or CI.

## Writing a scene

Build the starting state with the test kit (`deal({ hands, draws, dora, … })`, then `discard` / `act` to reach the moment), add an entry to `SCENES` in `e2e/mahjong.e2e.mjs`, and assert on what a player can see or press. A rigged deal that asks for a fifth copy of a tile fails loudly in the kit — count the fives: one of each is red (`0m`).

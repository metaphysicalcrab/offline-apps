---
title: Check Mahjong — unit tests, the browser run, and regenerating its generated files
updated: 2026-12-24
tags: [testing, e2e, mahjong]
related: [../features/riichi-mahjong.md, ../learnings/2026-12-24-hand-written-mahjong-expectations-were-wrong-more-often-than-the-engine.md, ../learnings/2026-12-24-ui-state-reset-by-an-effect-is-one-render-late.md]
---

## When to use

Before merging anything that touches `src/game/mahjong*.js`, `src/hooks/useMahjong.js` or the `Mahjong*.jsx` components.

## Prerequisites

- `npm install`
- For the browser run: a Chromium for Playwright (`npx playwright install chromium`, once per machine). No internet needed.

## Steps

1. **Unit tests:** `npm test`. The mahjong files are `src/game/mahjong*.test.js` and `src/hooks/useMahjong.test.js`; `npx vitest run src/game/mahjong` runs just the engine.
2. **Browser run:** `npm run test:e2e:mahjong` — builds, then drives the production build in Chromium (~2 minutes). It prints one line per check and exits non-zero if any failed:
   - six *scenes*, each starting from a rigged deal: riichi and the win, a chi with three ways to make it, ron and the result sheet, a choice of two kans, the wall running out, the last hand of a game;
   - three *whole games* played by a scripted player making arbitrary legal choices — two on a phone-size screen, one on a desktop — including a reload mid-game.
3. **Replaying a failure:** the first line prints the seed. `node e2e/mahjong.e2e.mjs <seed>` (uses the existing `dist/`) replays the same shuffles and the same choices.

## Regenerating generated files

- **Reference fixture** (`src/game/__fixtures__/mahjongReference.json`): `pip install mahjong`, then `python3 scripts/generate-mahjong-fixtures.py [hands] [shanten cases] [seed]`. Needed only when the fixture should cover something new; the committed file was made with the script's defaults.
- **Tile glyphs** (`src/components/mahjongGlyphs.js`): `pip install fonttools brotli`, then `python3 scripts/extract-mahjong-glyphs.py path/to/KaiseiTokumin-ExtraBold.woff2`. Needed only to change the lettering.

## Limits

- The whole-game player throws tiles at random, so it almost never reaches riichi or a win by itself; those paths are covered by the scenes. A new kind of situation needs a new scene.
- The run caps every timer at 25 ms. It checks order and outcome, not pacing or animation.
- Chromium only. Not wired into `npm test` or CI.

## Writing a scene

Build the starting state with the test kit (`deal({ hands, draws, dora, … })`, then `discard` / `act` to reach the moment), add an entry to `SCENES` in `e2e/mahjong.e2e.mjs`, and assert on what a player can see or press. A rigged deal that asks for a fifth copy of a tile fails loudly in the kit — count the fives: one of each is red (`0m`).

---
title: UI state that belongs to one game state, reset in an effect, is one render late — and that render crashed
date: 2026-12-24
severity: high
tags: [react, state, mahjong, effects, e2e]
author: metaphysicalcrab
related: [../features/riichi-mahjong.md, ../runbooks/mahjong-checks.md]
---

**What happened:** In Mahjong, choosing one of several ways to make a chi crashed the table: `TypeError: Cannot read properties of null (reading 'tile')` in `MahjongTable`, a blank screen. Every time, for every multi-option call. The engine tests (about 190 at that point) were green, and so were the rigged screenshots — which had opened the list of options and stopped there.

**Root cause:** The list of options being offered (`chooser`), the picked-out tile and "riichi mode" were `useState` values, cleared by a `useEffect` whenever the decision changed. An effect runs *after* the render it reacts to. So on the render straight after the call was made, the game had moved on (`game.pending === null`) while `chooser` still held the old options, and drawing them read `game.pending.tile`.

**Fix:** No effect. The half-made choice is stored together with the key of the decision it belongs to, and read back only while that key still matches the game:

```js
const [draft, setDraft] = useState(NO_DRAFT);
const { selectedId, riichiMode, chooser } = draft.key === decisionKey ? draft : NO_DRAFT;
```

A stale draft is simply not there on the very first render with a new game state.

**Prevention:**
- State that is only meaningful for one value of a prop: derive it during render, or key it — do not reset it from an effect. (Resetting by `key` on the component works too, when losing all of its state is acceptable.)
- This was found by a script that played whole games through the UI making arbitrary choices, not by looking at screens. It is now `npm run test:e2e:mahjong`, with a scene for exactly this case. Pure-engine tests cannot see a component holding state the engine has left behind.

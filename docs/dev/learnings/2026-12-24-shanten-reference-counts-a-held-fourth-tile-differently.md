---
title: The reference calculator rates some hands holding all four of a tile as further from winning
date: 2026-12-24
severity: low
tags: [mahjong, shanten, differential-testing]
author: metaphysicalcrab
related: [2026-12-24-hand-written-mahjong-expectations-were-wrong-more-often-than-the-engine.md, ../features/riichi-mahjong.md]
---

**What happened:** Comparing `calculateShanten` with the Python `mahjong` package over random partial hands, every disagreement was a hand holding all four copies of some tile; nothing else differed.

**Root cause:** Two definitions. The textbook formula counts sets, pairs and partial sets and knows nothing about which tiles still exist. The reference adds a correction for a hand that holds all four of a tile, where the shape that formula counts on cannot be completed with a fifth copy. Neither is "the" answer: shanten is a heuristic distance, and both give the same result for every hand that is actually ready or complete — which is all the rules depend on (riichi, tenpai at a draw, furiten use the list of real waits, and a wait on a tile the hand already holds four of is filtered out there).

**Fix:** None to the engine; it keeps the textbook formula. The test compares exactly for hands without four of a kind and, for the rest, asserts only that this engine never rates a hand as *further* away than the reference does.

**Prevention:** When a differential test disagrees, find the smallest class of inputs that explains every difference before changing either side. If the computer players are ever made stronger, this is the place their tile-efficiency estimate is slightly optimistic.

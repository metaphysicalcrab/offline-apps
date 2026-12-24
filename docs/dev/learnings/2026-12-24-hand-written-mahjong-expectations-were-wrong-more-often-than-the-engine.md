---
title: Hand-written mahjong test expectations were wrong more often than the engine
date: 2026-12-24
severity: medium
tags: [testing, mahjong, fixtures, differential-testing]
author: metaphysicalcrab
related: [../features/riichi-mahjong.md, ../runbooks/mahjong-checks.md, 2026-12-24-shanten-reference-counts-a-held-fourth-tile-differently.md]
---

**What happened:** While the scenario tests for the mahjong engine were being written, nearly every red test turned out to be a mistake in the test, not the rules code: a dealt hand of twelve tiles, a fifth copy of a tile (easy with red fives — `5m` and `0m` are different tiles, and a "junk" opponent hand quietly held the fourth plain five), a dora indicator that made an unintended pair into dora, a tile expected in a discard pile that the rig had put in the dead wall, a "riichi" that was in fact a double riichi because the dealer declared on the first discard. The engine was right each time.

The one scoring bug of that period was found the other way round — by comparing against an independent calculator, not by a hand-written case: a hand that was a true yakuman and also reached the same payout by counting han was reported with the counted reading. `isBetter` now prefers the real yakuman on equal payout.

**Root cause:** Mahjong positions are hard to write by hand. A legal deal has to respect four copies of everything across four hands, the wall and the indicators, and the *value* of a hand depends on context that is easy to set by accident (seat, round, first turn, which tiles are dora).

**Fix / what is in place:**
- A test kit (`src/game/__fixtures__/mahjongTestKit.js`) with a compact notation and a rigged wall that throws on an impossible deal — wrong hand size, or more copies of a tile than exist — instead of producing a subtly different position.
- A differential fixture: 318 winning hands and 300 shanten cases scored by the Python `mahjong` package, committed as JSON and compared field by field (`mahjongReference.test.js`). It is regenerable (`scripts/generate-mahjong-fixtures.py`).
- A seeded self-play test that plays whole games between computer players and checks conservation — 136 tiles, 100,000 points — after every hand.

**Seen again the same day:** writing the American Mah Jongg engine tests, four of fifty were red on the first run and all four were the test's position, not the rules — filler tiles that duplicated a tile the rig had named, a fifth copy of a tile, a throwaway discard that happened to be a tile the hand needed. Its kit (`americanMahjongTestKit.js`) now fills racks only with kinds the rig does not mention.

**Prevention:** When a hand-written mahjong expectation fails, check the *position* first (count the tiles, name the dora, ask whose first turn it is) — and settle it by the rule, never by editing the expectation to match the output. For anything about scoring, add to the differential fixture rather than writing more cases by hand.

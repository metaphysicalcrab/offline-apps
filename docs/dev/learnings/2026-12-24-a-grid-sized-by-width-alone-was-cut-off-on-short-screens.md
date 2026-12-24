---
title: A grid sized by its container's width alone was cut off wherever the screen was short
date: 2026-12-24
severity: medium
tags: [css, layout, container-queries, responsive, mahjong]
author: metaphysicalcrab
related: [../features/american-mah-jongg.md, ../decisions/2026-12-24-american-mah-jongg-table-without-ponds.md, 2026-03-25-minheight-breaks-nested-flex-scroll.md]
---

**What happened:** The Mah Jongg discard grid (four rows of nine tiles) sized its tiles from the container's width (`calc((100cqw - …) / 9)`). At 390 × 844 it fitted. At 375 × 667, once the other players had exposed tiles, only a row and a half showed; at 1280 × 800 — a *larger* screen — the wide container made the tiles big and the last two rows were clipped. Nothing overflowed visibly and no test failed: the pinned-zone layout hides overflow by design. It was found by looking at screenshots of a crowded table.

**Root cause:** In a pinned-zone layout the middle zone's height is whatever the top and bottom leave. Anything in it that sizes itself from width only has a height the layout never agreed to.

**Fix:** The grid's wrapper is a size container (`container-type: size`, `flex: 1 1 0`, with a floor), and the tile width is the smaller of three limits: a cap, the width share, and the *height* share (`calc((100cqh - …) / 5.95)` — four rows of 3:4 tiles plus gaps). The count badges scale with the tile. Opponents' exposed groups moved onto the same line as their name, which gives the grid a row of height back on phones, and the opponents sit side by side on wide screens.

**Prevention:** Content in a pinned middle zone must take its size from both dimensions of the space it is given, or scroll. When reviewing a table layout, look at the most crowded state on the shortest phone *and* on a desktop — a wide, short viewport is the case a width-based size gets most wrong.

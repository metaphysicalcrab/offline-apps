---
title: Display-face digits can be ambiguous — Marcellus "10" reads as "IO"
date: 2026-08-25
severity: low
tags: [design, typography, cards]
author: metaphysicalcrab
related: []
---

**What happened:** Using the Marcellus display face for playing-card corner indices made the rank 10 read as "IO" (Marcellus's 1 resembles a small-cap I, its 0 is a round O). Rank identity is the one thing a card index must never blur.

**Fix:** Numeric ranks (2–10) and the standalone streak counter use Georgia's numerals; letter ranks (A/J/Q/K), the wordmark, titles, and $-prefixed money keep Marcellus (context disambiguates there).

**Prevention:** Before committing a display face to data-critical glyphs, render its digits 0–10 and check them in isolation — titling faces are often designed for letters first.

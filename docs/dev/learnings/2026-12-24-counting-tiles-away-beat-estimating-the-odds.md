---
title: For the Mah Jongg computer players, counting tiles away beat estimating the odds — and the card's values were backwards
date: 2026-12-24
severity: medium
tags: [mahjong, american, ai, tuning, measurement]
author: metaphysicalcrab
related: [../features/american-mah-jongg.md, ../decisions/2026-12-24-american-mah-jongg-rules-and-an-original-card.md]
---

**What happened:** The first self-play of American Mah Jongg showed one hand — mostly single tiles, and priced at 60, among the dearest — taking 35 of 181 wins. The computer players value a rack by summing, over every hand still makeable, a weight that shrinks with each tile missing. Two "smarter" models were tried to correct the lopsidedness: weighting the kind of tile missing (a single is harder to get than part of a pung that jokers can fill), and estimating the chance of each missing tile actually arriving from what is unseen. Each was played against the simple count, two seats against two, about two hundred hands a trial. Neither won more; the odds model lost (86 wins to 103 at its best setting).

**Root cause:** The computer players were not misjudging the hands — the card was mispriced. Hands made of many different single tiles have a great many variants, so almost any rack is close to one of them, and nothing in them can be blocked by a single missing pair. They really were the easiest hands on the card; the intuition that "singles are hard" comes from cards where such hands also demand pairs and forbid jokers throughout.

**Fix:** The evaluation went back to the plain count (`STEP_WEIGHT ** tilesAway × value`), and the card was re-valued from the measured win frequency of each hand over 1,000 self-played hands, in five tiers. The experiments were removed from the code; a comment at the weight records that they were tried.

**Prevention:** When a game's balance looks wrong, measure the *content* (here: the card) before making the players cleverer. And compare an evaluation change head to head in play, seats alternating, before keeping it — both rejected models looked better on paper.

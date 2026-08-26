---
title: Blackjack soft-hand flag encoded "ace was reduced" instead of "ace counts as 11"
date: 2026-08-25
severity: high
tags: [blackjack, game-logic, strategy]
author: metaphysicalcrab
related: []
---

**What happened:** `calculateHand`'s `soft` flag compared the raw ace-as-11 sum against the final total (`rawSum !== total`), i.e. "a reduction occurred". That is the *negation* of softness for most hands: [A,6] (soft 17, no reduction needed) reported hard, while [A,6,9] (hard 16 after reduction) reported soft. This silently corrupted the strategy advisor (soft hands routed to the hard table), NPC play, and the "7/17" display totals — the whole practice-tool value of the app.

**Root cause:** The flag was derived from an incidental side effect (did the loop run?) rather than the definition (is an ace still counted as 11?).

**Fix:** Track aces remaining after the reduction loop: each loop pass converts one ace from 11 to 1, so `soft = acesRemaining > 0`.

**Prevention:** Derive domain flags from their definition, not from whether some computation happened to fire. For rule-heavy domains, run a table of canonical examples ([A,6]=soft 17, [A,6,9]=hard 16, [A,A]=soft 12) against the implementation before trusting downstream layers.

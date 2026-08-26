---
title: Dev-framework v5 migration, whole-repo adversarial review + fixes, "Card Room" premium redesign
date: 2026-08-25
author: metaphysicalcrab
related: [../decisions/2026-08-25-card-room-design-system.md, ../learnings/2026-08-25-soft-hand-flag-inverted.md, ../learnings/2026-08-25-vite-define-skips-string-literals.md, ../learnings/2026-08-25-guest-instances-must-not-run-authoritative-timers.md, ../learnings/2026-08-25-display-face-digits-need-legibility-check.md]
---

**Focus:** Migrate project memory to docs/dev v5, review the entire repo with adversarial verification and fix everything confirmed, then a premium design pass for desktop + mobile.

- **Framework migration:** `.dev/` → `docs/dev/` (plugin 5.1.0). Learnings/Decisions/Proposals/Changelog split into slugged per-entry files with old IDs kept as `id:` aliases; standards folded into ruleset Project Additions; FeatureIndex content folded into a rewritten, current-state `architecture.md`; fresh CLAUDE.md router (old one assimilated — recoverable from git history); `stack.md` refreshed.
- **Whole-repo review:** 4 area reviewers (game logic, hooks, components, infra) + 2 adversarial verifiers; 16 verified claims, all CONFIRMED, plus extra findings from direct audit. All fixed:
  - Blackjack engine: soft-hand flag inverted (L: soft-hand-flag-inverted); split two-card 21 paid 3:2 as a natural (now 1:1 via `status === BLACKJACK` check; split aces never get BLACKJACK status); insurance paid 1:1 (now 2:1, `insuranceBet * 3` returned); TAKE_INSURANCE applied to every player including NPCs (now per-player via `playerIndex`).
  - Strategy: hard 15 vs A now Hit (S17); soft 18 vs 2 and soft 19 vs 6 corrected from H17 to S17 chart; double-unavailable fallback now stands on soft 18+ instead of hitting.
  - Multiplayer: guests no longer run dealer/resolve timers (passive `useBlackjack(isPassive)` + phase guards on DEALER_PLAY/RESOLVE); kicked guests no longer auto-rejoin (explicit KICKED message).
  - State/persistence: saved bankroll actually restores now (was a no-op effect); leaving the table keeps chips; betting UI over-bet guard fixed (`newBet <= chips`, chip buttons disable on remaining balance).
  - Misc: High-Low flash re-fires on consecutive identical outcomes (keyed on drawKey); TurnTracker highlights by index not name; removePlayer no longer nests setters (StrictMode double-decrement); useShake iOS listener now removable and respects the setting; room-code copy is a real button; `__BUILD_TIME__` define fixed (L: vite-define-skips-string-literals); `user-select` re-enabled on inputs; top safe-area padding added.
- **Premium redesign ("The Card Room", DEC: card-room-design-system):** CSS-variable token system with dark + light themes; lamplit-felt radial background; self-hosted Marcellus display face; brass pinstripe table frame, seat panels, and thin scrollbars on desktop; edge-spotted casino chips; SVG icon glyphs replacing emoji; refined cards (both corner indices, ivory stock, Georgia numerals for "10" legibility); removed the -90° rotation hacks that rendered desktop PWA installs sideways; new brass-spade app icon set regenerated.
- Verified: engine unit-checked in Node (soft totals, payouts, insurance, strategy cells) and full rounds played end-to-end via Playwright at 390px and 1440px in both themes; production build + PWA precache green (fonts included).

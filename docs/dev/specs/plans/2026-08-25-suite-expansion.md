# Suite expansion — implementation plan

> Covers the twelve accepted proposals dated 2026-08-25. Build order is
> dependency-driven; every new engine lands test-first in `src/game/` with
> zero React imports.

## Phase 1 — foundations

1. **Vitest** (dev dep). `npm test` → `vitest run`. Backfill tests for
   existing engines (blackjack calc/resolve/actions, strategy cells,
   deck shuffle/compare, kingsCupRules, npcPlayer bet snapping).
2. **Game registry + picker navigation.** `src/games.js` registry
   (id, name, tagline, group party|casino, glyph). Header shows current
   game as a button → overlay picker grid grouped Party/Casino, Card Room
   styling. `GameModeSelector` retired. All mode conditionals in `App.jsx`
   switch on registry ids; per-game components mount as before.
3. **Multiplayer hardening.** Add Open Relay TURN (80/443) to
   `PEER_CONFIG.config.iceServers`; failure copy distinguishes signaling
   vs. peer connectivity; two-session empirical test through the real
   PeerJS cloud (create → join → deal → guest action → results).
4. **QR room joining.** `qrcode-generator` (prod dep, lazy-loaded in the
   multiplayer chunk). Host room screen renders QR of
   `location.origin + '/?join=CODE'`; on load, `?join=` deep-links into
   the blackjack join flow with the code prefilled.

## Phase 2 — blackjack practice depth

5. **Table rules screen.** Lobby → "Table Rules": deckCount (1/2/4/6/8),
   dealerStandsSoft17, blackjackPays (3:2 / 6:5), doubleAfterSplit,
   surrenderAllowed, insuranceAllowed, startingChips. Persists to the
   existing BLACKJACK_SETTINGS key; warns that mid-shoe changes apply
   next shoe (simplest: applying resets the table).
6. **H17 strategy variants.** `getOptimalAction(cards, up, actions, rules)`
   — H17 deviations overlay (hard 15/17 vs A surrender, 11 vs A double,
   soft 18 vs 2 / soft 19 vs 6 double). All call sites pass config.
   Chart modal gains an S17/H17 toggle bound to current rules.
7. **Practice hub** (lobby → "Practice"): strategy drill (weighted random
   hands, streaks, explanations, uses live rules) + counting trainer
   (speed/length settings, running-count check, accuracy history).
8. **Stats dashboard** (lobby → "Stats"): bankroll sparkline from a
   round-results ring buffer (new localStorage key, cap ~200 rounds),
   result breakdown, drill accuracy, High-Low best streak.

## Phase 3 — new games

9. **Ride the Bus** (`src/game/rideTheBus.js` + `RideTheBus*.jsx`):
   4 phases per player (red/black, hi/lo, in/out, suit), pass-the-phone
   with the turn tracker, sips = phase number, results summary.
10. **Poker evaluator** (`src/game/pokerEval.js`): rank 5-card hands
    (category + kickers, comparable), `bestOfSeven` for Hold'em. Shared.
11. **Video Poker** (`src/game/videoPoker.js` + `VideoPoker*.jsx`):
    9/6 Jacks or Better paytable, bet 1–5, hold/draw, persistent credits.
12. **Baccarat** (`src/game/baccarat.js` + `Baccarat*.jsx`): tableau
    rules, Player/Banker/Tie bets (0.95:1 banker commission, 8:1 tie),
    8-deck shoe, big-road scoreboard strip.
13. **Texas Hold'em** (`src/game/holdem.js` + `Holdem*.jsx`): dealer
    button/blinds, four streets, min-raise tracking, all-ins with side
    pots, showdown via pokerEval, NPC heuristic AI (hand strength ×
    position × personality), host-authoritative multiplayer reusing the
    blackjack lobby/sync pattern.

## Phase 4 — wrap

14. Feature docs for each new game/system; changelog session entry;
    stack.md (vitest, qrcode-generator); dev-condense; build + Playwright
    screenshots (mobile + desktop, both themes); commit on the branch.

## Cross-cutting rules

- Engines: pure functions over plain data, no React, test-first.
- UI: Card Room tokens only (`var(...)`); responsive layout via
  `index.css` classes; no emoji; reuse chips/cards/seat components.
- New localStorage keys go in `STORAGE_KEYS`.
- Every game keeps working offline; multiplayer-only code stays lazy.

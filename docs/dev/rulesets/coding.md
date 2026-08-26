---
title: Coding Ruleset
when: any task that creates or modifies source code
---
# Coding Ruleset
<!-- BASELINE v5.1.0 — refreshed by dev-upgrade-docs; do not hand-edit this zone -->
- **Fail fast, fail loud.** Validate inputs at boundaries; surface errors immediately. Silent failure is a bug with a delay on it.
- **Guard clauses over nesting.** Early-return on invalid states; keep the happy path at the left margin.
- **Composition over inheritance.** Small pieces composed beat deep hierarchies — easier to test, easier for an agent to hold in context.
- **YAGNI.** Build what the task needs. Speculative abstraction is debt with no borrower.
- **DRY, but not prematurely.** Duplication is cheaper than the wrong abstraction; extract on the third occurrence, not the first.
- **Tests move with code.** New behavior gets a test in the same change; a bug fix starts with the failing repro test.
- **One responsibility per file.** If summarizing a file takes more than a sentence, split it — by responsibility, not by layer (unless the neighborhood's layout dictates otherwise).
- **Match the neighborhood.** Follow the conventions of the surrounding code (naming, error style, comment density) over personal/global preference.
- **Name by intent.** `retryDelayMs`, not `x`; functions are verb phrases; booleans read as predicates (`isStale`, `hasAccess`).
- **No magic literals.** Numbers and strings with meaning get named constants next to their domain.
- **Secrets never enter source, logs, or docs.** Env vars / secret managers only; a leaked key in a commit is forever.
- **Stack conventions live in Project Additions** — dev-init seeds them from the detected stack; keep them current as the stack evolves.
<!-- END BASELINE -->

## Project Additions

<!-- Project rules and promoted learnings go below. Upgrades never touch this zone. -->

- **App type:** offline-first PWA / SPA (card games). Plain JavaScript + JSX — no TypeScript. React 18 + Vite 6.
- **Naming:** components PascalCase (`BlackjackHand.jsx`), hooks camelCase with `use` prefix, game-logic modules camelCase, constants SCREAMING_SNAKE_CASE in `src/constants.js` or next to their domain.
- **Layering:** pure game logic lives in `src/game/` and must not import React; stateful logic lives in `src/hooks/`; components in `src/components/` are mostly render logic. Keep this boundary strict — it's what makes the game engines testable.
- **State:** `useReducer` state machines for complex game flow (see `useBlackjack`); `useLocalStorage` hook for persistence. No external state libraries.
- **Long-lived callbacks (PeerJS, timers) read state via refs**, never closures — see [learning: PeerJS callbacks need ref-based state](../learnings/2026-03-24-peerjs-callbacks-need-ref-based-state.md).
- **External connections need timeouts + loading states** — see [learning: PeerJS cloud server hangs silently](../learnings/2026-03-25-peerjs-cloud-server-hangs-silently.md).
- **Heavy optional deps are lazy-loaded** (`import('peerjs')`) so the offline core never pays for them.
- **Data access:** localStorage only (no backend). Guard all JSON parsing.
- **Logging:** console for dev only; no logging framework.
- **Turn-based phase entry must validate the starting cursor** (first actor may already be resolved) — see [learning: turn order stalls](../learnings/2026-06-06-turn-order-stalls-leading-blackjack.md).

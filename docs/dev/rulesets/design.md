---
title: Design Ruleset
when: tasks involving UI, UX, layout, or visual design
---
# Design Ruleset
<!-- BASELINE v5.1.0 — refreshed by dev-upgrade-docs; do not hand-edit this zone -->
- **Hierarchy first.** Every screen has one primary action; size, weight, and position must agree about what it is.
- **Tokens over hardcoded values.** Colors, spacing, type sizes come from the project's scale/tokens — never inline hex, px, or one-off margins; arbitrary spacing is how layouts rot.
- **Consistency beats novelty.** Reuse existing components/patterns before inventing; a new pattern needs a reason recorded in decisions/.
- **Accessibility floor:** semantic elements, labeled inputs, visible focus, WCAG AA contrast, keyboard-reachable interactions. Non-negotiable.
- **Design for states, not screenshots.** Empty, loading, error, overflowing, and offline states are part of the design, not afterthoughts.
- **Motion is meaning.** Animate to explain (enter/exit/causality), never to decorate; respect reduced-motion preferences.
- **Copy is design.** Labels and errors in the product's voice, concrete and actionable — "Couldn't save: file is read-only", not "Error".
<!-- END BASELINE -->

## Project Additions

<!-- Project rules and promoted learnings go below. Upgrades never touch this zone. -->

- **Theming ("The Card Room"):** every color is a CSS custom property in `src/index.css` (`:root` dark, `:root[data-theme='light']` light); inline styles read `var(...)`. Never hardcode a color — add a token to both theme blocks. Alpha tints of tokens use `color-mix(in srgb, var(--x) N%, transparent)`.
- **Typography:** Marcellus (self-hosted, precached) for wordmark/titles/$-money via `var(--font-display)` / `.display-num`; Georgia numerals for rank-critical digits (card indices, bare counters) — Marcellus's "10" reads as "IO".
- **Responsive layout lives in `index.css` utility classes** (`.app-header`, `.play-area`, `.bj-players`, …). Inline styles must not set properties those classes control (inline always wins and silently kills the breakpoint).
- **No emoji in chrome** — use inline SVG glyphs (stroke `currentColor`) or suit/crown characters in brass.
- **Mobile-first:** primary use is a phone in one hand (party / casino practice). Touch targets ≥ 44px, thumb-reachable primary actions, `100dvh` (not `vh`) for full-height layouts.
- **Pinned-zone layouts:** for pinned header/footer with scrollable middle, the whole ancestor chain needs `height` (not `minHeight`) + `overflow: hidden` — see [learning: minHeight breaks nested flex scroll](../learnings/2026-03-25-minheight-breaks-nested-flex-scroll.md).
- **Feedback is multi-channel:** visual + optional sound (`useAudio`) + optional haptics (`useHaptics`, self-guarded on setting + support). Wire all three for meaningful game events.
- **All animation respects `prefers-reduced-motion`.**
- **Desktop is a first-class citizen:** wider viewports get layout upgrades (not just a stretched phone UI).

---
title: '"Card Room" design system — CSS variables as the single color source'
date: 2026-08-25
status: accepted
tags: [design, theming, css, typography]
author: metaphysicalcrab
related: []
---

**Context:** The app used two disconnected styling sources: inline theme objects with hardcoded rgba values (`themes.js`) and a small `index.css`. Light mode broke wherever components hardcoded white-alpha surfaces; media queries were impossible from inline styles (the "responsive" story was a CSS hack that rotated the whole app -90° in standalone landscape, rendering desktop PWA installs sideways); the visual identity was generic dark-green + emoji.

**Options considered:**
1. **Migrate to CSS modules/Tailwind** — Pros: full CSS power / Cons: rewrite of every component, new dependency, fights the codebase's inline-style idiom.
2. **CSS custom properties as tokens; inline styles read `var(...)`** — Pros: single source of color truth, theme switch via one `data-theme` attribute, existing component structure untouched, media queries live in `index.css` via utility classes for layout-critical containers / Cons: colors no longer visible at the use site; `color-mix()` needed for alpha tints of token colors.

**Decision:** Option 2. All tokens (felt/ink/brass/semantic colors, card sizes, display font) live in `index.css` under `:root` (dark) and `:root[data-theme='light']`; `useTheme` sets `document.documentElement.dataset.theme` and the meta theme-color. `darkTheme`/`lightTheme` collapsed into one shared object of `var()` references. Responsive layout uses utility classes (`.app-header`, `.play-area`, `.bj-players`, `.bj-middle`…) — inline styles must not set properties those classes control. Identity: "The Card Room" — lamplit felt radial background, antique brass accents, self-hosted Marcellus (14KB woff2, precached) for wordmark/titles/money, Georgia numerals for rank-critical digits, brass pinstripe table frame on ≥900px viewports, SVG glyphs instead of emoji, edge-spotted conic-gradient casino chips. Both rotation hacks and the invalid `body.backgroundColor = <gradient>` write were removed; desktop is a first-class responsive layout.

**Consequences:** New colors must be added as tokens in both theme blocks, never inline. Alpha tints of semantic colors use `color-mix(in srgb, var(--x) N%, transparent)` (requires 2023+ browsers — acceptable for this PWA). The manifest stays portrait for handheld installs; desktop windows are free-form. `--card-w/h` and `--bj-card-w/h` scale card art per breakpoint, so components never hardcode card dimensions.

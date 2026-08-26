---
title: Vite define never substitutes inside string literals
date: 2026-08-25
severity: high
tags: [vite, build, service-worker, cache]
author: metaphysicalcrab
related: []
---

**What happened:** `src/main.jsx` declared `const APP_VERSION = '__BUILD_TIME__';` (quoted). Vite's `define` only replaces bare identifier tokens, so the placeholder was never substituted — `APP_VERSION` was the literal string `"__BUILD_TIME__"` in every build, and the stale-service-worker force-clear logic it gated was a permanent no-op after the first visit. Users could get stuck on old deploys, the exact problem the code existed to prevent. Confirmed empirically against the project's own esbuild.

**Root cause:** esbuild's `define` operates on the AST (identifiers), not on text, so quoting the placeholder hides it from substitution.

**Fix:** `const APP_VERSION = __BUILD_TIME__;` (bare identifier; the define value is already `JSON.stringify`'d in `vite.config.js`).

**Prevention:** Any `define` placeholder must appear as a bare identifier. After a build, grep `dist/` for the placeholder text to verify substitution actually happened.

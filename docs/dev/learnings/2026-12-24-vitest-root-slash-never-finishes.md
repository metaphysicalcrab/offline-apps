---
title: `vitest run --root /` never finishes — keep throwaway tests inside the repo
date: 2026-12-24
severity: low
tags: [testing, vitest, tooling]
author: metaphysicalcrab
related: [../runbooks/mahjong-checks.md]
---

**What happened:** A one-off comparison test lived in a scratch directory outside the repository. Running it with `npx vitest run --root / /path/to/scratch/diff.test.js` produced no output and had to be stopped.

**Root cause:** `--root` is where Vitest looks for config and resolves and watches files from. Pointed at the filesystem root, it starts by walking everything under `/`.

**Fix:** Put the throwaway test in a directory inside the repo and run it by path (`npx vitest run scratch/diff.test.js`); delete the directory afterwards.

**Prevention:** Such a directory is picked up by a plain `npm test` while it exists — a scratch test that needs an environment variable showed up as one failing "file" among 22 passing. Run `npx vitest run --exclude 'scratch/**'` in the meantime, and remove scratch tests before the final run rather than after.

---
title: Adopt Dev Framework for project intelligence
date: 2026-03-21
status: accepted
tags: [process, documentation]
author: metaphysicalcrab
id: DEC-001
related: []
---

**Context:** Need structured way to maintain project knowledge across Claude Code sessions and prevent context amnesia.

**Decision:** Using the dev-framework project-memory layout with a CLAUDE.md entry point. (Originally the v4 `.dev/` directory with universal/project doc layers; migrated to `docs/dev/` v5 on 2026-08-25.)

**Consequences:** All significant decisions logged here. Claude Code reads before deciding, writes after deciding. Human review on periodic cadence.

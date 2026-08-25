---
title: AI Collaboration Ruleset
when: always — every Claude Code session in this project
---
# AI Collaboration Ruleset
<!-- BASELINE v5.1.0 — refreshed by dev-upgrade-docs; do not hand-edit this zone -->
- **Never delete, skip, or weaken a failing test or quality gate to go green.** No hardcoding outputs to the test's expectations, no blanket lint/type ignores, no skipping hooks — fix the cause or report the failure. A passing suite that lies is worse than a red one.
- **No silent fallbacks.** Don't substitute mock data, swallow exceptions, or default configs when the real path fails — fail loudly and say so.
- **Don't refactor beyond the ask.** Flag the opportunity; let the human scope it. Drive-by rewrites destroy review trust.
- **Verify before you cite.** APIs, flags, versions, and URLs get checked against docs or the codebase — not recalled from training.
- **Don't re-litigate accepted decisions.** Check decisions/ first; disagreement goes in a question entry, not a unilateral reversal.
- **Commit as `git config user.name` only.** No Co-Authored-By, no "Generated with" trailers — the hook will block them anyway.
- **Irreversible operations need explicit sign-off.** Hard resets, force-pushes, bulk deletions, schema drops — name the blast radius and get a yes before running.
- **Done means verified.** Run the thing and paste the evidence before claiming success; "should work" is not a status.
- **Prefer editing over spawning.** Extend existing files/modules before creating parallel ones; delete scratch files you created.
- **Capture as you go.** A surprise costing >15 minutes is a learnings/ entry; a choice between alternatives is a decisions/ entry. Memory is the product.
<!-- END BASELINE -->

## Project Additions

<!-- Project rules and promoted learnings go below. Upgrades never touch this zone. -->

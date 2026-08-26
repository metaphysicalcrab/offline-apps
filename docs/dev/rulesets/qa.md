---
title: QA Ruleset
when: testing, verification, bug triage, or release checks
---
# QA Ruleset
<!-- BASELINE v5.1.0 — refreshed by dev-upgrade-docs; do not hand-edit this zone -->
- **Reproduce before fixing.** A bug you can't reproduce on demand isn't understood; capture the repro steps in the bug's learning entry.
- **Verify with evidence.** "It works" requires the command/output or the on-screen result — paste it, don't assert it.
- **Test at the lowest level that proves it.** Unit for logic, integration for boundaries, end-to-end only for flows users actually take.
- **Every fixed bug leaves two artifacts:** a regression test and (if non-obvious) a learnings/ entry.
- **Regression passes are runbooks.** The manual checklist before a release lives in runbooks/ and gets updated when it misses something.
- **Bug reports contain:** expected, actual, repro steps, environment, severity — anything less bounces.
- **Don't test the mock.** If the assertion exercises the test double instead of the behavior, the test is decoration.
- **Flaky = broken.** Quarantine visibly (tracked, with an owner) and fix immediately — quarantine is a repair queue, not a route to green; a suite people ignore is worse than no suite.
<!-- END BASELINE -->

## Project Additions

<!-- Project rules and promoted learnings go below. Upgrades never touch this zone. -->

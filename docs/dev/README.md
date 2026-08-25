# docs/dev — Project Memory (Draw)

Structured, git-tracked memory for AI-assisted development. Humans browse it; Claude Code reads it before acting and writes it after working. Migrated from the v4 `.dev/` layout 2026-08-25 by the dev-framework plugin.

## Layout

| Path | What lives here | Shape |
|---|---|---|
| `.summary.md` | Generated cold-start context (`dev-condense`) | regenerate, don't edit |
| `architecture.md` | Current-state system map | singleton |
| `stack.md` | Dependencies, versions, services | singleton |
| `decisions/` | Architecture Decision Records | one file per decision |
| `learnings/` | Bugs, gotchas, hard-won fixes | one file per learning |
| `proposals/` | Idea ledger (thin; links out to specs) | one file per idea |
| `questions/` | Open questions (`status: open\|answered`) | one file per question |
| `changelog/` | Session log | one file per session |
| `features/` | Shipped feature/system docs | one file per feature |
| `runbooks/` | Step-by-step project procedures | one file per procedure |
| `rulesets/` | Discipline rules: shipped baseline + project additions | one file per discipline |
| `specs/` | Design specs; `specs/plans/` implementation plans | one file per spec/plan |

## Entry anatomy

Filename is the ID: `YYYY-MM-DD-slug.md` for dated types (decisions, learnings, proposals, questions, changelog), `slug.md` for stateful types (features, runbooks, rulesets). No counters — safe for parallel agents and worktrees. Pre-migration IDs (`L-001`, `DEC-004`, `PRO-001`) survive as `id:` aliases in frontmatter. Frontmatter is minimal and greppable:

    ---
    title: Turn order stalls when the leading player stands pat at deal
    date: 2026-06-06
    severity: high          # learnings: low|medium|high|critical
    tags: [blackjack, state-machine]
    author: metaphysicalcrab
    related: [../decisions/2026-06-06-double-for-less-bet-semantics.md]
    ---

Statuses: decisions `accepted|superseded|deprecated` · proposals `draft|exploring|accepted|archived` · questions `open|answered`.

Useful queries: `rg "status: open" docs/dev/questions/` · `rg "severity: (high|critical)" docs/dev/learnings/`.

## Rulesets

Each `rulesets/*.md` has a shipped `BASELINE` zone (refreshed by `dev-upgrade-docs`; don't hand-edit) and a `## Project Additions` zone (yours; upgrades never touch it). The `when:` frontmatter says when to load it. Add a new discipline by dropping in a new file with `title:` + `when:`. Recurring learnings graduate into rulesets via `dev-promote-learning`.

## Maintenance

- `dev-review` — health check (stale docs, aging questions, runbook rot, baseline drift).
- `dev-condense` — regenerate `.summary.md` after meaningful changes or merges.
- `dev-upgrade-docs` — after a plugin update, refresh ruleset baselines (drift announces itself at session start).

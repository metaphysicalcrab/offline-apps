# CLAUDE.md — Draw

> Project memory lives in [docs/dev/](docs/dev/README.md). Read before acting; capture after working.

## Project

- **Name:** Draw
- **Created:** 2026-03-21
- **Stack:** React 18 / Vite 6 / PWA (vite-plugin-pwa + Workbox) / PeerJS multiplayer — plain JS + JSX, no backend
- **Status:** Active Development

## The Loop

1. **Task start** → read [docs/dev/.summary.md](docs/dev/.summary.md) (regenerate via `dev-condense` if stale).
2. **Load matching rulesets** from [docs/dev/rulesets/](docs/dev/rulesets/) — each file's `when:` says if it applies. [ai-collab.md](docs/dev/rulesets/ai-collab.md) always applies.
3. **Before choosing tech/patterns** → `rg <topic> docs/dev/decisions/`. **Before debugging** → `rg <symptom> docs/dev/learnings/`.
4. **Operational request** ("deploy", "release", "export", …) → check [docs/dev/runbooks/](docs/dev/runbooks/) first and follow it.
5. **Don't re-litigate accepted decisions** — if you disagree, file a question (`dev-log-question`) instead.
6. **After work, capture** — changelog entry always; learning/decision/question when one occurred (skills below).

## Capture

| You did / found | Say | Skill |
|---|---|---|
| Hit a bug, gotcha, surprise | "log this learning" | `dev-log-learning` |
| Made a tech/pattern choice | "record this decision" | `dev-record-decision` |
| Have an unresolved question | "log an open question" | `dev-log-question` |
| Had an idea worth tracking | "draft a proposal" | `dev-draft-proposal` |
| Shipped a feature | "document this feature" | `dev-add-feature` |
| Finished the session | "wrap up this session" | `dev-update-changelog` |
| Recurring learning → rule | "promote this learning" | `dev-promote-learning` |
| "Have I seen this before?" | "recall across projects" | `dev-recall` |

## Docs map

`architecture.md` system map · `stack.md` deps · `decisions/` ADRs · `learnings/` gotchas · `proposals/` idea ledger · `questions/` open questions · `changelog/` session log · `features/` feature docs · `runbooks/` procedures · `rulesets/` discipline rules · `specs/` design specs & plans

> Superpowers users: write brainstorm specs to `docs/dev/specs/` and implementation plans to `docs/dev/specs/plans/` (this overrides those skills' default paths).

---
*Dev Framework v5 — full map in [docs/dev/README.md](docs/dev/README.md).*

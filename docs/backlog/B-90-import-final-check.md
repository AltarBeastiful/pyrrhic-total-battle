---
type: reference
title: "B-90 Final check and docs"
created: 2026-12-18
tags: [backlog, profile-import, ready-for-agent]
related: ['[[B-80-player-profile-import]]', '[[0010-player-profile-import-from-the-game]]']
---

# B-90 Final check and docs

Status: `ready-for-agent`. Spec: B-80. Decisions: ADR-0010. Rules: CLAUDE.md (game data and the profile are separate; nothing applied silently; the game wins; tests use invented profiles; never Apply on the owner's own account). Standing criteria: benchmark does not regress; typecheck, lint, `pnpm format:check`, `data:check`, tests and build pass; UI follows `docs/design-rules.md`.

**Blocked by:** B-82 to B-89.

## What to build

The whole feature is verified against the spec and its documentation is current. A read-only run of the planner on the owner's real profile (no Apply, nothing written, the profile file never committed) is compared with what we know: Hall of Fame at level 35, the +7.5 frame, the missing Monsters' strength II. Data docs describe the refresh, and B-80 lists the final tickets.

## Acceptance criteria

- [ ] Every user story of B-80 is covered by a test or a screenshot, or is listed as not done.
- [ ] The read-only run reports exactly the known differences and nothing unexpected; its output is not committed.
- [ ] CLAUDE.md and ADR-0010 match what was built; the data README describes `pnpm data:fetch`.
- [ ] CI and the Pages deploy pass on main.

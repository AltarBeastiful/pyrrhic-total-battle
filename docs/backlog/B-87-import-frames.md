---
type: reference
title: "B-87 Import frames and skins"
created: 2026-12-18
tags: [backlog, profile-import, ready-for-agent]
related: ['[[B-80-player-profile-import]]', '[[0010-player-profile-import-from-the-game]]']
---

# B-87 Import frames and skins

Status: `ready-for-agent`. Spec: B-80. Decisions: ADR-0010. Rules: CLAUDE.md (game data and the profile are separate; nothing applied silently; the game wins; tests use invented profiles; never Apply on the owner's own account). Standing criteria: benchmark does not regress; typecheck, lint, `pnpm format:check`, `data:check`, tests and build pass; UI follows `docs/design-rules.md`.

**Blocked by:** B-81.

## What to build

Owned frames and skins that carry a bonus fill one new permanent entry, "Frames and skins", with the total (Primus Palus gives +7.5 strength) and the owned names in its note. Equipped or not, all owned count. Your typed Customization is not touched.

## Acceptance criteria

- [ ] An invented profile owning one +7.5 frame gives strength +7.5 on the army scope and nothing else.
- [ ] A frame without bonus adds nothing; the entry is empty, not shown as an error.
- [ ] The entry appears in the Bonuses card like the other permanent entries and survives a reload.

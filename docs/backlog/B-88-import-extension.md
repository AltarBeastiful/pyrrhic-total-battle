---
type: reference
title: "B-88 Extension hand-off"
created: 2026-12-18
tags: [backlog, profile-import, ready-for-agent]
related: ['[[B-80-player-profile-import]]', '[[0010-player-profile-import-from-the-game]]']
---

# B-88 Extension hand-off

Status: `ready-for-agent`. Spec: B-80. Decisions: ADR-0010. Rules: CLAUDE.md (game data and the profile are separate; nothing applied silently; the game wins; tests use invented profiles; never Apply on the owner's own account). Standing criteria: benchmark does not regress; typecheck, lint, `pnpm format:check`, `data:check`, tests and build pass; UI follows `docs/design-rules.md`.

**Blocked by:** B-81.

## What to build

With the extension installed, Pyrrhic gets the profile by itself. The page asks the extension for its meta on load and on window focus; when the hash differs from the stored last import, it requests the profile and the banner of B-81 appears, with the extension's own sentence as the headline. A later capture that changed something makes the banner appear while the page is open. Without the extension everything still works by file.

## Acceptance criteria

- [ ] Only messages whose source is the page's own window and whose origin is the page's own origin are read (a message from another origin or window is ignored, tested).
- [ ] An unchanged hash shows nothing; a changed hash shows the banner; a dismissed hash stays quiet until another changes.
- [ ] The stored last-import hash is saved with the profile and never sent anywhere.
- [ ] No network call is added.

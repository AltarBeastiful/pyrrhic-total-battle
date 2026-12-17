---
type: reference
title: "B-74 Import report: fill research levels"
created: 2026-12-17
tags: [backlog, bonuses, game-data, ready-for-agent]
related: ['[[B-73-research-pickers]]']
---

# B-74 Import report: fill research levels

Status: `ready-for-agent`.

The report's bonus sources name each research and level that applied. Add a Research section to the Adapt tab: it sets those levels (matched by name, value and level against `research.json` and `talents.json`; effect ids where the tables have them), lists only what changes as now -> after, never lowers or clears a research the report does not mention, and is undoable like the other sections. Cite [[design-rules]]. Standing criteria: benchmark rating does not regress; engine totals for an existing saved profile do not change unless the ticket says so; `pnpm data:check` and `pnpm format:check` clean; no explanatory sentences.

**Blocked by:** B-73.

- [ ] On the sample, applying Research sets the listed levels and no other.
- [ ] A research line that matches no node is listed with a warning, not dropped.

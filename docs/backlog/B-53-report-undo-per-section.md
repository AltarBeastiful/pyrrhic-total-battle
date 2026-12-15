---
type: reference
title: "B-53 Import report: one undoable step per applied section"
created: 2026-12-15
tags: [backlog, battle-report, ready-for-agent]
related: ['[[B-47-battle-report-import]]', '[[design-rules]]']
---

# B-53 Import report: one undoable step per applied section

Status: `ready-for-agent`. Slice of [[B-47-battle-report-import]]; cite [[design-rules]] in any UI brief. Standing criteria: the benchmark rating does not regress, and every test runs on the TS and the kernel path.

**What to build:** Apply writes each ticked section as its own undo step where the store allows, so one section can be taken back without the others. Decision: Scenario, then apply.

**Blocked by:** B-48 (both change how Apply is built).

- [ ] Undo after Apply reverts one section at a time, in reverse order.
- [ ] Sections that cannot be separate in the store are named in the ticket's notes.
- [ ] A test applies two sections, undoes one, and reads the account.

## Notes

The store has no history, so the importer keeps its own session undo stack (`src/report/apply.ts`). Every section owns separate fields, so all six (target, captains, artifacts, equipment, dragon, tiers) are separate steps; none had to be bundled. Undo restores only that section's fields. The dialog stays open after Apply and offers "Undo <section>", last first.

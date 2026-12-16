---
type: reference
title: "B-67 Import report: Adapt shows at a glance what changes and what does not"
created: 2026-12-16
tags: [backlog, battle-report, ready-for-agent]
related: ['[[B-48-report-before-after]]', '[[B-59-report-dialog-shell]]', '[[B-62-report-dialog-less-text]]', '[[design-rules]]']
---

# B-67 Import report: Adapt shows at a glance what changes and what does not

Status: `ready-for-agent`. Owner, 2026-12-16: the first tab is hard to read; it must say clearly when there is nothing to change in the bonuses and when there is. Cite [[design-rules]]. Standing criteria: benchmark rating does not regress; `pnpm format:check` clean; no explanatory sentences (icon, count and colour carry the meaning, never colour alone).

**What to build:** Each Adapt section is in one of two states, drawn differently.
- **Nothing to change** (the saved account already matches the report for that section): a quiet one-line row, dimmed, with a check icon and the section name; no checkbox, not counted by the Apply button, no before/after line.
- **Changes**: a full row with its checkbox, a count chip (how many items change, e.g. `3`), and an expandable list of only the items that change, each as `now -> after` in two aligned columns with the app's glyphs (captain, artifact, piece, tier). Items that already match are not listed.

The Apply button counts only sections with changes. When no section has any change, the tab shows one check state and Apply is disabled. Sections stay ordered with changed ones first.

**Blocked by:** None.

- [ ] A section that already matches the account is a dimmed check row without checkbox or before/after text; it is not counted by Apply.
- [ ] A changed section shows a count chip and lists only the items that change, as now -> after.
- [ ] When nothing changes anywhere, one check state shows and Apply is disabled.
- [ ] Dialog tests cover all three situations on the sample (fresh profile: all change; after Apply: all check).
- [ ] Screenshots at 1400x900 and 390x844, light and dark, for fresh and after-Apply states.

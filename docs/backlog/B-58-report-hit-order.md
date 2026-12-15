---
type: reference
title: "B-58 Import report: Battle order compares who gets hit and killed first"
created: 2026-12-15
tags: [backlog, battle-report, ready-for-agent]
related: ['[[B-47-battle-report-import]]', '[[B-50-report-battle-order-resim]]', '[[B-55-report-v1-parser]]', '[[design-rules]]']
---

# B-58 Import report: Battle order compares who gets hit and killed first

Status: `ready-for-agent`. Slice of [[B-47-battle-report-import]]; cite [[design-rules]] in any UI brief. Standing criteria: the benchmark rating does not regress, and the assertion is written once and runs on the TS and the kernel path. `pnpm format:check` clean on every file you touch.

Owner, 2026-12-15: the hitter matters less than the hitee. Which of your stacks gets hit, and so killed, first is what the plan sizes against; the strike order is secondary.

**What to build:** The Battle order tab leads with the **hit order**: the order your stacks are first targeted in the report (`steps` where `side` is D, field `target_unit`, with `target_count_after` showing when one is wiped), set beside Pyrrhic's kill order for the same adapted army (`docs/PLAN.md`: the enemy kills by total HP descending, S-30). The first divergence is highlighted. The existing strike-order comparison (B-50) stays as a second table under it. This reverses the "attacker side only, no defender columns" decision only as far as the report's own defender steps name which of our units they hit; no swarm-defender data is modelled.

**Blocked by:** B-55 (the v1 parser carries `steps`).

- [ ] The report's hit order is read from the defender steps; stacks never targeted keep their place after the targeted ones.
- [ ] Pyrrhic's column is the engine's kill order (total HP descending, ties as the engine breaks them), not a table sort.
- [ ] A dialog test on the sample asserts both tables and the first divergence of each, written once and run on the TS and kernel paths.
- [ ] The benchmark rating does not regress.

# Architecture decision records

One file per decision that is hard to reverse or that a contributor would otherwise re-ask. Format: Context,
Options considered, Decision, Consequences, Status. Numbering is chronological; supersede rather than edit history.

| # | Title | Status |
|---|---|---|
| 0001 | Fetching TotalStack's public bundle for the data-drift check | Proposed (decision pending) |
| 0002 | Client-only architecture, static hosting, no telemetry | Accepted |
| 0003 | Application stack: Vite, React, TypeScript, Tailwind, Zustand, zod, Vitest, Playwright | Accepted |
| 0004 | Local persistence and versioned config schema (profile / battle setup / saved stack) | Accepted |
| 0005 | Share-link encoding in the URL fragment | Accepted |
| 0006 | Calculation engine: pure deterministic TypeScript, worker-hosted, fixture-validated | Accepted |
| 0007 | Game data as plain JSON tables with CI validation and open contribution | Accepted |
| 0008 | UI component framework: Mantine 9 (after the React Aria kit was built and rejected on execution; spike 0007) | Accepted |
| 0009 | Optional signed-in account sync (PocketBase) | Proposed |
| 0010 | Player profile import from the game (extension, built-in game data, banner, undo) | Accepted |

ADR-0003's stack is still current except for its UI half: Tailwind and the hand-rolled
primitives were replaced by Mantine 9 in ADR-0008.

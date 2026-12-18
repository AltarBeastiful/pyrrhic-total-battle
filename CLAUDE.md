# Rules for working in this repository

Read `CONTRIBUTING.md`, `docs/design-rules.md` and the ADRs in `docs/decisions/` before changing anything they cover.

## Game data and the player profile (ADR-0010)

- **Game data and the player profile are different things.** Game data (equipment, frames, research, effects) is built into
  `src/data/tables/` by `pnpm data:fetch` from the crypts server's datasets. The player profile (what one account has) comes
  from a picked file or from the Crypt Companion extension by `postMessage`; it is never bundled and never committed.
- **No network call at run time.** The app reads the extension only through `window.postMessage` on its own window and origin.
  CI and the tests never call the crypts server.
- **Never commit real exports**: the player's profile (`total-battle-profile*.json`, `pyrrhic-*.json`), battle reports and
  their share URLs (they carry tokens). Tests use invented fixtures.
- **The game wins**: the import replaces what the profile contains, touches nothing else, and never guesses an id it does
  not know (it lists it as not applied).
- **Nothing is applied silently**: the banner and its details window show current and new bonus per category, with a tick
  per category; Apply is undoable, and the Undo is kept with the profile until the next Apply. Auto apply is a setting
  under "Game account", off by default; it acts only on a delivery from the extension, with a toast and Undo.
- Profile files are ignored by git (`total-battle-profile*.json`); the import code (`src/gameImport/`) is pure, and
  its tests use the invented profiles in `src/gameImport/fixtures*.ts`. Known gaps are listed in B-80, "Final check".
- Do not enter secrets, and never Apply an import on the owner's own signed-in account while testing.

## Working rules

- The benchmark never regresses; only the owner registers a new baseline.
- Tests are written once and run on both the TypeScript and the kernel paths.
- UI follows `docs/design-rules.md`: understandable without sentences, no redundant data, colour never alone.
- Commit trailers name the model that ran the session.

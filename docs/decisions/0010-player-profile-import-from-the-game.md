# ADR-0010 — Player profile import from the game

Status: Accepted (2026-12-18). Owner decisions of the same day.

## Context

Pyrrhic's bonuses were typed by hand. A battle report (B-75) showed where they drift from the game. The
Crypt Companion browser extension (repo `tb-analyze`) can read the player's own account from the game's
login answer and hand it to the page. The crypts server publishes the game's static data as datasets.

Two different things are involved and must never be mixed:

- **Game data**: what the game *is* (equipment pieces, frames, research levels, effects). The same for every player.
- **Player profile**: what *this account has* (levels, stars, owned pieces and frames). Private.

## Decision

1. **Game data is built in.** A script (`pnpm data:fetch`) copies the crypts server's datasets and their schemas into
   `src/data/tables/` and records the data build. The snapshot is committed; CI never calls the server; refreshing is manual.
   The app makes no network call at run time (CONTRIBUTING).
2. **The player profile is never bundled or committed.** It reaches the page by a file the player picks, or from the
   extension through `window.postMessage` on the page's own window and origin (`crypt-companion:*` messages). Only
   messages whose `source` is the page's own window and whose `origin` is the page's own origin are read. Nothing is sent out.
3. **The profile is turned into bonus totals with the built-in game data**, and the totals fill the existing forms
   (permanent entries, hero talent ranks, captains, artifacts, titles, VIP, dragon, owned equipment, frames and skins).
   The forms and the way the player edits them do not change.
4. **The game wins** for everything the profile contains. Anything outside it (Customization, Union of Triumph, monuments,
   personal technologies, arena bonus, custom sources, setups, army counts, mercenaries) is never touched. A line whose id
   the built-in data does not know is listed as not applied, never guessed.
5. **Nothing is applied silently.** A banner above the battle form says the profile differs, with a short summary, Details
   and Apply; the details window lists every category with current and new bonus and a tick per category. Apply keeps the
   previous values for a one-step Undo. **Auto apply** is a separate setting, off by default, under Settings, "Game account";
   with it on, a delivery from the extension is applied at once with a toast and Undo (a picked file always shows the
   banner). The Undo is stored with the profile, survives a reload and is replaced by the next Apply.
   Banner and details name every change. Since the saved profile holds research only as totals, Apply also keeps the
   level of each tech of the applied categories (ids and levels, `settings.gameImport.techLevels`), restored by Undo,
   so that the next profile can say "from → to"; without it only the level the game reads is shown.
6. **Tests use invented profiles**, never a real export.

## Consequences

- Equipment is keyed by the game's ids; the old string ids stay as aliases so saved equipment keeps working.
- A profile and the data it was read against carry a build marker; an id newer than the built-in data shows as not applied.
- Planning and applying are two pure functions over a registry of categories (`src/gameImport/`): one file per category,
  one undo snapshot of exactly the fields Apply wrote. A profile whose hash equals the stored one plans nothing.
- Known gaps at the end of the work (B-80, "Final check"): numeric title ids are not applied (`titles.json` has no game
  ids), CopyToBattle drops `special`, the Undo is cleared by the next Apply and not by a file read, and the artifacts
  category imports a label helper from a UI module.
- A new `Game account` settings section and a title-bar sync icon exist only when the extension is detected.

## Options rejected

- Reading game data from the profile: ties every bonus to one player's export and breaks offline use.
- Calling the crypts server from the app: breaks "no network calls" and makes the page depend on a VPS.
- Applying on arrival: a hand-typed figure could be replaced without the player seeing it.

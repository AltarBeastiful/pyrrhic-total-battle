/**
 * The import seam (ADR-0010, B-80). Everything the later tickets add (talents, captains, artifacts, equipment,
 * frames ...) is one more file in `categories/`, named `<thing>.category.ts` and exporting a `category`; the registry
 * (`registry.ts`) globs them, so no shared list has to be edited and parallel tickets do not collide.
 *
 * A category reads the game profile and the saved profile and says what it would write as a list of `Write`s
 * (a path into the saved profile and the new value). The planner collects them, the one apply function performs
 * them and keeps the previous value of every path it wrote: that is the undo snapshot, exactly the changed fields.
 */
import type { BonusMap, SpecialMap } from '@/data/types';
import type { Profile } from '@/state/schema';

/** A step into the saved profile: an object key, an array index, or the array element whose `id` is given. */
export type PathSegment = string | number | { id: string };

/** One field written. `value: undefined` removes the key. */
export interface Write {
  path: PathSegment[];
  value: unknown;
}

/** A bonus as the forms hold it: percent points per scope, strength and health (and specials when present). */
export interface Figures {
  strength: BonusMap;
  health: BonusMap;
  special?: SpecialMap;
}

/**
 * One thing a category changes, by name. `changed` has both values, `added` only `to`, `removed` only `from`
 * (lists of names have neither). `now`: the value the game reads, its previous one never remembered.
 */
export interface ChangeItem {
  kind: 'added' | 'removed' | 'changed' | 'now';
  /** The game's tree the line sits in (research and talents). */
  place?: string;
  name: string;
  from?: string;
  to?: string;
}

/** What one category (one permanent entry, one list ...) would change. */
export interface CategoryChange {
  id: string;
  label: string;
  current: Figures;
  next: Figures;
  /** What changes, item by item. */
  items: ChangeItem[];
  /** Research-like categories: the levels to remember on Apply; `ids` are all the category's techs, cleared first. */
  techLevels?: { ids: number[]; levels: Record<string, number> };
  writes: Write[];
}

/** A line of the profile the built-in data cannot place: listed, never guessed. */
export interface NotAppliedLine {
  /** The profile's group or section it came from (`research`, `fame`, `clan` ...). */
  category: string;
  id: number | string;
  name: string;
  /**
   * `unknown`: the data has no such id; `level`: the profile's level is beyond the data's; `no effect`: the game
   * data knows the line and it has no army effect (B-94). The first two are gaps (`ImportPlan.notApplied`); the
   * third is quiet (`ImportPlan.quiet`), so any category can say it by supplying the line.
   * `no scope` (B-96): the data knows the line and it has an army effect on a unit list the app has no scope for
   * (`units`); a gap, never guessed. `other realm`: known, with an army effect that counts on another realm or
   * elsewhere (VIP, Modernization II); quiet, but labelled apart from `no effect`.
   */
  reason: 'unknown' | 'level' | 'no effect' | 'no scope' | 'other realm';
  /** With `no scope`: the member count(s) of the unit list the game's effect names. */
  units?: number[];
  /** Research lines: the game's branch name, and the stats the tech carries besides army strength and health. */
  tree?: string;
  gives?: string[];
}

export interface GameTech {
  id: number;
  name: string;
  level: number;
}

export interface GameGroup {
  id: string;
  techs: GameTech[];
}

/** A read game profile (format v1 or v2). `raw` keeps every section for the categories that read beyond the groups. */
export interface GameProfile {
  format: 'tb-trees-v1' | 'tb-trees-v2';
  readAt: string;
  groups: GameGroup[];
  raw: Record<string, unknown>;
}

export interface CategoryContext {
  game: GameProfile;
  saved: Profile;
}

export interface CategoryResult {
  changes: CategoryChange[];
  notApplied: NotAppliedLine[];
  /** Known lines with no battle effect (reason `no effect`): shown folded, never counted as gaps. */
  quiet?: NotAppliedLine[];
}

export interface Category {
  /** Sorts the categories in the banner and the details; spread the numbers so tickets can slot between. */
  order: number;
  plan: (context: CategoryContext) => CategoryResult;
}

export interface ImportPlan {
  changes: CategoryChange[];
  notApplied: NotAppliedLine[];
  quiet: NotAppliedLine[];
}

/** What Undo needs: the previous value of every path Apply wrote (`present: false` = the key did not exist). */
export interface UndoSnapshot {
  profileId: string;
  restores: { path: PathSegment[]; present: boolean; value?: unknown }[];
}

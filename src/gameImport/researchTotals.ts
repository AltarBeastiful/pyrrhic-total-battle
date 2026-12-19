import { research, researchKnown } from '@/data';
import type { BonusKey, ResearchGroup, ResearchLevel, ResearchRecord } from '@/data/types';
import type { Profile } from '@/state/schema';
import { BONUS_LABELS } from '@/ui/sections/bonuses/labels';

import { figuresOf, sameFigures, sumLevels } from './figures';
import { statWords } from './statWords';
import type {
  CategoryChange,
  CategoryContext,
  CategoryResult,
  ChangeItem,
  Figures,
  NotAppliedLine,
  Write,
} from './types';

/** An entry of the permanent sources one research group is written into. */
export interface ResearchTarget {
  entry: 'armyModernization' | 'monstersBoost' | 'hallOfFame' | 'clanTechnologies';
  label: string;
  /** The table's research group whose techs belong to this entry. */
  tableGroup: ResearchGroup;
}

const TABLE = new Map(research.map((record) => [record.id, record]));

const QUIET = new Set(researchKnown.quiet);
const ELSEWHERE = new Set(researchKnown.elsewhere);
const NO_SCOPE = new Map(researchKnown.noScope.map((one) => [one.id, one.units]));
const FORT_LEVEL = new Map(researchKnown.clanFort.map((one) => [one.id, one.level]));

const LABEL_OF = new Map(
  researchKnown.labels.flatMap(({ tree, gives, ids }) =>
    ids.map((id) => [id, { tree, ...(gives === undefined ? {} : { gives }) }] as const),
  ),
);

const HALL = 'Hall of Fame';
const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * The game's Hall of Fame names are placeholders that lie (802 "Melee units' strength I" is building speed), so a
 * line of that tree is named by what it gives, from its effects: "Army strength", "Building speed · research speed".
 */
function lineName(record: ResearchRecord): string {
  if (record.tree !== HALL) return record.name;
  const level = record.levels[0];
  const gives = (['strength', 'health'] as const).flatMap((stat) =>
    Object.keys(level?.[stat] ?? {}).map((scope) =>
      capital(`${BONUS_LABELS[scope as BonusKey].toLowerCase()} ${stat}`),
    ),
  );
  return gives.length === 0 ? record.name : gives.join(' · ');
}

/** A line at one level: its name, then what that level gives against other players (Prime Arena only). */
function levelName(record: ResearchRecord, level: number | undefined): string {
  const against = level === undefined ? undefined : record.levels[level - 1]?.againstPlayers;
  const figures = [...Object.values(against?.strength ?? {}), ...Object.values(against?.health ?? {})];
  const name = lineName(record);
  if (figures.length === 0) return name;
  return `${name} · ${figures.map((value) => `+${String(value)}%`).join(', ')} more against other players`;
}

/** An id with no research row: what the hosted game data says it is (B-95), `unknown` when it does not know. */
function placeOther(category: string, id: number, name: string): { quiet: boolean; line: NotAppliedLine } {
  const label = LABEL_OF.get(id);
  if (label?.tree === HALL && label.gives !== undefined) {
    const { gives, tree } = label;
    return {
      quiet: true,
      line: { category, id, name: capital(statWords(gives, ' · ')), tree, reason: 'no effect' },
    };
  }
  const line = { category, id, name, ...label };
  const fort = FORT_LEVEL.get(id);
  if (fort !== undefined) {
    return {
      quiet: true,
      line: { ...line, name: name.replace('%level%', String(fort)), reason: 'no effect' },
    };
  }
  if (QUIET.has(id)) return { quiet: true, line: { ...line, reason: 'no effect' } };
  if (ELSEWHERE.has(id)) return { quiet: true, line: { ...line, reason: 'other realm' } };
  const units = NO_SCOPE.get(id);
  if (units !== undefined) return { quiet: false, line: { ...line, reason: 'no scope', units } };
  return { quiet: false, line: { ...line, reason: 'unknown' } };
}

const entryField = (profile: Profile, builtin: string) =>
  profile.sources.permanent.find((p) => p.builtin === builtin);

/** The scopes whose total differs, as `kind:scope`. */
function movedScopes(current: Figures, next: Figures): Set<string> {
  const moved = new Set<string>();
  for (const field of ['strength', 'health', 'special'] as const) {
    const was: Record<string, number | undefined> = current[field] ?? {};
    const now: Record<string, number | undefined> = next[field] ?? {};
    for (const key of Object.keys({ ...was, ...now })) {
      if ((was[key] ?? 0) !== (now[key] ?? 0)) moved.add(`${field}:${key}`);
    }
  }
  return moved;
}

/**
 * The techs behind a change. With levels remembered from the last Apply of this category: those whose level moved.
 * Without (a first import), or when nothing moved in game (the entry was edited by hand): the techs that feed a
 * scope that differs, at the level the game reads, with no "from".
 */
function techItems(
  records: ResearchRecord[],
  now: Record<string, number>,
  stored: Readonly<Record<string, number>> | undefined,
  current: Figures,
  next: Figures,
): ChangeItem[] {
  const item = (record: ResearchRecord) => ({
    place: record.tree,
    name: levelName(record, now[String(record.id)]),
  });
  if (stored !== undefined && records.some((r) => stored[String(r.id)] !== undefined)) {
    const moved = records.flatMap((record): ChangeItem[] => {
      const from = stored[String(record.id)] ?? 0;
      const to = now[String(record.id)] ?? 0;
      return from === to ? [] : [{ kind: 'changed', ...item(record), from: String(from), to: String(to) }];
    });
    if (moved.length > 0) return moved;
  }
  const scopes = movedScopes(current, next);
  return records.flatMap((record): ChangeItem[] => {
    const to = now[String(record.id)];
    const level = to === undefined ? undefined : record.levels[to - 1];
    const feeds = (['strength', 'health', 'special'] as const).some((field) =>
      Object.keys(level?.[field] ?? {}).some((key) => scopes.has(`${field}:${key}`)),
    );
    return feeds ? [{ kind: 'now', ...item(record), to: String(to) }] : [];
  });
}

/**
 * The shared work of the research-like categories (research, Hall of Fame, clan): the techs of one profile group,
 * their levels turned into totals with the built-in table, one permanent entry each. A profile without the group
 * plans nothing (the saved entry stays); the game wins for the entry when it has the group.
 */
export function planResearchGroup(
  { game, saved }: CategoryContext,
  groupId: string,
  targets: ResearchTarget[],
): CategoryResult {
  const group = game.groups.find((g) => g.id === groupId);
  if (group === undefined) return { changes: [], notApplied: [] };

  const notApplied: NotAppliedLine[] = [];
  const quiet: NotAppliedLine[] = [];
  const levels = new Map<ResearchTarget['entry'], ResearchLevel[]>(targets.map((t) => [t.entry, []]));
  for (const tech of group.techs) {
    if (tech.level <= 0) continue;
    const record = TABLE.get(tech.id);
    const target = targets.find((t) => t.tableGroup === record?.group);
    if (record === undefined || target === undefined) {
      const other = placeOther(groupId, tech.id, tech.name);
      (other.quiet ? quiet : notApplied).push(other.line);
      continue;
    }
    const level = record.levels[tech.level - 1];
    if (level === undefined) {
      const { tree } = record;
      const name = tree === HALL ? lineName(record) : tech.name;
      notApplied.push({ category: groupId, id: tech.id, name, reason: 'level', tree });
      continue;
    }
    levels.get(target.entry)?.push(level);
  }

  const changes: CategoryChange[] = [];
  for (const target of targets) {
    const entry = entryField(saved, target.entry);
    if (entry === undefined) continue;
    const next = sumLevels(levels.get(target.entry) ?? []);
    const current = figuresOf(entry);
    if (sameFigures(current, next)) continue;
    const at = ['sources', 'permanent', { id: entry.id }];
    const writes: Write[] = [
      { path: [...at, 'strength'], value: next.strength },
      { path: [...at, 'health'], value: next.health },
    ];
    if (next.special !== undefined || entry.special !== undefined) {
      writes.push({ path: [...at, 'special'], value: next.special });
    }
    const records = research.filter((r) => r.group === target.tableGroup);
    // Every level the game reads, those past the data's included: they are what was seen at this Apply.
    const now: Record<string, number> = {};
    for (const tech of group.techs) {
      if (tech.level > 0 && TABLE.get(tech.id)?.group === target.tableGroup)
        now[String(tech.id)] = tech.level;
    }
    const items = techItems(records, now, saved.settings.gameImport?.techLevels, current, next);
    const techLevels = { ids: records.map((r) => r.id), levels: now };
    changes.push({ id: target.entry, label: target.label, current, next, items, techLevels, writes });
  }
  return { changes, notApplied, quiet };
}

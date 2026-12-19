import { research, researchKnown } from '@/data';
import type { ResearchGroup, ResearchLevel } from '@/data/types';
import type { Profile } from '@/state/schema';

import { figuresOf, sameFigures, sumLevels } from './figures';
import type { CategoryChange, CategoryContext, CategoryResult, NotAppliedLine, Write } from './types';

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

/** An id with no research row: what the hosted game data says it is (B-95), `unknown` when it does not know. */
function placeOther(category: string, id: number, name: string): { quiet: boolean; line: NotAppliedLine } {
  const line = { category, id, name };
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
      notApplied.push({ category: groupId, id: tech.id, name: tech.name, reason: 'level' });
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
    changes.push({ id: target.entry, label: target.label, current, next, writes });
  }
  return { changes, notApplied, quiet };
}

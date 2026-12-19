import { talents as TALENTS } from '@/data';
import type { SpecialMap } from '@/data/types';
import { talentCopy } from '@/engine/talentCopy';
import { TREE_LABELS } from '@/ui/sections/talents/labels';

import { figuresOf, sameFigures } from '../figures';
import type { Category, CategoryChange, ChangeItem, Figures, NotAppliedLine, Write } from '../types';

const NODES = new Map(TALENTS.map((node) => [node.id, node]));

/** The double-damage talents by the troop group they name; the table's `UNIT_CRIT` nodes, summed per group. */
const CRIT_KEYS: [stem: string, key: keyof SpecialMap][] = [
  ['Chance for guardsmen', 'guardsmenDoubleDamageChance'],
  ['Chance for specialists', 'specialistsDoubleDamageChance'],
  ['Chance for monsters', 'monstersDoubleDamageChance'],
  ['Chance for engineer corps', 'engineersDoubleDamageChance'],
];

const clean = (value: number): number => Math.round(value * 1e6) / 1e6;

/** The double-damage chances the held ranks give, per group (the tree's value at the rank, as for every talent). */
function doubleDamage(ranks: Readonly<Record<string, number>>): SpecialMap {
  const special: SpecialMap = {};
  for (const node of TALENTS) {
    if (!node.stats.includes('UNIT_CRIT')) continue;
    const rank = Math.min(Math.max(ranks[String(node.id)] ?? 0, 0), node.maxRank);
    const key = CRIT_KEYS.find(([stem]) => node.name.startsWith(stem))?.[1];
    if (rank <= 0 || key === undefined) continue;
    special[key] = clean((special[key] ?? 0) + (node.values[Math.min(rank, node.values.length) - 1] ?? 0));
  }
  return special;
}

/** Each talent whose rank moves, under its tree. */
function itemsOf(before: Readonly<Record<string, number>>, after: Readonly<Record<string, number>>) {
  return TALENTS.flatMap((node): ChangeItem[] => {
    const from = before[String(node.id)] ?? 0;
    const to = after[String(node.id)] ?? 0;
    if (from === to) return [];
    const place = TREE_LABELS[node.tree];
    return [{ kind: 'changed', place, name: node.name, from: String(from), to: String(to) }];
  }).sort((a, b) => (a.place ?? '').localeCompare(b.place ?? ''));
}

export const category: Category = {
  order: 130,
  plan: ({ game, saved }) => {
    const group = game.groups.find((g) => g.id === 'talents');
    if (group === undefined) return { changes: [], notApplied: [] };

    const notApplied: NotAppliedLine[] = [];
    const ranks: Record<string, number> = { ...saved.talents.ranks };
    for (const tech of group.techs) {
      const node = NODES.get(tech.id);
      if (node === undefined) {
        if (tech.level > 0)
          notApplied.push({ category: 'talents', id: tech.id, name: tech.name, reason: 'unknown' });
        continue;
      }
      if (tech.level > node.maxRank) {
        notApplied.push({ category: 'talents', id: tech.id, name: tech.name, reason: 'level' });
        continue;
      }
      if (tech.level > 0) ranks[String(tech.id)] = tech.level;
      else delete ranks[String(tech.id)];
    }

    const entry = saved.sources.permanent.find((p) => p.builtin === 'heroTalents');
    const copy = talentCopy(TALENTS, ranks, undefined);
    const special = doubleDamage(ranks);
    const next: Figures = { strength: copy.lines.strength, health: copy.lines.health };
    if (Object.keys(special).length > 0) next.special = special;
    const current = entry === undefined ? { strength: {}, health: {} } : figuresOf(entry);
    const figuresSame = entry === undefined || sameFigures(current, figuresOf({ ...next }));
    const ranksSame = JSON.stringify(sortKeys(ranks)) === JSON.stringify(sortKeys(saved.talents.ranks));
    if (figuresSame && ranksSame) return { changes: [], notApplied };

    const writes: Write[] = [];
    if (!ranksSame) writes.push({ path: ['talents', 'ranks'], value: ranks });
    if (entry !== undefined && !figuresSame) {
      const at = ['sources', 'permanent', { id: entry.id }];
      writes.push(
        { path: [...at, 'strength'], value: next.strength },
        { path: [...at, 'health'], value: next.health },
      );
      if (next.special !== undefined || entry.special !== undefined) {
        writes.push({ path: [...at, 'special'], value: next.special });
      }
    }
    const change: CategoryChange = {
      id: 'heroTalents',
      label: 'Hero talents',
      current,
      next,
      items: itemsOf(saved.talents.ranks, ranks),
      writes,
    };
    return { changes: [change], notApplied };
  },
};

const sortKeys = (record: Record<string, number>): [string, number][] =>
  Object.entries(record).sort(([a], [b]) => a.localeCompare(b));

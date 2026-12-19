import { customizations } from '@/data';

import { figuresOf, sameFigures } from '../figures';
import { nameItems } from '../items';
import type { Category, Figures, NotAppliedLine, Write } from '../types';

const TABLE = new Map(customizations.map((record) => [record.id, record]));
const KINDS = new Set(['frame', 'city']);

const clean = (value: number): number => Math.round(value * 1e6) / 1e6;
const add = (into: Record<string, number>, from: Record<string, number | undefined> | undefined): void => {
  for (const [key, value] of Object.entries(from ?? {})) into[key] = clean((into[key] ?? 0) + (value ?? 0));
};

/**
 * Owned frames and skins (the profile's `appearances`, kinds `frame` and `city`) into the permanent entry
 * "Frames and skins": the table's bonus of every owned one that carries any, their names in the note. Equipped
 * or not, all count. The typed Customization entry is not touched. Clan appearances are another entry.
 */
export const category: Category = {
  order: 700,
  plan: ({ game, saved }) => {
    const owned = game.raw.appearances;
    const entry = saved.sources.permanent.find((p) => p.builtin === 'framesAndSkins');
    if (!Array.isArray(owned) || entry === undefined) return { changes: [], notApplied: [] };

    const strength: Record<string, number> = {};
    const health: Record<string, number> = {};
    const special: Record<string, number> = {};
    const names: string[] = [];
    const seen = new Set<number>();
    const notApplied: NotAppliedLine[] = [];
    for (const item of owned as { id?: unknown; kind?: unknown; name?: unknown }[]) {
      if (typeof item !== 'object' || item === null || typeof item.id !== 'number') continue;
      if (typeof item.kind === 'string' && !KINDS.has(item.kind)) continue;
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      const record = TABLE.get(item.id);
      if (record === undefined) {
        const name = typeof item.name === 'string' ? item.name : '';
        notApplied.push({ category: 'appearances', id: item.id, name, reason: 'unknown' });
        continue;
      }
      if (!KINDS.has(record.kind)) continue;
      add(strength, record.strength);
      add(health, record.health);
      add(special, record.special);
      const gives = [record.strength, record.health, record.special].some((m) =>
        Object.values(m ?? {}).some((v) => v !== 0),
      );
      if (gives) names.push(record.name);
    }
    const next: Figures = figuresOf({ strength, health, special });
    const note = names.length > 0 ? names.join(', ') : undefined;
    const current = figuresOf(entry);
    if (sameFigures(current, next) && entry.note === note) return { changes: [], notApplied };

    const at = ['sources', 'permanent', { id: entry.id }];
    const writes: Write[] = [
      { path: [...at, 'strength'], value: next.strength },
      { path: [...at, 'health'], value: next.health },
      { path: [...at, 'note'], value: note },
    ];
    if (next.special !== undefined || entry.special !== undefined) {
      writes.push({ path: [...at, 'special'], value: next.special });
    }
    return {
      changes: [
        {
          id: 'framesAndSkins',
          label: 'Frames and skins',
          current,
          next,
          // The entry's note is the list of the owned names that count, as the last import wrote it.
          items: nameItems(entry.note === undefined ? [] : entry.note.split(', '), names),
          writes,
        },
      ],
      notApplied,
    };
  },
};

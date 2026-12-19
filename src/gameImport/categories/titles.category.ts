import { findTitle, titles as table } from '@/data';
import { rowLines } from '@/ui/sections/bonuses/labels';

import { asRecord, normalName, profileList, sumContributions } from '../accountLists';
import { sameFigures } from '../figures';
import { nameItems } from '../items';
import type { Category, Figures, NotAppliedLine } from '../types';

const BY_ID = new Map(table.map((record) => [record.id, record]));
/** A name two game titles share (Hoplite, Prefect...) names no single one: it is never guessed. */
const BY_NAME = new Map<string, (typeof table)[number] | null>();
for (const record of table) {
  const key = normalName(record.name);
  BY_NAME.set(key, BY_NAME.has(key) ? null : record);
}

/** The game id a saved title id stands for: itself, or the game id its hand-entered alias names. */
const canonical = (id: string): string => findTitle(table, id)?.id ?? id;

/** A title as the change list names it: what it gives against other players is said, and is in no figure. */
const titleName = (id: string): string => {
  const record = BY_ID.get(id);
  if (record === undefined) return id;
  if (record.againstPlayers === undefined) return record.name;
  return `${record.name} · ${rowLines(record.againstPlayers).join(', ')} against other players`;
};

const figuresOf = (ids: string[]): Figures =>
  sumContributions(ids.flatMap((id) => (BY_ID.has(id) ? [BY_ID.get(id)!.bonus] : [])));

/**
 * The extension reads titles as the game's numeric ids, and the titles table is keyed by them (B-93): a title is
 * placed by its game id, or by its name when exactly one game title bears it. Titles saved under the old string ids
 * resolve to the game id. Any other line is listed as unknown, never guessed.
 */
export const category: Category = {
  order: 230,
  plan: ({ game, saved }) => {
    const list = profileList(game, 'titles');
    if (list === undefined) return { changes: [], notApplied: [] };

    const notApplied: NotAppliedLine[] = [];
    const quiet: NotAppliedLine[] = [];
    const owned: string[] = [];
    for (const item of list) {
      const row = asRecord(item);
      const text = typeof item === 'string' ? item : typeof row?.name === 'string' ? row.name : undefined;
      const key = typeof item === 'number' && Number.isInteger(item) ? String(item) : text;
      const record =
        key === undefined
          ? undefined
          : (BY_ID.get(canonical(key)) ?? BY_NAME.get(normalName(key)) ?? undefined);
      if (record === undefined) {
        const id = typeof item === 'number' || typeof item === 'string' ? item : (text ?? '?');
        notApplied.push({ category: 'titles', id, name: text ?? `title ${String(id)}`, reason: 'unknown' });
      } else if (!owned.includes(record.id)) {
        owned.push(record.id);
        // A known title with no army stat is owned all the same; it is only said, quietly (B-94).
        if (Object.keys(record.bonus).length === 0 && record.againstPlayers === undefined) {
          quiet.push({
            category: 'titles',
            id: /^\d+$/.test(record.id) ? Number(record.id) : record.id,
            name: record.name,
            reason: 'no effect',
          });
        }
      }
    }

    // Only the owned list changes (never a setup's active titles). A title leaves it only when every line of the
    // profile was placed: an unplaced line may be the very title the saved list holds.
    const savedTitles = [...new Set(saved.sources.titles.map(canonical))];
    const kept =
      notApplied.length === 0
        ? savedTitles.filter((id) => owned.includes(id) || !BY_ID.has(id))
        : savedTitles;
    const next = [...kept, ...owned.filter((id) => !kept.includes(id))];
    const current = figuresOf(savedTitles);
    const after = figuresOf(next);
    if (JSON.stringify(next) === JSON.stringify(savedTitles) && sameFigures(current, after)) {
      return { changes: [], notApplied, quiet };
    }
    return {
      changes: [
        {
          id: 'titles',
          label: 'Titles',
          current,
          next: after,
          items: nameItems(savedTitles, next).map((item) => ({ ...item, name: titleName(item.name) })),
          writes: [{ path: ['sources', 'titles'], value: next }],
        },
      ],
      notApplied,
      quiet,
    };
  },
};

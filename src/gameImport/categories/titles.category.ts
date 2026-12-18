import { titles as table } from '@/data';

import { asRecord, normalName, profileList, sumContributions } from '../accountLists';
import { sameFigures } from '../figures';
import type { Category, Figures, NotAppliedLine } from '../types';

const BY_NAME = new Map(table.map((record) => [normalName(record.name), record]));
const BY_ID = new Map(table.map((record) => [record.id, record]));

const figuresOf = (ids: string[]): Figures =>
  sumContributions(ids.flatMap((id) => (BY_ID.has(id) ? [BY_ID.get(id)!.bonus] : [])));

/**
 * The extension reads titles as the game's numeric ids, and the built-in titles table holds no game ids: a title
 * is placed only when the profile names it (or gives the table's own id). Any other line is listed, never guessed.
 */
export const category: Category = {
  order: 230,
  plan: ({ game, saved }) => {
    const list = profileList(game, 'titles');
    if (list === undefined) return { changes: [], notApplied: [] };

    const notApplied: NotAppliedLine[] = [];
    const owned: string[] = [];
    for (const item of list) {
      const row = asRecord(item);
      const text = typeof item === 'string' ? item : typeof row?.name === 'string' ? row.name : undefined;
      const record = text === undefined ? undefined : (BY_ID.get(text) ?? BY_NAME.get(normalName(text)));
      if (record === undefined) {
        const id = typeof item === 'number' || typeof item === 'string' ? item : (text ?? '?');
        notApplied.push({ category: 'titles', id, name: text ?? `title ${String(id)}`, reason: 'unknown' });
      } else if (!owned.includes(record.id)) {
        owned.push(record.id);
      }
    }

    // Only the owned list changes (never a setup's active titles). A title leaves it only when every line of the
    // profile was placed: an unplaced line may be the very title the saved list holds.
    const savedTitles = saved.sources.titles;
    const kept =
      notApplied.length === 0
        ? savedTitles.filter((id) => owned.includes(id) || !BY_ID.has(id))
        : savedTitles;
    const next = [...kept, ...owned.filter((id) => !kept.includes(id))];
    const current = figuresOf(savedTitles);
    const after = figuresOf(next);
    if (JSON.stringify(next) === JSON.stringify(savedTitles) && sameFigures(current, after)) {
      return { changes: [], notApplied };
    }
    return {
      changes: [
        {
          id: 'titles',
          label: 'Titles',
          current,
          next: after,
          writes: [{ path: ['sources', 'titles'], value: next }],
        },
      ],
      notApplied,
    };
  },
};

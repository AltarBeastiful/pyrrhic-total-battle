import { captains as table, itemsKnown } from '@/data';
import type { CaptainRecord } from '@/data/types';
import { captainValue } from '@/state/derive';
import type { Profile } from '@/state/schema';

import { asRecord, normalName, profileList, sumContributions, wholeNumber } from '../accountLists';
import { sameFigures } from '../figures';
import { rankItems, type Rank } from '../items';
import type { Category, Figures, NotAppliedLine, Write } from '../types';

type Entry = Profile['sources']['captains'][number];

const BY_NAME = new Map(table.map((record) => [normalName(record.name), record]));
/** In-game stars run 1..7; Pyrrhic's own convention indexes the table's ladder from the first star. */
const MAX_GAME_STARS = 7;

/** What a list of captains gives in all, on any kind of march (the restriction `onlyOn` is a caveat, not a filter). */
function figuresOf(entries: Pick<Entry, 'captainId' | 'level' | 'star'>[]): Figures {
  return sumContributions(
    entries.flatMap((entry) => {
      const record: CaptainRecord | undefined = table.find((r) => r.id === entry.captainId);
      if (record === undefined) return [];
      const one = (progression: CaptainRecord['health']) =>
        progression === undefined
          ? {}
          : { [progression.key]: captainValue(progression, entry.level, entry.star) };
      return [
        {
          health: one(record.health),
          strength: one(record.strength),
          ...(record.special === undefined
            ? {}
            : { special: { [record.special.key]: captainValue(record.special, entry.level, entry.star) } }),
        },
      ];
    }),
  );
}

const rankOf = (entry: Entry): Rank => ({ level: entry.level, star: `★${String(entry.star + 1)}` });
/** A captain as the change list names it: what it gives against other players is said, and is in no figure. */
function nameOf(entry: Entry): string {
  const record = table.find((r) => r.id === entry.captainId);
  if (record === undefined) return entry.captainId;
  const against = record.againstPlayers;
  if (against === undefined) return record.name;
  const stats = [against.health && 'health', against.strength && 'strength'].filter(Boolean);
  return `${record.name} · ${stats.join(' and ')} against other players`;
}

/** The account's captains in their new order, then the ones that leave. */
function itemsOf(before: readonly Entry[], after: readonly Entry[]) {
  const was = new Map(before.map((e) => [e.id, e]));
  const left = before.filter((e) => !after.some((n) => n.id === e.id));
  return [
    ...after.flatMap((e) => {
      const old = was.get(e.id);
      return rankItems(nameOf(e), old && rankOf(old), rankOf(e));
    }),
    ...left.flatMap((e) => rankItems(nameOf(e), rankOf(e), undefined)),
  ];
}

export const category: Category = {
  order: 200,
  plan: ({ game, saved }) => {
    const list = profileList(game, 'captains');
    if (list === undefined) return { changes: [], notApplied: [] };

    const notApplied: NotAppliedLine[] = [];
    const quiet: NotAppliedLine[] = [];
    const next: Entry[] = [];
    const used = new Set<string>();
    const taken = new Set(saved.sources.captains.map((e) => e.id));
    const freshId = (base: string): string => {
      let id = base;
      for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
      taken.add(id);
      return id;
    };
    for (const item of list) {
      const row = asRecord(item);
      const id = wholeNumber(row?.id);
      const name = typeof row?.name === 'string' ? row.name : '';
      const level = wholeNumber(row?.level);
      const stars = wholeNumber(row?.stars);
      const line = { category: 'captains', id: id ?? name, name: name || `captain ${id ?? '?'}` };
      const record = BY_NAME.get(normalName(name));
      if (record === undefined) {
        if (id !== undefined && itemsKnown.captains.includes(id))
          quiet.push({ ...line, reason: 'no effect' });
        else notApplied.push({ ...line, reason: 'unknown' });
        continue;
      }
      if (level === undefined || level < 0 || stars === undefined || stars < 1 || stars > MAX_GAME_STARS) {
        notApplied.push({ ...line, reason: 'level' });
        continue;
      }
      // The saved entry of the same captain keeps its id, so a setup that selected it still does.
      const kept = saved.sources.captains.find((e) => e.captainId === record.id && !used.has(e.id));
      const entry: Entry = {
        id: kept?.id ?? freshId(`import-${record.id}`),
        captainId: record.id,
        level,
        star: stars - 1,
      };
      used.add(entry.id);
      next.push(entry);
    }

    const current = figuresOf(saved.sources.captains);
    const after = figuresOf(next);
    const same = JSON.stringify(saved.sources.captains) === JSON.stringify(next);
    if (same && sameFigures(current, after)) return { changes: [], notApplied, quiet };
    // A setup that selected a captain who left the list is cleared of it, like unticked equipment; Undo restores.
    const writes: Write[] = [{ path: ['sources', 'captains'], value: next }];
    const keptIds = new Set(next.map((e) => e.id));
    const clear = (path: Write['path'], selected: string[]) => {
      const kept = selected.filter(
        (id) => keptIds.has(id) || !saved.sources.captains.some((e) => e.id === id),
      );
      if (kept.length !== selected.length)
        writes.push({ path: [...path, 'active', 'captains'], value: kept });
    };
    for (const setup of saved.setups) clear(['setups', { id: setup.id }], setup.active.captains);
    clear(['primeArena', 'setup'], saved.primeArena.setup.active.captains);
    return {
      changes: [
        {
          id: 'captains',
          label: 'Captains',
          current,
          next: after,
          items: itemsOf(saved.sources.captains, next),
          writes,
        },
      ],
      notApplied,
      quiet,
    };
  },
};

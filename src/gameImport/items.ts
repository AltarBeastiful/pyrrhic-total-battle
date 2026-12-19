/** The small shapes the categories share to say what changed, item by item. */
import type { ChangeItem } from './types';

/** Names added and names removed, counting repeats. */
export function nameItems(before: readonly string[], after: readonly string[]): ChangeItem[] {
  const left = [...before];
  const added: ChangeItem[] = [];
  for (const name of after) {
    const at = left.indexOf(name);
    if (at === -1) added.push({ kind: 'added', name });
    else left.splice(at, 1);
  }
  return [...added, ...left.map((name): ChangeItem => ({ kind: 'removed', name }))];
}

/** One figure that moved (`from → to`), or nothing. An absent `from` was never read: only the new value is said. */
export function valueItems(name: string, from: number | undefined, to: number): ChangeItem[] {
  if (from === to) return [];
  return from === undefined
    ? [{ kind: 'now', name, to: String(to) }]
    : [{ kind: 'changed', name, from: String(from), to: String(to) }];
}

/** A levelled thing with stars (captain, artifact): only the parts that differ are written. */
export interface Rank {
  level: number;
  star: string;
}

export function rankItems(name: string, before: Rank | undefined, after: Rank | undefined): ChangeItem[] {
  const whole = (rank: Rank): string => `${String(rank.level)} ${rank.star}`;
  if (before === undefined) return after === undefined ? [] : [{ kind: 'added', name, to: whole(after) }];
  if (after === undefined) return [{ kind: 'removed', name, from: whole(before) }];
  const level = before.level !== after.level;
  const star = before.star !== after.star;
  if (!level && !star) return [];
  const part = (rank: Rank): string => (level && star ? whole(rank) : level ? String(rank.level) : rank.star);
  return [{ kind: 'changed', name, from: part(before), to: part(after) }];
}

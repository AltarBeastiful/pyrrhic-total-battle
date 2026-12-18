import type { BonusMap, ResearchLevel, SpecialMap } from '@/data/types';

import type { Figures } from './types';

const clean = (value: number): number => Math.round(value * 1e6) / 1e6;

function addInto<K extends string>(
  into: Partial<Record<K, number>>,
  from: Partial<Record<K, number>> | undefined,
): void {
  if (from === undefined) return;
  for (const key of Object.keys(from) as K[]) into[key] = (into[key] ?? 0) + (from[key] ?? 0);
}

/** Drops the scopes that come to nothing and rounds the float noise of a sum. */
function tidy<K extends string>(map: Partial<Record<K, number>> | undefined): Partial<Record<K, number>> {
  const out: Partial<Record<K, number>> = {};
  for (const key of Object.keys(map ?? {}) as K[]) {
    const value = clean(map?.[key] ?? 0);
    if (value !== 0) out[key] = value;
  }
  return out;
}

/** The sum of research levels' totals, per scope. */
export function sumLevels(levels: Pick<ResearchLevel, 'strength' | 'health' | 'special'>[]): Figures {
  const strength: BonusMap = {};
  const health: BonusMap = {};
  const special: SpecialMap = {};
  for (const level of levels) {
    addInto(strength, level.strength);
    addInto(health, level.health);
    addInto(special, level.special);
  }
  const figures: Figures = { strength: tidy(strength), health: tidy(health) };
  const tidySpecial = tidy(special);
  if (Object.keys(tidySpecial).length > 0) figures.special = tidySpecial;
  return figures;
}

/** What a saved entry holds, tidied the same way, so that "the same bonus" is a plain deep comparison. */
export function figuresOf(entry: {
  strength: BonusMap;
  health: BonusMap;
  special?: SpecialMap | undefined;
}): Figures {
  const figures: Figures = { strength: tidy(entry.strength), health: tidy(entry.health) };
  const special = tidy(entry.special);
  if (Object.keys(special).length > 0) figures.special = special;
  return figures;
}

export const sameFigures = (a: Figures, b: Figures): boolean =>
  JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));

const sorted = (f: Figures): unknown => [entries(f.strength), entries(f.health), entries(f.special ?? {})];
const entries = (m: Record<string, number | undefined>): [string, number | undefined][] =>
  Object.entries(m).sort(([x], [y]) => x.localeCompare(y));

/** The headline of a bonus in points: every strength, health and special (double damage) scope added. Details show the scopes. */
export const pointsOf = (f: Figures): number =>
  clean(
    [
      ...Object.values(f.strength),
      ...Object.values(f.health),
      ...Object.values(f.special ?? {}),
    ].reduce<number>((sum, v) => sum + (v ?? 0), 0),
  );

/** `+3`, `-1.5`, `±0`: at most two decimals, the sign always written. */
export function signed(points: number): string {
  if (points === 0) return '±0';
  const text = Number(points.toFixed(2)).toString();
  return points > 0 ? `+${text}` : text.replace('-', '−');
}

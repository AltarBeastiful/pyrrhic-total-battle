/**
 * What the account categories (captains, VIP, dragon, titles) share: reading the lists beside the research groups
 * in a game profile, and turning built-in table rows into the figures the banner shows.
 */
import type { BonusContribution } from '@/data/types';

import { sumLevels } from './figures';
import type { Figures, GameProfile } from './types';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** A list of the profile (`captains`, `dragons`, `titles`); `undefined` = the extension has not read it yet. */
export function profileList(game: GameProfile, key: string): unknown[] | undefined {
  const value = game.raw[key];
  return Array.isArray(value) ? value : undefined;
}

export const asRecord = (value: unknown): Record<string, unknown> | undefined =>
  isRecord(value) ? value : undefined;

export const wholeNumber = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isInteger(value) ? value : undefined;

/** Names compare without case or spacing: the extension's names and the tables' are the game's, typed twice. */
export const normalName = (value: string): string => value.trim().toLowerCase().replace(/\s+/g, ' ');

/** The sum of table contributions, per scope. */
export const sumContributions = (
  rows: Pick<BonusContribution, 'health' | 'strength' | 'special'>[],
): Figures => sumLevels(rows.map((row) => ({ effectId: 0, ...row })));

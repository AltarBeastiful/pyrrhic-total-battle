/**
 * Invented account lists for the B-84 tests (never a real export, CLAUDE.md): the sections of a `tb-trees-v2`
 * profile that sit beside the groups. Names are the game's own captain, dragon and title names from the built-in
 * tables; levels are made up.
 */
import { inventedProfileText, type InventedProfile } from './fixtures';

export interface InventedAccount {
  vip?: number;
  captains?: { id: number; name?: string; level: number; stars: number }[];
  dragons?: { id: number; name?: string; level: number; grade: number }[];
  titles?: (number | string)[];
}

/** The text of an invented profile with the account sections added; a section left out is "not read yet". */
export function inventedAccountText(account: InventedAccount, base: InventedProfile = {}): string {
  const json = JSON.parse(inventedProfileText(base)) as Record<string, unknown>;
  const { captains, ...rest } = account;
  return JSON.stringify({
    ...json,
    ...rest,
    ...(captains === undefined ? {} : { captains: captains.map((c) => ({ ...c, loadouts: [] })) }),
  });
}

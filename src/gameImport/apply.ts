import type { Profile } from '@/state/schema';

import { readAt, writeAt } from './paths';
import type { ImportPlan, UndoSnapshot, Write } from './types';

export interface ApplyOptions {
  /** Hash of the profile applied; stored with the saved profile so the same file never asks again. */
  hash?: string;
  /** When this Apply happened (ISO time); undone with the rest. */
  importedAt?: string;
  /** Category ids ticked; absent = all. */
  only?: readonly string[];
}

/**
 * The one apply function: performs the ticked changes and returns the new profile and the undo snapshot, which
 * holds the previous value of exactly the paths written. Pure.
 */
export function applyImport(
  saved: Profile,
  plan: ImportPlan,
  options: ApplyOptions = {},
): { profile: Profile; undo: UndoSnapshot } {
  const writes: Write[] = plan.changes
    .filter((change) => options.only === undefined || options.only.includes(change.id))
    .flatMap((change) => change.writes);
  // Only the remembered fields, never the whole `gameImport`: that would snapshot the previous Undo inside the new one.
  const memory: Record<string, string> = {};
  if (options.hash !== undefined) memory.importedHash = options.hash;
  if (options.importedAt !== undefined) memory.importedAt = options.importedAt;
  if (saved.settings.gameImport === undefined) {
    if (Object.keys(memory).length > 0) writes.push({ path: ['settings', 'gameImport'], value: memory });
  } else {
    for (const [key, value] of Object.entries(memory)) {
      writes.push({ path: ['settings', 'gameImport', key], value });
    }
  }
  const restores: UndoSnapshot['restores'] = [];
  let profile = saved;
  for (const write of writes) {
    restores.push({ path: write.path, ...readAt(profile, write.path) });
    profile = writeAt(profile, write.path, write.value);
  }
  return { profile, undo: { profileId: saved.id, restores } };
}

/** Puts back what Apply replaced, newest write first. */
export function undoImport(profile: Profile, undo: UndoSnapshot): Profile {
  let result = profile;
  for (const restore of [...undo.restores].reverse()) {
    result = writeAt(result, restore.path, restore.present ? restore.value : undefined);
  }
  return result;
}

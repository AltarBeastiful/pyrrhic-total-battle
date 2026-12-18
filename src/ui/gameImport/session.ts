/**
 * The import's few verbs on the store: read a picked file, decide whether the banner shows, Apply, Dismiss, Undo.
 * Each is a thin step over the pure plan and apply; the profile itself lives in memory only (ADR-0010).
 */
import type { Profile } from '@/state/schema';
import { selectActiveProfile, useStore } from '@/state/store';
import { useUiStore } from '../uiStore';

import { applyImport, undoImport } from '@/gameImport/apply';
import { planImport } from '@/gameImport/plan';
import { hashProfileText, readGameProfile } from '@/gameImport/read';
import type { ImportPlan } from '@/gameImport/types';

/** Reads a picked file's text; `null` when it is read, the reason when it is not. */
export async function loadGameProfileText(text: string): Promise<string | null> {
  const result = readGameProfile(text);
  if (!result.ok) {
    useUiStore.getState().setGameError(result.reason);
    return result.reason;
  }
  useUiStore.getState().setGameError(null);
  useUiStore.getState().setGameHeadline(null);
  useUiStore.getState().setGameProfile({ hash: await hashProfileText(text), profile: result.profile });
  return null;
}

/**
 * What the banner says, or `null` when it says nothing: no profile read, the same profile already imported or
 * dismissed (by hash only), or nothing differs.
 */
export function pendingImport(
  read: { hash: string; profile: Parameters<typeof planImport>[0] } | null,
  saved: Profile | undefined,
): { hash: string; plan: ImportPlan } | null {
  if (read === null || saved === undefined) return null;
  const memory = saved.settings.gameImport;
  if (memory?.importedHash === read.hash || memory?.dismissedHash === read.hash) return null;
  const plan = planImport(read.profile, saved);
  return plan.changes.length === 0 ? null : { hash: read.hash, plan };
}

export function applyPending(pending: { hash: string; plan: ImportPlan }, only?: readonly string[]): void {
  const profile = selectActiveProfile(useStore.getState());
  if (profile === undefined) return;
  const { profile: next, undo } = applyImport(profile, pending.plan, {
    hash: pending.hash,
    ...(only === undefined ? {} : { only }),
  });
  useStore.getState().updateProfile(profile.id, { sources: next.sources, settings: next.settings });
  useUiStore.getState().setGameUndo(undo);
}

export function dismissPending(hash: string): void {
  const profile = selectActiveProfile(useStore.getState());
  if (profile === undefined) return;
  useStore.getState().updateProfile(profile.id, (current) => ({
    settings: { ...current.settings, gameImport: { ...current.settings.gameImport, dismissedHash: hash } },
  }));
}

export function undoLast(): void {
  const undo = useUiStore.getState().gameUndo;
  if (undo === null) return;
  const profile = useStore.getState().doc.profiles.find((p) => p.id === undo.profileId);
  if (profile !== undefined) {
    const restored = undoImport(profile, undo);
    useStore.getState().updateProfile(profile.id, { sources: restored.sources, settings: restored.settings });
  }
  useUiStore.getState().setGameUndo(null);
}

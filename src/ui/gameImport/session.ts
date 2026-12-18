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
import type { ImportPlan, UndoSnapshot } from '@/gameImport/types';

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

export function applyPending(
  pending: { hash: string; plan: ImportPlan },
  only?: readonly string[],
  auto = false,
): void {
  const profile = selectActiveProfile(useStore.getState());
  if (profile === undefined) return;
  const { profile: next, undo } = applyImport(profile, pending.plan, {
    hash: pending.hash,
    ...(only === undefined ? {} : { only }),
  });
  // The snapshot lives with the profile (it survives a reload); this Apply replaces the previous one.
  const settings = {
    ...next.settings,
    gameImport: { ...next.settings.gameImport, importedAt: new Date().toISOString(), undo },
  };
  useStore.getState().updateProfile(profile.id, { sources: next.sources, settings });
  useUiStore.setState({ gameApplyAuto: auto });
  useUiStore.getState().setGameUndo(undo);
}

/** Hashes Auto apply has already handled in this session: one hash is applied once, even after an Undo. */
const autoApplied = new Set<string>();

/** B-89: with Auto apply on, applies a read profile that differs, once per hash; the toast offers Undo. */
export function autoApplyIfOn(read: { hash: string; profile: Parameters<typeof planImport>[0] }): void {
  const saved = selectActiveProfile(useStore.getState());
  if (saved?.settings.gameImport?.autoApply !== true || autoApplied.has(read.hash)) return;
  const pending = pendingImport(read, saved);
  if (pending === null) return;
  autoApplied.add(read.hash);
  applyPending(pending, undefined, true);
}

export function dismissPending(hash: string): void {
  const profile = selectActiveProfile(useStore.getState());
  if (profile === undefined) return;
  useStore.getState().updateProfile(profile.id, (current) => ({
    settings: { ...current.settings, gameImport: { ...current.settings.gameImport, dismissedHash: hash } },
  }));
}

/** The Undo kept with the active profile, or `undefined` when there is none (never applied, used, or replaced). */
export function savedUndo(profile: Profile | undefined): UndoSnapshot | undefined {
  return profile?.settings.gameImport?.undo;
}

export function undoLast(): void {
  const profile = selectActiveProfile(useStore.getState());
  const undo = savedUndo(profile);
  if (profile !== undefined && undo !== undefined) {
    const restored = undoImport(profile, undo);
    // The switch is the player's setting, not part of what Apply changed: Undo never flips it.
    const autoApply = profile.settings.gameImport?.autoApply;
    const { undo: _used, autoApply: _old, ...kept } = restored.settings.gameImport ?? {};
    const memory = autoApply === undefined ? kept : { ...kept, autoApply };
    const { gameImport: _kept, ...rest } = restored.settings;
    useStore.getState().updateProfile(profile.id, {
      sources: restored.sources,
      settings: Object.keys(memory).length === 0 ? rest : { ...rest, gameImport: memory },
    });
  }
  useUiStore.getState().setGameUndo(null);
}

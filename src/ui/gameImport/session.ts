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

type Read = { hash: string; profileId: string; profile: Parameters<typeof planImport>[0]; forced?: boolean };

/** The profile's own fields (not its sync stamps) that differ between two versions of it. */
const SYNC_KEYS = new Set(['id', 'rev', 'updatedAt', 'deviceId', 'sectionUpdatedAt']);

/**
 * Saves what an import (or its Undo) changed: every top-level field of the profile that differs, whatever category
 * wrote it (sources, talents, setups, the arena's setup ...). A setup that changed gets its own sync stamp.
 */
function persist(profile: Profile, next: Profile): void {
  const deviceId = useStore.getState().doc.deviceId;
  const patch: Record<string, unknown> = {};
  for (const key of Object.keys(next) as (keyof Profile)[]) {
    if (SYNC_KEYS.has(key) || next[key] === profile[key]) continue;
    patch[key] = next[key];
  }
  if (patch.setups !== undefined) {
    patch.setups = next.setups.map((setup) =>
      profile.setups.includes(setup)
        ? setup
        : { ...setup, rev: setup.rev + 1, updatedAt: Date.now(), deviceId },
    );
  }
  for (const key of Object.keys(profile) as (keyof Profile)[]) {
    if (!SYNC_KEYS.has(key) && !(key in next)) patch[key] = undefined;
  }
  useStore.getState().updateProfile(profile.id, patch);
}

/** Reads a picked file's text; `null` when it is read, the reason when it is not. */
export async function loadGameProfileText(text: string): Promise<string | null> {
  const result = readGameProfile(text);
  if (!result.ok) {
    useUiStore.getState().setGameError(result.reason);
    return result.reason;
  }
  useUiStore.getState().setGameError(null);
  useUiStore.getState().setGameHeadline(null);
  const profileId = selectActiveProfile(useStore.getState())?.id;
  const hash = await hashProfileText(text);
  if (profileId === undefined) return null;
  useUiStore.getState().setGameProfile({ hash, profileId, profile: result.profile });
  return null;
}

/**
 * What the banner says, or `null` when it says nothing: no profile read, the same profile already imported or
 * dismissed (by hash only), or nothing differs.
 */
export function pendingImport(
  read: Read | null,
  saved: Profile | undefined,
): { hash: string; plan: ImportPlan } | null {
  if (read === null || saved === undefined || read.profileId !== saved.id) return null;
  const memory = saved.settings.gameImport;
  if (read.forced !== true && (memory?.importedHash === read.hash || memory?.dismissedHash === read.hash))
    return null;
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
  // The hash is remembered only when everything on offer was applied: a partial Apply leaves the rest offered.
  const whole = only === undefined || pending.plan.changes.every((change) => only.includes(change.id));
  const { profile: next, undo } = applyImport(profile, pending.plan, {
    importedAt: new Date().toISOString(),
    ...(whole ? { hash: pending.hash } : {}),
    ...(only === undefined ? {} : { only }),
  });
  // The snapshot lives with the profile (it survives a reload); this Apply replaces the previous one.
  const settings = {
    ...next.settings,
    gameImport: { ...next.settings.gameImport, undo },
  };
  persist(profile, { ...next, settings });
  useUiStore.setState({ gameApplyAuto: auto });
  useUiStore.getState().setGameUndo(undo);
}

/** Hashes Auto apply has already handled in this session: one hash is applied once, even after an Undo. */
const autoApplied = new Set<string>();

/** B-89: with Auto apply on, applies a read profile that differs, once per hash; the toast offers Undo. */
export function autoApplyIfOn(read: Read): void {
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
    persist(profile, {
      ...restored,
      settings: Object.keys(memory).length === 0 ? rest : { ...rest, gameImport: memory },
    });
  }
  useUiStore.getState().setGameUndo(null);
}

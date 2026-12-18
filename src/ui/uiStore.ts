/**
 * Small view-only store: things the UI needs that are not part of the saved document — the share
 * payload waiting for the "load shared config" prompt, and whether the last edit has reached storage.
 *
 * `initPersistence` (src/state/store.ts) exposes no hook, so the save state is observed by wrapping
 * the storage adapter: every successful write stamps `lastSavedAt`, every document change marks the
 * document dirty.
 */
import { create } from 'zustand';
import type { StoreApi } from 'zustand';

import type { TalentTree } from '@/data/types';
import type { GameProfile, UndoSnapshot } from '@/gameImport/types';
import type { SharePayload } from '@/share/codec';
import type { StorageAdapter } from '@/state/storage';
import { useStore, type StoreState } from '@/state/store';

/** The page the shell shows: the calculator (the sections and the March), the hero talent planner (B-21) or the Prime Arena planner (B-35). */
export type Page = 'calculator' | 'talents' | 'primeArena';

export interface UiState {
  page: Page;
  setPage: (page: Page) => void;
  /** The hero tree open on the talents page; Battle until one is picked, mirrored in the address (`#talents/economy`). */
  talentsTree: TalentTree;
  setTalentsTree: (tree: TalentTree) => void;
  /** Decoded share link waiting for the user's decision; nothing is applied until they choose. */
  pendingShare: SharePayload | null;
  /** Why a share link could not be read (shown in the same dialog). */
  shareError: string | null;
  /** A battle report's text waiting in the import dialog (B-52: dropped on the March, or picked from the menu). */
  pendingReport: string | null;
  setPendingReport: (text: string | null) => void;
  /** The game profile last read (picked file; the extension later), with its hash. In memory only: the profile is never saved (ADR-0010). */
  gameProfile: { hash: string; profileId: string; profile: GameProfile } | null;
  setGameProfile: (read: { hash: string; profileId: string; profile: GameProfile } | null) => void;
  /** Why the last picked game profile file could not be read; shown by the banner. */
  gameError: string | null;
  setGameError: (message: string | null) => void;
  /** The extension's own sentence about what changed (B-88), the banner's headline; `null` for a picked file. */
  gameHeadline: string | null;
  setGameHeadline: (text: string | null) => void;
  /** True once the Crypt Companion extension has spoken on this page (B-88); B-89 shows the sync icon from it. */
  gameExtension: boolean;
  setGameExtension: (detected: boolean) => void;
  /** What Undo puts back after the last Apply, while its toast is up (B-82 keeps it across a reload). */
  /** The details window of the import is open (the banner's Details button and the title-bar icon open it). */
  gameDetailsOpen: boolean;
  setGameDetailsOpen: (open: boolean) => void;
  /** The last Apply was automatic (B-89): the toast says so. */
  gameApplyAuto: boolean;
  gameUndo: UndoSnapshot | null;
  setGameUndo: (undo: UndoSnapshot | null) => void;
  /** True between an edit and the debounced write that follows it. */
  dirty: boolean;
  lastSavedAt: number | null;
  setPendingShare: (payload: SharePayload | null) => void;
  setShareError: (message: string | null) => void;
  markDirty: () => void;
  markSaved: (at?: number) => void;
}

export const useUiStore = create<UiState>()((set) => ({
  page: 'calculator',
  setPage: (page) => {
    set({ page });
  },
  talentsTree: 'battle',
  setTalentsTree: (talentsTree) => {
    set({ talentsTree });
  },
  pendingShare: null,
  shareError: null,
  pendingReport: null,
  setPendingReport: (text) => {
    set({ pendingReport: text });
  },
  gameProfile: null,
  setGameProfile: (gameProfile) => {
    set({ gameProfile });
  },
  gameError: null,
  setGameError: (gameError) => {
    set({ gameError });
  },
  gameHeadline: null,
  setGameHeadline: (gameHeadline) => {
    set({ gameHeadline });
  },
  gameExtension: false,
  setGameExtension: (gameExtension) => {
    set({ gameExtension });
  },
  gameDetailsOpen: false,
  setGameDetailsOpen: (gameDetailsOpen) => {
    set({ gameDetailsOpen });
  },
  gameApplyAuto: false,
  gameUndo: null,
  setGameUndo: (gameUndo) => {
    set({ gameUndo });
  },
  dirty: false,
  lastSavedAt: null,
  setPendingShare: (payload) => {
    set({ pendingShare: payload });
  },
  setShareError: (message) => {
    set({ shareError: message });
  },
  markDirty: () => {
    set({ dirty: true });
  },
  markSaved: (at) => {
    set({ dirty: false, lastSavedAt: at ?? Date.now() });
  },
}));

/** Wrap a storage adapter so a successful write clears the "unsaved changes" indicator. */
export function withSaveTracking(adapter: StorageAdapter): StorageAdapter {
  return {
    load: () => adapter.load(),
    save(value) {
      adapter.save(value);
      useUiStore.getState().markSaved();
    },
    ...(adapter.saveCorrupt ? { saveCorrupt: adapter.saveCorrupt.bind(adapter) } : {}),
  };
}

/** Mark the document dirty on every change; returns the unsubscribe function. */
export function trackUnsavedChanges(api: StoreApi<StoreState> = useStore): () => void {
  return api.subscribe((state, previous) => {
    if (state.doc !== previous.doc) useUiStore.getState().markDirty();
  });
}

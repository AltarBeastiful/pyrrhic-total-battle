/**
 * The session layer over the store (review of B-80): what Apply and Undo persist, the hash rule on a partial
 * Apply, bounded size over repeated Applies, and the read profile tied to the profile it was read for.
 * Invented profiles only.
 */
import { beforeEach, expect, test } from 'vitest';

import { inventedProfileText, KNOWN_LEVELS } from '@/gameImport/fixtures';
import { newRoot } from '@/state/defaults';
import { selectActiveProfile, useStore } from '@/state/store';

import { useUiStore } from '../uiStore';
import { applyPending, loadGameProfileText, pendingImport, undoLast } from './session';

beforeEach(() => {
  useStore.getState().replaceDocument(newRoot());
  useUiStore.setState({ gameProfile: null, gameUndo: null });
});

const active = () => selectActiveProfile(useStore.getState())!;
const piece = (equipmentId: number) => ({ equipmentId, durability: 10, gems: [] });
const textWith = (extra: object, spec = {}) =>
  JSON.stringify({ ...JSON.parse(inventedProfileText(spec)), ...extra });
const pending = () => pendingImport(useUiStore.getState().gameProfile, active());

test('Apply saves talent ranks and unticked equipment, and Undo restores them', async () => {
  const before = active();
  useStore.getState().updateProfile(before.id, (p) => ({
    sources: { ...p.sources, equipment: [{ id: 'e1', equipmentId: '4002', quality: 'uncommon' }] },
    setups: p.setups.map((s) => ({ ...s, active: { ...s.active, equipment: ['e1'] } })),
  }));
  const start = active();
  await loadGameProfileText(textWith({ equipment: [piece(5504)] }, { talents: [{ id: 25014, level: 2 }] }));
  applyPending(pending()!);
  expect(active().talents.ranks['25014']).toBe(2);
  expect(active().setups[0]!.active.equipment).toEqual([]);
  undoLast();
  expect(active().talents).toEqual(start.talents);
  expect(active().setups.map((s) => s.active)).toEqual(start.setups.map((s) => s.active));
  expect(active().sources).toEqual(start.sources);
});

test('ten Applies keep the stored profile bounded', async () => {
  const sizes: number[] = [];
  for (let i = 1; i <= 10; i++) {
    await loadGameProfileText(inventedProfileText({ ...KNOWN_LEVELS, fame: [{ id: 800, level: i }] }));
    applyPending(pending()!);
    sizes.push(JSON.stringify(active()).length);
  }
  expect(sizes[9]! - sizes[4]!).toBeLessThan(100);
});

test('a partial Apply leaves the rest on offer', async () => {
  await loadGameProfileText(inventedProfileText(KNOWN_LEVELS));
  const first = pending()!;
  expect(first.plan.changes.length).toBeGreaterThan(1);
  applyPending(first, [first.plan.changes[0]!.id]);
  expect(active().settings.gameImport?.importedHash).toBeUndefined();
  const rest = pending();
  expect(rest).not.toBeNull();
  expect(rest!.plan.changes.map((c) => c.id)).not.toContain(first.plan.changes[0]!.id);
  applyPending(rest!);
  expect(pending()).toBeNull();
  expect(active().settings.gameImport?.importedHash).toBeDefined();
});

test('a profile read for one profile is never offered to another', async () => {
  await loadGameProfileText(inventedProfileText(KNOWN_LEVELS));
  expect(pending()).not.toBeNull();
  useStore.getState().createProfile('Other');
  const other = useStore.getState().doc.profiles.find((p) => p.name === 'Other')!;
  useStore.getState().setActiveProfile(other.id);
  expect(pending()).toBeNull();
});

// @vitest-environment jsdom
/**
 * B-82: the details window behind the banner's Details button, and an Undo that lives with the saved profile.
 * Driven the way a player does it; the profiles are invented (CLAUDE.md).
 */
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { inventedAccountText } from '@/gameImport/fixturesAccount';
import { inventedProfileText, KNOWN_LEVELS, KNOWN_TALENTS } from '@/gameImport/fixtures';
import { CATEGORIES } from '@/gameImport/registry';
import { newRoot } from '@/state/defaults';
import { createMemoryAdapter } from '@/state/storage';
import { loadStore, selectActiveProfile, useStore } from '@/state/store';

import { renderWithTheme } from '../kit/testRender';
import { MainMenu } from '../shell/MainMenu';
import { useUiStore } from '../uiStore';
import { ImportBanner } from './ImportBanner';
import { loadGameProfileText, undoLast } from './session';

beforeEach(() => {
  useStore.getState().replaceDocument(newRoot());
  useUiStore.setState({ gameProfile: null, gameUndo: null });
});
afterEach(cleanup);

const saved = (): string => {
  const { sources, settings } = selectActiveProfile(useStore.getState())!;
  return JSON.stringify({ sources, settings });
};
const entry = (builtin: string) =>
  selectActiveProfile(useStore.getState())!.sources.permanent.find((p) => p.builtin === builtin)!;

/** Closes the app and opens it again: the document goes through storage, the in-memory state is gone. */
function reload() {
  cleanup();
  const adapter = createMemoryAdapter(JSON.stringify(useStore.getState().doc));
  useStore.getState().replaceDocument(loadStore(adapter));
  useUiStore.setState({ gameProfile: null, gameUndo: null });
}

const WITH_UNKNOWN = { ...KNOWN_LEVELS, research: [...KNOWN_LEVELS.research, { id: 999_999, level: 2 }] };

async function openDetails(text = inventedProfileText(WITH_UNKNOWN)) {
  const user = userEvent.setup();
  renderWithTheme(<ImportBanner />);
  await loadGameProfileText(text);
  await user.click(await screen.findByRole('button', { name: 'Details' }));
  return { user, dialog: await screen.findByRole('dialog') };
}

test('Details lists every category with current and new bonus, all ticked, and the lines it cannot place', async () => {
  const { dialog } = await openDetails();
  for (const label of ['Army modernization', 'Hall of Fame', 'Clan technologies']) {
    const box = within(dialog).getByRole('checkbox', { name: label });
    expect(box).toHaveProperty('checked', true);
  }
  // Hall of Fame: 0 now, army strength 2 + army health 1 after.
  const row = within(dialog).getByRole('checkbox', { name: 'Hall of Fame' }).closest('[data-change]')!;
  expect(row.textContent).toMatch(/▲/);
  expect(row.textContent).toContain('±0');
  expect(row.textContent).toContain('+3');
  const warning = within(dialog).getByRole('region', { name: 'Not applied' });
  expect(warning.textContent).toContain('tech 999999');
});

test('un-ticking a category leaves it unchanged after Apply, and not-applied lines are never written', async () => {
  const before = saved();
  const { user, dialog } = await openDetails();
  await user.click(within(dialog).getByRole('checkbox', { name: 'Hall of Fame' }));
  await user.click(within(dialog).getByRole('button', { name: /^Apply/ }));
  expect(entry('hallOfFame').strength).toEqual({});
  expect(entry('clanTechnologies').health).toEqual({ engineers: 3 });
  expect(saved()).not.toBe(before);
  expect(JSON.stringify(useStore.getState().doc)).not.toContain('999999');
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});

test('Apply is off while nothing is ticked', async () => {
  const { user, dialog } = await openDetails(inventedProfileText({ fame: KNOWN_LEVELS.fame }));
  await user.click(within(dialog).getByRole('checkbox', { name: 'Hall of Fame' }));
  expect(within(dialog).getByRole('button', { name: /^Apply/ })).toHaveProperty('disabled', true);
});

test('Undo survives a reload, restores exactly what Apply changed, and is gone once used', async () => {
  const before = saved();
  const { user, dialog } = await openDetails();
  await user.click(within(dialog).getByRole('checkbox', { name: 'Clan technologies' }));
  await user.click(within(dialog).getByRole('button', { name: /^Apply/ }));
  const applied = saved();
  expect(applied).not.toBe(before);

  reload();
  renderWithTheme(<MainMenu />);
  await user.click(screen.getByRole('button', { name: 'Menu' }));
  await user.click(await screen.findByRole('menuitem', { name: /^Undo last import/ }));
  expect(entry('hallOfFame').strength).toEqual({});
  expect(entry('clanTechnologies').health).toEqual({});
  expect(saved()).toBe(before);

  await user.click(screen.getByRole('button', { name: 'Menu' }));
  await screen.findByRole('menu');
  expect(screen.queryByRole('menuitem', { name: /^Undo last import/ })).toBeNull();
});

test('the Undo goes when the next import is applied', async () => {
  const user = userEvent.setup();
  renderWithTheme(<ImportBanner />);
  await loadGameProfileText(inventedProfileText(KNOWN_LEVELS));
  await user.click(await screen.findByRole('button', { name: 'Apply' }));
  expect(selectActiveProfile(useStore.getState())!.settings.gameImport?.undo).toBeDefined();
  await loadGameProfileText(inventedProfileText({ ...KNOWN_LEVELS, fame: [{ id: 800, level: 5 }] }));
  await user.click(await screen.findByRole('button', { name: 'Apply' }));
  // The new snapshot holds only what this second Apply changed, not the first one's writes.
  undoLast();
  expect(entry('clanTechnologies').health).toEqual({ engineers: 3 });
  expect(entry('hallOfFame').strength).toEqual({ army: 2 });
  expect(selectActiveProfile(useStore.getState())!.settings.gameImport?.undo).toBeUndefined();
});

test('Details lists one row per change of every category in the merged registry', async () => {
  const text = inventedProfileText({ ...KNOWN_LEVELS, talents: KNOWN_TALENTS, appearances: [] });
  const { dialog } = await openDetails(text);
  const game = useUiStore.getState().gameProfile!.profile;
  const expected = CATEGORIES.flatMap(
    (c) => c.plan({ game, saved: selectActiveProfile(useStore.getState())! }).changes,
  );
  const rows = [...dialog.querySelectorAll('[data-change]')].map((el) => el.getAttribute('data-change'));
  expect(expected.length).toBeGreaterThanOrEqual(4);
  expect(rows).toEqual(expected.map((c) => c.id));
  for (const change of expected)
    expect(within(dialog).getByRole('checkbox', { name: change.label })).toBeTruthy();
});

test('two not-applied lines with the same id are both listed without a duplicate-key warning', async () => {
  const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const twin = { research: [{ id: 999_999, level: 2 }, { id: 999_999, level: 3 }, ...KNOWN_LEVELS.research] };
  const { dialog } = await openDetails(inventedProfileText({ ...KNOWN_LEVELS, ...twin }));
  const warning = within(dialog).getByRole('region', { name: 'Not applied' });
  expect(warning.textContent?.match(/tech 999999/g)).toHaveLength(2);
  const keyWarnings = spy.mock.calls.filter((call) => String(call[0]).includes('same key'));
  spy.mockRestore();
  expect(keyWarnings).toHaveLength(0);
});

test('a double-damage-only change shows its scope in the details', async () => {
  const { dialog } = await openDetails(inventedProfileText({ talents: [{ id: 25015, level: 1 }] }));
  const row = within(dialog).getByRole('checkbox', { name: 'Hero talents' }).closest('[data-change]')!;
  expect(row.textContent).toContain('+1');
  expect(row.textContent).toMatch(/double damage/i);
});

test('quiet lines sit in plain view under "No battle effect", with an icon and text; the banner counts only the gaps', async () => {
  const text = inventedAccountText({ titles: [2, 112, 4242] }, WITH_UNKNOWN);
  const user = userEvent.setup();
  renderWithTheme(<ImportBanner />);
  await loadGameProfileText(text);
  const banner = (await screen.findByText('Your game account differs from your saved bonuses')).closest(
    '[role]',
  )!;
  // 999999 (research) and 4242 (title) are gaps; title 2 (Senator) is quiet.
  expect(within(banner as HTMLElement).getByLabelText('2 not applied').textContent).toBe('2');
  await user.click(await screen.findByRole('button', { name: 'Details' }));
  const dialog = await screen.findByRole('dialog');
  const gaps = within(dialog).getByRole('region', { name: 'Not applied' });
  expect(gaps.textContent).not.toContain('Senator');
  const quiet = within(dialog).getByRole('region', { name: 'No battle effect' });
  expect(quiet.textContent).toContain('Senator');
  expect(quiet.querySelector('svg')).not.toBeNull();
});

test('a scouts tech is a gap with its unit count; an other-realm tech is folded and labelled apart', async () => {
  const text = inventedProfileText({
    ...KNOWN_LEVELS,
    research: [...KNOWN_LEVELS.research, { id: 1706, level: 1 }, { id: 1000, level: 1 }],
  });
  const user = userEvent.setup();
  renderWithTheme(<ImportBanner />);
  await loadGameProfileText(text);
  await user.click(await screen.findByRole('button', { name: 'Details' }));
  const dialog = await screen.findByRole('dialog');
  expect(within(dialog).getByRole('region', { name: 'Not applied' }).textContent).toContain(
    '14 units, no scope',
  );
  expect(within(dialog).getByRole('region', { name: 'No battle effect' }).textContent).toContain(
    'other realm',
  );
});

test('quiet and gap research lines are labelled by tree, and quiet ones by what they give', async () => {
  const text = inventedProfileText({
    ...KNOWN_LEVELS,
    research: [...KNOWN_LEVELS.research, { id: 1706, level: 1 }],
    fame: [...KNOWN_LEVELS.fame, { id: 802, level: 1, name: 'Invented hall line' }],
  });
  const { dialog } = await openDetails(text);
  const quiet = within(dialog).getByRole('region', { name: 'No battle effect' });
  const hall = within(quiet).getByRole('list', { name: 'Hall of Fame' });
  expect(hall.textContent).toContain('Building speed · research speed · leadership');
  expect(hall.textContent).not.toContain('Invented hall line');
  const gaps = within(dialog).getByRole('region', { name: 'Not applied' });
  expect(within(gaps).getByRole('list', { name: 'Army modernization' }).textContent).toContain(
    '14 units, no scope',
  );
});

test('Hall of Fame changes are named by what they give', async () => {
  const { dialog } = await openDetails(inventedProfileText(KNOWN_LEVELS));
  const row = within(dialog).getByRole('checkbox', { name: 'Hall of Fame' }).closest('[data-change]')!;
  expect(row.textContent).toMatch(/Army strength|Army health/);
  expect(row.textContent).not.toMatch(/units' (strength|health)/i);
});

test('nothing is folded: scope lines and quiet lines are in the dialog with no show/hide buttons', async () => {
  const text = inventedAccountText({ titles: [2] }, WITH_UNKNOWN);
  const { dialog } = await openDetails(text);
  expect(within(dialog).queryByRole('button', { name: /show|hide/i })).toBeNull();
  const row = within(dialog).getByRole('checkbox', { name: 'Hall of Fame' }).closest('[data-change]')!;
  expect(row.textContent).toMatch(/army strength/i);
  expect(within(dialog).getByRole('region', { name: 'No battle effect' }).textContent).toContain('Senator');
});

test('the details header shows when the extract is dated from, and nothing when readAt is empty', async () => {
  const { dialog } = await openDetails();
  expect(within(dialog).getByTitle(/2026/)).toBeTruthy();
  cleanup();
  const text = JSON.stringify({ ...JSON.parse(inventedProfileText(KNOWN_LEVELS)), readAt: '' });
  useUiStore.setState({ gameProfile: null });
  const next = await openDetails(text);
  expect(within(next.dialog).queryByTestId('extract-date')).toBeNull();
});

test('a titles change shows what moved in the details row too', async () => {
  const { dialog } = await openDetails(inventedAccountText({ titles: [112] }, KNOWN_LEVELS));
  const row = within(dialog).getByRole('checkbox', { name: 'Titles' }).closest('[data-change]')!;
  expect(row.textContent).toContain('+ Administrator');
});

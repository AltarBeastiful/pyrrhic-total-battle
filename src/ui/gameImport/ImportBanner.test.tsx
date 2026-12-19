// @vitest-environment jsdom
/**
 * B-81: the banner above the battle form. Driven the way a player does it: a profile file is read, the banner
 * says what differs, Apply fills the entries and offers Undo, Dismiss is remembered by the profile's hash.
 */
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { act } from '@testing-library/react';
import { within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { inventedAccountText } from '@/gameImport/fixturesAccount';
import { inventedProfileText, KNOWN_LEVELS } from '@/gameImport/fixtures';
import { newRoot } from '@/state/defaults';
import { selectActiveProfile, useStore } from '@/state/store';

import { renderWithTheme } from '../kit/testRender';
import { useUiStore } from '../uiStore';
import { ImportBanner } from './ImportBanner';
import { loadGameProfileText } from './session';

beforeEach(() => {
  useStore.getState().replaceDocument(newRoot());
  useUiStore.setState({ gameProfile: null, gameUndo: null });
});
afterEach(cleanup);

/** The saved bonuses and settings as bytes; the sync stamps (`rev`, `updatedAt`) move with any edit, Undo included. */
const saved = (): string => {
  const { sources, settings } = selectActiveProfile(useStore.getState())!;
  return JSON.stringify({ sources, settings });
};

const entry = (builtin: string) =>
  selectActiveProfile(useStore.getState())!.sources.permanent.find((p) => p.builtin === builtin)!;

async function show(text = inventedProfileText(KNOWN_LEVELS)) {
  renderWithTheme(<ImportBanner />);
  expect(await loadGameProfileText(text)).toBeNull();
}

test('nothing shows until a profile is read, and nothing shows when nothing differs', async () => {
  renderWithTheme(<ImportBanner />);
  expect(screen.queryByRole('region', { name: /game account/i })).toBeNull();
  await loadGameProfileText(inventedProfileText());
  expect(screen.queryByRole('region', { name: /game account/i })).toBeNull();
});

test('a differing profile shows the changes with sign and arrow, and Apply fills the entries', async () => {
  const user = userEvent.setup();
  await show();
  const banner = await screen.findByRole('region', { name: /game account/i });
  expect(banner.textContent).toContain('Hall of Fame');
  expect(banner.textContent).toMatch(/▲\s*\+3/); // Hall of Fame: army strength 2 + army health 1
  await user.click(screen.getByRole('button', { name: 'Apply' }));
  expect(entry('hallOfFame').strength).toEqual({ army: 2 });
  expect(entry('clanTechnologies').health).toEqual({ engineers: 3 });
  expect(screen.queryByRole('region', { name: /game account/i })).toBeNull();
});

test('Undo after Apply puts the saved profile back byte-identical', async () => {
  const user = userEvent.setup();
  const before = saved();
  await show();
  await user.click(await screen.findByRole('button', { name: 'Apply' }));
  expect(saved()).not.toBe(before);
  await user.click(await screen.findByRole('button', { name: 'Undo' }));
  expect(saved()).toBe(before);
});

test('Dismiss hides the banner for that exact profile; a different profile brings it back', async () => {
  const user = userEvent.setup();
  await show();
  await user.click(await screen.findByRole('button', { name: 'Dismiss' }));
  expect(screen.queryByRole('region', { name: /game account/i })).toBeNull();
  expect(Object.keys(selectActiveProfile(useStore.getState())!.settings.gameImport ?? {})).toEqual([
    'dismissedHash',
  ]);

  await loadGameProfileText(inventedProfileText(KNOWN_LEVELS)); // the same file again: still hidden
  expect(screen.queryByRole('region', { name: /game account/i })).toBeNull();

  await loadGameProfileText(inventedProfileText({ ...KNOWN_LEVELS, fame: [{ id: 800, level: 5 }] }));
  await waitFor(() => expect(screen.getByRole('region', { name: /game account/i })).toBeTruthy());
});

test('a file that is not a game profile says so and shows no banner', async () => {
  renderWithTheme(<ImportBanner />);
  expect(await loadGameProfileText('{"hello":1}')).toMatch(/not a Total Battle profile/);
  expect(screen.queryByRole('region', { name: /game account/i })).toBeNull();
});

test('the Undo toast closes 12 seconds after it appeared, however often the banner re-renders', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  try {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await show();
    await user.click(await screen.findByRole('button', { name: 'Apply' }));
    expect(screen.getByRole('status')).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(8_000);
    });
    act(() => {
      useUiStore.getState().setGameError('re-render');
    });
    act(() => {
      vi.advanceTimersByTime(4_500);
    });
    expect(screen.queryByRole('status')).toBeNull();
  } finally {
    vi.useRealTimers();
  }
});

test('the title never says nothing changed while rows show changes, whatever the extension headline says', async () => {
  useUiStore.setState({ gameHeadline: 'nothing changed' });
  await show();
  const banner = await screen.findByRole('region', { name: /game account/i });
  expect(banner.textContent).not.toMatch(/nothing changed/i);
  expect(banner.textContent).toContain('▲');
});

test('each row keeps its label and delta together in one list, and the extract date sits by the title', async () => {
  await show();
  const banner = await screen.findByRole('region', { name: /game account/i });
  const items = banner.querySelectorAll('dt');
  expect(items.length).toBeGreaterThan(1);
  for (const dt of items) expect(dt.nextElementSibling?.tagName).toBe('DD');
  const date = within(banner).getByTitle(/2026/);
  expect(date.textContent).toMatch(/2026|Dec|12/);
  expect(date.getAttribute('title')).toMatch(/2026/);
});

test('an empty readAt shows no date', async () => {
  const text = JSON.stringify({ ...JSON.parse(inventedProfileText(KNOWN_LEVELS)), readAt: '' });
  await show(text);
  const banner = await screen.findByRole('region', { name: /game account/i });
  expect(within(banner).queryByTestId('extract-date')).toBeNull();
});

test('each category lists what changes, by name, with nothing behind a show/hide', async () => {
  await show(inventedAccountText({ titles: [112, 356] }, { ...KNOWN_LEVELS, appearances: [10_000_058] }));
  const banner = await screen.findByRole('region', { name: /game account/i });
  expect(banner.textContent).toMatch(/Allies[\s\S]*Siege engines' health I\s*→ 3/);
  expect(banner.textContent).toContain('Battlemaster');
  expect(banner.textContent).toContain('Primus Palus');
  expect(within(banner).getAllByRole('img', { name: 'added' }).length).toBe(3);
  expect(within(banner).queryByRole('button', { name: /^(Show|Hide)/ })).toBeNull();
});

test('gaps and quiet lines are two badges with icon, number and words; the titles row says what changed', async () => {
  const text = inventedAccountText({ titles: [2, 112, 4242] }, { research: [{ id: 999_999, level: 2 }] });
  await show(text);
  const banner = await screen.findByRole('region', { name: /game account/i });
  expect(within(banner).getByLabelText('2 not applied').textContent).toContain('2');
  expect(within(banner).getByLabelText('1 with no battle effect').textContent).toContain('1');
  expect(banner.textContent).toMatch(/Titles[\s\S]*\+\d/);
});

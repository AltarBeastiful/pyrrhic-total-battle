/**
 * B-82 / B-89 — the game-account details window keeps one size whatever the player does inside it: ticking and
 * unticking categories, reading the scope lines. The extension is played by a message to the page's own
 * window, the way its content script does; the profile is invented (CLAUDE.md), nothing leaves the page.
 */
import { expect, test, type Page } from '@playwright/test';

import { openApp } from './helpers';

/** An invented `tb-trees-v2` profile: game research ids with made-up levels (e2e has no path into src/). */
function inventedProfile(): unknown {
  const group = (id: string, techs: [number, number][]) => ({
    id,
    title: id,
    learned: 0,
    levels: 0,
    branches: [
      {
        id: 1,
        name: 'branch',
        learned: 0,
        levels: 0,
        techs: techs.map(([techId, level]) => ({ id: techId, name: `tech ${techId}`, level, maxLevel: 180 })),
      },
    ],
  });
  return {
    format: 'tb-trees-v2',
    readAt: '2026-12-01T10:00:00.000Z',
    groups: [
      group('research', [
        [1700, 3],
        [1701, 2],
        [1702, 2],
        [5102, 5],
      ]),
      group('talents', []),
      group('fame', [
        [800, 4],
        [801, 2],
      ]),
      group('clan', [[10103, 3]]),
    ],
    datasets: {},
  };
}

async function playExtension(page: Page): Promise<void> {
  const profile = inventedProfile();
  await page.evaluate((payload) => {
    const view = globalThis as unknown as {
      location: { origin: string };
      postMessage: (message: unknown, origin: string) => void;
    };
    const meta = {
      hash: 'e2e-invented',
      readAt: '2026-12-18T10:00:00Z',
      summary: {},
      text: 'research +3 levels',
    };
    view.postMessage({ type: 'crypt-companion:available', meta }, view.location.origin);
    view.postMessage({ type: 'crypt-companion:profile', profile: payload, meta }, view.location.origin);
  }, profile);
}

test('the sync icon only exists with the extension, and its details window keeps its size', async ({
  page,
}) => {
  await openApp(page);
  await expect(page.getByRole('button', { name: /^Game account/ })).toHaveCount(0);

  await playExtension(page);
  const icon = page.getByRole('button', { name: 'Game account differs from your saved bonuses' });
  await expect(icon).toBeVisible();
  await icon.click();

  const dialog = page.getByRole('dialog', { name: 'Game account details' });
  await expect(dialog).toBeVisible();
  const size = async () => {
    const box = await dialog.boundingBox();
    return box === null ? null : { width: Math.round(box.width), height: Math.round(box.height) };
  };
  const first = await size();
  expect(first).not.toBeNull();

  const boxes = dialog.getByRole('checkbox');
  const count = await boxes.count();
  expect(count).toBeGreaterThan(1);
  for (let i = 0; i < count; i += 1) await boxes.nth(i).uncheck();
  await expect(dialog.getByRole('button', { name: /^Apply 0 of/ })).toBeDisabled();
  expect(await size()).toEqual(first);

  await boxes.first().check();
  expect(await size()).toEqual(first);

  // Nothing is folded: the items and the scope lines are on screen with no show/hide button.
  await expect(dialog.getByRole('listitem').filter({ hasText: "Siege engines' health I" })).toBeVisible();
  await expect(dialog.getByRole('button', { name: /^(Show|Hide)/ })).toHaveCount(0);
  await expect(dialog.getByText(/army strength/i).first()).toBeVisible();
  for (let i = 0; i < count; i += 1) await boxes.nth(i).check();
  expect(await size()).toEqual(first);
});

/** An invented extension that answers like the real content script: meta on request-meta, the profile on request-profile. */
async function fakeExtension(page: Page): Promise<void> {
  const profile = inventedProfile();
  await page.evaluate((payload) => {
    const view = globalThis as unknown as {
      location: { origin: string };
      postMessage: (message: unknown, origin: string) => void;
      addEventListener: (type: string, listener: (event: { data?: { type?: string } }) => void) => void;
    };
    const meta = { hash: 'e2e-diag', readAt: '2026-12-18T10:00:00Z', summary: {}, text: '' };
    view.addEventListener('message', (event) => {
      if (event.data?.type === 'crypt-companion:request-meta')
        view.postMessage({ type: 'crypt-companion:meta', meta }, view.location.origin);
      if (event.data?.type === 'crypt-companion:request-profile')
        view.postMessage({ type: 'crypt-companion:profile', profile: payload, meta }, view.location.origin);
    });
    view.postMessage({ type: 'crypt-companion:available', meta }, view.location.origin);
  }, profile);
}

test('the import diagnostics open from the menu without the extension and say it did not answer', async ({
  page,
}) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('menuitem', { name: /Import diagnostics/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Import diagnostics' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/no answer after 2 s/)).toBeVisible({ timeout: 5000 });
  await expect(dialog.getByRole('button', { name: 'Copy log' })).toBeVisible();
});

test('the sync icon opens the diagnostics when nothing differs; Read the profile now loads it, applies nothing', async ({
  page,
}) => {
  await openApp(page);
  await fakeExtension(page);
  // The banner is dismissed, so the hash is quiet and the icon has nothing to show.
  await page.getByRole('button', { name: /^Game account differs/ }).waitFor();
  await page.getByRole('button', { name: 'Dismiss' }).click();
  const icon = page.getByRole('button', { name: /^Game account: extension detected/ });
  await icon.click();
  const dialog = page.getByRole('dialog', { name: 'Import diagnostics' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/ignored: hash dismissed/).first()).toBeVisible();
  await dialog.getByRole('button', { name: 'Read the profile now' }).click();
  await expect(dialog.getByText(/forced read: loaded, nothing applied/)).toBeVisible();
});

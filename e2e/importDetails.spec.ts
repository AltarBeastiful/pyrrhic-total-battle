/**
 * B-82 / B-89 — the game-account details window keeps one size whatever the player does inside it: ticking and
 * unticking categories, unfolding a "Show scopes" spoiler. The extension is played by a message to the page's own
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

  const spoilers = dialog.getByRole('button', { name: 'Show scopes' });
  const folded = await spoilers.count();
  expect(folded).toBeGreaterThan(0);
  for (let i = 0; i < folded; i += 1) await spoilers.first().click();
  expect(await size()).toEqual(first);
  for (let i = 0; i < count; i += 1) await boxes.nth(i).check();
  expect(await size()).toEqual(first);
});

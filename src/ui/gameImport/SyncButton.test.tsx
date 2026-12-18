// @vitest-environment jsdom
/**
 * B-89: the title-bar sync icon. Absent without the extension; with it, a dot says the game profile differs from
 * the saved bonuses, and a click opens the details. Invented profiles only.
 */
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test } from 'vitest';

import { inventedProfileText, KNOWN_LEVELS } from '@/gameImport/fixtures';
import { newRoot } from '@/state/defaults';
import { useStore } from '@/state/store';

import { renderWithTheme } from '../kit/testRender';
import { useUiStore } from '../uiStore';
import { ImportBanner } from './ImportBanner';
import { loadGameProfileText } from './session';
import { SyncButton } from './SyncButton';

beforeEach(() => {
  useStore.getState().replaceDocument(newRoot());
  useUiStore.setState({ gameProfile: null, gameUndo: null, gameExtension: false, gameHeadline: null });
});
afterEach(cleanup);

const icon = () => screen.queryByRole('button', { name: /^Game account/ });

test('there is no icon without the extension, even when a file was picked', async () => {
  renderWithTheme(<SyncButton />);
  await loadGameProfileText(inventedProfileText(KNOWN_LEVELS));
  expect(icon()).toBeNull();
});

test('with the extension and nothing differing the icon shows, without the dot', () => {
  useUiStore.setState({ gameExtension: true });
  renderWithTheme(<SyncButton />);
  expect(icon()?.getAttribute('aria-label')).toBe('Game account matches your saved bonuses');
  expect(document.querySelector('[data-dot]')).toBeNull();
});

test('a differing profile puts the dot on the icon, and a click opens the details', async () => {
  useUiStore.setState({ gameExtension: true });
  renderWithTheme(
    <>
      <SyncButton />
      <ImportBanner />
    </>,
  );
  await loadGameProfileText(inventedProfileText(KNOWN_LEVELS));
  await waitFor(() => {
    expect(icon()?.getAttribute('aria-label')).toBe('Game account differs from your saved bonuses');
  });
  expect(document.querySelector('[data-dot]')).not.toBeNull();
  expect(screen.queryByRole('dialog', { name: 'Game account details' })).toBeNull();
  await userEvent.setup().click(icon()!);
  expect(await screen.findByRole('dialog', { name: 'Game account details' })).toBeTruthy();
});

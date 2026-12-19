// @vitest-environment jsdom
/**
 * B-88: the Crypt Companion hand-off over window.postMessage. Messages are posted the way the extension's content
 * script does (same window, same origin); an unchanged hash shows nothing, a changed one asks for the profile and
 * the banner appears with the extension's own sentence. No network call; invented profiles only.
 */
import { cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { inventedProfileText, KNOWN_LEVELS } from '@/gameImport/fixtures';
import { newRoot } from '@/state/defaults';
import { selectActiveProfile, useStore } from '@/state/store';

import { renderWithTheme } from '../kit/testRender';
import { useUiStore } from '../uiStore';
import { ImportBanner } from './ImportBanner';
import { startExtensionBridge } from './extensionBridge';

const meta = (hash: string, text = 'research +3 levels') => ({
  hash,
  readAt: '2026-12-18T10:00:00Z',
  summary: {},
  text,
});
const profileObject = () => JSON.parse(inventedProfileText(KNOWN_LEVELS)) as unknown;

/** The extension speaking: same window, same origin unless a test says otherwise. */
function fromExtension(data: unknown, init: { source?: Window | null; origin?: string } = {}) {
  window.dispatchEvent(
    new MessageEvent('message', {
      data,
      source: init.source === undefined ? window : init.source,
      origin: init.origin ?? window.location.origin,
    }),
  );
}

let stop: () => void;
let sent: unknown[];

beforeEach(() => {
  useStore.getState().replaceDocument(newRoot());
  useUiStore.setState({ gameProfile: null, gameUndo: null, gameHeadline: null, gameExtension: false });
  sent = [];
  vi.spyOn(window, 'postMessage').mockImplementation((message: unknown) => {
    sent.push(message);
  });
  stop = startExtensionBridge(window);
});
afterEach(() => {
  stop();
  cleanup();
  vi.restoreAllMocks();
});

const requested = (type: string) => sent.some((m) => (m as { type?: string }).type === type);
const banner = () => screen.queryByRole('region', { name: /game account/i });

test('on load the page asks for the meta, and again when the window gains focus', () => {
  expect(requested('crypt-companion:request-meta')).toBe(true);
  sent.length = 0;
  window.dispatchEvent(new Event('focus'));
  expect(requested('crypt-companion:request-meta')).toBe(true);
});

test('a changed hash asks for the profile; the banner shows, with a fixed title and not the extension sentence', async () => {
  renderWithTheme(<ImportBanner />);
  fromExtension({ type: 'crypt-companion:available', meta: meta('h1', 'research +3 levels') });
  expect(requested('crypt-companion:request-profile')).toBe(true);
  expect(useUiStore.getState().gameExtension).toBe(true);
  fromExtension({
    type: 'crypt-companion:profile',
    profile: profileObject(),
    meta: meta('h1', 'research +3 levels'),
  });
  await waitFor(() => expect(banner()).toBeTruthy());
  expect(banner()!.textContent).not.toContain('research +3 levels');
});

test('an unchanged or dismissed hash shows nothing and asks for nothing; another hash brings it back', async () => {
  renderWithTheme(<ImportBanner />);
  const id = selectActiveProfile(useStore.getState())!.id;
  useStore.getState().updateProfile(id, (p) => ({
    settings: { ...p.settings, gameImport: { importedHash: 'same', dismissedHash: 'later' } },
  }));
  fromExtension({ type: 'crypt-companion:meta', meta: meta('same') });
  fromExtension({ type: 'crypt-companion:changed', meta: meta('later') });
  expect(requested('crypt-companion:request-profile')).toBe(false);
  expect(banner()).toBeNull();
  fromExtension({ type: 'crypt-companion:changed', meta: meta('new') });
  expect(requested('crypt-companion:request-profile')).toBe(true);
});

test('a null meta (nothing read yet) asks for nothing', () => {
  fromExtension({ type: 'crypt-companion:available', meta: null });
  expect(requested('crypt-companion:request-profile')).toBe(false);
  expect(useUiStore.getState().gameExtension).toBe(true);
});

test('messages from another origin or another window are ignored', () => {
  const frame = document.createElement('iframe');
  document.body.append(frame);
  fromExtension({ type: 'crypt-companion:available', meta: meta('x') }, { origin: 'https://evil.example' });
  fromExtension({ type: 'crypt-companion:available', meta: meta('x') }, { source: frame.contentWindow });
  fromExtension(
    { type: 'crypt-companion:profile', profile: profileObject(), meta: meta('x') },
    { origin: 'https://evil.example' },
  );
  expect(requested('crypt-companion:request-profile')).toBe(false);
  expect(useUiStore.getState().gameExtension).toBe(false);
  expect(useUiStore.getState().gameProfile).toBeNull();
  frame.remove();
});

test('a profile that is not a game profile shows an error, not a banner', async () => {
  renderWithTheme(<ImportBanner />);
  fromExtension({ type: 'crypt-companion:profile', profile: { hello: 1 }, meta: meta('h2') });
  await waitFor(() => expect(useUiStore.getState().gameError).not.toBeNull());
  expect(banner()).toBeNull();
});

test('Apply stores the extension hash with the saved profile, so the same hash is quiet afterwards', async () => {
  renderWithTheme(<ImportBanner />);
  fromExtension({ type: 'crypt-companion:profile', profile: profileObject(), meta: meta('h3') });
  const { default: userEvent } = await import('@testing-library/user-event');
  await userEvent.setup().click(await screen.findByRole('button', { name: 'Apply' }));
  expect(selectActiveProfile(useStore.getState())!.settings.gameImport?.importedHash).toBe('h3');
  sent.length = 0;
  fromExtension({ type: 'crypt-companion:changed', meta: meta('h3') });
  expect(requested('crypt-companion:request-profile')).toBe(false);
});

// ---- B-89: Auto apply ----------------------------------------------------------------------------------
const setAutoApply = (on: boolean) => {
  const id = selectActiveProfile(useStore.getState())!.id;
  useStore.getState().updateProfile(id, (p) => ({
    settings: { ...p.settings, gameImport: { ...p.settings.gameImport, autoApply: on } },
  }));
};
const memory = () => selectActiveProfile(useStore.getState())!.settings.gameImport;
const sourcesText = () => JSON.stringify(selectActiveProfile(useStore.getState())!.sources);
const incoming = (hash: string) =>
  fromExtension({ type: 'crypt-companion:profile', profile: profileObject(), meta: meta(hash) });

test('Auto apply is off by default: a changed profile shows the banner and applies nothing', async () => {
  renderWithTheme(<ImportBanner />);
  const before = sourcesText();
  expect(memory()?.autoApply).not.toBe(true);
  incoming('a1');
  await waitFor(() => expect(banner()).toBeTruthy());
  expect(sourcesText()).toBe(before);
  expect(memory()?.importedHash).toBeUndefined();
});

test('Auto apply on applies a changed hash once, with a toast and Undo each time', async () => {
  const { default: userEvent } = await import('@testing-library/user-event');
  const user = userEvent.setup();
  renderWithTheme(<ImportBanner />);
  setAutoApply(true);
  const before = sourcesText();
  incoming('a1');
  await waitFor(() => expect(memory()?.importedHash).toBe('a1'));
  expect(sourcesText()).not.toBe(before);
  expect(memory()?.importedAt).toBeTruthy();
  expect(banner()).toBeNull();
  const toast = await screen.findByRole('status');
  expect(toast.textContent).toContain('applied');

  // The same hash again changes nothing and raises no second toast.
  const applied = sourcesText();
  incoming('a1');
  expect(sourcesText()).toBe(applied);

  // Undo puts it back, and the same hash is not applied a second time behind the player's back.
  await user.click(screen.getByRole('button', { name: 'Undo' }));
  expect(sourcesText()).toBe(before);
  expect(memory()?.autoApply).toBe(true);
  fromExtension({ type: 'crypt-companion:changed', meta: meta('a1') });
  incoming('a1');
  await waitFor(() => expect(banner()).toBeTruthy());
  expect(sourcesText()).toBe(before);

  // Another hash is applied again, with its own toast and Undo.
  incoming('a2');
  await waitFor(() => expect(memory()?.importedHash).toBe('a2'));
  expect(await screen.findByRole('button', { name: 'Undo' })).toBeTruthy();
});

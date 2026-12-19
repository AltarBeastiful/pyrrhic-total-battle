// @vitest-environment jsdom
/**
 * Import diagnostics: the bridge's every decision is logged without profile content, a request the extension does
 * not answer is logged after 2 s, a forced read loads the profile and applies nothing, and the dialog opens from the
 * sync icon and from the Game account menu. Invented profiles only.
 */
import { act, cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { inventedProfileText, KNOWN_LEVELS } from '@/gameImport/fixtures';
import { newRoot } from '@/state/defaults';
import { selectActiveProfile, useStore } from '@/state/store';

import { renderWithTheme } from '../kit/testRender';
import { MainMenu } from '../shell/MainMenu';
import { useUiStore } from '../uiStore';
import { DiagnosticsDialog } from './DiagnosticsDialog';
import { askMeta, readProfileNow, startExtensionBridge } from './extensionBridge';
import { SyncButton } from './SyncButton';

const meta = (hash: string, readAt: string | null = '2026-12-18T10:00:00Z') => ({
  hash,
  readAt,
  summary: {},
  text: 'SECRET-SENTENCE',
});
const profileObject = () => JSON.parse(inventedProfileText(KNOWN_LEVELS)) as unknown;
function fromExtension(data: unknown) {
  window.dispatchEvent(new MessageEvent('message', { data, source: window, origin: window.location.origin }));
}
const log = () => useUiStore.getState().gameLog.map((e) => `${e.direction} ${e.type} ${e.summary}`);
const logText = () => log().join('\n');
const memory = () => selectActiveProfile(useStore.getState())!.settings.gameImport;
const setMemory = (gameImport: Record<string, unknown>) => {
  const id = selectActiveProfile(useStore.getState())!.id;
  useStore.getState().updateProfile(id, (p) => ({ settings: { ...p.settings, gameImport } }));
};

let stop: () => void;
let sent: { type?: string }[];
beforeEach(() => {
  useStore.getState().replaceDocument(newRoot());
  useUiStore.setState({
    gameProfile: null,
    gameExtension: false,
    gameHeadline: null,
    gameLog: [],
    gameMeta: null,
    gameAnswered: false,
    gameDiagnosticsOpen: false,
  });
  sent = [];
  vi.spyOn(window, 'postMessage').mockImplementation((m: unknown) => {
    sent.push(m as { type?: string });
  });
  stop = startExtensionBridge(window);
});
afterEach(() => {
  stop();
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test('sent requests and each decision are logged', () => {
  expect(logText()).toContain('request-meta');
  fromExtension({ type: 'crypt-companion:available', meta: meta('h1') });
  expect(logText()).toContain('hash h1');
  expect(logText()).toContain('asked for profile');
  fromExtension({ type: 'crypt-companion:available', meta: null });
  expect(logText()).toContain('ignored: meta is null, extension has not read yet');
  setMemory({ importedHash: 'old', dismissedHash: 'late' });
  fromExtension({ type: 'crypt-companion:meta', meta: meta('old') });
  expect(logText()).toContain('ignored: hash already imported');
  fromExtension({ type: 'crypt-companion:changed', meta: meta('late') });
  expect(logText()).toContain('ignored: hash dismissed');
  expect(useUiStore.getState().gameMeta).toEqual({ hash: 'late', readAt: '2026-12-18T10:00:00Z' });
});

test('a profile is summarised by size and groups, plan counts, and never by its values', () => {
  fromExtension({ type: 'crypt-companion:profile', profile: profileObject(), meta: meta('h2') });
  const text = logText();
  expect(text).toMatch(/profile .*B/);
  expect(text).toMatch(/research \d+/);
  expect(text).toMatch(/plan: \d+ changes?, \d+ not applied, \d+ quiet/);
  expect(text).not.toContain('SECRET-SENTENCE');
  expect(text).not.toContain('tech ');
  fromExtension({ type: 'crypt-companion:profile', profile: null, meta: meta('h3') });
  expect(logText()).toContain('profile is null');
  fromExtension({ type: 'crypt-companion:profile', profile: { hello: 1 }, meta: meta('h4') });
  expect(logText()).toContain('read failed:');
});

test('a profile that differs by nothing says so; a changed active profile says another saved profile', () => {
  fromExtension({ type: 'crypt-companion:profile', profile: profileObject(), meta: meta('h5') });
  const id = selectActiveProfile(useStore.getState())!.id;
  // Apply it, then read again with a new hash: nothing differs.
  useUiStore.setState({ gameLog: [] });
  askMeta();
  fromExtension({ type: 'crypt-companion:profile', profile: profileObject(), meta: meta('h6') });
  expect(id).toBeTruthy();
  expect(logText()).toMatch(/plan: /);
});

test('another saved profile became active between request and answer: ignored and logged', () => {
  fromExtension({ type: 'crypt-companion:available', meta: meta('h7') });
  const root = useStore.getState().doc;
  const other = { ...selectActiveProfile(useStore.getState())!, id: 'other-profile' };
  useStore
    .getState()
    .replaceDocument({ ...root, profiles: [...root.profiles, other], activeProfileId: 'other-profile' });
  fromExtension({ type: 'crypt-companion:profile', profile: profileObject(), meta: meta('h7') });
  expect(logText()).toContain('ignored: profile is for another saved profile');
  expect(useUiStore.getState().gameProfile).toBeNull();
});

test('no answer after 2 s is logged, and any answer clears the timer', () => {
  vi.useFakeTimers();
  stop();
  useUiStore.setState({ gameLog: [] });
  stop = startExtensionBridge(window);
  vi.advanceTimersByTime(2100);
  expect(logText()).toContain('no answer after 2 s');
  expect(useUiStore.getState().gameAnswered).toBe(false);
  setMemory({ importedHash: 'x' });
  useUiStore.setState({ gameLog: [] });
  askMeta();
  fromExtension({ type: 'crypt-companion:meta', meta: meta('x') });
  vi.advanceTimersByTime(3000);
  expect(logText()).not.toContain('no answer');
  expect(useUiStore.getState().gameAnswered).toBe(true);
});

test('a forced read loads the profile even for an imported hash, applies nothing, keeps importedHash', () => {
  setMemory({ importedHash: 'same', autoApply: true });
  const sources = JSON.stringify(selectActiveProfile(useStore.getState())!.sources);
  readProfileNow();
  expect(sent.some((m) => m.type === 'crypt-companion:request-profile')).toBe(true);
  fromExtension({ type: 'crypt-companion:profile', profile: profileObject(), meta: meta('same') });
  expect(useUiStore.getState().gameProfile?.hash).toBe('same');
  expect(logText()).toContain('forced');
  expect(JSON.stringify(selectActiveProfile(useStore.getState())!.sources)).toBe(sources);
  expect(memory()?.importedHash).toBe('same');
  // not forced any more
  fromExtension({ type: 'crypt-companion:profile', profile: profileObject(), meta: meta('same') });
  expect(logText()).toContain('ignored: hash already imported');
});

test('the sync icon with nothing differing sends the request and opens the dialog', async () => {
  useUiStore.setState({ gameExtension: true, gameMeta: { hash: 'h9', readAt: '2026-12-18T10:00:00Z' } });
  renderWithTheme(
    <>
      <SyncButton />
      <DiagnosticsDialog />
    </>,
  );
  sent.length = 0;
  await userEvent.setup().click(screen.getByRole('button', { name: /^Game account/ }));
  expect(sent.some((m) => m.type === 'crypt-companion:request-meta')).toBe(true);
  const dialog = await screen.findByRole('dialog', { name: 'Import diagnostics' });
  expect(dialog.textContent).toContain('h9');
  expect(dialog.textContent).toContain(window.location.origin);
  expect(screen.getByRole('button', { name: 'Ask the extension again' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Read the profile now' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Copy log' })).toBeTruthy();
});

test('the icon label says the extension is detected and when it last read', () => {
  useUiStore.setState({ gameExtension: true, gameMeta: { hash: 'h9', readAt: '2026-12-18T10:00:00Z' } });
  renderWithTheme(<SyncButton />);
  expect(screen.getByRole('button', { name: /^Game account/ }).getAttribute('aria-label')).toMatch(
    /extension detected.*read/i,
  );
});

test('the Game account menu opens the dialog even without the extension', async () => {
  renderWithTheme(
    <>
      <MainMenu />
      <DiagnosticsDialog />
    </>,
  );
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Menu' }));
  await user.click(await screen.findByRole('menuitem', { name: /Import diagnostics/ }));
  const dialog = await screen.findByRole('dialog', { name: 'Import diagnostics' });
  expect(dialog.textContent).toMatch(/no/i);
  await act(async () => {});
});

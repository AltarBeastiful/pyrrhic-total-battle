/**
 * The Crypt Companion hand-off (B-88, ADR-0010): `crypt-companion:*` messages over `window.postMessage`, read only
 * when the message comes from the page's own window and origin. The page asks for the meta on load and on focus; a
 * hash that is neither the last imported nor the dismissed one makes it ask for the profile, which the banner then
 * shows with the extension's own sentence. Nothing is sent anywhere but the page's own window.
 */
import { readGameProfile } from '@/gameImport/read';
import { selectActiveProfile, useStore } from '@/state/store';

import { useUiStore } from '../uiStore';
import { autoApplyIfOn } from './session';

interface ExtensionMeta {
  hash: string;
  text: string;
}

function metaOf(value: unknown): ExtensionMeta | null {
  if (typeof value !== 'object' || value === null) return null;
  const { hash, text } = value as Record<string, unknown>;
  return typeof hash === 'string' ? { hash, text: typeof text === 'string' ? text : '' } : null;
}

/** Listens until the returned function is called. */
export function startExtensionBridge(win: Window): () => void {
  const ask = (type: 'request-meta' | 'request-profile') => {
    win.postMessage({ type: `crypt-companion:${type}` }, win.location.origin);
  };

  const quiet = (hash: string): boolean => {
    const memory = selectActiveProfile(useStore.getState())?.settings.gameImport;
    return memory?.importedHash === hash || memory?.dismissedHash === hash;
  };

  const onMessage = (event: MessageEvent): void => {
    if (event.source !== win || event.origin !== win.location.origin) return;
    const data = event.data as { type?: unknown; meta?: unknown; profile?: unknown } | null;
    const type = typeof data?.type === 'string' ? data.type : '';
    if (!type.startsWith('crypt-companion:')) return;
    const ui = useUiStore.getState();
    const meta = metaOf(data?.meta);
    switch (type) {
      case 'crypt-companion:available':
      case 'crypt-companion:meta':
      case 'crypt-companion:changed':
        ui.setGameExtension(true);
        if (meta !== null && !quiet(meta.hash)) ask('request-profile');
        break;
      case 'crypt-companion:profile': {
        ui.setGameExtension(true);
        if (meta === null || data?.profile === null || data?.profile === undefined || quiet(meta.hash)) break;
        const result = readGameProfile(JSON.stringify(data.profile));
        if (!result.ok) {
          ui.setGameError(result.reason);
          break;
        }
        ui.setGameError(null);
        ui.setGameHeadline(meta.text === '' ? null : meta.text);
        const profileId = selectActiveProfile(useStore.getState())?.id;
        if (profileId === undefined) break;
        ui.setGameProfile({ hash: meta.hash, profileId, profile: result.profile });
        autoApplyIfOn({ hash: meta.hash, profileId, profile: result.profile });
        break;
      }
      default:
    }
  };
  const onFocus = (): void => {
    ask('request-meta');
  };

  win.addEventListener('message', onMessage);
  win.addEventListener('focus', onFocus);
  ask('request-meta');
  return () => {
    win.removeEventListener('message', onMessage);
    win.removeEventListener('focus', onFocus);
  };
}

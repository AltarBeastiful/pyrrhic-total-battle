/**
 * The Crypt Companion hand-off (B-88, ADR-0010): `crypt-companion:*` messages over `window.postMessage`, read only
 * when the message comes from the page's own window and origin. The page asks for the meta on load and on focus; a
 * hash that is neither the last imported nor the dismissed one makes it ask for the profile, which the banner then
 * shows with the extension's own sentence. Nothing is sent anywhere but the page's own window.
 *
 * Every message and every decision is logged for the import diagnostics (uiStore `gameLog`): hash, extract date, size
 * and group counts, the outcome - never a value of the profile.
 */
import { planImport } from '@/gameImport/plan';
import { readGameProfile } from '@/gameImport/read';
import { selectActiveProfile, useStore } from '@/state/store';

import { useUiStore } from '../uiStore';
import { autoApplyIfOn } from './session';

interface ExtensionMeta {
  hash: string;
  readAt: string;
  text: string;
}

function metaOf(value: unknown): ExtensionMeta | null {
  if (typeof value !== 'object' || value === null) return null;
  const { hash, text, readAt } = value as Record<string, unknown>;
  return typeof hash === 'string'
    ? { hash, readAt: typeof readAt === 'string' ? readAt : '', text: typeof text === 'string' ? text : '' }
    : null;
}

/** Names and counts only: `research 4, fame 2`. */
function groupsOf(profile: unknown): string {
  const groups = (profile as { groups?: unknown } | null)?.groups;
  if (!Array.isArray(groups)) return 'no groups';
  return (
    groups
      .map((group: unknown) => {
        const g = group as { id?: unknown; branches?: unknown };
        const count = Array.isArray(g.branches)
          ? g.branches.reduce(
              (sum: number, b: unknown) =>
                sum +
                (Array.isArray((b as { techs?: unknown }).techs)
                  ? (b as { techs: unknown[] }).techs.length
                  : 0),
              0,
            )
          : 0;
        return `${typeof g.id === 'string' ? g.id : '?'} ${String(count)}`;
      })
      .join(', ') || 'no groups'
  );
}

const sizeOf = (value: unknown): string => {
  const bytes = JSON.stringify(value).length;
  return bytes < 1024 ? `${String(bytes)} B` : `${(bytes / 1024).toFixed(1)} KB`;
};

const metaText = (meta: ExtensionMeta): string =>
  `hash ${meta.hash}${meta.readAt === '' ? '' : ` · read ${meta.readAt}`}`;

const SILENCE_MS = 2000;

/** The running bridge's verbs, for the diagnostics buttons. */
let active: { meta: () => void; profile: (forced: boolean) => void } | null = null;

export const askMeta = (): void => {
  active?.meta();
};
/** Asks for the profile and loads it whatever its hash; it applies nothing. */
export const readProfileNow = (): void => {
  active?.profile(true);
};

/** Listens until the returned function is called. */
export function startExtensionBridge(win: Window): () => void {
  const timers = new Set<number>();
  let forceNext = false;
  let askedFor: string | undefined;

  const clearTimers = (): void => {
    for (const t of timers) win.clearTimeout(t);
    timers.clear();
  };
  const ask = (type: 'request-meta' | 'request-profile', note = ''): void => {
    const ui = useUiStore.getState();
    ui.logGame('sent', `crypt-companion:${type}`, note);
    if (type === 'request-profile') askedFor = selectActiveProfile(useStore.getState())?.id;
    win.postMessage({ type: `crypt-companion:${type}` }, win.location.origin);
    const timer = win.setTimeout(() => {
      timers.delete(timer);
      const state = useUiStore.getState();
      state.setGameAnswered(false);
      state.logGame(
        'note',
        `crypt-companion:${type}`,
        'no answer after 2 s: the extension is absent, not allowed on this origin, or was reloaded (reload this page)',
      );
    }, SILENCE_MS);
    timers.add(timer);
  };

  const quietReason = (hash: string): string | null => {
    const memory = selectActiveProfile(useStore.getState())?.settings.gameImport;
    if (memory?.importedHash === hash) return 'ignored: hash already imported';
    if (memory?.dismissedHash === hash) return 'ignored: hash dismissed';
    return null;
  };

  const onMessage = (event: MessageEvent): void => {
    if (event.source !== win || event.origin !== win.location.origin) return;
    const data = event.data as { type?: unknown; meta?: unknown; profile?: unknown } | null;
    const type = typeof data?.type === 'string' ? data.type : '';
    // The page's own requests come back on the same window: they are already logged as sent.
    if (!type.startsWith('crypt-companion:') || type.startsWith('crypt-companion:request-')) return;
    const ui = useUiStore.getState();
    const meta = metaOf(data?.meta);
    switch (type) {
      case 'crypt-companion:available':
      case 'crypt-companion:meta':
      case 'crypt-companion:changed': {
        clearTimers();
        ui.setGameExtension(true);
        ui.setGameAnswered(true);
        if (meta === null) {
          ui.logGame('received', type, 'meta null · ignored: meta is null, extension has not read yet');
          break;
        }
        ui.setGameMeta({ hash: meta.hash, readAt: meta.readAt });
        const reason = quietReason(meta.hash);
        ui.logGame('received', type, `${metaText(meta)} · ${reason ?? 'asked for profile'}`);
        if (reason === null) ask('request-profile');
        break;
      }
      case 'crypt-companion:profile': {
        clearTimers();
        const forced = forceNext;
        forceNext = false;
        ui.setGameExtension(true);
        ui.setGameAnswered(true);
        const label = forced ? ' (forced)' : '';
        if (data?.profile === null || data?.profile === undefined) {
          ui.logGame(
            'received',
            type,
            `profile null${label} · ignored: profile is null, extension has not read yet`,
          );
          break;
        }
        const facts = `${meta === null ? 'meta null' : metaText(meta)} · profile ${sizeOf(data.profile)} · ${groupsOf(data.profile)}`;
        if (meta === null) {
          ui.logGame('received', type, `${facts} · ignored: meta is null, extension has not read yet`);
          break;
        }
        ui.setGameMeta({ hash: meta.hash, readAt: meta.readAt });
        const reason = forced ? null : quietReason(meta.hash);
        if (reason !== null) {
          ui.logGame('received', type, `${facts} · ${reason}`);
          break;
        }
        const result = readGameProfile(JSON.stringify(data.profile));
        if (!result.ok) {
          ui.setGameError(result.reason);
          ui.logGame('received', type, `${facts}${label} · read failed: ${result.reason}`);
          break;
        }
        ui.setGameError(null);
        ui.setGameHeadline(meta.text === '' ? null : meta.text);
        const saved = selectActiveProfile(useStore.getState());
        if (saved === undefined || (askedFor !== undefined && askedFor !== saved.id)) {
          ui.logGame('received', type, `${facts} · ignored: profile is for another saved profile`);
          break;
        }
        const plan = planImport(result.profile, saved);
        const planText =
          plan.changes.length === 0
            ? 'plan: nothing differs'
            : `plan: ${String(plan.changes.length)} change${plan.changes.length === 1 ? '' : 's'}, ${String(plan.notApplied.length)} not applied, ${String(plan.quiet.length)} quiet`;
        ui.logGame(
          'received',
          type,
          `${facts}${label} · ${forced ? 'forced read: loaded, nothing applied' : 'loaded'} · ${planText}`,
        );
        const read = { hash: meta.hash, profileId: saved.id, profile: result.profile };
        ui.setGameProfile(forced ? { ...read, forced: true } : read);
        if (!forced) autoApplyIfOn(read);
        break;
      }
      default:
        ui.logGame('received', type, 'unknown message, ignored');
    }
  };
  const onFocus = (): void => {
    ask('request-meta');
  };

  active = {
    meta: () => {
      ask('request-meta');
    },
    profile: (forced) => {
      forceNext = forced;
      ask(
        'request-profile',
        forced ? 'forced: imported or dismissed hash does not stop it, nothing is applied' : '',
      );
    },
  };
  win.addEventListener('message', onMessage);
  win.addEventListener('focus', onFocus);
  ask('request-meta');
  return () => {
    win.removeEventListener('message', onMessage);
    win.removeEventListener('focus', onFocus);
    clearTimers();
    active = null;
  };
}

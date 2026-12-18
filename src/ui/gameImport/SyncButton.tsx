/**
 * The title-bar sync icon (B-89, ADR-0010): there only while the Crypt Companion is detected. A dot on it means the
 * game profile differs from the saved bonuses (shape and name, never colour alone); a click then opens the details.
 * With nothing to show, a click asks the extension to read again.
 */
import { ActionIcon, Indicator } from '@mantine/core';
import { RefreshCw } from 'lucide-react';

import { selectActiveProfile, useStore } from '@/state/store';

import { useUiStore } from '../uiStore';
import { pendingImport } from './session';

export function SyncButton() {
  const extension = useUiStore((state) => state.gameExtension);
  const read = useUiStore((state) => state.gameProfile);
  const saved = useStore(selectActiveProfile);
  if (!extension) return null;
  const differs = pendingImport(read, saved) !== null;
  return (
    <Indicator
      disabled={!differs}
      color="brass"
      size={10}
      offset={4}
      processing={false}
      data-dot={differs || undefined}
    >
      <ActionIcon
        variant="default"
        radius="xl"
        size={36}
        aria-label={
          differs ? 'Game account differs from your saved bonuses' : 'Game account matches your saved bonuses'
        }
        onClick={() => {
          if (differs) useUiStore.getState().setGameDetailsOpen(true);
          else window.postMessage({ type: 'crypt-companion:request-meta' }, window.location.origin);
        }}
      >
        <RefreshCw size={18} aria-hidden />
      </ActionIcon>
    </Indicator>
  );
}

/**
 * The game-account banner (B-81, ADR-0010): above the battle form, only while a read game profile differs from the
 * saved bonuses. Short lines in points (arrow and sign first, colour second: design rule 24), Apply and Dismiss.
 * Apply is followed by an Undo toast. Nothing is applied silently.
 */
import { Alert, Button, Group, Paper, Stack, Text } from '@mantine/core';
import { TriangleAlert } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import type { UndoSnapshot } from '@/gameImport/types';

import { pointsOf, signed } from '@/gameImport/figures';
import { selectActiveProfile, useStore } from '@/state/store';

import { useUiStore } from '../uiStore';
import { startExtensionBridge } from './extensionBridge';
import { ImportDetails } from './ImportDetails';
import { applyPending, dismissPending, pendingImport, savedUndo, undoLast } from './session';

/** How long the Undo toast stays up; the snapshot itself stays until the next import. */
const TOAST_MS = 12_000;

function Delta({ points }: { points: number }) {
  const arrow = points > 0 ? '▲' : points < 0 ? '▼' : '▬';
  return (
    <Text span fw={600} {...(points < 0 ? { c: 'danger' } : {})}>
      {arrow} {signed(points)} pts
    </Text>
  );
}

export function ImportBanner() {
  const read = useUiStore((state) => state.gameProfile);
  const undo = useUiStore((state) => state.gameUndo);
  const details = useUiStore((state) => state.gameDetailsOpen);
  const setDetails = useUiStore((state) => state.setGameDetailsOpen);
  const auto = useUiStore((state) => state.gameApplyAuto);
  const error = useUiStore((state) => state.gameError);
  const headline = useUiStore((state) => state.gameHeadline);
  const saved = useStore(selectActiveProfile);
  const pending = pendingImport(read, saved);
  const [closed, setClosed] = useState<UndoSnapshot | null>(null);
  useEffect(() => startExtensionBridge(window), []);

  return (
    <>
      {error !== null && (
        <Alert
          color="danger"
          variant="light"
          title="That file could not be used"
          withCloseButton
          closeButtonLabel="Close"
          onClose={() => {
            useUiStore.getState().setGameError(null);
          }}
        >
          {error}
        </Alert>
      )}
      {pending !== null && (
        <Alert
          role="region"
          aria-label="Game account"
          color="brass"
          variant="light"
          title={
            headline === null
              ? 'Your game account differs from your saved bonuses'
              : `Game account: ${headline}`
          }
        >
          <Stack gap="xs">
            <Stack gap={2}>
              {pending.plan.changes.map((change) => (
                <Group key={change.id} gap="xs" justify="space-between" wrap="nowrap">
                  <Text size="sm">{change.label}</Text>
                  <Delta points={pointsOf(change.next) - pointsOf(change.current)} />
                </Group>
              ))}
            </Stack>
            {pending.plan.notApplied.length > 0 && (
              <Group
                gap={6}
                wrap="nowrap"
                role="img"
                aria-label={`${String(pending.plan.notApplied.length)} not applied`}
                title={`${String(pending.plan.notApplied.length)} not applied`}
              >
                <TriangleAlert size={14} aria-hidden />
                <Text size="xs" c="dimmed" aria-hidden>
                  {pending.plan.notApplied.length}
                </Text>
              </Group>
            )}
            <Group gap="xs">
              <Button
                size="xs"
                onClick={() => {
                  applyPending(pending);
                }}
              >
                Apply
              </Button>
              <Button
                size="xs"
                variant="default"
                onClick={() => {
                  setDetails(true);
                }}
              >
                Details
              </Button>
              <Button
                size="xs"
                variant="default"
                onClick={() => {
                  dismissPending(pending.hash);
                }}
              >
                Dismiss
              </Button>
            </Group>
          </Stack>
        </Alert>
      )}
      {pending !== null && (
        <ImportDetails
          opened={details}
          plan={pending.plan}
          onClose={() => {
            setDetails(false);
          }}
          onApply={(only) => {
            applyPending(pending, only);
            setDetails(false);
          }}
        />
      )}
      {undo !== null && savedUndo(saved) !== undefined && closed !== undo && (
        <UndoToast
          auto={auto}
          onClose={() => {
            setClosed(undo);
          }}
        />
      )}
    </>
  );
}

function UndoToast({ onClose, auto }: { onClose: () => void; auto: boolean }) {
  // Set once per toast: a re-render with a new `onClose` must not restart the clock.
  const latest = useRef(onClose);
  useEffect(() => {
    latest.current = onClose;
  });
  useEffect(() => {
    const timer = setTimeout(() => {
      latest.current();
    }, TOAST_MS);
    return () => {
      clearTimeout(timer);
    };
  }, []);
  return (
    <Paper
      role="status"
      withBorder
      shadow="md"
      p="xs"
      px="sm"
      style={{ position: 'fixed', insetInline: 'auto 16px', bottom: 88, zIndex: 400 }}
    >
      <Group gap="sm" wrap="nowrap">
        <Text size="sm">{auto ? 'Game account applied automatically.' : 'Game account applied.'}</Text>
        <Button size="xs" variant="default" onClick={undoLast}>
          Undo
        </Button>
        <Button size="xs" variant="subtle" aria-label="Close" onClick={onClose}>
          ✕
        </Button>
      </Group>
    </Paper>
  );
}

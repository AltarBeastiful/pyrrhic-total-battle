/**
 * The game-account banner (B-81, ADR-0010): above the battle form, only while a read game profile differs from the
 * saved bonuses. Short lines in points (arrow and sign first, colour second: design rule 24), Apply and Dismiss.
 * Apply is followed by an Undo toast. Nothing is applied silently.
 */
import { Alert, Badge, Box, Button, Group, Paper, ScrollArea, Stack, Text } from '@mantine/core';
import { EyeOff, TriangleAlert } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import type { UndoSnapshot } from '@/gameImport/types';

import { pointsOf, signed } from '@/gameImport/figures';
import { selectActiveProfile, useStore } from '@/state/store';

import { Figures } from '../kit';
import { useUiStore } from '../uiStore';
import { ChangeItems } from './ChangeItems';
import { ExtractDate } from './ExtractDate';
import { startExtensionBridge } from './extensionBridge';
import { ImportDetails } from './ImportDetails';
import { applyPending, dismissPending, pendingImport, savedUndo, undoLast } from './session';

/** How long the Undo toast stays up; the snapshot itself stays until the next import. */
const TOAST_MS = 12_000;

function Delta({ points }: { points: number }) {
  const arrow = points > 0 ? '▲' : points < 0 ? '▼' : '▬';
  return (
    <Text span inherit {...(points < 0 ? { c: 'danger' } : {})}>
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
            <Group gap="xs" wrap="wrap">
              <span>Your game account differs from your saved bonuses</span>
              {read !== null && <ExtractDate readAt={read.profile.readAt} />}
            </Group>
          }
        >
          <Stack gap="xs">
            {/* Every change is on screen; a long account scrolls here, never behind a show/hide. */}
            <ScrollArea.Autosize
              mah="min(45dvh, 24rem)"
              type="auto"
              viewportProps={{ tabIndex: 0, 'aria-label': 'Changes' }}
            >
              <Stack gap="sm">
                {pending.plan.changes.map((change) => (
                  <Box key={change.id} data-change={change.id}>
                    <Figures
                      labelWidth="11rem"
                      items={[
                        {
                          key: change.id,
                          label: change.label,
                          value: <Delta points={pointsOf(change.next) - pointsOf(change.current)} />,
                        },
                      ]}
                    />
                    <Box pl="sm" mt={4}>
                      <ChangeItems items={change.items} label={change.label} />
                    </Box>
                  </Box>
                ))}
              </Stack>
            </ScrollArea.Autosize>
            {(pending.plan.notApplied.length > 0 || pending.plan.quiet.length > 0) && (
              <Group gap="xs">
                {pending.plan.notApplied.length > 0 && (
                  <Badge
                    variant="light"
                    color="gray"
                    leftSection={<TriangleAlert size={12} aria-hidden />}
                    aria-label={`${String(pending.plan.notApplied.length)} not applied`}
                    title={`${String(pending.plan.notApplied.length)} not applied`}
                  >
                    {pending.plan.notApplied.length}
                  </Badge>
                )}
                {pending.plan.quiet.length > 0 && (
                  <Badge
                    variant="light"
                    color="gray"
                    leftSection={<EyeOff size={12} aria-hidden />}
                    aria-label={`${String(pending.plan.quiet.length)} with no battle effect`}
                    title={`${String(pending.plan.quiet.length)} with no battle effect`}
                  >
                    {pending.plan.quiet.length}
                  </Badge>
                )}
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
          readAt={read?.profile.readAt ?? ''}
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

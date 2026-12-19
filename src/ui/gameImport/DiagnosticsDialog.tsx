/**
 * The import diagnostics (design rules 3, 22: one fixed box that scrolls inside; 15: nothing without value; 24: every
 * state has a word or a glyph, never colour alone). Current state as kit `Figures`, then the message log, newest
 * first. The log carries no profile content. Opened by the sync icon and by the Game account menu.
 */
import { Button, Group, ScrollArea, Stack, Text } from '@mantine/core';
import { BookOpen, Copy, RefreshCw } from 'lucide-react';
import { useMemo } from 'react';

import { planImport } from '@/gameImport/plan';
import { selectActiveProfile, useStore } from '@/state/store';

import { Dialog, Figures } from '../kit';
import { useUiStore, type GameLogEntry } from '../uiStore';
import { ExtractDate } from './ExtractDate';
import { askMeta, readProfileNow } from './extensionBridge';

const ICON = 16;
const time = (at: number): string => new Date(at).toTimeString().slice(0, 8);
const ARROW = { sent: '→ sent', received: '← received', note: '! note' } as const;

const logLine = (entry: GameLogEntry): string =>
  `${time(entry.at)} ${ARROW[entry.direction]} ${entry.type}${entry.summary === '' ? '' : ` · ${entry.summary}`}`;

export function DiagnosticsDialog() {
  const opened = useUiStore((s) => s.gameDiagnosticsOpen);
  const close = (): void => {
    useUiStore.getState().setGameDiagnosticsOpen(false);
  };
  const answered = useUiStore((s) => s.gameAnswered);
  const meta = useUiStore((s) => s.gameMeta);
  const held = useUiStore((s) => s.gameProfile);
  const log = useUiStore((s) => s.gameLog);
  const saved = useStore(selectActiveProfile);
  const memory = saved?.settings.gameImport;

  const planText = useMemo(() => {
    if (held === null || saved === undefined || held.profileId !== saved.id) return 'no profile read';
    const plan = planImport(held.profile, saved);
    return plan.changes.length === 0
      ? 'nothing differs'
      : `${String(plan.changes.length)} changes, ${String(plan.notApplied.length)} not applied, ${String(plan.quiet.length)} quiet`;
  }, [held, saved]);

  const ordered = [...log].reverse();
  return (
    <Dialog
      opened={opened}
      onClose={close}
      title="Import diagnostics"
      size="lg"
      fixed
      footer={
        <Group justify="flex-end" gap="xs">
          <Button
            variant="default"
            leftSection={<Copy size={ICON} aria-hidden />}
            onClick={() => {
              void navigator.clipboard.writeText(ordered.map(logLine).join('\n'));
            }}
          >
            Copy log
          </Button>
          <Button
            variant="default"
            leftSection={<BookOpen size={ICON} aria-hidden />}
            onClick={readProfileNow}
          >
            Read the profile now
          </Button>
          <Button leftSection={<RefreshCw size={ICON} aria-hidden />} onClick={askMeta}>
            Ask the extension again
          </Button>
        </Group>
      }
    >
      <Stack gap="md">
        <Figures
          label="Import state"
          items={[
            { key: 'answered', label: 'Extension answered', value: answered ? '✔ yes' : '✘ no' },
            { key: 'hash', label: 'Last meta hash', value: meta?.hash ?? '—' },
            {
              key: 'readAt',
              label: 'Extract date',
              value: meta === null || meta.readAt === '' ? '—' : <ExtractDate readAt={meta.readAt} />,
            },
            { key: 'imported', label: 'Imported hash', value: memory?.importedHash ?? '—' },
            { key: 'dismissed', label: 'Dismissed hash', value: memory?.dismissedHash ?? '—' },
            { key: 'origin', label: 'Page origin', value: window.location.origin },
            { key: 'held', label: 'Profile in memory', value: held === null ? '✘ no' : '✔ yes' },
            { key: 'plan', label: 'Plan', value: planText },
          ]}
        />
        <ScrollArea.Autosize mah="18rem" type="auto">
          <Stack gap={2} role="log" aria-label="Message log">
            {ordered.length === 0 && (
              <Text size="xs" c="dimmed">
                No message yet
              </Text>
            )}
            {ordered.map((entry) => (
              <Text key={entry.id} size="xs" ff="monospace" style={{ overflowWrap: 'anywhere' }}>
                {logLine(entry)}
              </Text>
            ))}
          </Stack>
        </ScrollArea.Autosize>
      </Stack>
    </Dialog>
  );
}

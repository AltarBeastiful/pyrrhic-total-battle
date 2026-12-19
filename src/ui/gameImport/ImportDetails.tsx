/**
 * The details window behind the banner's Details button (B-82, ADR-0010): every category the profile touches with
 * its icon, current and new bonus (arrow and sign first, colour second: rule 24), a tick each (all ticked) and the
 * scopes under it. Nothing is folded: every change, gap and quiet line is on screen, the body scrolls. The lines the built-in data cannot place are listed as not applied and never written.
 * One fixed box (rules 3, 22): the window keeps its size whatever the content.
 */
import { Badge, Box, Button, Checkbox, Group, Stack, Text } from '@mantine/core';
import { EyeOff, FlaskConical, Package, PawPrint, Shield, Swords, Trophy, TriangleAlert } from 'lucide-react';
import { useState, type ReactNode } from 'react';

import { pointsOf, signed } from '@/gameImport/figures';
import type { CategoryChange, Figures, ImportPlan } from '@/gameImport/types';

import { Dialog } from '../kit';
import { ChangeItems } from './ChangeItems';
import { ExtractDate } from './ExtractDate';

const ICON = 16;

/** One glyph per category id; a category a later ticket adds without one gets the plain box. */
const ICONS: Record<string, ReactNode> = {
  armyModernization: <Swords size={ICON} aria-hidden />,
  monstersBoost: <PawPrint size={ICON} aria-hidden />,
  hallOfFame: <Trophy size={ICON} aria-hidden />,
  clanTechnologies: <Shield size={ICON} aria-hidden />,
  research: <FlaskConical size={ICON} aria-hidden />,
};

const words = (key: string): string =>
  key
    .replace(/([A-Z])/g, ' $1')
    .toLowerCase()
    .replace(/^./, (c) => c.toUpperCase());

const arrowOf = (delta: number): string => (delta > 0 ? '▲' : delta < 0 ? '▼' : '▬');

/** Each scope that moves: `Army strength  +1 → +3`. */
function scopeLines(change: CategoryChange): { key: string; text: string }[] {
  const lines: { key: string; text: string }[] = [];
  const kinds: [string, keyof Pick<Figures, 'strength' | 'health'>][] = [
    ['strength', 'strength'],
    ['health', 'health'],
  ];
  for (const [kind, field] of kinds) {
    const scopes = new Set([...Object.keys(change.current[field]), ...Object.keys(change.next[field])]);
    for (const scope of scopes) {
      const was = (change.current[field] as Record<string, number | undefined>)[scope] ?? 0;
      const now = (change.next[field] as Record<string, number | undefined>)[scope] ?? 0;
      if (was !== now)
        lines.push({
          key: `${kind}-${scope}`,
          text: `${words(scope)} ${kind}  ${signed(was)} → ${signed(now)}`,
        });
    }
  }
  const specials = new Set([
    ...Object.keys(change.current.special ?? {}),
    ...Object.keys(change.next.special ?? {}),
  ]);
  for (const key of specials) {
    const was = (change.current.special as Record<string, number | undefined> | undefined)?.[key] ?? 0;
    const now = (change.next.special as Record<string, number | undefined> | undefined)?.[key] ?? 0;
    if (was !== now)
      lines.push({ key: `special-${key}`, text: `${words(key)}  ${signed(was)} → ${signed(now)}` });
  }
  return lines;
}

export interface ImportDetailsProps {
  opened: boolean;
  onClose: () => void;
  plan: ImportPlan;
  /** `GameProfile.readAt`: when the extract was read; empty says nothing. */
  readAt?: string;
  /** Applies the ticked categories only. */
  onApply: (only: string[]) => void;
}

export function ImportDetails({ opened, onClose, plan, readAt = '', onApply }: ImportDetailsProps) {
  const [unticked, setUnticked] = useState<ReadonlySet<string>>(new Set());
  const ticked = plan.changes.filter((c) => !unticked.has(c.id)).map((c) => c.id);

  return (
    <Dialog
      opened={opened}
      onClose={onClose}
      title="Game account details"
      size="lg"
      fixed
      footer={
        <Group justify="flex-end" gap="xs">
          <Button variant="default" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={ticked.length === 0}
            onClick={() => {
              onApply(ticked);
            }}
          >
            Apply {ticked.length} of {plan.changes.length}
          </Button>
        </Group>
      }
    >
      <Stack gap="md">
        {readAt !== '' && (
          <Group gap={6}>
            <Text size="xs" c="dimmed">
              Extract
            </Text>
            <ExtractDate readAt={readAt} />
          </Group>
        )}
        <Stack gap="sm">
          {plan.changes.map((change) => {
            const from = pointsOf(change.current);
            const to = pointsOf(change.next);
            const lines = scopeLines(change);
            return (
              <Box key={change.id} data-change={change.id}>
                <Group gap="sm" wrap="nowrap" align="center">
                  <Checkbox
                    aria-label={change.label}
                    checked={!unticked.has(change.id)}
                    onChange={(event) => {
                      const next = new Set(unticked);
                      if (event.currentTarget.checked) next.delete(change.id);
                      else next.add(change.id);
                      setUnticked(next);
                    }}
                  />
                  <span aria-hidden style={{ display: 'inline-flex' }}>
                    {ICONS[change.id] ?? <Package size={ICON} aria-hidden />}
                  </span>
                  <Text size="sm" style={{ flex: 1 }}>
                    {change.label}
                  </Text>
                  <Text size="sm" fw={600} {...(to < from ? { c: 'danger' } : {})}>
                    {arrowOf(to - from)} {signed(from)} → {signed(to)} pts
                  </Text>
                </Group>
                {change.items.length > 0 && (
                  <Box ml={52} mt={4}>
                    <ChangeItems items={change.items} label={change.label} />
                  </Box>
                )}
                {lines.length > 0 && (
                  <Stack gap={2} ml={52} mt={4}>
                    {lines.map((line) => (
                      <Text key={line.key} size="xs" c="dimmed">
                        {line.text}
                      </Text>
                    ))}
                  </Stack>
                )}
              </Box>
            );
          })}
        </Stack>
        {plan.notApplied.length > 0 && (
          <Stack gap={2} role="region" aria-label="Not applied">
            <Group gap="xs">
              <TriangleAlert size={ICON} aria-hidden />
              <Text size="sm" fw={600}>
                Not applied
              </Text>
              <Badge variant="light" color="gray">
                {plan.notApplied.length}
              </Badge>
            </Group>
            <Stack gap={2}>
              <Stack gap={2}>
                {plan.notApplied.map((line, index) => (
                  <Text key={`${line.category}-${String(line.id)}-${index}`} size="xs" c="dimmed">
                    {line.name || `#${String(line.id)}`} ·{' '}
                    {line.reason === 'level'
                      ? 'level beyond the data'
                      : line.reason === 'no scope'
                        ? `${(line.units ?? []).join(' / ')} units, no scope`
                        : 'unknown to the data'}
                  </Text>
                ))}
              </Stack>
            </Stack>
          </Stack>
        )}
        {plan.quiet.length > 0 && (
          <Stack gap={2} role="region" aria-label="No battle effect">
            <Group gap="xs">
              <EyeOff size={ICON} aria-hidden />
              <Text size="sm" fw={600}>
                No battle effect
              </Text>
              <Badge variant="light" color="gray">
                {plan.quiet.length}
              </Badge>
            </Group>
            <Stack gap={2}>
              <Stack gap={2}>
                {plan.quiet.map((line, index) => (
                  <Text key={`${line.category}-${String(line.id)}-${index}`} size="xs" c="dimmed">
                    {line.name || `#${String(line.id)}`}
                    {line.reason === 'other realm' ? ' · other realm' : ''}
                  </Text>
                ))}
              </Stack>
            </Stack>
          </Stack>
        )}
      </Stack>
    </Dialog>
  );
}

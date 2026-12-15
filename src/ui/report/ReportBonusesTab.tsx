/**
 * B-47, B-59, B-60: the Bonuses check, report against Pyrrhic. Read only. Two totals tiles, then a card per unit
 * group, biggest gap first; a card opens onto its units. No sentence: the glyph names the stat, the colour, arrow
 * and sign carry the gap (design rules 20 and 21: one meaning per glyph, colour never alone).
 */
import {
  Badge,
  Box,
  Collapse,
  Divider,
  Group,
  Paper,
  Progress,
  SimpleGrid,
  Stack,
  Text,
  UnstyledButton,
} from '@mantine/core';
import { Check, ChevronDown, ChevronRight, ChevronUp } from 'lucide-react';
import { useState } from 'react';
import type { ReactNode } from 'react';

import { aggregateBonuses } from '@/engine/bonuses';
import type { ReportSection } from '@/report/apply';
import { adaptScenario } from '@/report/apply';
import { compareBonuses, gapLevel, recapBonuses } from '@/report/compare';
import type { GapLevel, RecapGroup, RecapRow, RecapTotal } from '@/report/compare';
import type { BattleReport } from '@/report/parse';
import { resolveSources } from '@/state/derive';
import { selectActiveProfile, selectActiveSetup, useStore } from '@/state/store';
import { Glyph, GLYPHS, GROUP_LABEL, romanTier, tierGround, tierInk } from '../domain';
import type { GlyphKind } from '../domain';

/** The ramps the gap levels wear: within half a point, up to five, past five. */
const LEVEL_COLOR: Record<GapLevel, string> = { same: 'guardsmen', near: 'brass', far: 'danger' };
const MINUS = '−';

/** Pyrrhic's figure as a share of the report's, 0 to 100: the bar's fill against its track. */
export function shareOf(figure: { report: number; pyrrhic: number }): number {
  if (figure.report <= 0) return 0;
  return Math.max(0, Math.min(100, (figure.pyrrhic / figure.report) * 100));
}

const pct = (value: number): string => `${value.toFixed(1)}%`;

/** Report minus Pyrrhic: positive means Pyrrhic gives less, so the arrow points down and the sign is minus. */
function GapChip({ gap, size = 'lg' }: { gap: number; size?: 'md' | 'lg' }) {
  const level = gapLevel(gap);
  const Mark = level === 'same' ? Check : gap > 0 ? ChevronDown : ChevronUp;
  const sign = level === 'same' ? '' : gap > 0 ? MINUS : '+';
  return (
    <Badge
      variant="light"
      color={LEVEL_COLOR[level]}
      size={size}
      leftSection={<Mark size={14} aria-hidden />}
      data-gap-level={level}
    >
      {`${sign}${Math.abs(gap).toFixed(1)}`}
    </Badge>
  );
}

/** The unit as a tier-coloured pill, the way a stack is on the battle summary: glyph, code, numeral. */
function UnitPill({ row }: { row: Pick<RecapRow, 'category' | 'label' | 'tier'> }) {
  const kind: GlyphKind = row.category in GLYPHS ? (row.category as GlyphKind) : 'army';
  return (
    <Group
      gap={6}
      wrap="nowrap"
      w="fit-content"
      px={8}
      py={4}
      style={{ borderRadius: 8, background: tierGround(row.tier) }}
    >
      <Glyph kind={kind} scale={0.85} />
      <Text span fz="0.8125rem" fw={600} c={tierInk(row.tier)}>
        {row.label}
      </Text>
      <Text span fz="0.8125rem" fw={700} c={tierInk(row.tier)}>
        {romanTier(row.tier)}
      </Text>
    </Group>
  );
}

/** The big average gap: arrow, sign and figure in the level's ink (colour never alone, rule 20). */
function GapFigure({ gap }: { gap: number }) {
  const level = gapLevel(gap);
  const Mark = level === 'same' ? Check : gap > 0 ? ChevronDown : ChevronUp;
  const sign = level === 'same' ? '' : gap > 0 ? MINUS : '+';
  return (
    <Group gap={2} wrap="nowrap" style={{ color: `var(--mantine-color-${LEVEL_COLOR[level]}-text)` }}>
      <Mark size={24} aria-hidden />
      <Text span fz="1.75rem" fw={700} lh={1}>
        {`${sign}${Math.abs(gap).toFixed(1)}`}
      </Text>
    </Group>
  );
}

/** Glyph, the average gap, a divider, the worst unit with its own gap; one word of caption each. */
function TotalTile({ glyph, total }: { glyph: GlyphKind; total: RecapTotal }) {
  const level = gapLevel(total.gap);
  const color = LEVEL_COLOR[level];
  return (
    <Paper
      withBorder
      p="md"
      radius="md"
      data-gap-level={level}
      style={{
        borderColor: `var(--mantine-color-${color}-text)`,
        background: `var(--mantine-color-${color}-light)`,
      }}
    >
      <Group gap="md" wrap="nowrap" align="center">
        <Glyph kind={glyph} scale={2} />
        <Stack gap={4}>
          <Text size="sm" c="dimmed" lh={1}>
            avg
          </Text>
          <GapFigure gap={total.gap} />
        </Stack>
        {total.worst.label !== '' && (
          <>
            <Divider orientation="vertical" />
            <Stack gap={4} style={{ minWidth: 0 }}>
              <Text size="sm" c="dimmed" lh={1}>
                worst
              </Text>
              <Group gap={6} wrap="wrap">
                <UnitPill row={{ category: '', ...total.worst }} />
                <GapChip gap={total.worst.gap} size="md" />
              </Group>
            </Stack>
          </>
        )}
      </Group>
    </Paper>
  );
}

function StatLine({ glyph, figure }: { glyph: GlyphKind; figure: RecapGroup['strength'] }) {
  const color = LEVEL_COLOR[gapLevel(figure.gap)];
  return (
    <Group gap="sm" wrap="nowrap">
      <Glyph kind={glyph} scale={1.2} />
      <Text
        size="sm"
        c="dimmed"
        w={{ base: 126, sm: 150 }}
        style={{ whiteSpace: 'nowrap' }}
      >{`${pct(figure.report)} → ${pct(figure.pyrrhic)}`}</Text>
      <Progress
        flex={1}
        size="md"
        color={color}
        value={shareOf(figure)}
        data-share={shareOf(figure).toFixed(1)}
        aria-hidden
      />
      <GapChip gap={figure.gap} />
    </Group>
  );
}

function UnitLine({ row }: { row: RecapRow }) {
  const hasEpic = row.reportEpicStrength > 0 && row.epicStrength > 0;
  return (
    <Box
      component="li"
      aria-label={`${row.name}, ${row.label} ${romanTier(row.tier)}`}
      data-flat={row.flat}
      p={6}
      style={{ opacity: row.flat ? 0.5 : 1, listStyle: 'none', borderRadius: 8 }}
    >
      <Group justify="space-between" wrap="nowrap">
        <UnitPill row={row} />
        <Group gap="sm" wrap="nowrap">
          <Group gap={4} wrap="nowrap" title="Strength">
            <Glyph kind="strength" scale={0.9} />
            <GapChip gap={row.strength.gap} size="md" />
          </Group>
          <Group gap={4} wrap="nowrap" title="Health">
            <Glyph kind="health" scale={0.9} />
            <GapChip gap={row.health.gap} size="md" />
          </Group>
        </Group>
      </Group>
      {hasEpic && (
        <Group
          gap={6}
          mt={4}
          wrap="nowrap"
          role="img"
          aria-label={`report ${pct(row.reportEpicStrength)}, Pyrrhic ${pct(row.epicStrength)} of it only against epic monsters`}
        >
          <Glyph kind="epicMonster" scale={0.85} />
          <Text
            size="xs"
            c="dimmed"
            aria-hidden
          >{`${pct(row.reportEpicStrength)} → ${pct(row.epicStrength)}`}</Text>
        </Group>
      )}
    </Box>
  );
}

function GroupHead({ group, trailing }: { group: RecapGroup; trailing?: ReactNode }) {
  return (
    <Group gap="sm" wrap="nowrap">
      <Glyph kind={group.family} scale={1.4} />
      <Text fw={700}>{GROUP_LABEL[group.family]}</Text>
      <Text size="sm" c="dimmed">
        {group.units}
      </Text>
      <Box ml="auto">{trailing}</Box>
    </Group>
  );
}

function GroupCard({ group }: { group: RecapGroup }) {
  const [open, setOpen] = useState(false);
  const worst = Math.max(Math.abs(group.strength.gap), Math.abs(group.health.gap));
  const edge = LEVEL_COLOR[gapLevel(worst)];
  if (group.flat) {
    return (
      <Paper withBorder p="sm" radius="md" data-group={group.family} data-flat style={{ opacity: 0.6 }}>
        <GroupHead
          group={group}
          trailing={
            <Group gap="xs" wrap="nowrap">
              <Glyph kind="strength" scale={0.9} />
              <GapChip gap={group.strength.gap} size="md" />
              <Glyph kind="health" scale={0.9} />
              <GapChip gap={group.health.gap} size="md" />
            </Group>
          }
        />
      </Paper>
    );
  }
  return (
    <Paper
      withBorder
      radius="md"
      data-group={group.family}
      style={{ borderColor: `var(--mantine-color-${edge}-text)`, overflow: 'hidden' }}
    >
      <UnstyledButton
        w="100%"
        p="md"
        aria-expanded={open}
        aria-label={GROUP_LABEL[group.family]}
        onClick={() => {
          setOpen(!open);
        }}
      >
        <Stack gap="xs">
          <GroupHead
            group={group}
            trailing={open ? <ChevronDown size={18} aria-hidden /> : <ChevronRight size={18} aria-hidden />}
          />
          <StatLine glyph="strength" figure={group.strength} />
          <StatLine glyph="health" figure={group.health} />
        </Stack>
      </UnstyledButton>
      <Collapse expanded={open}>
        <Stack
          component="ul"
          gap={2}
          m={0}
          p="xs"
          aria-label={`${GROUP_LABEL[group.family]} units`}
          style={{ borderTop: '1px solid var(--mantine-color-default-border)' }}
        >
          {group.rows.map((row, index) => (
            <UnitLine key={`${String(row.unitId)}-${String(index)}`} row={row} />
          ))}
        </Stack>
      </Collapse>
    </Paper>
  );
}

export function ReportBonusesTab({
  report,
  ticked,
}: {
  report: BattleReport;
  ticked: ReadonlySet<ReportSection>;
}) {
  const profile = useStore(selectActiveProfile);
  const setup = useStore(selectActiveSetup);
  if (profile === undefined || setup === undefined) return null;
  const adapted = adaptScenario(report, profile, setup, ticked);
  const totals = aggregateBonuses(
    resolveSources(
      { ...profile, sources: adapted.sources },
      { ...setup, marchType: adapted.marchType, active: adapted.active },
    ),
  );
  const recap = recapBonuses(compareBonuses(report.unitBonuses, totals, adapted.marchType === 'epic'));
  return (
    <Stack gap="md">
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
        <TotalTile glyph="strength" total={recap.totals.strength} />
        <TotalTile glyph="health" total={recap.totals.health} />
      </SimpleGrid>
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md" style={{ alignItems: 'start' }}>
        {recap.groups.map((group) => (
          <GroupCard key={group.family} group={group} />
        ))}
      </SimpleGrid>
    </Stack>
  );
}

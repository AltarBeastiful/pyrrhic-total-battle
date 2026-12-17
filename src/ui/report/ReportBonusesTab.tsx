/**
 * B-47, B-59, B-60, B-64: the Bonuses check, report against Pyrrhic. Read only. Two totals tiles, then a card per
 * unit group, biggest gap first; a card opens onto its units. Every figure is Pyrrhic as a share of the report, so
 * under 100 % means weaker: the arrow, the colour and the bar carry it, there is no minus sign. The raw figures sit
 * in a tooltip, ordered by one Report -> Pyrrhic legend. Against an epic monster, strength against epic monsters
 * is a third metric of its own (B-69), its glyph beside the strength one. No sentence: the glyph names the stat
 * (design rules 20 and 21: one meaning per glyph, colour never alone; 24: compact lines).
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
  Table,
  Text,
  Tooltip,
  UnstyledButton,
} from '@mantine/core';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  FileText,
  TriangleAlert,
} from 'lucide-react';
import { useState } from 'react';
import type { ReactNode } from 'react';

import { aggregateBonuses } from '@/engine/bonuses';
import type { ReportSection } from '@/report/apply';
import { adaptScenario, isEpicTarget } from '@/report/apply';
import { biggestGap, compareBonuses, gapLevel, METRICS, recapBonuses, shareOf } from '@/report/compare';
import type {
  Figures,
  GapLevel,
  Metric,
  RecapFigure,
  RecapGroup,
  RecapLine,
  RecapRow,
  RecapTotal,
} from '@/report/compare';
import { recapBySource } from '@/report/sources';
import type { SourceCategory, SourceRow } from '@/report/sources';
import type { BattleReport } from '@/report/parse';
import { resolveSources } from '@/state/derive';
import { selectActiveProfile, selectActiveSetup, useStore } from '@/state/store';
import { Glyph, GLYPHS, GROUP_LABEL, romanTier, tierGround, tierInk } from '../domain';
import type { GlyphKind } from '../domain';

/** The ramps the gap levels wear: within half a point, up to five, past five. */
const LEVEL_COLOR: Record<GapLevel, string> = { same: 'guardsmen', near: 'brass', far: 'danger' };

/** The bar's fill: Pyrrhic as a share of the report, capped at the track (the chip carries what is past it). */
export function barOf(figure: { share: number }): number {
  return Math.max(0, Math.min(100, figure.share));
}

const pct = (value: number): string => `${value.toFixed(1)}%`;

/** "63 %"; a share near 100 but not on it keeps a decimal so a small gap never reads as none. */
export function shareText(share: number): string {
  const off = Math.abs(share - 100);
  const near = off >= 0.05 && off < 1 && Math.round(share) === 100;
  return `${near ? share.toFixed(1) : String(Math.round(share))} %`;
}

/** The raw figures for a tooltip and the unit rows; the order is Report then Pyrrhic (see the legend). */
const raw = (figure: { report: number; pyrrhic: number }): string =>
  `${pct(figure.report)} → ${pct(figure.pyrrhic)}`;

/** The glyphs that name a metric; strength against epic monsters is the pair, never colour alone. */
function MetricGlyph({ metric, scale }: { metric: Metric; scale: number }) {
  if (metric !== 'epic') return <Glyph kind={metric} scale={scale} />;
  return (
    <Box
      component="span"
      role="img"
      aria-label="strength against epic monsters"
      style={{ whiteSpace: 'nowrap', flexShrink: 0 }}
    >
      <Glyph kind="strength" scale={scale} />
      <Glyph kind="epicMonster" scale={scale} />
    </Box>
  );
}

/** A tooltip's line: the metric's glyphs, then report and Pyrrhic. */
function RawFigures({ metric, figure }: { metric: Metric; figure: RecapFigure }) {
  return (
    <Group gap={6} wrap="nowrap">
      <MetricGlyph metric={metric} scale={1} />
      <span>{raw(figure)}</span>
    </Group>
  );
}

/** The metrics a row, line or group carries, with their figures. */
const carried = (figures: Figures): { metric: Metric; figure: RecapFigure }[] =>
  METRICS.flatMap((metric) => {
    const figure = figures[metric];
    return figure === null ? [] : [{ metric, figure }];
  });

/** The arrow: a tick when level, down when Pyrrhic is weaker, up when stronger. */
function ShareMark({ level, share, size }: { level: GapLevel; share: number; size: number }) {
  if (level === 'same') return <Check size={size} aria-hidden />;
  return share < 100 ? <ChevronDown size={size} aria-hidden /> : <ChevronUp size={size} aria-hidden />;
}

/** Pyrrhic as a share of the report: arrow (down means weaker), figure, level colour; no sign (rules 20, 21). */
function ShareChip({ figure, size = 'lg' }: { figure: { gap: number; share: number }; size?: 'md' | 'lg' }) {
  const level = gapLevel(figure.gap);
  return (
    <Badge
      variant="light"
      color={LEVEL_COLOR[level]}
      size={size}
      miw={size === 'lg' ? 72 : undefined}
      style={{ flexShrink: 0 }}
      leftSection={<ShareMark level={level} share={figure.share} size={14} />}
      data-gap-level={level}
      data-share-text={shareText(figure.share)}
    >
      {shareText(figure.share)}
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

/** The big average share: arrow and figure in the level's ink (colour never alone, rule 20). */
function ShareFigure({ total }: { total: RecapTotal }) {
  const level = gapLevel(total.gap);
  return (
    <Group gap={2} wrap="nowrap" style={{ color: `var(--mantine-color-${LEVEL_COLOR[level]}-text)` }}>
      <ShareMark level={level} share={total.share} size={24} />
      <Text
        span
        fz="1.75rem"
        fw={700}
        lh={1}
        style={{ whiteSpace: 'nowrap' }}
        data-share-text={shareText(total.share)}
      >
        {shareText(total.share)}
      </Text>
    </Group>
  );
}

/** Glyph, the average share, a divider, the worst unit with its own share; one word of caption each. */
function TotalTile({ metric, total }: { metric: Metric; total: RecapTotal }) {
  const level = gapLevel(total.gap);
  const color = LEVEL_COLOR[level];
  return (
    <Paper
      withBorder
      p="md"
      radius="md"
      data-gap-level={level}
      data-tile={metric}
      style={{
        borderColor: `var(--mantine-color-${color}-text)`,
        background: `var(--mantine-color-${color}-light)`,
      }}
    >
      <Group gap="sm" wrap="nowrap" align="center">
        <MetricGlyph metric={metric} scale={metric === 'epic' ? 1.5 : 2} />
        <Stack gap={4}>
          <Text size="sm" c="dimmed" lh={1}>
            avg
          </Text>
          <ShareFigure total={total} />
        </Stack>
        {/* A level metric has no worst unit to name. */}
        {total.worst.label !== '' && gapLevel(total.worst.gap) !== 'same' && (
          <>
            <Divider orientation="vertical" />
            <Stack gap={4} style={{ minWidth: 0 }}>
              <Text size="sm" c="dimmed" lh={1}>
                worst
              </Text>
              <Group gap={6} wrap="wrap">
                <UnitPill row={total.worst} />
                <ShareChip figure={total.worst} size="md" />
              </Group>
            </Stack>
          </>
        )}
      </Group>
    </Paper>
  );
}

/** The one legend: which side of an arrow is which, for every raw figure below (rule 21: icons over words). */
function Legend() {
  return (
    <Group gap={6} wrap="nowrap" c="dimmed" fz="xs" role="img" aria-label="Report, then Pyrrhic" data-legend>
      <FileText size={14} aria-hidden />
      <Text span size="xs">
        Report
      </Text>
      <ArrowRight size={14} aria-hidden />
      <Text span size="xs">
        Pyrrhic
      </Text>
    </Group>
  );
}

/** Glyph, bar, share: the whole line; the raw figures wait in the tooltip. */
function StatLine({ metric, figure }: { metric: Metric; figure: RecapFigure }) {
  const color = LEVEL_COLOR[gapLevel(figure.gap)];
  return (
    <Tooltip
      label={<RawFigures metric={metric} figure={figure} />}
      events={{ hover: true, focus: true, touch: true }}
      position="top-start"
    >
      <Group gap="sm" wrap="nowrap" mih={28} data-metric={metric}>
        <Box w="2.8em" style={{ flexShrink: 0 }}>
          <MetricGlyph metric={metric} scale={1.1} />
        </Box>
        <Progress
          flex={1}
          size="md"
          color={color}
          value={barOf(figure)}
          data-share={barOf(figure).toFixed(1)}
          aria-hidden
        />
        <ShareChip figure={figure} />
      </Group>
    </Tooltip>
  );
}

/** B-65: one chip with its glyph; the raw figures wait in the tooltip. */
function LineStat({ metric, figure }: { metric: Metric; figure: RecapFigure }) {
  return (
    <Tooltip
      label={<RawFigures metric={metric} figure={figure} />}
      events={{ hover: true, focus: true, touch: true }}
      position="top"
    >
      <Group gap={4} wrap="nowrap" data-metric={metric}>
        <MetricGlyph metric={metric} scale={0.9} />
        <ShareChip figure={figure} size="md" />
      </Group>
    </Tooltip>
  );
}

/** The tiers a line carries as numerals, each in its tier ink: "I-IV" when they run on, else a list. */
function TierRange({ tiers }: { tiers: readonly number[] }) {
  const first = tiers[0]!;
  const last = tiers[tiers.length - 1]!;
  const run = tiers.length > 2 && last - first === tiers.length - 1;
  const shown = run ? [first, last] : tiers;
  return (
    <Text span fz="0.8125rem" fw={700} style={{ whiteSpace: 'nowrap' }}>
      {shown.map((tier, index) => (
        <Text key={tier} span inherit c={tierInk(tier)}>
          {index > 0 && (
            <Text span inherit c="dimmed">
              {run ? '\u2013' : ' '}
            </Text>
          )}
          {romanTier(tier)}
        </Text>
      ))}
    </Text>
  );
}

/** One line of about 28 px: pill with the tier range, a chip per metric; the chips wrap under it when narrow. */
function UnitLine({ line }: { line: RecapLine }) {
  const kind: GlyphKind = line.category in GLYPHS ? (line.category as GlyphKind) : 'army';
  const tiers = line.tiers.map(romanTier).join(' ');
  return (
    <Box
      component="li"
      aria-label={`${line.label} ${tiers}`}
      data-flat={line.flat}
      data-tiers={line.tiers.join(',')}
      px={6}
      py={2}
      style={{ opacity: line.flat ? 0.5 : 1, listStyle: 'none', borderRadius: 8 }}
    >
      <Group justify="space-between" gap="xs" wrap="wrap" mih={28}>
        <Group
          gap={6}
          wrap="nowrap"
          px={8}
          py={2}
          style={{ borderRadius: 8, background: tierGround(line.tiers[0]!) }}
        >
          <Glyph kind={kind} scale={0.85} />
          <Text span fz="0.8125rem" fw={600} c={tierInk(line.tiers[0]!)}>
            {line.label}
          </Text>
          <TierRange tiers={line.tiers} />
        </Group>
        <Group gap={8} wrap="wrap" justify="flex-end" ml="auto">
          {carried(line).map(({ metric, figure }) => (
            <LineStat key={metric} metric={metric} figure={figure} />
          ))}
        </Group>
      </Group>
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
  const edge = LEVEL_COLOR[gapLevel(biggestGap(group))];
  if (group.flat) {
    return (
      <Paper withBorder p="sm" radius="md" data-group={group.family} data-flat style={{ opacity: 0.6 }}>
        <GroupHead group={group} />
        <Group gap="xs" wrap="wrap" justify="flex-end" mt={4}>
          {carried(group).map(({ metric, figure }) => (
            <LineStat key={metric} metric={metric} figure={figure} />
          ))}
        </Group>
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
          {carried(group).map(({ metric, figure }) => (
            <StatLine key={metric} metric={metric} figure={figure} />
          ))}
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
          {group.lines.map((line) => (
            <UnitLine
              key={`${line.label}-${line.tiers.join('')}-${String(line.strength.report)}`}
              line={line}
            />
          ))}
        </Stack>
      </Collapse>
    </Paper>
  );
}

const CATEGORY_LABEL: Record<SourceCategory, string> = {
  captains: 'Captains',
  artifacts: 'Artifacts',
  equipment: 'Equipment',
  research: 'Research and talents',
  other: 'VIP, clan, titles, other',
};

/** One side's figure of a source; a side with nothing is a dash and a warning, never 0 %. */
function SideFigure({ value, missing }: { value: number | null; missing: string }) {
  if (value !== null) return <>{pct(value)}</>;
  return (
    <Group gap={4} wrap="nowrap" justify="flex-end" c="var(--mantine-color-brass-text)">
      <Box component="span" role="img" aria-label={missing} style={{ display: 'inline-flex' }}>
        <TriangleAlert size={14} aria-hidden />
      </Box>
      <span aria-hidden>{'\u2013'}</span>
    </Group>
  );
}

/** One category: a line per metric; its name opens the entries behind both sides. */
function SourceBody({ row }: { row: SourceRow }) {
  const [open, setOpen] = useState(false);
  const metrics = METRICS.flatMap((metric) => {
    const figure = row[metric];
    return figure === null ? [] : [{ metric, figure }];
  });
  return (
    <Table.Tbody data-category={row.category}>
      <Table.Tr>
        <Table.Th colSpan={4} fw={600}>
          <UnstyledButton
            aria-expanded={open}
            onClick={() => {
              setOpen(!open);
            }}
            fz="inherit"
            fw="inherit"
          >
            <Group gap={4} wrap="nowrap">
              {open ? <ChevronDown size={14} aria-hidden /> : <ChevronRight size={14} aria-hidden />}
              {CATEGORY_LABEL[row.category]}
            </Group>
          </UnstyledButton>
        </Table.Th>
      </Table.Tr>
      {metrics.map(({ metric, figure: { report, pyrrhic } }) => {
        const both =
          report === null || pyrrhic === null
            ? null
            : { gap: report - pyrrhic, share: shareOf({ report, pyrrhic }) };
        return (
          <Table.Tr key={metric} data-metric={metric}>
            <Table.Td pl={24}>
              <MetricGlyph metric={metric} scale={0.9} />
            </Table.Td>
            <Table.Td ta="right">
              <SideFigure value={report} missing="Not in the report" />
            </Table.Td>
            <Table.Td ta="right">
              <SideFigure value={pyrrhic} missing="Not in Pyrrhic" />
            </Table.Td>
            <Table.Td ta="right">{both !== null && <ShareChip figure={both} size="md" />}</Table.Td>
          </Table.Tr>
        );
      })}
      {open && (
        <Table.Tr>
          <Table.Td colSpan={4}>
            <SimpleGrid cols={2} spacing="xs">
              {(['report', 'pyrrhic'] as const).map((side) => (
                <Stack key={side} gap={2}>
                  <Text size="sm" c="dimmed">
                    {side === 'report' ? 'Report' : 'Pyrrhic'}
                  </Text>
                  {row.names[side].map((name) => (
                    <Text key={name} size="sm">
                      {name}
                    </Text>
                  ))}
                  {row.names[side].length === 0 && <Text size="sm">{'\u2013'}</Text>}
                </Stack>
              ))}
            </SimpleGrid>
          </Table.Td>
        </Table.Tr>
      )}
    </Table.Tbody>
  );
}

/** B-70: what is being compared, source by source. */
function BySource({ rows }: { rows: readonly SourceRow[] }) {
  return (
    <Paper withBorder radius="md" px={4} py={4} maw={570}>
      <Table aria-label="By source" fz="0.8125rem" horizontalSpacing={4} verticalSpacing={2}>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>By source</Table.Th>
            <Table.Th ta="right">Report</Table.Th>
            <Table.Th ta="right">Pyrrhic</Table.Th>
            <Table.Th />
          </Table.Tr>
        </Table.Thead>
        {rows.map((row) => (
          <SourceBody key={row.category} row={row} />
        ))}
      </Table>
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
  const sourcesOn = (marchType: typeof adapted.marchType) =>
    resolveSources({ ...profile, sources: adapted.sources }, { ...setup, marchType, active: adapted.active });
  // B-69: against an epic monster the epic figure is read as on an epic march, whatever is ticked or saved.
  const plain = sourcesOn(adapted.marchType);
  const epic = isEpicTarget(report.target.name) ? sourcesOn('epic') : null;
  const recap = recapBonuses(
    compareBonuses(report.unitBonuses, aggregateBonuses(plain), epic && aggregateBonuses(epic)),
  );
  return (
    <Stack gap="md">
      <SimpleGrid cols={{ base: 1, sm: recap.totals.epic === null ? 2 : 3 }} spacing="md">
        {METRICS.map((metric) => {
          const total = recap.totals[metric];
          return total === null ? null : <TotalTile key={metric} metric={metric} total={total} />;
        })}
      </SimpleGrid>
      <BySource rows={recapBySource(report, plain, epic)} />
      <Legend />
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md" style={{ alignItems: 'start' }}>
        {recap.groups.map((group) => (
          <GroupCard key={group.family} group={group} />
        ))}
      </SimpleGrid>
    </Stack>
  );
}

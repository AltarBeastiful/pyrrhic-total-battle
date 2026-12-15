/**
 * B-47, B-59, B-60, B-64: the Bonuses check, report against Pyrrhic. Read only. Two totals tiles, then a card per
 * unit group, biggest gap first; a card opens onto its units. Every figure is Pyrrhic as a share of the report, so
 * under 100 % means weaker: the arrow, the colour and the bar carry it, there is no minus sign. The raw figures sit
 * in a tooltip and the unit rows, ordered by one Report -> Pyrrhic legend. No sentence: the glyph names the stat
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
  Text,
  Tooltip,
  UnstyledButton,
} from '@mantine/core';
import { ArrowRight, Check, ChevronDown, ChevronRight, ChevronUp, FileText } from 'lucide-react';
import { useState } from 'react';
import type { ReactNode } from 'react';

import { aggregateBonuses } from '@/engine/bonuses';
import type { ReportSection } from '@/report/apply';
import { adaptScenario } from '@/report/apply';
import { compareBonuses, gapLevel, recapBonuses } from '@/report/compare';
import type { GapLevel, RecapFigure, RecapGroup, RecapLine, RecapRow, RecapTotal } from '@/report/compare';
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

/** "63 %"; a share within a point of 100 keeps a decimal so a small gap never reads as none. */
export function shareText(share: number): string {
  const near = Math.abs(share - 100) < 1 && Math.round(share) === 100;
  return `${near ? share.toFixed(1) : String(Math.round(share))} %`;
}

/** The raw figures for a tooltip and the unit rows; the order is Report then Pyrrhic (see the legend). */
const raw = (figure: { report: number; pyrrhic: number }): string =>
  `${pct(figure.report)} → ${pct(figure.pyrrhic)}`;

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
          <ShareFigure total={total} />
        </Stack>
        {total.worst.label !== '' && (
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
function StatLine({ glyph, figure }: { glyph: GlyphKind; figure: RecapGroup['strength'] }) {
  const color = LEVEL_COLOR[gapLevel(figure.gap)];
  return (
    <Tooltip label={raw(figure)} events={{ hover: true, focus: true, touch: true }} position="top-start">
      <Group gap="sm" wrap="nowrap" mih={28}>
        <Glyph kind={glyph} scale={1.2} />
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
function LineStat({ glyph, figure, epic }: { glyph: GlyphKind; figure: RecapFigure; epic?: boolean }) {
  return (
    <Tooltip label={raw(figure)} events={{ hover: true, focus: true, touch: true }} position="top">
      <Group gap={4} wrap="nowrap">
        <Glyph kind={glyph} scale={0.9} />
        <ShareChip figure={figure} size="md" />
        {epic === true && (
          <span role="img" aria-label="epic monsters differ" data-epic>
            <Glyph kind="epicMonster" scale={0.85} />
          </span>
        )}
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

/** One line of about 28 px: pill with the tier range, strength chip, health chip (rule 24). */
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
      <Group justify="space-between" gap="xs" wrap="nowrap" mih={28}>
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
        <Group gap="xs" wrap="nowrap">
          <LineStat glyph="strength" figure={line.strength} epic={line.epic} />
          <LineStat glyph="health" figure={line.health} />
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
              <ShareChip figure={group.strength} size="md" />
              <Glyph kind="health" scale={0.9} />
              <ShareChip figure={group.health} size="md" />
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
      <Legend />
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md" style={{ alignItems: 'start' }}>
        {recap.groups.map((group) => (
          <GroupCard key={group.family} group={group} />
        ))}
      </SimpleGrid>
    </Stack>
  );
}

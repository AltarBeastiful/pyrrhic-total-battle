/** B-47, B-58, B-59: the Battle order check, who gets hit first and who strikes first. Read only. */
import { Badge, Box, Group, Stack, Table, Text, UnstyledButton } from '@mantine/core';
import { ArrowRight, Check } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import type { ReportSection } from '@/report/apply';
import { adaptScenario } from '@/report/apply';
import { unitNamed } from '@/report/names';
import { compareHitOrder, compareOrder, placements } from '@/report/order';
import type { Placement } from '@/report/order';
import type { OrderComparison } from '@/report/order';
import type { BattleReport } from '@/report/parse';
import { buildStackRequest } from '@/state/derive';
import { selectActiveProfile, selectActiveSetup, useStore } from '@/state/store';
import { Glyph, StackPill, tierInk } from '@/ui/domain';
import { useMediaQuery } from '@/ui/shell/useMediaQuery';

const PHONE = '(max-width: 520px)';

function OrderTable({ comparison }: { comparison: OrderComparison }) {
  return (
    <Table>
      <Table.Thead>
        <Table.Tr>
          <Table.Th>#</Table.Th>
          <Table.Th>Report</Table.Th>
          <Table.Th>Pyrrhic</Table.Th>
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {comparison.rows.map((row) => (
          <Table.Tr key={row.position} {...(row.same ? {} : { bg: 'var(--mantine-color-warning-light)' })}>
            <Table.Td>{row.position}</Table.Td>
            <Table.Td>
              {row.report}
              {row.wiped === true && (
                <>
                  {' '}
                  <Badge size="xs" variant="light" color="gray">
                    wiped
                  </Badge>
                </>
              )}
            </Table.Td>
            <Table.Td>{row.pyrrhic}</Table.Td>
          </Table.Tr>
        ))}
      </Table.Tbody>
    </Table>
  );
}

/** One row is a 56 px pill and an 8 px gap; the lines are drawn against this pitch. */
const ROW = 56;
const GAP = 8;
const PITCH = ROW + GAP;
const centre = (index: number): number => ROW / 2 + index * PITCH;

interface Stackable {
  name: string;
  count: number;
}

/** The report's stack as the battle summary draws it: the same tier pill, read only. */
function Pill({ stack, tier }: { stack: Stackable; tier: ReturnType<typeof unitNamed> }) {
  if (tier === undefined)
    return (
      <Box
        px="sm"
        style={{
          display: 'flex',
          alignItems: 'center',
          minHeight: ROW,
          border: '1px dashed var(--mantine-color-dimmed)',
          borderRadius: '0.625rem',
        }}
      >
        <Text size="sm" c="dimmed">
          {stack.name}
        </Text>
      </Box>
    );
  return <StackPill unit={tier} count={stack.count} readOnly large />;
}

/**
 * B-61: the hit order as a board, the report's on the left and Pyrrhic's on the right, one curved line per
 * stack in one SVG between them. Hover, keyboard focus and a tap (pins) all highlight a stack on both sides
 * and fade the rest. Rules 20, 21, 24 (tier hue, glyph, colour never alone: the badge and the line carry the
 * same shift), 23 (the app's own pill, no hand-drawn card).
 */
function HitBoard({ report, comparison }: { report: BattleReport; comparison: OrderComparison }) {
  const phone = useMediaQuery(PHONE);
  const [hover, setHover] = useState<string | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);
  const focus = pinned ?? hover;
  const places = placements(comparison);
  const byPyrrhic = [...places].sort((a, b) => a.pyrrhic - b.pyrrhic);
  // B-62: a skull on every row of a loss says nothing; it only tells the dead from the survivors.
  const someStand = comparison.rows.some((row) => row.wiped !== true);
  const wiped = new Set(
    someStand ? comparison.rows.filter((row) => row.wiped === true).map((row) => row.report) : [],
  );
  const board = useRef<HTMLDivElement>(null);
  // A tap pins a stack; its far end may be 25 rows away, so bring the Pyrrhic side's pill into view.
  useEffect(() => {
    if (pinned === null) return;
    const target = board.current?.querySelector(`[data-side="pyrrhic"][data-stack="${CSS.escape(pinned)}"]`);
    target?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  }, [pinned]);
  const stackOf = (name: string): Stackable => ({
    name,
    count: report.unitBonuses.find((bonus) => bonus.name === name)?.count ?? 0,
  });
  const height = places.length * PITCH - GAP;

  const item = (place: Placement, side: 'report' | 'pyrrhic') => {
    const unit = unitNamed(place.name);
    const on = focus === place.name;
    const dim = focus !== null && !on;
    const moved = place.shift !== 0;
    const at = side === 'report' ? place.report : place.pyrrhic;
    const ink = unit === undefined ? 'var(--mantine-color-dimmed)' : tierInk(unit.tier);
    const word = side === 'report' ? 'Report' : 'Pyrrhic';
    const shiftWord =
      place.shift === 0
        ? 'same place'
        : `${String(Math.abs(place.shift))} ${place.shift > 0 ? 'later' : 'earlier'}`;
    return (
      <UnstyledButton
        key={place.name}
        aria-label={`${word} place ${String(at)}: ${place.name}${side === 'pyrrhic' ? `, ${shiftWord}` : ''}`}
        aria-pressed={pinned === place.name}
        data-side={side}
        data-stack={place.name}
        {...(on ? { 'data-on': 'true' } : {})}
        {...(dim ? { 'data-dim': 'true' } : {})}
        onMouseEnter={() => setHover(place.name)}
        onMouseLeave={() => setHover(null)}
        onFocus={() => setHover(place.name)}
        onBlur={() => setHover(null)}
        onClick={() => setPinned(pinned === place.name ? null : place.name)}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: phone ? 4 : 8,
          height: ROW,
          borderRadius: '0.75rem',
          outlineOffset: 2,
          outline: on ? `2px solid ${ink}` : 'none',
          boxShadow: moved && !on && !dim ? '0 0 0 3px var(--mantine-color-warning-light)' : 'none',
        }}
      >
        <Text span size="sm" fw={700} c="dimmed" w={phone ? '1rem' : '1.5rem'} ta="right">
          {at}
        </Text>
        <Box style={{ display: 'grid', flex: 1, minWidth: 0, gridTemplateColumns: 'minmax(0, 1fr)' }}>
          <Pill stack={stackOf(place.name)} tier={unit} />
        </Box>
        {side === 'report' && wiped.has(place.name) && <Glyph kind="monsters" label="wiped" />}
        {on && (
          <Badge
            size="md"
            variant="filled"
            color="dark"
            aria-label={`${side === 'report' ? 'Pyrrhic' : 'Report'} place ${String(side === 'report' ? place.pyrrhic : place.report)}`}
            style={{ flex: '0 0 auto', paddingInline: phone ? 6 : undefined }}
          >
            {`${side === 'report' ? '→' : '←'} ${String(side === 'report' ? place.pyrrhic : place.report)}`}
          </Badge>
        )}
        {side === 'pyrrhic' && (
          <Badge
            size="md"
            variant="light"
            color={moved ? 'warning' : 'gray'}
            style={{
              flex: '0 0 auto',
              minWidth: phone ? 0 : '3.25rem',
              paddingInline: phone ? 6 : undefined,
            }}
          >
            {moved ? `${place.shift > 0 ? '▼' : '▲'} ${String(Math.abs(place.shift))}` : '='}
          </Badge>
        )}
      </UnstyledButton>
    );
  };

  return (
    <Box
      ref={board}
      style={{
        display: 'grid',
        gridTemplateColumns: `minmax(0, 1fr) ${phone ? '1.5rem' : '3.5rem'} minmax(0, 1fr)`,
        rowGap: 8,
      }}
    >
      <Text size="sm" fw={600} c="dimmed">
        Report
      </Text>
      <span />
      <Text size="sm" fw={600} c="dimmed">
        Pyrrhic
      </Text>
      <Stack gap={GAP}>{places.map((place) => item(place, 'report'))}</Stack>
      <svg
        viewBox={`0 0 100 ${String(height)}`}
        preserveAspectRatio="none"
        width="100%"
        height={height}
        aria-hidden
        style={{ pointerEvents: 'none', overflow: 'visible' }}
      >
        {places.map((place) => {
          const y1 = centre(place.report - 1);
          const y2 = centre(place.pyrrhic - 1);
          const unit = unitNamed(place.name);
          const on = focus === place.name;
          const dim = focus !== null && !on;
          return (
            <path
              key={place.name}
              data-line={place.name}
              {...(on ? { 'data-on': 'true' } : {})}
              d={`M0,${String(y1)} C50,${String(y1)} 50,${String(y2)} 100,${String(y2)}`}
              fill="none"
              stroke={
                on
                  ? unit === undefined
                    ? 'var(--mantine-color-dimmed)'
                    : tierInk(unit.tier)
                  : place.shift !== 0
                    ? 'var(--mantine-color-warning-filled)'
                    : 'var(--mantine-color-dimmed)'
              }
              strokeWidth={on ? 4 : place.shift !== 0 ? 2 : 1.5}
              strokeOpacity={dim ? 0.12 : on ? 1 : 0.5}
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          );
        })}
      </svg>
      <Stack gap={GAP}>{byPyrrhic.map((place) => item(place, 'pyrrhic'))}</Stack>
    </Box>
  );
}

/** The first stack the two orders disagree on, as the two pills it sits between. */
function FirstDifference({ report, comparison }: { report: BattleReport; comparison: OrderComparison }) {
  const first = comparison.first;
  const moved = comparison.rows.filter((row) => !row.same).length;
  if (first === null)
    return (
      <Group gap="xs" aria-label="Same order">
        <Check size={16} aria-hidden />
        <Text size="sm" fw={600}>
          =
        </Text>
      </Group>
    );
  const count = (name: string) => report.unitBonuses.find((bonus) => bonus.name === name)?.count ?? 0;
  const pill = (name: string) => {
    const unit = unitNamed(name);
    return (
      <Box w="9rem">
        <Pill stack={{ name, count: count(name) }} tier={unit} />
      </Box>
    );
  };
  return (
    <Group gap="sm" wrap="wrap">
      <Text size="sm" fw={700} c="warning">
        {`#${String(first.position)}`}
      </Text>
      {pill(first.report)}
      <ArrowRight size={16} aria-label="Pyrrhic" />
      {pill(first.pyrrhic)}
      <Badge size="md" variant="light" color="warning" style={{ marginLeft: 'auto' }}>
        {`${String(moved)} / ${String(comparison.rows.length)}`}
      </Badge>
    </Group>
  );
}

export function ReportOrderTab({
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
  const request = buildStackRequest(
    { ...profile, sources: adapted.sources, troops: adapted.troops },
    { ...setup, marchType: adapted.marchType, active: adapted.active },
  );
  const hits = compareHitOrder(report, request);
  const strikes = compareOrder(report, request);
  return (
    <Stack gap="md">
      <Stack gap="sm">
        <Text fw={600}>Who gets hit first</Text>
        <FirstDifference report={report} comparison={hits} />
        <HitBoard report={report} comparison={hits} />
      </Stack>
      <Stack gap="sm">
        <Text fw={600}>Who strikes first</Text>
        <Text size="sm">
          {strikes.first === null
            ? 'Your units struck in the order Pyrrhic expects.'
            : `First difference at position ${String(strikes.first.position)}: ${strikes.first.report} in the report, ${strikes.first.pyrrhic} in Pyrrhic`}
        </Text>
        <OrderTable comparison={strikes} />
      </Stack>
    </Stack>
  );
}

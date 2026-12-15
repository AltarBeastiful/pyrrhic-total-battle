/** B-47, B-58, B-59: the Battle order check, who gets hit first. Read only. */
import { Badge, Box, Button, Group, Stack, Text, UnstyledButton } from '@mantine/core';
import { ArrowRight, Check, ChevronDown, ChevronUp } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import type { ReportSection } from '@/report/apply';
import { adaptScenario } from '@/report/apply';
import { unitNamed } from '@/report/names';
import { compareHitOrder, placements } from '@/report/order';
import type { Placement } from '@/report/order';
import type { OrderComparison } from '@/report/order';
import type { BattleReport } from '@/report/parse';
import { buildStackRequest } from '@/state/derive';
import { selectActiveProfile, selectActiveSetup, useStore } from '@/state/store';
import { count as formatCount, Glyph, glyphFor, romanTier, shortCode, tierInk } from '@/ui/domain';
import { useMediaQuery } from '@/ui/shell/useMediaQuery';

const PHONE = '(max-width: 520px)';

/** One quiet line per stack: 28 px and a 4 px gap; the lines are drawn against this pitch. */
const ROW = 28;
const GAP = 4;
const PITCH = ROW + GAP;
const centre = (index: number): number => ROW / 2 + index * PITCH;
/** The plan sizes against the first ten of the hit order; the rest is one press away. */
const HEAD = 10;

interface Stackable {
  name: string;
  count: number;
}

/**
 * The stack as the troop detail and the march rows draw a troop: category glyph, code and tier in the tier
 * ink, the count in dim figures. Read only, one line.
 */
function Troop({
  stack,
  unit,
  showCount = true,
}: {
  stack: Stackable;
  unit: ReturnType<typeof unitNamed>;
  showCount?: boolean;
}) {
  if (unit === undefined)
    return (
      <Text size="sm" c="dimmed" truncate>
        {stack.name}
      </Text>
    );
  const ink = tierInk(unit.tier);
  return (
    <Group gap={6} wrap="nowrap" style={{ minWidth: 0 }}>
      <Glyph kind={glyphFor(unit)} scale={0.85} />
      <Text span size="sm" fw={600} c={ink} truncate style={{ minWidth: 0 }}>
        {shortCode(unit.label)}
      </Text>
      <Text span size="sm" fw={600} c={ink} style={{ flex: '0 0 auto' }}>
        {romanTier(unit.tier) || String(unit.tier)}
      </Text>
      {showCount && (
        <Text
          span
          size="xs"
          c="dimmed"
          ml="auto"
          style={{ flex: '0 0 auto', fontVariantNumeric: 'tabular-nums' }}
        >
          {formatCount(stack.count)}
        </Text>
      )}
    </Group>
  );
}

/**
 * B-61/B-63: the hit order as a compact board, the report's on the left and Pyrrhic's on the right, one
 * curved line per stack in one SVG between them. Hover, keyboard focus and a tap (pins) all highlight a
 * stack on both sides and fade the rest; the far end is named by a badge. The first ten places show, the
 * rest sit behind "all N stacks". Rules 20, 21, 23 (the app's own troop vocabulary), 24 (colour never alone:
 * the badge and the line carry the same shift).
 */
function HitBoard({ report, comparison }: { report: BattleReport; comparison: OrderComparison }) {
  const phone = useMediaQuery(PHONE);
  const [hover, setHover] = useState<string | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const focus = pinned ?? hover;
  const places = placements(comparison);
  const limit = all ? places.length : Math.min(HEAD, places.length);
  const left = [...places].sort((a, b) => a.report - b.report).slice(0, limit);
  const right = [...places].sort((a, b) => a.pyrrhic - b.pyrrhic).slice(0, limit);
  const board = useRef<HTMLDivElement>(null);
  // A tap pins a stack; its far end may be off the fold, so bring the Pyrrhic side's row into view.
  useEffect(() => {
    if (pinned === null) return;
    const target = board.current?.querySelector(`[data-side="pyrrhic"][data-stack="${CSS.escape(pinned)}"]`);
    target?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  }, [pinned]);
  const stackOf = (name: string): Stackable => ({
    name,
    count: report.unitBonuses.find((bonus) => bonus.name === name)?.count ?? 0,
  });
  const height = limit * PITCH - GAP;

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
          paddingInline: 4,
          borderRadius: '0.375rem',
          outlineOffset: 1,
          outline: on ? `2px solid ${ink}` : 'none',
          background: on ? 'var(--mantine-color-default-hover)' : 'transparent',
          opacity: dim ? 0.55 : 1,
        }}
      >
        <Text span size="xs" fw={700} c="dimmed" w={phone ? '1rem' : '1.25rem'} ta="right">
          {at}
        </Text>
        <Box style={{ flex: 1, minWidth: 0 }}>
          <Troop stack={stackOf(place.name)} unit={unit} showCount={!(phone && side === 'pyrrhic')} />
        </Box>
        {on && (
          <Badge
            size="sm"
            variant="filled"
            color="dark"
            aria-label={`${side === 'report' ? 'Pyrrhic' : 'Report'} place ${String(side === 'report' ? place.pyrrhic : place.report)}`}
            style={{ flex: '0 0 auto', paddingInline: phone ? 4 : undefined }}
          >
            {`${side === 'report' ? '→' : '←'} ${String(side === 'report' ? place.pyrrhic : place.report)}`}
          </Badge>
        )}
        {side === 'pyrrhic' && (
          <Badge
            size="sm"
            variant="light"
            color={moved ? 'warning' : 'gray'}
            style={{
              flex: '0 0 auto',
              minWidth: phone ? 0 : '2.5rem',
              paddingInline: phone ? 4 : undefined,
            }}
          >
            {moved ? `${place.shift > 0 ? '▼' : '▲'} ${String(Math.abs(place.shift))}` : '='}
          </Badge>
        )}
      </UnstyledButton>
    );
  };

  // A line is drawn only where both ends are on the board; a stack past the fold still shows its far end
  // as the badge.
  const drawn = places.filter((place) => place.report <= limit && place.pyrrhic <= limit);
  return (
    <Stack gap="xs">
      <Box
        ref={board}
        style={{
          display: 'grid',
          gridTemplateColumns: `minmax(0, 1fr) ${phone ? '1.25rem' : '3rem'} minmax(0, 1fr)`,
          rowGap: 4,
        }}
      >
        <Text size="xs" fw={600} c="dimmed">
          Report
        </Text>
        <span />
        <Text size="xs" fw={600} c="dimmed">
          Pyrrhic
        </Text>
        <Stack gap={GAP}>{left.map((place) => item(place, 'report'))}</Stack>
        <svg
          viewBox={`0 0 100 ${String(height)}`}
          preserveAspectRatio="none"
          width="100%"
          height={height}
          aria-hidden
          style={{ pointerEvents: 'none', overflow: 'visible' }}
        >
          {drawn.map((place) => {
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
                strokeWidth={on ? 3 : place.shift !== 0 ? 1.5 : 1}
                strokeOpacity={dim ? 0.12 : on ? 1 : 0.5}
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            );
          })}
        </svg>
        <Stack gap={GAP}>{right.map((place) => item(place, 'pyrrhic'))}</Stack>
      </Box>
      {places.length > HEAD && (
        <Button
          variant="subtle"
          size="compact-sm"
          color="gray"
          aria-expanded={all}
          style={{ alignSelf: 'flex-start' }}
          leftSection={all ? <ChevronUp size={14} aria-hidden /> : <ChevronDown size={14} aria-hidden />}
          onClick={() => setAll(!all)}
        >
          {all ? `First ${String(HEAD)} only` : `All ${String(places.length)} stacks`}
        </Button>
      )}
    </Stack>
  );
}

/** The first stack the two orders disagree on, as one compact line. */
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
  const troop = (name: string) => (
    <Box style={{ minWidth: 0, flex: '0 1 10rem' }}>
      <Troop stack={{ name, count: count(name) }} unit={unitNamed(name)} />
    </Box>
  );
  return (
    <Group gap="xs" wrap="nowrap">
      <Text size="xs" fw={700} c="warning">
        {`#${String(first.position)}`}
      </Text>
      {troop(first.report)}
      <ArrowRight size={14} aria-label="Pyrrhic" style={{ flex: '0 0 auto' }} />
      {troop(first.pyrrhic)}
      <Badge size="sm" variant="light" color="warning" style={{ marginLeft: 'auto', flex: '0 0 auto' }}>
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
  return (
    <Stack gap="md">
      <FirstDifference report={report} comparison={hits} />
      <HitBoard report={report} comparison={hits} />
    </Stack>
  );
}

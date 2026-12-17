/**
 * B-75: the Bonuses check, where Pyrrhic has drifted from the battle (report/drift.ts). Read only. Army-wide rows,
 * then the rows by type: one stat and one scope each, what Pyrrhic holds, what the battle shows, and the gap.
 * A dashed "?" chip is a candidate, never a finding. What agrees is folded away (design rules 20 to 24: glyph and
 * word, arrow and sign, colour only repeating them).
 */
import { Badge, Box, Collapse, Group, Paper, Stack, Text, UnstyledButton } from '@mantine/core';
import { Check, ChevronDown, ChevronRight, ChevronUp, CircleDashed, CircleHelp, History } from 'lucide-react';
import { useState } from 'react';
import type { ReactNode } from 'react';

import type { BonusKey } from '@/data/types';
import { bonusDrift } from '@/report/drift';
import type { BonusDrift, DriftRow, DriftStat, Explanation, Scope } from '@/report/drift';
import type { BattleReport } from '@/report/parse';
import { selectActiveProfile, selectActiveSetup, useStore } from '@/state/store';
import { Glyph } from '@/ui/domain';
import { BONUS_KEY_GLYPHS } from '@/ui/domain/glyphs';
import { useMediaQuery } from '@/ui/shell/useMediaQuery';

/** Below this the figures sit on a line of their own under the row's name. */
const NARROW = '(max-width: 640px)';

const SCOPE_WORD: Record<BonusKey, string> = {
  army: 'Army',
  melee: 'Melee',
  ranged: 'Ranged',
  mounted: 'Mounted',
  flying: 'Flying',
  guardsmen: 'Guardsmen',
  specialist: 'Specialists',
  engineers: 'Engineers',
  monster: 'Monsters',
  beast: 'Beasts',
  elemental: 'Elementals',
  dragon: 'Dragons',
  giant: 'Giants',
};

const STAT_WORD: Record<DriftStat, string> = {
  strength: 'strength',
  epic: 'strength against epic monsters',
  health: 'health',
  crit: 'double damage',
};

function StatGlyph({ stat }: { stat: DriftStat }) {
  return (
    <Box component="span" role="img" aria-label={STAT_WORD[stat]} style={{ whiteSpace: 'nowrap' }}>
      <Glyph kind={stat === 'crit' ? 'doubleDamage' : stat === 'health' ? 'health' : 'strength'} />
      {stat === 'epic' && <Glyph kind="epicMonster" />}
    </Box>
  );
}

const scopeWord = ({ keys, name }: Scope): string => name ?? keys.map((key) => SCOPE_WORD[key]).join(' ');

function ScopeName({ scope }: { scope: Scope }) {
  return (
    <Group gap={4} wrap="nowrap" style={{ minWidth: 0 }}>
      {scope.name !== null ? (
        <Glyph kind="mercenaries" />
      ) : (
        scope.keys.map((key) => <Glyph key={key} kind={BONUS_KEY_GLYPHS[key]} />)
      )}
      <Text span size="sm" fw={600} truncate>
        {scopeWord(scope)}
      </Text>
    </Group>
  );
}

const signed = (value: number): string => `${value > 0 ? '+' : ''}${String(value)}`;

/** Battle above Pyrrhic is what Pyrrhic lacks; below, what it counts and the battle did not. */
function DeltaBadge({ delta, quiet }: { delta: number; quiet: boolean }) {
  const Arrow = delta > 0 ? ChevronUp : ChevronDown;
  return (
    <Badge
      size="lg"
      variant="light"
      color={quiet ? 'gray' : delta > 0 ? 'brass' : 'danger'}
      leftSection={<Arrow size={14} aria-hidden />}
      style={{ flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}
    >
      {signed(delta)}
    </Badge>
  );
}

function Chip({ explanation, delta }: { explanation: Explanation; delta: number }) {
  if (explanation.kind === 'unaccounted')
    return (
      <Group gap={4} wrap="nowrap" c="dimmed">
        <CircleDashed size={14} aria-hidden />
        <Text span size="xs">
          {explanation.amount === delta ? 'unaccounted' : `${signed(explanation.amount)} unaccounted`}
        </Text>
      </Group>
    );
  const upgraded = explanation.kind === 'upgraded';
  const Icon = upgraded ? History : CircleHelp;
  const label = upgraded ? 'upgraded since' : explanation.label;
  return (
    <Badge
      size="md"
      variant="outline"
      color="gray"
      tt="none"
      leftSection={<Icon size={12} aria-hidden />}
      style={{ borderStyle: 'dashed' }}
      aria-label={upgraded ? 'possible: upgraded since the fight' : `possible: ${label}`}
    >
      {label}
    </Badge>
  );
}

const FIGURE = { fontVariantNumeric: 'tabular-nums', textAlign: 'right' } as const;
/** Stat, scope, source, Pyrrhic, battle, gap; on a phone the two figures share the middle. */
const WIDE = '2.75rem 10.5rem minmax(0, 1fr) 4.5rem 4.5rem 5.75rem';
const PHONE_FIGURES = '2.75rem minmax(0, 1fr) minmax(0, 1fr) 5.75rem';

const lineStyle = (narrow: boolean) =>
  ({
    display: 'grid',
    gridTemplateColumns: narrow ? PHONE_FIGURES : WIDE,
    columnGap: 8,
    alignItems: 'center',
  }) as const;

function Row({ row, narrow }: { row: DriftRow; narrow: boolean }) {
  const quiet = row.explain.some((one) => one.kind === 'upgraded');
  const source = (
    <Text span size="sm" c={row.source === null ? 'dimmed' : 'var(--mantine-color-text)'}>
      {row.source ?? 'Not listed'}
    </Text>
  );
  const chips = row.explain.map((one, index) => <Chip key={index} explanation={one} delta={row.delta} />);
  const figure = (value: number, strong: boolean) => (
    <Text span size="sm" fw={strong ? 700 : 400} style={FIGURE}>
      {value}
    </Text>
  );
  const props = {
    component: 'li' as const,
    'data-row': `${row.stat} ${scopeWord(row.scope)}`,
    'data-quiet': quiet || undefined,
    'aria-label': `${scopeWord(row.scope)} ${STAT_WORD[row.stat]}, ${row.source ?? 'not listed'}: Pyrrhic ${String(row.pyrrhic)}, battle ${String(row.battle)}, ${signed(row.delta)}`,
    py: 6,
    px: 'xs',
    style: {
      listStyle: 'none',
      borderTop: '1px solid var(--mantine-color-default-border)',
      opacity: quiet ? 0.65 : 1,
    },
  };
  if (!narrow)
    return (
      <Box {...props}>
        <Box style={lineStyle(false)} mih={28}>
          <StatGlyph stat={row.stat} />
          <ScopeName scope={row.scope} />
          <Group gap={8} wrap="wrap">
            {source}
            {chips}
          </Group>
          {figure(row.pyrrhic, false)}
          {figure(row.battle, true)}
          <Box ta="right">
            <DeltaBadge delta={row.delta} quiet={quiet} />
          </Box>
        </Box>
      </Box>
    );
  return (
    <Box {...props}>
      <Stack gap={2}>
        <Group gap={8} wrap="nowrap" justify="space-between">
          <Group gap={8} wrap="nowrap" style={{ minWidth: 0 }}>
            <Box w="2.75rem" style={{ flexShrink: 0 }}>
              <StatGlyph stat={row.stat} />
            </Box>
            <ScopeName scope={row.scope} />
          </Group>
          <DeltaBadge delta={row.delta} quiet={quiet} />
        </Group>
        <Box style={lineStyle(true)}>
          <span />
          {figure(row.pyrrhic, false)}
          {figure(row.battle, true)}
        </Box>
        <Group gap={8} wrap="wrap" pl="3.25rem">
          {source}
          {chips}
        </Group>
      </Stack>
    </Box>
  );
}

/** A heading with the two column labels, once, over the figures. */
function Section({
  title,
  glyph,
  narrow,
  children,
}: {
  title: string;
  glyph: ReactNode;
  narrow: boolean;
  children: ReactNode;
}) {
  const label = (text: string) => (
    <Text span size="xs" fw={600} c="dimmed" ta="right">
      {text}
    </Text>
  );
  return (
    <Paper withBorder radius="md" component="section" aria-label={title}>
      <Box px="xs" py={6} style={lineStyle(narrow)}>
        <Group gap={6} wrap="nowrap" style={{ gridColumn: narrow ? 'span 1' : 'span 3' }}>
          {glyph}
          <Text span fw={700} size="sm" style={{ whiteSpace: 'nowrap' }}>
            {title}
          </Text>
        </Group>
        {label('Pyrrhic')}
        {label('Battle')}
      </Box>
      <Box component="ul" m={0} p={0}>
        {children}
      </Box>
    </Paper>
  );
}

/** What agrees, and what the battle gives no figure for: one press away. */
function Folded({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const Chevron = open ? ChevronDown : ChevronRight;
  return (
    <Paper withBorder radius="md">
      <UnstyledButton w="100%" px="xs" py={8} aria-expanded={open} onClick={() => setOpen(!open)}>
        <Group gap={6} wrap="nowrap">
          {icon}
          <Text span size="sm" fw={600}>
            {title}
          </Text>
          <Box ml="auto" c="dimmed" style={{ display: 'inline-flex' }}>
            <Chevron size={16} aria-hidden />
          </Box>
        </Group>
      </UnstyledButton>
      <Collapse expanded={open}>
        <Stack gap={4} px="xs" pb="xs">
          {children}
        </Stack>
      </Collapse>
    </Paper>
  );
}

function Matches({ matches }: { matches: BonusDrift['matches'] }) {
  return (
    <Folded title="Match" icon={<Check size={16} aria-hidden />}>
      {matches.map(({ source, stats }) => (
        <Group key={source ?? ''} gap={8} wrap="nowrap">
          {stats.map((stat) => (
            <StatGlyph key={stat} stat={stat} />
          ))}
          <Text size="sm">{source ?? 'Not listed'}</Text>
        </Group>
      ))}
    </Folded>
  );
}

const DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });

/** Who fought and when: what the figures below are read against. */
function Fight({ report }: { report: BattleReport }) {
  const parts = [
    report.captains.map((captain) => captain.name).join(', '),
    report.fought === null ? '' : DAY.format(new Date(report.fought * 1000)),
  ].filter((part) => part !== '');
  return (
    <Text size="sm" c="dimmed">
      {parts.join(' · ')}
    </Text>
  );
}

export function ReportBonusesTab({ report }: { report: BattleReport }) {
  const profile = useStore(selectActiveProfile);
  const setup = useStore(selectActiveSetup);
  const narrow = useMediaQuery(NARROW);
  if (profile === undefined || setup === undefined) return null;
  const { rows, notMeasured, matches } = bonusDrift(report, profile, setup);
  const list = (name: DriftRow['list']) => rows.filter((row) => row.list === name);
  const sections = [
    { name: 'army', title: 'Army', glyph: <Glyph kind="army" /> },
    { name: 'type', title: 'By type', glyph: <Glyph kind="melee" /> },
  ] as const;
  return (
    <Stack gap="sm">
      <Fight report={report} />
      {rows.length === 0 && (
        <Group gap="xs" role="status" aria-label="Same bonuses">
          <Check size={20} aria-hidden />
          <Text fw={600}>Same</Text>
        </Group>
      )}
      {sections.map(({ name, title, glyph }) =>
        list(name).length === 0 ? null : (
          <Section key={name} title={title} glyph={glyph} narrow={narrow}>
            {list(name).map((row) => (
              <Row
                key={`${row.stat} ${scopeWord(row.scope)} ${row.source ?? ''}`}
                row={row}
                narrow={narrow}
              />
            ))}
          </Section>
        ),
      )}
      {notMeasured.length > 0 && (
        <Folded title="Not measured" icon={<CircleDashed size={16} aria-hidden />}>
          {notMeasured.map(({ stat, scope }) => (
            <Group key={`${stat} ${scopeWord(scope)}`} gap={8} wrap="nowrap">
              <StatGlyph stat={stat} />
              <ScopeName scope={scope} />
              <Text size="sm" c="dimmed" aria-label="not measured">
                –
              </Text>
            </Group>
          ))}
        </Folded>
      )}
      {matches.length > 0 && <Matches matches={matches} />}
    </Stack>
  );
}

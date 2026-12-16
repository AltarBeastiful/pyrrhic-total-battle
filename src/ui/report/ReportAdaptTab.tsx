/**
 * B-47, B-59, B-67, B-68: the Adapt step, the only one that writes. A section is in one of three states, drawn
 * apart (rules 3, 19, 20): a quiet check row when the account already matches the report, a full row with its
 * checkbox, a count chip and the items that change as now and after, or a warning row when the report wants
 * something the account lacks and Adapt cannot add it. Changed sections come first, then checks, then warnings.
 */
import {
  Alert,
  Badge,
  Box,
  Checkbox,
  Collapse,
  Group,
  Paper,
  Stack,
  Text,
  UnstyledButton,
} from '@mantine/core';
import type { LucideIcon } from 'lucide-react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  Flag,
  Gem,
  Shirt,
  Swords,
  TriangleAlert,
  UserRound,
} from 'lucide-react';
import { useState } from 'react';
import type { ReactNode } from 'react';

import type { ReportSection } from '@/report/apply';
import { artifactPlan, REPORT_SECTIONS } from '@/report/apply';
import type { adaptLines, ChangeItem, ChangeKind } from '@/report/lines';
import { matchEquipment } from '@/report/equipment';
import type { BattleReport } from '@/report/parse';
import type { selectActiveProfile, selectActiveSetup } from '@/state/store';

import { Glyph, romanTier, tierInk } from '../domain';
import { Disclosure } from '../kit';
import { useMediaQuery } from '../shell/useMediaQuery';
import { SECTION_LABELS } from './sectionLabels';

interface PillItem {
  key: string;
  /** What the pill shows. */
  text: string;
  /** What a screen reader hears; the sentence the old line said. */
  label: string;
  icon: LucideIcon;
}

/** A count chip that opens onto icon pills; the words live in the accessible names (rules 19, 20). */
function PillFold({
  chip,
  chipLabel,
  icon: Icon,
  color,
  pills,
}: {
  chip: string;
  chipLabel: string;
  icon: LucideIcon;
  color: string;
  pills: PillItem[];
}) {
  const badge = (
    <Badge
      size="lg"
      variant="light"
      color={color}
      leftSection={<Icon size={14} aria-hidden />}
      aria-label={chipLabel}
    >
      {chip}
    </Badge>
  );
  if (pills.length === 0) return badge;
  return (
    <Disclosure title={badge}>
      <Group gap={6}>
        {pills.map(({ key, text, label, icon: PillIcon }) => (
          <Badge
            key={key}
            size="lg"
            variant="outline"
            color="gray"
            tt="none"
            leftSection={<PillIcon size={14} aria-hidden />}
            aria-label={label}
          >
            {text}
          </Badge>
        ))}
      </Group>
    </Disclosure>
  );
}

function EquipmentCoverage({
  pieces,
  roster,
  on,
}: {
  pieces: Parameters<typeof matchEquipment>[0];
  roster: Parameters<typeof matchEquipment>[1];
  on: readonly string[];
}) {
  const match = matchEquipment(pieces, roster, on);
  return (
    <PillFold
      chip={`${String(match.entryIds.length)}/${String(match.worn)}`}
      chipLabel={`${String(match.entryIds.length)} of ${String(match.worn)} pieces matched, ${String(match.missing)} missing`}
      icon={Shirt}
      color={match.missing === 0 ? 'success' : 'warning'}
      pills={match.unmatched.map((piece, index) => ({
        key: `${piece.name}-${String(piece.tier)}-${String(index)}`,
        text: `${piece.slot.replace(/, slot /, ' ')} ${romanTier(piece.tier)}`,
        label: `Not in your equipment: ${piece.name}, tier ${String(piece.tier)} (${piece.slot})`,
        icon: Shirt,
      }))}
    />
  );
}

const statText = (stats: readonly { stat: string; percent: number }[]): string =>
  stats
    .map(({ stat, percent }) => `${stat.toLowerCase().replace(/_/g, ' ')} +${String(percent)}%`)
    .join(', ');

const PHONE = '(max-width: 520px)';
const KIND_ICONS: Record<Exclude<ChangeKind, 'tier' | 'dragon'>, LucideIcon> = {
  march: Swords,
  event: Flag,
  captain: UserRound,
  artifact: Gem,
  piece: Shirt,
};

function KindMark({ item }: { item: ChangeItem }) {
  if (item.kind === 'tier' && item.tier !== undefined) return <Glyph kind={item.tier.group} scale={0.9} />;
  if (item.kind === 'dragon') return <Glyph kind="dragon" scale={0.9} />;
  const Icon = KIND_ICONS[item.kind as keyof typeof KIND_ICONS];
  return <Icon size={16} aria-hidden />;
}

/** One change: the name with its mark, what the account holds now, an arrow, what it would hold. */
function ChangeRow({ item, phone }: { item: ChangeItem; phone: boolean }) {
  const tiered = item.tier;
  const figure = (text: string, tier: number | null, strong: boolean) => (
    <Text
      size="sm"
      fw={strong ? 600 : 400}
      {...(tiered !== undefined && tier !== null ? { c: tierInk(tier) } : strong ? {} : { c: 'dimmed' })}
      style={{ minWidth: 0, overflowWrap: 'anywhere' }}
    >
      {text}
    </Text>
  );
  return (
    <Box
      role="listitem"
      aria-label={item.said}
      style={{
        display: 'grid',
        gridTemplateColumns: phone
          ? 'minmax(0, 1fr) auto minmax(0, 1fr)'
          : 'minmax(0, 1.1fr) minmax(0, 1fr) auto minmax(0, 1fr)',
        columnGap: 8,
        rowGap: 2,
        alignItems: 'baseline',
      }}
    >
      <Group gap={6} wrap="nowrap" style={{ gridColumn: phone ? '1 / -1' : undefined, minWidth: 0 }}>
        <KindMark item={item} />
        <Text size="sm" fw={600} truncate>
          {item.label}
        </Text>
      </Group>
      {figure(item.now, tiered?.now ?? null, false)}
      <ArrowRight size={14} aria-hidden style={{ alignSelf: 'center', opacity: 0.6 }} />
      {figure(item.after, tiered?.after ?? null, true)}
    </Box>
  );
}

/** A section that already matches: one dimmed line, a check and the name; nothing to tick. */
function CheckRow({ label, children }: { label: string; children?: ReactNode }) {
  return (
    <Paper role="group" aria-label={label} withBorder radius="md" px="sm" py={8} style={{ opacity: 0.7 }}>
      <Stack gap={4}>
        <Group gap={8} wrap="nowrap">
          <Check size={16} role="img" aria-label="Nothing to change" />
          <Text size="sm" fw={600} c="dimmed">
            {label}
          </Text>
        </Group>
        {children}
      </Stack>
    </Paper>
  );
}

/** A section the account cannot match: a warning, no checkbox, and the chip with the items that are missing. */
function CannotRow({ label, children }: { label: string; children?: ReactNode }) {
  return (
    <Paper role="group" aria-label={label} withBorder radius="md" px="sm" py={8}>
      <Stack gap={4}>
        <Group gap={8} wrap="nowrap">
          <TriangleAlert
            size={16}
            role="img"
            aria-label="Cannot match"
            style={{ color: 'var(--mantine-color-warning-filled)' }}
          />
          <Text size="sm" fw={600}>
            {label}
          </Text>
        </Group>
        {children}
      </Stack>
    </Paper>
  );
}

function ChangedRow({
  label,
  items,
  checked,
  onToggle,
  phone,
  children,
}: {
  label: string;
  items: readonly ChangeItem[];
  checked: boolean;
  onToggle: (on: boolean) => void;
  phone: boolean;
  /** What is missing for the part that cannot change, listed under the changes. */
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(true);
  const chip = `${String(items.length)} ${items.length === 1 ? 'change' : 'changes'}`;
  return (
    <Paper role="group" aria-label={label} withBorder radius="md" p="sm">
      <Stack gap={8}>
        <Group justify="space-between" wrap="nowrap" gap="sm">
          <Checkbox
            size="md"
            label={label}
            styles={{ label: { fontWeight: 600, fontSize: 'var(--mantine-font-size-md)' } }}
            checked={checked}
            onChange={(event) => {
              onToggle(event.currentTarget.checked);
            }}
          />
          <UnstyledButton
            aria-expanded={open}
            aria-label={`${chip}, ${label}`}
            onClick={() => {
              setOpen(!open);
            }}
          >
            <Group gap={4} wrap="nowrap">
              <Badge size="lg" variant="light" color="primary" aria-label={chip}>
                {String(items.length)}
              </Badge>
              <ChevronDown
                size={16}
                aria-hidden
                style={{ transform: open ? 'rotate(180deg)' : undefined, transition: 'transform 120ms' }}
              />
            </Group>
          </UnstyledButton>
        </Group>
        <Collapse expanded={open}>
          <Stack gap={6} role="list" pl={32} style={checked ? undefined : { opacity: 0.55 }}>
            {items.map((item) => (
              <ChangeRow key={`${item.kind}-${item.key}`} item={item} phone={phone} />
            ))}
          </Stack>
        </Collapse>
        {children}
      </Stack>
    </Paper>
  );
}

export interface ReportAdaptTabProps {
  report: BattleReport;
  ticked: ReadonlySet<ReportSection>;
  /** Whether the report states the section; an unstated one has nothing to adapt. */
  stated: (section: ReportSection) => boolean;
  changes: ReturnType<typeof adaptLines> | null;
  profile: ReturnType<typeof selectActiveProfile>;
  active: ReturnType<typeof selectActiveSetup>;
  onToggle: (section: ReportSection, on: boolean) => void;
}

export function ReportAdaptTab({
  report,
  ticked,
  stated,
  changes,
  profile,
  active,
  onToggle,
}: ReportAdaptTabProps) {
  const phone = useMediaQuery(PHONE);
  const plan = artifactPlan(report);
  const shown = REPORT_SECTIONS.filter((section) => stated(section));
  const changed = (section: ReportSection): boolean => (changes?.[section].items.length ?? 0) > 0;
  const unlisted: PillItem[] = [
    ...plan.unknown.map((name) => ({
      key: name,
      text: name,
      label: `${name}: not in Pyrrhic’s artifact table`,
      icon: Gem,
    })),
    ...plan.unexpressed.map(({ artifact, line, stats }) => ({
      key: `${artifact}-${String(line)}`,
      text: `${artifact} ${String(line)}`,
      label: `${artifact}, random line ${String(line)}: ${statText(stats)} has no matching option`,
      icon: Gem,
    })),
  ];
  const roster = profile?.sources.equipment;
  const unmatchedPieces =
    roster === undefined
      ? []
      : matchEquipment(report.equipment, roster, active?.active.equipment ?? []).unmatched;
  // What the report wants and the account lacks, by section (B-68).
  const missing = (section: ReportSection): number =>
    section === 'equipment' ? unmatchedPieces.length : section === 'artifacts' ? unlisted.length : 0;
  const state = (section: ReportSection): 'changes' | 'matches' | 'cannot' =>
    changed(section) ? 'changes' : missing(section) > 0 ? 'cannot' : 'matches';
  const order = { changes: 0, matches: 1, cannot: 2 } as const;
  const ordered = [...shown].sort((a, b) => order[state(a)] - order[state(b)]);
  const anyMissing = ordered.some((section) => missing(section) > 0);
  const allMatch = changes !== null && ordered.length > 0 && !ordered.some(changed);
  return (
    <Stack gap="sm">
      {report.warnings.map((warning) => (
        <Alert key={warning} color="warning" variant="light">
          {warning}
        </Alert>
      ))}
      {allMatch && (
        <Group
          gap={8}
          role="status"
          aria-label={anyMissing ? 'Some items cannot match' : 'Nothing to change'}
          wrap="nowrap"
        >
          {anyMissing ? <TriangleAlert size={20} aria-hidden /> : <Check size={20} aria-hidden />}
          <Text fw={600}>{anyMissing ? 'Some items cannot match' : 'Nothing to change'}</Text>
        </Group>
      )}
      {ordered.map((section) => {
        const fold =
          section === 'equipment' && profile !== undefined ? (
            <EquipmentCoverage
              pieces={report.equipment}
              roster={profile.sources.equipment}
              on={active?.active.equipment ?? []}
            />
          ) : section === 'artifacts' && unlisted.length > 0 ? (
            <PillFold
              chip={String(unlisted.length)}
              chipLabel={`${String(unlisted.length)} artifact lines Pyrrhic cannot take`}
              icon={Gem}
              color="warning"
              pills={unlisted}
            />
          ) : null;
        const kind = state(section);
        if (kind === 'matches')
          return (
            <CheckRow key={section} label={SECTION_LABELS[section]}>
              {fold !== null && <Box pl={24}>{fold}</Box>}
            </CheckRow>
          );
        if (kind === 'cannot')
          return (
            <CannotRow key={section} label={SECTION_LABELS[section]}>
              {fold !== null && <Box pl={24}>{fold}</Box>}
            </CannotRow>
          );
        return (
          <ChangedRow
            key={section}
            label={SECTION_LABELS[section]}
            items={changes?.[section].items ?? []}
            checked={ticked.has(section)}
            phone={phone}
            onToggle={(on) => {
              onToggle(section, on);
            }}
          >
            {fold !== null && <Box pl={32}>{fold}</Box>}
          </ChangedRow>
        );
      })}
    </Stack>
  );
}

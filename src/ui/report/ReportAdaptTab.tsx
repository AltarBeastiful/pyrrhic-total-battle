/** B-47, B-59: the Adapt step, the only one that writes. Each section is a row with room and 14 px type (rule 19). */
import { Alert, Badge, Checkbox, Group, Paper, Stack, Text } from '@mantine/core';
import type { LucideIcon } from 'lucide-react';
import { Gem, Shirt } from 'lucide-react';

import type { ReportSection } from '@/report/apply';
import { artifactPlan, REPORT_SECTIONS } from '@/report/apply';
import type { adaptLines } from '@/report/lines';
import { matchEquipment } from '@/report/equipment';
import type { BattleReport } from '@/report/parse';
import type { selectActiveProfile, selectActiveSetup } from '@/state/store';

import { romanTier } from '../domain';
import { Disclosure } from '../kit';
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
  const plan = artifactPlan(report);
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
  return (
    <Stack gap="sm">
      {report.warnings.map((warning) => (
        <Alert key={warning} color="warning" variant="light">
          {warning}
        </Alert>
      ))}
      {unlisted.length > 0 && (
        <PillFold
          chip={String(unlisted.length)}
          chipLabel={`${String(unlisted.length)} artifact lines Pyrrhic cannot take`}
          icon={Gem}
          color="warning"
          pills={unlisted}
        />
      )}
      {REPORT_SECTIONS.map((section) => {
        if (!stated(section)) return null;
        const lines = changes?.[section];
        return (
          <Paper key={section} withBorder radius="md" p="sm">
            <Stack gap={4}>
              <Checkbox
                size="md"
                label={SECTION_LABELS[section]}
                styles={{ label: { fontWeight: 600, fontSize: 'var(--mantine-font-size-md)' } }}
                checked={ticked.has(section)}
                onChange={(event) => {
                  onToggle(section, event.currentTarget.checked);
                }}
              />
              {lines?.summary != null &&
                (lines.details.length > 1 ? (
                  <Disclosure title={<Text size="sm">{lines.summary}</Text>}>
                    <Stack gap={2}>
                      {lines.details.map((detail) => (
                        <Text key={detail} size="sm" c="dimmed">
                          {detail}
                        </Text>
                      ))}
                    </Stack>
                  </Disclosure>
                ) : (
                  <Text size="sm" {...(ticked.has(section) ? {} : { c: 'dimmed' as const })} pl={32}>
                    {lines.summary}
                  </Text>
                ))}
              {section === 'equipment' && profile !== undefined && (
                <Stack gap={2} pl={32}>
                  <EquipmentCoverage
                    pieces={report.equipment}
                    roster={profile.sources.equipment}
                    on={active?.active.equipment ?? []}
                  />
                </Stack>
              )}
            </Stack>
          </Paper>
        );
      })}
    </Stack>
  );
}

/** B-47, B-59: the Adapt step, the only one that writes. Each section is a row with room and 14 px type (rule 19). */
import { Alert, Checkbox, Paper, Stack, Text } from '@mantine/core';

import type { ReportSection } from '@/report/apply';
import { artifactPlan, REPORT_SECTIONS } from '@/report/apply';
import type { adaptLines } from '@/report/lines';
import { matchEquipment } from '@/report/equipment';
import type { BattleReport } from '@/report/parse';
import type { selectActiveProfile, selectActiveSetup } from '@/state/store';

import { Disclosure } from '../kit';
import { SECTION_LABELS } from './sectionLabels';

function Row({ label, value }: { label: string; value: string }) {
  return (
    <Text component="div" size="sm" style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem' }}>
      <Text span c="dimmed" inherit>
        {label}
      </Text>
      <Text span fw={500} inherit>
        {value}
      </Text>
    </Text>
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
    <>
      <Text size="sm" c="dimmed">
        {`${String(match.entryIds.length)} of ${String(match.worn)} pieces matched, ${String(match.missing)} missing`}
      </Text>
      {match.unmatched.map((piece, index) => (
        <Text key={`${piece.name}-${String(piece.tier)}-${String(index)}`} size="sm" c="dimmed">
          {`Not in your equipment: ${piece.name}, tier ${String(piece.tier)} (${piece.slot})`}
        </Text>
      ))}
    </>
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
  return (
    <Stack gap="sm">
      {report.warnings.map((warning) => (
        <Alert key={warning} color="warning" variant="light">
          {warning}
        </Alert>
      ))}
      <Row label="Target" value={`${report.target.name}, level ${String(report.target.level)}`} />
      <Row label="Captains" value={report.captains.map((c) => `${c.name} ${String(c.level)}`).join(', ')} />
      {artifactPlan(report).unknown.map((name) => (
        <Text key={name} size="sm" c="dimmed">
          {`${name}: not in Pyrrhic’s artifact table`}
        </Text>
      ))}
      {artifactPlan(report).unexpressed.map(({ artifact, line, stats }) => (
        <Text key={`${artifact}-${String(line)}`} size="sm" c="dimmed">
          {`${artifact}, random line ${String(line)}: ${statText(stats)} has no matching option`}
        </Text>
      ))}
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

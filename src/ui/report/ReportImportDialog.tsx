/**
 * B-47: the dialog behind "Import battle report". A report builds a scenario; nothing reaches the account
 * until the owner applies it.
 */
import { Alert, Badge, Button, Checkbox, Group, Stack, Table, Tabs, Text } from '@mantine/core';
import { useState } from 'react';

import {
  adaptScenario,
  appliedSections,
  applyReport,
  artifactPlan,
  clearReportSteps,
  REPORT_SECTIONS,
  undoReportStep,
} from '@/report/apply';
import { adaptLines } from '@/report/lines';
import { compareHitOrder, compareOrder } from '@/report/order';
import type { OrderComparison } from '@/report/order';
import { compareBonuses } from '@/report/compare';
import type { UnitComparison } from '@/report/compare';
import { matchEquipment } from '@/report/equipment';
import type { ReportSection } from '@/report/apply';
import { parseReport } from '@/report/parse';
import { selectActiveProfile, selectActiveSetup, useStore } from '@/state/store';

import { aggregateBonuses } from '@/engine/bonuses';
import { buildStackRequest, resolveSources } from '@/state/derive';
import type { BattleReport } from '@/report/parse';

import { Dialog, Disclosure } from '../kit';

export interface ReportImportDialogProps {
  /** The file's text, or null while the dialog is closed. */
  text: string | null;
  onClose: () => void;
}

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

const SECTION_LABELS: Record<ReportSection, string> = {
  target: 'Target and march type',
  captains: 'Captains',
  artifacts: 'Artifacts',
  equipment: 'Equipment',
  dragon: 'Dragon',
  tiers: 'Tier ranges',
};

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

const pct = (value: number): string => `${value.toFixed(1)}%`;
const signed = (value: number): string => `${value >= 0 ? '+' : '−'}${Math.abs(value).toFixed(1)}`;
const METRICS = ['strength', 'health', 'crit'] as const;
const METRIC_LABELS = { strength: 'Strength', health: 'Health', crit: 'Double damage' } as const;
/** Below this a gap is rounding, not a difference. */
const SAME = 0.05;

const gapOf = (unit: UnitComparison, metric: (typeof METRICS)[number]): number =>
  unit.pyrrhic === null ? 0 : unit.report[metric] - unit.pyrrhic[metric];
const biggestGap = (unit: UnitComparison): number =>
  Math.max(...METRICS.map((metric) => Math.abs(gapOf(unit, metric))));

function BonusesTab({ report, ticked }: { report: BattleReport; ticked: ReadonlySet<ReportSection> }) {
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
  const rows = compareBonuses(report.unitBonuses, totals, adapted.marchType === 'epic');
  const groups = new Map<string, UnitComparison[]>();
  for (const row of rows) groups.set(row.category, [...(groups.get(row.category) ?? []), row]);
  const ordered = [...groups.entries()]
    .map(([category, units]) => ({
      category,
      units: units.filter((unit) => biggestGap(unit) >= SAME).sort((a, b) => biggestGap(b) - biggestGap(a)),
    }))
    .filter((group) => group.units.length > 0)
    .sort((a, b) => biggestGap(b.units[0]!) - biggestGap(a.units[0]!));
  if (ordered.length === 0) return <Text size="sm">Pyrrhic gives every unit what the report did.</Text>;
  return (
    <Stack gap={0}>
      {ordered.map(({ category, units }) => (
        <Disclosure
          key={category}
          title={category.charAt(0).toUpperCase() + category.slice(1)}
          summary={`${String(units.length)} unit${units.length === 1 ? '' : 's'}, largest gap ${biggestGap(units[0]!).toFixed(1)}`}
        >
          <Table>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Unit</Table.Th>
                {METRICS.map((metric) => (
                  <Table.Th key={metric}>{METRIC_LABELS[metric]} (report · Pyrrhic · gap)</Table.Th>
                ))}
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {units.map((unit) => (
                <Table.Tr key={unit.unitId}>
                  <Table.Td>{unit.name}</Table.Td>
                  {METRICS.map((metric) => (
                    <Table.Td key={metric}>
                      <Text span size="sm">
                        {pct(unit.report[metric])}
                      </Text>{' '}
                      <Text span size="sm" c="dimmed">
                        {unit.pyrrhic === null ? 'no sheet' : pct(unit.pyrrhic[metric])}
                      </Text>{' '}
                      <Text span size="sm" fw={500}>
                        {unit.pyrrhic === null ? '' : signed(gapOf(unit, metric))}
                      </Text>
                      {metric === 'strength' && unit.epicStrength > 0 && (
                        <Text size="sm" c="dimmed">
                          {`report ${pct(unit.reportEpicStrength)}, Pyrrhic ${pct(unit.epicStrength)} of it only against epic monsters`}
                        </Text>
                      )}
                    </Table.Td>
                  ))}
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Disclosure>
      ))}
    </Stack>
  );
}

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

function OrderTab({ report, ticked }: { report: BattleReport; ticked: ReadonlySet<ReportSection> }) {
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
        <Text size="sm">
          {hits.first === null
            ? 'Your stacks are hit in the order Pyrrhic expects.'
            : `First difference at position ${String(hits.first.position)}: ${hits.first.report} is hit first in the report, ${hits.first.pyrrhic} in Pyrrhic`}
        </Text>
        <OrderTable comparison={hits} />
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

export function ReportImportDialog({ text, onClose }: ReportImportDialogProps) {
  const profile = useStore(selectActiveProfile);
  const active = useStore(selectActiveSetup);
  const parsed = text === null ? null : parseReport(text);
  const [off, setOff] = useState<ReadonlySet<ReportSection>>(new Set());
  const [applied, setApplied] = useState<ReportSection[]>([]);
  const lastApplied = applied.at(-1);
  const changes =
    parsed?.ok === true && profile !== undefined && active !== undefined
      ? adaptLines(parsed.report, profile, active)
      : null;
  // A report that does not state the dragon has nothing to adapt there, so that section is never ticked.
  const stated = (section: ReportSection): boolean =>
    section !== 'dragon' || (parsed?.ok === true && parsed.report.dragon !== null);
  const ticked = new Set(REPORT_SECTIONS.filter((section) => !off.has(section) && stated(section)));
  return (
    <Dialog
      opened={parsed !== null}
      onClose={onClose}
      title="Import battle report"
      description="Check what the report fought with before anything reaches your account."
      size="md"
      footer={
        <Group justify="flex-end" gap="sm">
          <Button variant="default" onClick={onClose}>
            Close
          </Button>
          {parsed?.ok === true && (
            <Button
              onClick={() => {
                clearReportSteps();
                applyReport(parsed.report, ticked);
                setApplied(appliedSections());
              }}
            >
              Apply to my account
            </Button>
          )}
          {lastApplied !== undefined && (
            <Button
              variant="default"
              onClick={() => {
                undoReportStep();
                setApplied(appliedSections());
              }}
            >
              {`Undo ${SECTION_LABELS[lastApplied]}`}
            </Button>
          )}
        </Group>
      }
    >
      <Stack gap="sm">
        {parsed?.ok === false && (
          <Alert color="danger" variant="light">
            {parsed.reason}
          </Alert>
        )}
        {parsed?.ok === true && (
          <Tabs defaultValue="adapt">
            <Tabs.List>
              <Tabs.Tab value="adapt">Adapt</Tabs.Tab>
              <Tabs.Tab value="bonuses">Bonuses</Tabs.Tab>
              <Tabs.Tab value="order">Battle order</Tabs.Tab>
            </Tabs.List>
            <Tabs.Panel value="adapt" pt="sm">
              <Stack gap={6}>
                {parsed.report.warnings.map((warning) => (
                  <Alert key={warning} color="warning" variant="light">
                    {warning}
                  </Alert>
                ))}
                <Row
                  label="Target"
                  value={`${parsed.report.target.name}, level ${String(parsed.report.target.level)}`}
                />
                <Row
                  label="Captains"
                  value={parsed.report.captains.map((c) => `${c.name} ${String(c.level)}`).join(', ')}
                />
                {artifactPlan(parsed.report).unknown.map((name) => (
                  <Text key={name} size="sm" c="dimmed">
                    {`${name}: not in Pyrrhic’s artifact table`}
                  </Text>
                ))}
                {artifactPlan(parsed.report).unexpressed.map(({ artifact, line, stats }) => (
                  <Text key={`${artifact}-${String(line)}`} size="sm" c="dimmed">
                    {`${artifact}, random line ${String(line)}: ${statText(stats)} has no matching option`}
                  </Text>
                ))}
                {REPORT_SECTIONS.map((section) => {
                  if (!stated(section)) return null;
                  const lines = changes?.[section];
                  return (
                    <Stack key={section} gap={2}>
                      <Checkbox
                        label={SECTION_LABELS[section]}
                        checked={ticked.has(section)}
                        onChange={(event) => {
                          const next = new Set(off);
                          if (event.currentTarget.checked) next.delete(section);
                          else next.add(section);
                          setOff(next);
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
                          <Text size="sm" {...(ticked.has(section) ? {} : { c: 'dimmed' as const })} pl={28}>
                            {lines.summary}
                          </Text>
                        ))}
                      {section === 'equipment' && profile !== undefined && (
                        <Stack gap={2} pl={28}>
                          <EquipmentCoverage
                            pieces={parsed.report.equipment}
                            roster={profile.sources.equipment}
                            on={active?.active.equipment ?? []}
                          />
                        </Stack>
                      )}
                    </Stack>
                  );
                })}
              </Stack>
            </Tabs.Panel>
            <Tabs.Panel value="bonuses" pt="sm">
              <BonusesTab report={parsed.report} ticked={ticked} />
            </Tabs.Panel>
            <Tabs.Panel value="order" pt="sm">
              <OrderTab report={parsed.report} ticked={ticked} />
            </Tabs.Panel>
          </Tabs>
        )}
      </Stack>
    </Dialog>
  );
}

/** B-47, B-59: the Bonuses check, report against Pyrrhic per unit. Read only. */
import { Stack, Table, Text } from '@mantine/core';

import { aggregateBonuses } from '@/engine/bonuses';
import type { ReportSection } from '@/report/apply';
import { adaptScenario } from '@/report/apply';
import { compareBonuses } from '@/report/compare';
import type { UnitComparison } from '@/report/compare';
import type { BattleReport } from '@/report/parse';
import { resolveSources } from '@/state/derive';
import { selectActiveProfile, selectActiveSetup, useStore } from '@/state/store';

import { Disclosure } from '../kit';

const METRICS = ['strength', 'health', 'crit'] as const;
const METRIC_LABELS = { strength: 'Strength', health: 'Health', crit: 'Double damage' } as const;
/** Below this a gap is rounding, not a difference. */
const SAME = 0.05;

const gapOf = (unit: UnitComparison, metric: (typeof METRICS)[number]): number =>
  unit.pyrrhic === null ? 0 : unit.report[metric] - unit.pyrrhic[metric];
const biggestGap = (unit: UnitComparison): number =>
  Math.max(...METRICS.map((metric) => Math.abs(gapOf(unit, metric))));

const pct = (value: number): string => `${value.toFixed(1)}%`;
const signed = (value: number): string => `${value >= 0 ? '+' : '−'}${Math.abs(value).toFixed(1)}`;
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

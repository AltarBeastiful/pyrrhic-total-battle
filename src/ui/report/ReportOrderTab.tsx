/** B-47, B-58, B-59: the Battle order check, who gets hit first and who strikes first. Read only. */
import { Badge, Stack, Table, Text } from '@mantine/core';

import type { ReportSection } from '@/report/apply';
import { adaptScenario } from '@/report/apply';
import { compareHitOrder, compareOrder } from '@/report/order';
import type { OrderComparison } from '@/report/order';
import type { BattleReport } from '@/report/parse';
import { buildStackRequest } from '@/state/derive';
import { selectActiveProfile, selectActiveSetup, useStore } from '@/state/store';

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

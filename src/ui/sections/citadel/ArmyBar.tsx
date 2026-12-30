/**
 * The armies on offer, as the march's plan shows its stops (`march/PlanBar.tsx`, `PlanTrade.tsx`): a bar to move
 * along, cheapest in silver first, and under it one row per army with what it costs. One army draws no bar.
 */
import { Box, Group, Slider, Stack, Table, Text, UnstyledButton } from '@mantine/core';

import type { CitadelArmy } from '@/engine/citadelPlan';
import { count } from '@/ui/domain/format';
import { compactTwo, duration } from '@/ui/sections/march/format';
import marchClasses from '@/ui/sections/march/march.module.css';

import { picksName } from './armies';

/** One figure of a row, kept on its line. */
function Figure({ value }: { value: string }) {
  return (
    <Table.Td ta="right" style={{ whiteSpace: 'nowrap' }}>
      {value}
    </Table.Td>
  );
}

export interface ArmyBarProps {
  armies: readonly CitadelArmy[];
  /** Index in `armies` of the one being read. */
  chosen: number;
  onChoose: (index: number) => void;
}

export function ArmyBar({ armies, chosen, onChoose }: ArmyBarProps) {
  const order = armies.map((_, i) => i).sort((a, b) => armies[a]!.cost.silver - armies[b]!.cost.silver);
  const position = Math.max(0, order.indexOf(chosen));
  const mercs = armies.some((army) => army.mercenariesLost > 0);
  return (
    <Stack gap="xs">
      {order.length > 1 && (
        <Box className={marchClasses.barBand}>
          <Slider
            min={0}
            max={order.length - 1}
            step={1}
            value={position}
            label={null}
            marks={order.map((_, value) => ({ value }))}
            thumbLabel="Which army to read"
            thumbValueText={(value) => picksName(armies[order[value]!]!)}
            onChange={(value) => {
              onChoose(order[value]!);
            }}
          />
          <Group justify="space-between">
            <Text size="xs" c="dimmed">
              Less silver
            </Text>
            <Text size="xs" c="dimmed">
              More silver
            </Text>
          </Group>
        </Box>
      )}
      <Table aria-label="Armies" fz="xs" horizontalSpacing={4}>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Army</Table.Th>
            <Table.Th ta="right">Silver</Table.Th>
            <Table.Th ta="right">Gold</Table.Th>
            <Table.Th ta="right">Time</Table.Th>
            {mercs && <Table.Th ta="right">Mercs</Table.Th>}
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {order.map((index) => {
            const army = armies[index]!;
            return (
              <Table.Tr
                key={index}
                {...(index === chosen ? { bg: 'var(--mantine-color-default-hover)' } : {})}
              >
                <Table.Td>
                  <UnstyledButton
                    fz="xs"
                    fw={index === chosen ? 700 : 400}
                    mih={32}
                    aria-pressed={index === chosen}
                    onClick={() => {
                      onChoose(index);
                    }}
                  >
                    {picksName(army)}
                  </UnstyledButton>
                </Table.Td>
                <Figure value={compactTwo(army.cost.silver, 1)} />
                <Figure value={compactTwo(army.cost.gold, 1)} />
                <Figure value={duration(army.cost.seconds)} />
                {mercs && <Figure value={count(army.mercenariesLost)} />}
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </Table>
    </Stack>
  );
}

/** The fight, told as the march's battle story is (`march/BattleStory.tsx`), for each fight the price covers. */
import { Button, Group, SegmentedControl, Stack, Table, Text } from '@mantine/core';
import { Copy } from 'lucide-react';
import { useMemo, useState } from 'react';

import { citadelUnit, replayCitadel, type CitadelHit, type FirstStrike } from '@/engine/citadel';
import type { CitadelArmy, CitadelRequest } from '@/engine/citadelPlan';
import { count } from '@/ui/domain/format';
import { Disclosure } from '@/ui/kit';
import { copyText } from '@/ui/profile/download';

import { stacksOf, unitOf } from './armies';

export function CitadelStory({ army, request }: { army: CitadelArmy; request: CitadelRequest }) {
  const [first, setFirst] = useState<FirstStrike>('enemy');
  const [strength, setStrength] = useState('1');
  const [copied, setCopied] = useState(false);
  const fight = useMemo(
    () =>
      replayCitadel(request.citadelId, stacksOf(army, request), {
        totals: request.totals,
        first,
        strength: Number(strength),
      }),
    [army, request, first, strength],
  );
  const title = first === 'army' ? 'If you strike first' : 'If the citadel strikes first';
  const sentence = (hit: CitadelHit): string => {
    const mine = hit.actor === 'army';
    const name = (own: boolean, id: string): string =>
      own ? `your ${unitOf(request, id)?.name ?? id}` : `the ${citadelUnit(id).name}`;
    const line = `${name(mine, hit.attacker)} (${count(hit.count)}) hits ${name(!mine, hit.target)}: ${count(
      hit.damage,
    )} damage, ${count(hit.kills)} killed.`;
    return line.charAt(0).toUpperCase() + line.slice(1);
  };
  const round = (hit: CitadelHit): string => (hit.round === 0 ? 'Siege' : `Round ${String(hit.round)}`);

  return (
    <Stack gap="xs">
      <Group justify="space-between" gap="xs">
        <Text component="h4" size="md" fw={600}>
          Battle story
        </Text>
        <SegmentedControl
          size="xs"
          aria-label="Who strikes first"
          value={first}
          data={[
            { value: 'enemy', label: 'Citadel first' },
            { value: 'army', label: 'You first' },
          ]}
          onChange={(value) => {
            setFirst(value === 'army' ? 'army' : 'enemy');
          }}
        />
      </Group>
      <SegmentedControl
        size="xs"
        aria-label="Your strength"
        value={strength}
        onChange={setStrength}
        data={[
          { value: '1', label: 'Full strength' },
          { value: '0.95', label: '5 % weaker' },
        ]}
      />
      <Stack component="ol" gap={2} aria-label={title}>
        {fight.hits.map((hit, i) => (
          <Text key={i} component="li" size="sm">
            <Text span size="xs" c="dimmed">
              {`${round(hit)}: `}
            </Text>
            {sentence(hit)}
          </Text>
        ))}
      </Stack>
      <Disclosure title="Raw journal" summary={`${count(fight.hits.length)} hits`}>
        <Stack gap="xs">
          <Table.ScrollContainer minWidth={300} type="native">
            <Table verticalSpacing={4} horizontalSpacing="xs" fz="xs">
              <Table.Caption>{`${title}: every hit, numbered`}</Table.Caption>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Hit</Table.Th>
                  <Table.Th>What happens</Table.Th>
                  <Table.Th ta="right">Killed</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {fight.hits.map((hit, i) => (
                  <Table.Tr key={i}>
                    <Table.Th scope="row">{i + 1}</Table.Th>
                    <Table.Td>{sentence(hit)}</Table.Td>
                    <Table.Td ta="right" style={{ whiteSpace: 'nowrap' }}>
                      {count(hit.kills)}
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
          <Group gap="xs">
            <Button
              size="compact-sm"
              variant="default"
              leftSection={<Copy size={14} aria-hidden />}
              onClick={() => {
                const text = [title, ...fight.hits.map((hit) => `${round(hit)}: ${sentence(hit)}`)].join(
                  '\n',
                );
                void copyText(text).then((ok) => {
                  setCopied(ok);
                });
              }}
            >
              Copy the journal
            </Button>
            <Text span role="status" size="xs" c="dimmed">
              {copied ? 'Copied' : ''}
            </Text>
          </Group>
        </Stack>
      </Disclosure>
    </Stack>
  );
}

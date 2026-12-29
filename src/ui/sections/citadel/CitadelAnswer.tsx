/**
 * The citadel page's answer, in the March pane's place and, below 1200 px, in the sheet the bar opens (B-99): the
 * warning when there is no army, or the choices, the chosen army's costs and stacks, and the fight behind a fold.
 */
import { Alert, Group, SegmentedControl, Stack, Table, Text, Title, UnstyledButton } from '@mantine/core';
import { useId, useMemo, useState } from 'react';

import { unitById } from '@/data';
import type { UnitDef } from '@/data/types';
import { citadelUnit, replayCitadel, type FirstStrike } from '@/engine/citadel';
import type { CitadelArmy, CitadelPick, CitadelRequest, CitadelShortfall } from '@/engine/citadelPlan';
import { Glyph, UnitTile, type GlyphKind } from '@/ui/domain';
import { count } from '@/ui/domain/format';
import { ChoiceList, Disclosure, Sections } from '@/ui/kit';
import { duration } from '@/ui/sections/march/format';

import { useCitadelStore, usePlanFor } from './citadelStore';

const PICK_WORDS: Record<CitadelPick, string> = {
  best: 'Best overall',
  silver: 'Least silver',
  rare: 'Spares mercenaries and dragon coins',
};

const picksName = (army: CitadelArmy): string => army.picks.map((pick) => PICK_WORDS[pick]).join(' · ');

const unitOf = (request: CitadelRequest, id: string): UnitDef | undefined =>
  request.units.find((unit) => unit.id === id) ?? unitById(id);

/** What keeps the army from winning: the walls have words of their own. */
function shortfallWords(reason: CitadelShortfall): { title: string; body: string } {
  if (reason.type === 'noEngineers') {
    return { title: 'No engineers', body: 'The walls stand without them. Add engineers on the Troops card.' };
  }
  if (reason.type === 'walls') {
    return {
      title: 'Walls stand',
      body: `About ${count(reason.leadershipShort)} more leadership would bring them down.`,
    };
  }
  const fixes = [
    reason.leadership === undefined ? null : `about ${count(reason.leadership)} more leadership`,
    reason.dominance === undefined ? null : `about ${count(reason.dominance)} more dominance`,
    reason.tier === undefined ? null : `tier ${String(reason.tier)} units`,
  ].filter((fix) => fix !== null);
  return {
    title: 'No army wins',
    body:
      fixes.length === 0
        ? 'Much more leadership, dominance and higher tiers are needed.'
        : `Any one of these would win: ${fixes.join(', or ')}.`,
  };
}

function Figure({ glyph, label, value }: { glyph: GlyphKind; label: string; value: string }) {
  return (
    <Table.Tr>
      <Table.Th scope="row" fw={400}>
        <Glyph kind={glyph} /> {label}
      </Table.Th>
      <Table.Td ta="right">{value}</Table.Td>
    </Table.Tr>
  );
}

function Costs({ army }: { army: CitadelArmy }) {
  return (
    <Stack gap="xs">
      <div>
        <Text size="xs" c="dimmed">
          Silver to recover
        </Text>
        <Title order={3} fz="2rem">
          <Glyph kind="silver" /> {count(army.cost.silver)}
        </Title>
      </div>
      <Table aria-label="Other costs">
        <Table.Tbody>
          <Figure glyph="gold" label="Gold" value={count(army.cost.gold)} />
          <Figure glyph="dragonCoin" label="Dragon coins" value={count(army.cost.dragonCoins)} />
          <Figure glyph="time" label="Training time" value={duration(army.cost.seconds)} />
          <Figure glyph="mercenaries" label="Mercenaries lost" value={count(army.mercenariesLost)} />
          {army.spareAttacks !== null && (
            <Figure glyph="mercenaries" label="More attacks in stock" value={count(army.spareAttacks)} />
          )}
        </Table.Tbody>
      </Table>
    </Stack>
  );
}

function CopyCount({ value, name }: { value: number; name: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <>
      <UnstyledButton
        aria-label={`Copy ${count(value)}, ${name}`}
        fz="xl"
        fw={600}
        onClick={() => {
          // Absent on an insecure origin and in tests; copying is a convenience, never a requirement.
          void navigator.clipboard?.writeText(String(value)).catch(() => {});
          setCopied(true);
        }}
      >
        {count(value)}
      </UnstyledButton>
      <Text role="status" size="xs" c="dimmed">
        {copied ? 'Copied' : ''}
      </Text>
    </>
  );
}

function Stacks({ army, request }: { army: CitadelArmy; request: CitadelRequest }) {
  return (
    <Table.ScrollContainer minWidth={280} type="native">
      <Table aria-label="Stacks">
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Unit</Table.Th>
            <Table.Th ta="right">Count</Table.Th>
            {/* The most any of the four fights takes, which is what the price covers. */}
            <Table.Th ta="right">Lost at most</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {army.stacks.map((stack) => {
            const unit = unitOf(request, stack.unitId);
            if (unit === undefined) return null;
            return (
              <Table.Tr key={stack.unitId}>
                <Table.Td>
                  <Group gap="xs" wrap="nowrap">
                    <UnitTile unit={unit} size="sm" />
                    <Text span size="sm" fw={500}>
                      {unit.name}
                    </Text>
                  </Group>
                </Table.Td>
                <Table.Td ta="right">
                  <CopyCount value={stack.count} name={unit.name} />
                </Table.Td>
                <Table.Td ta="right">{count(stack.lost)}</Table.Td>
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </Table>
    </Table.ScrollContainer>
  );
}

function Log({ army, request }: { army: CitadelArmy; request: CitadelRequest }) {
  const [first, setFirst] = useState<FirstStrike>('enemy');
  const [strength, setStrength] = useState('1');
  const fight = useMemo(
    () =>
      replayCitadel(
        request.citadelId,
        army.stacks.flatMap(({ unitId, count: units }) => {
          const unit = unitOf(request, unitId);
          return unit === undefined ? [] : [{ unit, count: units }];
        }),
        { totals: request.totals, first, strength: Number(strength) },
      ),
    [army, request, first, strength],
  );
  const nameOf = (actor: 'army' | 'enemy', id: string): string =>
    actor === 'army' ? (unitOf(request, id)?.name ?? id) : citadelUnit(id).name;

  return (
    <Stack gap="xs">
      <SegmentedControl
        aria-label="Who strikes first"
        value={first}
        onChange={(value) => {
          setFirst(value as FirstStrike);
        }}
        data={[
          { value: 'enemy', label: 'Citadel first' },
          { value: 'army', label: 'You first' },
        ]}
      />
      <SegmentedControl
        aria-label="Your strength"
        value={strength}
        onChange={setStrength}
        data={[
          { value: '1', label: 'Full strength' },
          { value: '0.95', label: '5 % weaker' },
        ]}
      />
      <Table.ScrollContainer minWidth={320} type="native">
        <Table aria-label="Battle log" fz="sm">
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Round</Table.Th>
              <Table.Th>Strike</Table.Th>
              <Table.Th ta="right">Damage</Table.Th>
              <Table.Th ta="right">Killed</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {fight.hits.map((hit, i) => (
              <Table.Tr key={i}>
                <Table.Td>{hit.round === 0 ? 'Walls' : hit.round}</Table.Td>
                <Table.Td>
                  {hit.actor === 'army' ? 'You: ' : 'Citadel: '}
                  {`${nameOf(hit.actor, hit.attacker)} ${count(hit.count)} → ${nameOf(
                    hit.actor === 'army' ? 'enemy' : 'army',
                    hit.target,
                  )}`}
                </Table.Td>
                <Table.Td ta="right" style={{ whiteSpace: 'nowrap' }}>
                  {count(hit.damage)}
                </Table.Td>
                <Table.Td ta="right" style={{ whiteSpace: 'nowrap' }}>
                  {count(hit.kills)}
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
    </Stack>
  );
}

export interface CitadelAnswerProps {
  /** True where the March has a pane to put a heading in; the sheet's own header is the heading below it. */
  titled?: boolean;
}

export function CitadelAnswer({ titled = true }: CitadelAnswerProps = {}) {
  const { chosen, running, error, choose } = useCitadelStore();
  const { plan, asked } = usePlanFor();
  const titleId = useId();
  const army = plan?.kind === 'armies' ? (plan.armies[chosen] ?? plan.armies[0]) : undefined;

  return (
    <Sections component="section" {...(titled ? { 'aria-labelledby': titleId } : { 'aria-label': 'Attack' })}>
      <Stack gap="md">
        {titled && (
          <Title order={2} id={titleId}>
            Attack
          </Title>
        )}
        {error !== null && (
          <Alert color="red" title="Planning failed">
            {error}
          </Alert>
        )}
        {plan === null && (
          <Text size="sm" c="dimmed" role="status">
            {running ? 'Searching…' : 'Generate to plan the attack.'}
          </Text>
        )}
        {plan?.kind === 'noArmy' && (
          <Alert color="orange" icon={<Glyph kind="warning" />} {...shortfallWords(plan.reason)}>
            {shortfallWords(plan.reason).body}
          </Alert>
        )}
        {plan?.kind === 'armies' && army !== undefined && (
          <>
            <ChoiceList
              label="Army"
              value={String(plan.armies.indexOf(army))}
              items={plan.armies.map((offered, i) => ({
                value: String(i),
                title: picksName(offered),
                // Said in the row only where there is something to compare it with.
                ...(plan.armies.length > 1 ? { description: `${count(offered.cost.silver)} silver` } : {}),
              }))}
              onChange={(value) => {
                choose(Number(value));
              }}
            />
            <Costs army={army} />
            {/* ADR-0006: until three in-game reports match the fight walk. */}
            <Text size="xs" c="dimmed">
              Model confidence: checked against TotalStack battle logs, not yet against a game report.
            </Text>
          </>
        )}
      </Stack>
      {army !== undefined && asked !== null && <Stacks army={army} request={asked} />}
      {army !== undefined && asked !== null && (
        <Disclosure title="Battle log" summary="both strike orders">
          <Log army={army} request={asked} />
        </Disclosure>
      )}
    </Sections>
  );
}

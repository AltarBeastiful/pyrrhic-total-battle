/**
 * The citadel page's answer, in the March pane's place and, below 1200 px, in the sheet the bar opens (B-99). It is
 * laid out as the March is (`march/MarchSection.tsx`): the figures, the armies on offer, the pools and their stacks,
 * then the HP profile and the battle story folded. Nothing here changes the army.
 */
import { Alert, Group, Stack, Text, Title } from '@mantine/core';
import { Copy } from 'lucide-react';
import { useId, useMemo, useState, type ReactNode } from 'react';

import type { UnitDef } from '@/data/types';
import type { CitadelArmy, CitadelRequest, CitadelShortfall } from '@/engine/citadelPlan';
import { healthMultiplier } from '@/engine';
import { citadelSetup, resolveSources } from '@/state/derive';
import { selectActiveProfile, selectActiveSetup, useStore } from '@/state/store';
import { Glyph } from '@/ui/domain';
import { count } from '@/ui/domain/format';
import { Disclosure, Sections } from '@/ui/kit';
import { copyText } from '@/ui/profile/download';
import { HpProfile } from '@/ui/sections/march/HpProfile';
import { MarchAction, OrderByHealth, PoolFigure, PoolStacks } from '@/ui/sections/march/MarchPills';
import marchClasses from '@/ui/sections/march/march.module.css';
import { squadPoolRows, unitBonus } from '@/ui/sections/march/rows';
import { UnitSheet } from '@/ui/sections/march/UnitSheet';

import { ArmyBar } from './ArmyBar';
import { stacksOf, unitOf } from './armies';
import { CitadelRecap } from './CitadelRecap';
import { CitadelStory } from './CitadelStory';
import { fingerprintOf, useCitadelStore, usePlanFor } from './citadelStore';
import { useCitadelRequest } from './useCitadelRequest';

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

function Army({ army, request, stale }: { army: CitadelArmy; request: CitadelRequest; stale: boolean }) {
  const profile = useStore(selectActiveProfile);
  const setup = useStore(selectActiveSetup);
  const [opened, setOpened] = useState<UnitDef | null>(null);
  const [details, setDetails] = useState(false);
  const [byHealth, setByHealth] = useState(false);
  const stacks = stacksOf(army, request);
  const lostOf = (id: string): number => army.stacks.find((stack) => stack.unitId === id)?.lost ?? 0;
  const rows = squadPoolRows(stacks, army.used, request.housing).map((row) => ({
    ...row,
    entries: row.entries.map((entry) => ({
      ...entry,
      bonus: unitBonus(entry.unit, request.totals),
      note: lostOf(entry.unit.id) === 0 ? 'Loses none' : `Lost at most: ${count(lostOf(entry.unit.id))}`,
    })),
  }));
  const totalHp = new Map(
    stacks.map(({ unit, count: units }) => [
      unit.id,
      units * unit.health * healthMultiplier(unit, request.totals),
    ]),
  );
  const hpOf = (id: string): number => totalHp.get(id) ?? 0;
  if (byHealth) for (const row of rows) row.entries.sort((a, b) => hpOf(b.unit.id) - hpOf(a.unit.id));
  const sources = useMemo(
    () =>
      profile === undefined || setup === undefined
        ? []
        : resolveSources(profile, citadelSetup(profile, setup)),
    [profile, setup],
  );
  const openedStack = army.stacks.find((stack) => stack.unitId === opened?.id);

  return (
    <>
      <Stack gap="lg" data-stale={String(stale)} className={stale ? marchClasses.outOfDate : undefined}>
        {rows.map((row, index) => (
          <Stack key={row.pool} gap="xs">
            <Group justify="space-between" wrap="nowrap" align="center" gap={8}>
              <PoolFigure row={row} />
              {index === 0 && <OrderByHealth checked={byHealth} onChange={setByHealth} />}
            </Group>
            <PoolStacks row={row} readOnly onDetails={setOpened} />
          </Stack>
        ))}
      </Stack>
      <Disclosure
        title="Details"
        summary="The HP profile and the battle story"
        opened={details}
        onChange={setDetails}
      >
        {details && (
          <Stack gap="md">
            <HpProfile
              units={request.units}
              caption="Total health per stack. The bars are drawn on a square-root scale so the small stacks stay visible."
              stacks={[...totalHp]
                .map(([unitId, hp]) => ({ unitId, totalHp: hp }))
                .sort((a, b) => b.totalHp - a.totalHp)}
            />
            <CitadelStory army={army} request={request} />
          </Stack>
        )}
      </Disclosure>
      <UnitSheet
        unit={opened}
        totals={request.totals}
        sources={sources}
        totalDamage={0}
        onClose={() => {
          setOpened(null);
        }}
        {...(openedStack === undefined || opened === null
          ? {}
          : {
              readOnly: {
                title: 'In this attack',
                text: `${count(openedStack.count)} ${opened.name} go in, and ${
                  openedStack.lost === 0 ? 'none' : `at most ${count(openedStack.lost)}`
                } are lost.`,
              },
            })}
      />
    </>
  );
}

/** The marks on the heading: what there is to do with an army that is not edited here. */
function Actions({ army, request }: { army: CitadelArmy; request: CitadelRequest }) {
  const [copied, setCopied] = useState(false);
  return (
    <>
      <Text span role="status" size="xs" c="dimmed">
        {copied ? 'Copied' : ''}
      </Text>
      <MarchAction
        label="Copy all counts"
        icon={<Copy size={16} aria-hidden />}
        onClick={() => {
          const text = army.stacks
            .map((stack) => `${unitOf(request, stack.unitId)?.label ?? stack.unitId} ${String(stack.count)}`)
            .join('\n');
          void copyText(text).then((ok) => {
            setCopied(ok);
          });
        }}
      />
    </>
  );
}

export interface CitadelAnswerProps {
  /** True where the March has a pane to put a heading in; the sheet's own header is the heading below it. */
  titled?: boolean;
  /** Generate, under the figures, in the sheet: it covers the bar, and the answer and the action travel together. */
  action?: ReactNode;
}

export function CitadelAnswer({ titled = true, action }: CitadelAnswerProps = {}) {
  const { chosen, previous, running, progress, error, choose } = useCitadelStore();
  const { plan, asked } = usePlanFor();
  const request = useCitadelRequest();
  const titleId = useId();
  const army = plan?.kind === 'armies' ? (plan.armies[chosen] ?? plan.armies[0]) : undefined;
  const stale = asked !== null && request !== null && fingerprintOf(asked) !== fingerprintOf(request);

  return (
    <Sections component="section" {...(titled ? { 'aria-labelledby': titleId } : { 'aria-label': 'Attack' })}>
      <Stack gap="md">
        <Group justify="space-between" wrap="nowrap" gap="sm">
          {titled ? (
            <Title order={2} id={titleId}>
              Attack
            </Title>
          ) : (
            <span />
          )}
          {army !== undefined && asked !== null && (
            <Group gap={6} wrap="nowrap">
              <Text span className={marchClasses.meta} c="dimmed">
                {`${String(army.stacks.length)} stacks`}
              </Text>
              <Actions army={army} request={asked} />
            </Group>
          )}
        </Group>
        {error !== null && (
          <Alert color="red" title="Planning failed">
            {error}
          </Alert>
        )}
        {(plan === null || running) && (
          <Text size="sm" c="dimmed" role="status">
            {running
              ? progress === null
                ? 'Searching…'
                : `Searching… ${String(progress.done)} of ${String(progress.total)}`
              : 'Generate to plan the attack.'}
          </Text>
        )}
        {plan?.kind === 'noArmy' && (
          <Alert color="orange" icon={<Glyph kind="warning" />} title={shortfallWords(plan.reason).title}>
            {shortfallWords(plan.reason).body}
          </Alert>
        )}
        {army !== undefined && <CitadelRecap army={army} previous={previous} stale={stale} />}
        {action}
      </Stack>
      {plan?.kind === 'armies' && army !== undefined && (
        <ArmyBar armies={plan.armies} chosen={plan.armies.indexOf(army)} onChoose={choose} />
      )}
      {army !== undefined && asked !== null && <Army army={army} request={asked} stale={stale} />}
      {/* ADR-0006: until three in-game reports match the fight walk. */}
      {army !== undefined && (
        <Text size="xs" c="dimmed">
          Model confidence: one game report matches hit for hit; three are needed to confirm it.
        </Text>
      )}
    </Sections>
  );
}

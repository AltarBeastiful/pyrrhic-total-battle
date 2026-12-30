/**
 * The quiet line under the trade that offers the "Max damage" stop (`maxDamage.ts`): what it would add, and the
 * press that searches it. Gone once the stop is on the bar, and on a host with no worker.
 */
import { Button, Text } from '@mantine/core';
import { useEffect } from 'react';

import type { CampaignPlan, PlanRow } from '@/engine/plan';
import { useResultStore } from '@/ui/resultStore';

import { useMaxDamageStore } from './maxDamage';
import { planWords } from './picks';
import { planId } from './positionsSearch';

export interface MaxDamageButtonProps {
  plan: CampaignPlan;
  /** The trade's rows as drawn (raised by Tight): what the added damage is measured against. */
  rows: readonly PlanRow[];
  /** The stop was added: read it. */
  onAdded: (plan: CampaignPlan, position: number) => void;
}

export function MaxDamageButton({ plan, rows, onAdded }: MaxDamageButtonProps) {
  const request = useResultStore((state) => state.last?.request ?? null);
  const running = useResultStore((state) => state.running);
  const offered = typeof Worker !== 'undefined' && !plan.alternatives.some((r) => r.pick === 'max-damage');
  const mine = useMaxDamageStore((state) => state.id === planId(plan));
  const preview = useMaxDamageStore((state) => state.preview);
  const status = useMaxDamageStore((state) => state.status);

  useEffect(() => {
    if (offered && !running && request !== null) useMaxDamageStore.getState().ask(plan, request);
  }, [offered, running, plan, request]);

  if (!offered || !mine || request === null) return null;
  const name = planWords({ pick: 'max-damage' });
  if (status === 'adds-nothing') {
    return (
      <Text size="xs" c="dimmed">
        {`${name}: under 1 % more`}
      </Text>
    );
  }
  // Rounded down, and said only from 1 %: under that the short search has nothing to announce.
  const gain =
    preview === null
      ? 0
      : Math.floor((preview.repeat.damage / Math.max(...rows.map((r) => r.repeat.damage)) - 1) * 100);
  return (
    <Button
      variant="subtle"
      size="compact-xs"
      style={{ alignSelf: 'flex-end' }}
      loading={status === 'searching'}
      onClick={() => {
        void useMaxDamageStore
          .getState()
          .search(plan, request)
          .then((next) => {
            if (next) onAdded(next, next.alternatives.length - 1);
          });
      }}
    >
      {gain >= 1 ? `${name}: +${String(gain)} % or more` : `Find ${name.toLowerCase()}`}
    </Button>
  );
}

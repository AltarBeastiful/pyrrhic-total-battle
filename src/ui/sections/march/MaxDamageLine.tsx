/**
 * The quiet line under the trade while the "Max damage" stop is on its way (`maxDamage.ts`): computing, with its
 * Cancel; then nothing, since the stop is on the bar, or why it is not.
 */
import { Button, Group, Loader, Text } from '@mantine/core';

import type { CampaignPlan } from '@/engine/plan';
import { useResultStore } from '@/ui/resultStore';

import { useMaxDamageStore } from './maxDamage';
import { planWords } from './picks';
import { planId } from './positionsSearch';

export function MaxDamageLine({ plan }: { plan: CampaignPlan }) {
  const request = useResultStore((state) => state.last?.request ?? null);
  const mine = useMaxDamageStore((state) => state.id === planId(plan));
  const status = useMaxDamageStore((state) => state.status);

  if (!mine || plan.alternatives.some((row) => row.pick === 'max-damage')) return null;
  const name = planWords({ pick: 'max-damage' });
  const words = {
    searching: `Computing ${name.toLowerCase()}`,
    added: null,
    'adds-nothing': `${name}: under 1 % more`,
    stopped: `${name} not computed`,
  }[status];
  if (words === null) return null;

  return (
    <Group gap="xs" wrap="nowrap" mih={22}>
      {status === 'searching' && <Loader size={12} color="gray" aria-hidden />}
      <Text size="xs" c="dimmed" role="status">
        {words}
      </Text>
      {status !== 'adds-nothing' && request !== null && (
        <Button
          variant="subtle"
          size="compact-xs"
          ml="auto"
          onClick={() => {
            const store = useMaxDamageStore.getState();
            if (status === 'searching') store.cancel();
            else void store.start(plan, request);
          }}
        >
          {status === 'searching' ? 'Cancel' : 'Compute'}
        </Button>
      )}
    </Group>
  );
}

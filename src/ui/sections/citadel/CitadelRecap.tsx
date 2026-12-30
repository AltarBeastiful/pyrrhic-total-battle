/** The attack in figures, drawn as the march's recap is (`march/MarchRecap.tsx`). */
import { Group, Stack, Text } from '@mantine/core';

import type { CitadelArmy } from '@/engine/citadelPlan';
import { DeltaText, Glyph, type GlyphKind } from '@/ui/domain';
import { count } from '@/ui/domain/format';
import { Figures } from '@/ui/kit';
import { amount, compactTwo, duration } from '@/ui/sections/march/format';
import marchClasses from '@/ui/sections/march/march.module.css';

const short = (value: number): string => compactTwo(value, 2);
const lostUnits = (army: CitadelArmy): number => army.stacks.reduce((sum, stack) => sum + stack.lost, 0);

export interface CitadelRecapProps {
  army: CitadelArmy;
  previous: CitadelArmy | null;
  /** True once the setup has moved under the plan. */
  stale: boolean;
}

export function CitadelRecap({ army, previous, stale }: CitadelRecapProps) {
  const figure = (
    key: string,
    label: string,
    glyph: GlyphKind,
    pick: (of: CitadelArmy) => number,
    options: { format?: (value: number) => string; better?: 'higher' | 'lower' } = {},
  ) => ({
    key,
    label,
    glyph: <Glyph kind={glyph} />,
    value: (
      <DeltaText
        value={pick(army)}
        {...(previous === null ? {} : { previous: pick(previous) })}
        format={options.format ?? short}
        betterWhen={options.better ?? 'lower'}
        {...(options.format === duration ? {} : { exact: amount(pick(army)) })}
      />
    ),
  });

  return (
    <Stack gap="md" aria-label="This attack in figures">
      <Stack gap="md" data-stale={String(stale)} className={stale ? marchClasses.outOfDate : undefined}>
        <Stack gap={2}>
          <Text fz="2.25rem" lh={1} fw={700} className={marchClasses.hero} title={amount(army.cost.silver)}>
            {short(army.cost.silver)}
          </Text>
          <Group gap="xs" wrap="nowrap">
            <Glyph kind="silver" />
            <Text span size="sm" c="dimmed">
              Silver to recover
            </Text>
            {previous !== null && (
              <DeltaText
                value={army.cost.silver}
                previous={previous.cost.silver}
                format={() => ''}
                betterWhen="lower"
                size="xs"
              />
            )}
          </Group>
        </Stack>
        <Figures
          label="Attack figures"
          layout="grid"
          items={[
            figure('gold', 'Gold to recover', 'gold', (of) => of.cost.gold),
            ...(army.cost.dragonCoins > 0
              ? [figure('coins', 'Dragon coins to recover', 'dragonCoin', (of) => of.cost.dragonCoins)]
              : []),
            figure('time', 'Time to recover', 'time', (of) => of.cost.seconds, { format: duration }),
            figure('lost', 'Units lost', 'warning', lostUnits, { format: count }),
            ...(army.mercenariesLost > 0 || army.spareAttacks !== null
              ? [figure('mercs', 'Mercs lost', 'mercenaries', (of) => of.mercenariesLost, { format: count })]
              : []),
            ...(army.spareAttacks !== null
              ? [
                  {
                    key: 'spare',
                    label: 'More attacks in stock',
                    glyph: <Glyph kind="mercenaries" />,
                    value: <Text span>{count(army.spareAttacks)}</Text>,
                  },
                ]
              : []),
          ]}
        />
      </Stack>
      {stale && (
        <Group gap={6} wrap="nowrap" role="status" c="var(--mantine-color-brass-filled)">
          <Glyph kind="warning" label="Out of date" />
          <Text span size="sm" fw={500} c="var(--mantine-color-brass-filled)">
            Setup changed since this attack. Generate to refresh.
          </Text>
        </Group>
      )}
    </Stack>
  );
}

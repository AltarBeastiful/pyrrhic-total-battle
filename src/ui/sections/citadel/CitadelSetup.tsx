/**
 * The citadel page's setup column (B-99): which citadel, what stands in it, and the calculator's own Troops,
 * Mercenaries and Bonuses cards, bound to the same march, so an army is entered once.
 */
import { Stack, Text } from '@mantine/core';
import { useId } from 'react';

import { captains, citadels } from '@/data';
import type { Citadel, CitadelSquad, CitadelType, CitadelUnit } from '@/data/types';
import { citadelById, citadelUnit } from '@/engine/citadel';
import { citadelSetup, resolveSources } from '@/state/derive';
import { selectActiveProfile, useStore } from '@/state/store';
import { count } from '@/ui/domain/format';
import { ChoiceList, Disclosure, Panel } from '@/ui/kit';
import { FULL_SCOPE, type BodyScope } from '@/ui/sections/bonuses/bodyScope';
import { useActiveSetupBinding } from '@/ui/sections/bonuses/SetupBindingContext';
import { BonusesSection } from '@/ui/sections/bonuses/BonusesSection';
import { MercenariesSection } from '@/ui/sections/mercenaries/MercenariesSection';
import { TroopsSection } from '@/ui/sections/troops/TroopsSection';

const FAMILY: Record<Citadel['family'], string> = { elven: 'Elven', cursed: 'Cursed' };

const citadelName = ({ family, level }: Citadel): string => `${FAMILY[family]} ${String(level)}`;

const TYPE_WORDS: Record<CitadelType | 'engineers', string> = {
  melee: 'melee',
  ranged: 'ranged',
  mounted: 'mounted',
  flying: 'flying',
  beasts: 'beasts',
  elementals: 'elementals',
  dragons: 'dragons',
  giants: 'giants',
  fortifications: 'fortifications',
  engineers: 'engineers',
};

/** A squad's sheet as sentences (design rule 27). */
function squadWords(unit: CitadelUnit): string {
  const kind = unit.types.map((type) => TYPE_WORDS[type]).join(', ');
  const against = Object.entries(unit.strengthAgainst)
    .map(([type, bonus]) => `+${String(bonus)} % against ${TYPE_WORDS[type as CitadelType]}`)
    .join(', ');
  return [
    `${unit.tier === undefined ? '' : `Tier ${String(unit.tier)} `}${kind}.`,
    `Strength ${count(unit.strength)}, health ${count(unit.health)} each.`,
    against === '' ? '' : `${against}.`,
  ]
    .filter((sentence) => sentence !== '')
    .join(' ');
}

function Squad({ squad }: { squad: CitadelSquad }) {
  const unit = citadelUnit(squad.unit);
  return (
    <Disclosure title={unit.name} summary={count(squad.count)}>
      <Text size="sm">{squadWords(unit)}</Text>
    </Disclosure>
  );
}

function CitadelCard() {
  const profile = useStore(selectActiveProfile);
  const updateProfile = useStore((state) => state.updateProfile);
  if (profile === undefined) return null;
  return (
    <Panel component="section" aria-label="Choose a citadel">
      <ChoiceList
        label="Citadel"
        value={profile.citadel.citadelId}
        layout="cards"
        columns={4}
        collapsible
        items={citadels.citadels.map((citadel) => ({ value: citadel.id, title: citadelName(citadel) }))}
        onChange={(citadelId) => {
          updateProfile(profile.id, { citadel: { citadelId } });
        }}
      />
    </Panel>
  );
}

function EnemyCard() {
  const citadelId = useStore((state) => selectActiveProfile(state)?.citadel.citadelId);
  const titleId = useId();
  if (citadelId === undefined) return null;
  const citadel = citadelById(citadelId);
  return (
    <Panel component="section" title="Enemy squads" titleId={titleId} aria-labelledby={titleId}>
      <Stack gap={0}>
        <Squad squad={citadel.walls} />
        {citadel.squads.map((squad) => (
          <Squad key={squad.unit} squad={squad} />
        ))}
      </Stack>
      <Text size="xs" c="dimmed" mt="xs">
        The Dragon, events and group or epic monster captains cannot be used in a citadel.
      </Text>
    </Panel>
  );
}

/** The Dragon and the captains limited to one kind of march: never in a citadel, so never offered here. */
const LEFT_OUT: ReadonlySet<string> = new Set([
  'dragon',
  ...captains.filter((captain) => captain.onlyOn !== undefined).map((captain) => captain.id),
]);

const CITADEL_SCOPE: BodyScope = {
  ...FULL_SCOPE,
  families: FULL_SCOPE.families.filter((family) => family !== 'events'),
  marchType: false,
  leftOut: LEFT_OUT,
};

/** The calculator's Bonuses card over the same march, less what no citadel counts: its total is the plan's. */
function CitadelBonuses() {
  const profile = useStore(selectActiveProfile);
  const binding = useActiveSetupBinding();
  if (profile === undefined || binding === null) return null;
  const counted = citadelSetup(profile, binding.setup);
  const sources = resolveSources(profile, counted);
  return <BonusesSection frame={{ binding, scope: CITADEL_SCOPE, sources, counted }} />;
}

export function CitadelSetup() {
  return (
    <Stack gap="lg">
      <CitadelCard />
      <EnemyCard />
      <TroopsSection />
      <MercenariesSection />
      <CitadelBonuses />
    </Stack>
  );
}

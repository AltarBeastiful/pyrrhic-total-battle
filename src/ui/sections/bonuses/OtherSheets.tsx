/**
 * The one editor of the Other group that is a level rather than a grid: VIP.
 *
 * The hero used to live here too; it left for the head of the captain row, where its gear opens the
 * pick in a popover (D-34).
 */
import { Group, Stack, Text } from '@mantine/core';

import { updateSources } from '@/state/actions/bonuses';
import { vipRow } from '@/state/derive';
import type { Profile } from '@/state/schema';
import { Glyph } from '@/ui/domain/Glyph';
import { NumberField } from '@/ui/kit';

import { describeContribution } from './labels';
import { MAX_VIP_LEVEL, vipWorth, WHERE } from './rows';
import type { TotalsSummary } from './rows';
import { SourceSheet, WorthList } from './SourceSheet';

export interface OtherSheetProps {
  profile: Profile;
  summary: TotalsSummary;
  onClose: () => void;
}

export function VipSheet({ profile, summary, onClose }: OtherSheetProps) {
  const { sources } = profile;
  return (
    <SourceSheet title="VIP" where={WHERE.vip} summary={summary} onClose={onClose}>
      <Stack gap="sm">
        <NumberField
          label="VIP level"
          value={sources.vipLevel}
          min={0}
          max={MAX_VIP_LEVEL}
          onChange={(next) => {
            updateSources(profile.id, (current) => ({ ...current, vipLevel: next ?? 0 }));
          }}
        />
        {vipRow(profile) ? (
          <WorthList lines={describeContribution(vipWorth(profile))} empty="0 %" />
        ) : (
          <Group gap="xs">
            <Glyph kind="warning" label={`VIP ${String(sources.vipLevel)} is not in the game table`} />
            <Text size="sm">0 %</Text>
          </Group>
        )}
      </Stack>
    </SourceSheet>
  );
}

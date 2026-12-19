/**
 * The two editors that are nothing but the 13-key grid, a permanent source and a source of your own, and the
 * dragon's, which takes a level and a grade.
 *
 * They differ in one line of wording and in whether the row can be named or deleted, so the grid
 * editors share one shell here.
 */
import { Group, NumberInput, Stack, Text, TextInput } from '@mantine/core';

import { removePermanentSource, removeSourceEntry, updateSources } from '@/state/actions/bonuses';
import { hallOfFameAgainstPlayers } from '@/state/derive';
import type { Profile, ProfileSources } from '@/state/schema';

import { BonusKeyGrid } from './BonusKeyGrid';
import { PERMANENT_SCOPE } from './scopes';
import { PERMANENT_WHERE, WHERE } from './rows';
import type { TotalsSummary } from './rows';
import { SourceSheet } from './SourceSheet';
import { applyBonusValues, readBonusValues } from './values';

type PermanentEntry = ProfileSources['permanent'][number];
type CustomEntry = ProfileSources['custom'][number];

export interface FreeFormProps {
  profile: Profile;
  summary: TotalsSummary;
  onClose: () => void;
}

/** The line under a Hall of Fame field: what its total adds against other players. */
function againstPlayersNote(total: number | undefined, against: number | undefined): string {
  const said =
    total === undefined
      ? '—'
      : against === undefined
        ? 'no level gives this total'
        : `+${String(against)}% more`;
  return `Prime Arena, against players: ${said}`;
}

/** One of the eight builtin permanent editors, or a permanent row you added yourself. */
export function PermanentSheet({ profile, entryId, summary, onClose }: FreeFormProps & { entryId: string }) {
  const entry = profile.sources.permanent.find((candidate) => candidate.id === entryId);
  if (entry === undefined) return null;
  const isCustom = entry.builtin === undefined;

  const patch = (update: (current: PermanentEntry) => PermanentEntry): void => {
    updateSources(profile.id, (sources) => ({
      ...sources,
      permanent: sources.permanent.map((current) => (current.id === entry.id ? update(current) : current)),
    }));
  };

  const scope = entry.builtin === undefined ? undefined : PERMANENT_SCOPE[entry.builtin];

  // The Hall of Fame's fields each say what their total also gives in the Prime Arena.
  const against = entry.builtin === 'hallOfFame' ? hallOfFameAgainstPlayers(entry) : undefined;

  return (
    <SourceSheet
      size="lg"
      title={entry.name === '' ? 'Permanent source' : entry.name}
      where={
        entry.builtin === undefined ? WHERE.permanent : (PERMANENT_WHERE[entry.builtin] ?? WHERE.permanent)
      }
      summary={summary}
      onClose={onClose}
      {...(isCustom
        ? {
            removeLabel: 'Remove this source',
            onRemove: () => {
              removePermanentSource(profile.id, entry.id);
              onClose();
            },
          }
        : {})}
    >
      <Stack gap="lg">
        {isCustom && (
          <TextInput
            label="Name"
            value={entry.name}
            onChange={(event) => {
              const name = event.currentTarget.value;
              patch((current) => ({ ...current, name }));
            }}
          />
        )}
        {entry.note !== undefined && entry.note !== '' && <Text size="sm">{entry.note}</Text>}
        <BonusKeyGrid
          value={readBonusValues(entry)}
          {...(scope === undefined ? {} : { scope })}
          allowNegative={entry.builtin === 'customization'}
          {...(against === undefined
            ? {}
            : {
                describe: (bucket, key) =>
                  key === 'army' ? againstPlayersNote(entry[bucket].army, against[bucket]?.army) : undefined,
              })}
          onChange={(next) => {
            patch((current) => applyBonusValues(current, next));
          }}
        />
      </Stack>
    </SourceSheet>
  );
}

/** A source of your own: a temporary buff, a new bonus, anything the lists do not carry yet. */
export function CustomSheet({ profile, entryId, summary, onClose }: FreeFormProps & { entryId: string }) {
  const entry = profile.sources.custom.find((candidate) => candidate.id === entryId);
  if (entry === undefined) return null;

  const patch = (update: (current: CustomEntry) => CustomEntry): void => {
    updateSources(profile.id, (sources) => ({
      ...sources,
      custom: sources.custom.map((current) => (current.id === entry.id ? update(current) : current)),
    }));
  };

  return (
    <SourceSheet
      size="lg"
      title={entry.name === '' ? 'Source of your own' : entry.name}
      where={WHERE.custom}
      summary={summary}
      onClose={onClose}
      removeLabel="Remove source"
      onRemove={() => {
        removeSourceEntry(profile.id, 'custom', entry.id);
        onClose();
      }}
    >
      <Stack gap="lg">
        <TextInput
          label="Name"
          value={entry.name}
          onChange={(event) => {
            const name = event.currentTarget.value;
            patch((current) => ({ ...current, name }));
          }}
        />
        <BonusKeyGrid
          value={readBonusValues(entry)}
          onChange={(next) => {
            patch((current) => applyBonusValues(current, next));
          }}
        />
      </Stack>
    </SourceSheet>
  );
}

export function DragonSheet({ profile, summary, onClose }: FreeFormProps) {
  return (
    <SourceSheet size="lg" title="Dragon" where={WHERE.dragon} summary={summary} onClose={onClose}>
      <Group align="flex-end">
        <NumberInput
          label="Level"
          description="1 to 300. The game's table gives the army bonus."
          min={1}
          max={300}
          allowDecimal={false}
          value={profile.sources.dragon.level ?? ''}
          onFocus={(event) => {
            event.currentTarget.select();
          }}
          onChange={(next) => {
            const level = typeof next === 'number' ? next : undefined;
            updateSources(profile.id, (current) => {
              const { level: _was, ...rest } = current.dragon;
              return { ...current, dragon: level === undefined ? rest : { ...rest, level } };
            });
          }}
        />
        <NumberInput
          label="Grade"
          description="1 to 8"
          min={1}
          max={8}
          allowDecimal={false}
          value={profile.sources.dragon.grade ?? ''}
          onFocus={(event) => {
            event.currentTarget.select();
          }}
          onChange={(next) => {
            const grade = typeof next === 'number' ? next : undefined;
            updateSources(profile.id, (current) => {
              const { grade: _was, ...rest } = current.dragon;
              return { ...current, dragon: grade === undefined ? rest : { ...rest, grade } };
            });
          }}
        />
      </Group>
    </SourceSheet>
  );
}

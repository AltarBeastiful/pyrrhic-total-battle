/**
 * B-48: what each Adapt section holds now and what Apply would make it. Every section is worked out by
 * adapting the scenario with that section alone, so the lines are the same numbers Apply writes.
 */
import { artifacts as artifactTable, captains as captainTable, events as eventTable } from '@/data';
import type { BattleSetup, Profile } from '@/state/schema';

import { adaptScenario } from './apply';
import type { ReportSection, TierRow } from './apply';
import type { BattleReport } from './parse';

export interface SectionLines {
  /** One line: what it holds now, then what Apply would make it. Null when Apply changes nothing. */
  summary: string | null;
  /** The per-item changes behind a summary that many changes fold into. */
  details: string[];
}

const ROMAN = ['none', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
const roman = (tier: number | null): string => ROMAN[tier ?? 0] ?? String(tier);
const list = (names: readonly string[]): string => (names.length === 0 ? 'none' : names.join(', '));
const plural = (count: number, one: string, many: string): string => `${String(count)} ${count === 1 ? one : many}`;

const captainName = (captainId: string): string => captainTable.find((c) => c.id === captainId)?.name ?? captainId;
const artifactName = (artifactId: string): string => artifactTable.find((a) => a.id === artifactId)?.name ?? artifactId;
const eventName = (eventId: string): string => eventTable.find((e) => e.id === eventId)?.name ?? eventId;

type Scenario = ReturnType<typeof adaptScenario>;

function captainLines(profile: Profile, setup: BattleSetup, after: Scenario): SectionLines {
  const rode = (roster: Profile['sources']['captains'], ids: readonly string[]) =>
    ids.flatMap((id) => {
      const entry = roster.find((e) => e.id === id);
      return entry === undefined ? [] : [`${captainName(entry.captainId)} ${String(entry.level)}`];
    });
  const details: string[] = [];
  for (const entry of after.sources.captains) {
    const was = profile.sources.captains.find((e) => e.id === entry.id);
    if (was === undefined) details.push(`${captainName(entry.captainId)}: added at level ${String(entry.level)}`);
    else if (was.level !== entry.level || was.star !== entry.star) {
      const parts = [
        was.level !== entry.level ? `level ${String(was.level)} → ${String(entry.level)}` : '',
        was.star !== entry.star ? `star ${String(was.star)} → ${String(entry.star)}` : '',
      ].filter((part) => part !== '');
      details.push(`${captainName(entry.captainId)}: ${parts.join(', ')}`);
    }
  }
  const before = list(rode(profile.sources.captains, setup.active.captains));
  const next = list(rode(after.sources.captains, after.active.captains));
  const changed = details.length > 0 ? `${plural(details.length, 'captain changes', 'captains change')}; ` : '';
  return { summary: `${changed}riding ${before} → ${next}`, details };
}

function artifactLines(profile: Profile, setup: BattleSetup, after: Scenario): SectionLines {
  const rode = (roster: Profile['sources']['artifacts'], ids: readonly string[]) =>
    ids.flatMap((id) => {
      const entry = roster.find((e) => e.id === id);
      return entry === undefined ? [] : [`${artifactName(entry.artifactId)} ${String(entry.level)}`];
    });
  const details: string[] = [];
  for (const entry of after.sources.artifacts) {
    const was = profile.sources.artifacts.find((e) => e.id === entry.id);
    if (was === undefined) details.push(`${artifactName(entry.artifactId)}: added at level ${String(entry.level)}`);
    else if (was.level !== entry.level || was.star !== entry.star) {
      details.push(
        `${artifactName(entry.artifactId)}: level ${String(was.level)} → ${String(entry.level)}, star ${String(was.star)} → ${String(entry.star)}`,
      );
    }
  }
  return {
    summary: `Carrying ${list(rode(profile.sources.artifacts, setup.active.artifacts))} → ${list(rode(after.sources.artifacts, after.active.artifacts))}`,
    details,
  };
}

/** The lines for every section, from the account as it is now. Nothing is written. */
export function adaptLines(
  report: BattleReport,
  profile: Profile,
  setup: BattleSetup,
): Record<ReportSection, SectionLines> {
  const alone = (section: ReportSection): Scenario => adaptScenario(report, profile, setup, new Set([section]));
  const events = (s: BattleSetup['active']): string => list(s.events.map(eventName));

  const target = alone('target');
  const dragon = alone('dragon');
  const tiers = alone('tiers');
  const equipment = alone('equipment');
  const tierRows: TierRow[] = ['guardsmen', 'specialists', 'engineers', 'monsters'];
  const tierParts = tierRows.flatMap((row) => {
    const was = profile.troops[row]?.max ?? null;
    const now = tiers.troops[row]?.max ?? null;
    return was === now ? [] : [{ row, text: `${roman(was)} → ${roman(now)}` }];
  });

  return {
    target: {
      summary: `March ${setup.marchType} → ${target.marchType}, event ${events(setup.active)} → ${events(target.active)}`,
      details: [],
    },
    captains: captainLines(profile, setup, alone('captains')),
    artifacts: artifactLines(profile, setup, alone('artifacts')),
    equipment: {
      summary: `${plural(setup.active.equipment.length, 'piece', 'pieces')} worn → ${plural(equipment.active.equipment.length, 'piece', 'pieces')}`,
      details: [],
    },
    dragon: {
      summary:
        report.dragon === null
          ? null
          : `Army strength ${String(profile.sources.dragon.strength.army ?? 0)} → ${String(dragon.sources.dragon.strength.army ?? 0)}, army health ${String(profile.sources.dragon.health.army ?? 0)} → ${String(dragon.sources.dragon.health.army ?? 0)}`,
      details: [],
    },
    tiers: {
      summary:
        tierParts.length === 0
          ? null
          : tierParts
              .map(({ row, text }, index) => `${index === 0 ? row.charAt(0).toUpperCase() + row.slice(1) : row} ${text}`)
              .join(', '),
      details: [],
    },
  };
}


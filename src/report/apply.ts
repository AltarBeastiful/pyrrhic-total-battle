/**
 * B-47: writes the ticked sections of an imported report into the active profile and march. Captains the
 * account does not own are added, owned ones are adapted; nothing else about the account is touched.
 */
import { captains as captainTable, events as eventTable } from '@/data';
import { mintSourceId, updateSources } from '@/state/actions/bonuses';
import type { ProfileSources } from '@/state/schema';
import { selectActiveProfile, selectActiveSetup, useStore } from '@/state/store';

import { artifactRecordOf, entryFields } from './artifacts';
import { matchEquipment } from './equipment';
import type { BattleReport } from './parse';

export const REPORT_SECTIONS = ['target', 'captains', 'artifacts', 'equipment', 'dragon'] as const;
export type ReportSection = (typeof REPORT_SECTIONS)[number];

const plain = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]+/g, '');

/** The captain table's id for a name as the report spells it. */
export const captainIdOf = (name: string): string | undefined =>
  captainTable.find((record) => plain(record.name) === plain(name))?.id;

/** The event a target name belongs to, if Pyrrhic knows it. */
export const eventIdOf = (targetName: string): string | undefined =>
  eventTable.find((event) => plain(targetName).includes(plain(event.name.split(/[ '’]/)[0] ?? '')))?.id;

/** What the report's artifacts become: the ones Pyrrhic has a table for, and the names it has none for. */
export function artifactPlan(report: BattleReport) {
  const known = report.artifacts.flatMap((artifact) => {
    const record = artifactRecordOf(artifact.name);
    return record === undefined ? [] : [{ artifact, record }];
  });
  const unknown = report.artifacts.filter((a) => artifactRecordOf(a.name) === undefined).map((a) => a.name);
  return { known, unknown };
}

export function applyReport(report: BattleReport, sections: ReadonlySet<ReportSection>): void {
  const profile = selectActiveProfile(useStore.getState());
  if (profile === undefined) return;
  if (sections.has('dragon') && report.dragon !== null) {
    const { armyStrength, armyHealth } = report.dragon;
    updateSources(profile.id, (sources): ProfileSources => ({
      ...sources,
      dragon: {
        ...sources.dragon,
        strength: { ...sources.dragon.strength, army: armyStrength },
        health: { ...sources.dragon.health, army: armyHealth },
      },
    }));
  }
  const worn = sections.has('equipment')
    ? matchEquipment(
        report.equipment,
        profile.sources.equipment,
        selectActiveSetup(useStore.getState())?.active.equipment ?? [],
      ).entryIds
    : [];
  const ridden: string[] = [];
  const carried: string[] = [];
  if (sections.has('artifacts')) {
    updateSources(profile.id, (sources): ProfileSources => {
      let roster = sources.artifacts;
      for (const { artifact, record } of artifactPlan(report).known) {
        const fields = entryFields(artifact, record);
        const owned = roster.find((entry) => entry.artifactId === record.id);
        if (owned === undefined) {
          const id = mintSourceId();
          roster = [...roster, { id, artifactId: record.id, ...fields }];
          carried.push(id);
        } else {
          const { lines: _old, ...rest } = owned;
          roster = roster.map((entry) => (entry === owned ? { ...rest, ...fields } : entry));
          carried.push(owned.id);
        }
      }
      return { ...sources, artifacts: roster };
    });
  }
  if (sections.has('captains')) {
    updateSources(profile.id, (sources): ProfileSources => {
      let roster = sources.captains;
      for (const captain of report.captains) {
        const captainId = captainIdOf(captain.name);
        if (captainId === undefined) continue;
        const star = Math.max(0, Math.min(6, captain.stars - 1));
        const owned = roster.find((entry) => entry.captainId === captainId);
        if (owned === undefined) {
          const id = mintSourceId();
          roster = [...roster, { id, captainId, level: captain.level, star }];
          ridden.push(id);
        } else {
          roster = roster.map((entry) => (entry === owned ? { ...entry, level: captain.level, star } : entry));
          ridden.push(owned.id);
        }
      }
      return { ...sources, captains: roster };
    });
  }
  useStore.getState().updateActiveSetup((setup) => {
    let active = setup.active;
    let marchType = setup.marchType;
    if (sections.has('target')) {
      marchType = 'epic';
      const event = eventIdOf(report.target.name);
      if (event !== undefined) active = { ...active, events: [event] };
    }
    if (sections.has('captains')) active = { ...active, captains: ridden.slice(0, 3) };
    if (sections.has('dragon') && report.dragon !== null) active = { ...active, dragon: true };
    if (sections.has('equipment')) active = { ...active, equipment: worn };
    if (sections.has('artifacts')) active = { ...active, artifacts: carried.slice(0, 3) };
    return { marchType, active };
  });
}

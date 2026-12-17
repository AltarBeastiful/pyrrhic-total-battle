/**
 * B-47: writes the ticked sections of an imported report into the active profile and march. Captains the
 * account does not own are added, owned ones are adapted; nothing else about the account is touched.
 */
import { captains as captainTable, events as eventTable, getUnits } from '@/data';
import { mintSourceId, updateSources } from '@/state/actions/bonuses';
import type { BattleSetup, Profile, ProfileSources, ProfileTroops } from '@/state/schema';
import { selectActiveProfile, selectActiveSetup, useStore } from '@/state/store';

import { artifactRecordOf, entryFields, unexpressedLines } from './artifacts';
import { matchEquipment } from './equipment';
import type { BattleReport } from './parse';
import { plain, unitNamed } from './names';

export const REPORT_SECTIONS = ['target', 'captains', 'artifacts', 'equipment', 'dragon', 'tiers'] as const;
export type ReportSection = (typeof REPORT_SECTIONS)[number];

/** The captain table's id for a name as the report spells it. */
export const captainIdOf = (name: string): string | undefined =>
  captainTable.find((record) => plain(record.name) === plain(name))?.id;

/** The event a target name belongs to, if Pyrrhic knows it. */
export const eventIdOf = (targetName: string): string | undefined =>
  eventTable.find((event) => plain(targetName).includes(plain(event.name.split(/[ '’]/)[0] ?? '')))?.id;

/** Whether the report's target is an epic monster: the game names it so, or it is a known epic event's. */
export const isEpicTarget = (targetName: string): boolean =>
  /\bepic\b/i.test(targetName) || eventIdOf(targetName) !== undefined;

/** What the report's artifacts become: the ones Pyrrhic has a table for, and the names it has none for. */
export function artifactPlan(report: BattleReport) {
  const known = report.artifacts.flatMap((artifact) => {
    const record = artifactRecordOf(artifact.name);
    return record === undefined ? [] : [{ artifact, record }];
  });
  const unknown = report.artifacts.filter((a) => artifactRecordOf(a.name) === undefined).map((a) => a.name);
  const unexpressed = known.flatMap(({ artifact, record }) => unexpressedLines(artifact, record));
  return { known, unknown, unexpressed };
}

const TIER_ROWS = {
  guardsmen: 'guardsmen',
  specialist: 'specialists',
  engineers: 'engineers',
  monster: 'monsters',
} as const;
export type TierRow = (typeof TIER_ROWS)[keyof typeof TIER_ROWS];
export const TIER_ROW_ORDER: readonly TierRow[] = ['guardsmen', 'specialists', 'engineers', 'monsters'];

/** The highest tier the report's army fought with, per Troops row; rows the army had no unit of are absent. */
export function reportTiers(report: BattleReport): Partial<Record<TierRow, number>> {
  const sheets = getUnits();
  const highest: Partial<Record<TierRow, number>> = {};
  for (const bonus of report.unitBonuses) {
    const unit = unitNamed(bonus.name, sheets);
    const row =
      unit?.group === undefined ? undefined : (TIER_ROWS as Record<string, TierRow | undefined>)[unit.group];
    if (unit === undefined || row === undefined || unit.kind === 'mercenary') continue;
    highest[row] = Math.max(highest[row] ?? 0, unit.tier);
  }
  return highest;
}

/** The rows whose highest unlocked tier the report would raise, with the range they would get. */
export function tierChanges(
  report: BattleReport,
  troops: ProfileTroops,
): { row: TierRow; from: number | null; to: number }[] {
  const wanted = reportTiers(report);
  return TIER_ROW_ORDER.flatMap((row) => {
    const to = wanted[row];
    const range = troops[row];
    if (to === undefined || (range !== null && range.max >= to)) return [];
    return [{ row, from: range?.max ?? null, to }];
  });
}

/** The account and march as they would be once the ticked sections are applied. Nothing is written. */
export function adaptScenario(
  report: BattleReport,
  profile: Profile,
  setup: BattleSetup,
  sections: ReadonlySet<ReportSection>,
): {
  sources: ProfileSources;
  troops: ProfileTroops;
  marchType: BattleSetup['marchType'];
  active: BattleSetup['active'];
} {
  let sources = profile.sources;
  let active = setup.active;
  let marchType = setup.marchType;
  let troops = profile.troops;

  if (sections.has('target')) {
    marchType = 'epic';
    const event = eventIdOf(report.target.name);
    if (event !== undefined) active = { ...active, events: [event] };
  }

  if (sections.has('captains')) {
    let roster = sources.captains;
    const ridden: string[] = [];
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
    sources = { ...sources, captains: roster };
    active = { ...active, captains: ridden.slice(0, 3) };
  }

  if (sections.has('artifacts')) {
    let roster = sources.artifacts;
    const carried: string[] = [];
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
    sources = { ...sources, artifacts: roster };
    active = { ...active, artifacts: carried.slice(0, 3) };
  }

  if (sections.has('equipment')) {
    const { entryIds } = matchEquipment(report.equipment, sources.equipment, active.equipment);
    active = { ...active, equipment: entryIds };
  }

  if (sections.has('dragon') && report.dragon !== null) {
    // The level and grade now carry the army lines (from the game table), so the typed ones are cleared.
    const { army: _strength, ...strength } = sources.dragon.strength;
    const { army: _health, ...health } = sources.dragon.health;
    sources = {
      ...sources,
      dragon: { ...sources.dragon, level: report.dragon.level, grade: report.dragon.grade, strength, health },
    };
    active = { ...active, dragon: true };
  }

  if (sections.has('tiers')) {
    for (const { row, to } of tierChanges(report, troops)) {
      troops = { ...troops, [row]: { min: Math.min(troops[row]?.min ?? 1, to), max: to } };
    }
  }

  return { sources, troops, marchType, active };
}

/**
 * B-53: what one section writes, so it can be taken back alone. The store has no history, so the importer keeps
 * its own stack for the session. Every section owns separate fields, so each is its own step; nothing needs to
 * be bundled. Undo restores only that section's fields, leaving later edits to the rest of the account alone.
 */
interface Step {
  section: ReportSection;
  profileId: string;
  restore: (sources: ProfileSources) => ProfileSources;
  troops?: ProfileTroops;
  setup: Partial<Pick<BattleSetup, 'marchType'>> & { active: Partial<BattleSetup['active']> };
}

const undoStack: Step[] = [];

/** The sections applied so far and not yet undone, oldest first. */
export const appliedSections = (): ReportSection[] => undoStack.map((step) => step.section);

/** Forget the stack (a new import, a different profile). */
export const clearReportSteps = (): void => {
  undoStack.length = 0;
};

const stepFor = (section: ReportSection, profile: Profile, setup: BattleSetup): Step => {
  const before = profile.sources;
  switch (section) {
    case 'target':
      return {
        section,
        profileId: profile.id,
        restore: (s) => s,
        setup: { marchType: setup.marchType, active: { events: setup.active.events } },
      };
    case 'captains':
      return {
        section,
        profileId: profile.id,
        restore: (s) => ({ ...s, captains: before.captains }),
        setup: { active: { captains: setup.active.captains } },
      };
    case 'artifacts':
      return {
        section,
        profileId: profile.id,
        restore: (s) => ({ ...s, artifacts: before.artifacts }),
        setup: { active: { artifacts: setup.active.artifacts } },
      };
    case 'equipment':
      return {
        section,
        profileId: profile.id,
        restore: (s) => s,
        setup: { active: { equipment: setup.active.equipment } },
      };
    case 'dragon':
      return {
        section,
        profileId: profile.id,
        restore: (s) => ({ ...s, dragon: before.dragon }),
        setup: { active: { dragon: setup.active.dragon } },
      };
    case 'tiers':
      return {
        section,
        profileId: profile.id,
        restore: (s) => s,
        troops: profile.troops,
        setup: { active: {} },
      };
  }
};

/** Applies the ticked sections one at a time, each as its own undoable step, in the table's order. */
export function applyReport(report: BattleReport, sections: ReadonlySet<ReportSection>): void {
  for (const section of REPORT_SECTIONS) {
    if (!sections.has(section)) continue;
    const state = useStore.getState();
    const profile = selectActiveProfile(state);
    const setup = selectActiveSetup(state);
    if (profile === undefined || setup === undefined) return;
    const adapted = adaptScenario(report, profile, setup, new Set([section]));
    undoStack.push(stepFor(section, profile, setup));
    updateSources(profile.id, () => adapted.sources);
    if (adapted.troops !== profile.troops)
      state.updateProfile(profile.id, () => ({ troops: adapted.troops }));
    state.updateActiveSetup({ marchType: adapted.marchType, active: adapted.active });
  }
}

/** Takes back the last applied section; returns it, or undefined when nothing is left to undo. */
export function undoReportStep(): ReportSection | undefined {
  const step = undoStack.pop();
  if (step === undefined) return undefined;
  const state = useStore.getState();
  const setup = selectActiveSetup(state);
  if (setup === undefined || selectActiveProfile(state)?.id !== step.profileId) return step.section;
  updateSources(step.profileId, step.restore);
  if (step.troops !== undefined) {
    const troops = step.troops;
    state.updateProfile(step.profileId, () => ({ troops }));
  }
  state.updateActiveSetup((current) => ({
    ...step.setup,
    active: { ...current.active, ...step.setup.active },
  }));
  return step.section;
}

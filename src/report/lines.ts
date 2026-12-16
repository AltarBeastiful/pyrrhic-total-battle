/** Every section is worked out by adapting the scenario with that section alone, so the lines are the numbers Apply writes. */
import {
  artifacts as artifactTable,
  captains as captainTable,
  equipment as equipmentTable,
  events as eventTable,
} from '@/data';
import type { BattleSetup, Profile } from '@/state/schema';

import { adaptScenario, TIER_ROW_ORDER } from './apply';
import type { ReportSection, TierRow } from './apply';
import type { BattleReport } from './parse';

export type ChangeKind = 'march' | 'event' | 'captain' | 'artifact' | 'piece' | 'dragon' | 'tier';

/** One thing that Apply would change: what the account holds now, and what it would hold after. */
export interface ChangeItem {
  key: string;
  kind: ChangeKind;
  label: string;
  /** Short figures for the two columns. */
  now: string;
  after: string;
  /** The same change as a sentence for a screen reader. */
  said: string;
  /** For a tier row: the troop group and the two tiers, so the figures wear the tier ink. */
  tier?: { group: TierRow; now: number | null; after: number };
}

export interface SectionLines {
  /** Only the items that differ; empty when the account already matches the report for this section. */
  items: ChangeItem[];
}

const ROMAN = ['none', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
const roman = (tier: number | null): string => ROMAN[tier ?? 0] ?? String(tier);
const list = (names: readonly string[]): string => (names.length === 0 ? 'none' : names.join(', '));
const dash = '—';
const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

const nameIn = (table: readonly { id: string; name: string }[], id: string): string =>
  table.find((row) => row.id === id)?.name ?? id;
const captainName = (id: string): string => nameIn(captainTable, id);
const artifactName = (id: string): string => nameIn(artifactTable, id);
const eventName = (id: string): string => nameIn(eventTable, id);
const equipmentName = (id: string): string => nameIn(equipmentTable, id);

type Scenario = ReturnType<typeof adaptScenario>;
interface Leveled {
  level: number;
  /** A captain's star index, or an artifact's "2.1" notation. */
  star: number | string;
  lines?: unknown;
}
const starred = (value: Leveled): boolean => Number(value.star) > 0;

const levelText = (value: Leveled | undefined): string =>
  value === undefined ? dash : `Lv ${String(value.level)}${starred(value) ? ` ★${String(value.star)}` : ''}`;
const levelSaid = (value: Leveled | undefined): string =>
  value === undefined
    ? 'none'
    : `level ${String(value.level)}${starred(value) ? `, star ${String(value.star)}` : ''}`;

function item(
  kind: ChangeKind,
  key: string,
  label: string,
  now: string,
  after: string,
  said: { now: string; after: string } = { now, after },
): ChangeItem {
  return { key, kind, label, now, after, said: `${label}: ${said.now} to ${said.after}` };
}

/** The roster entries the report adds or moves, and then the line-up that rides or is carried. */
function rosterItems<E extends Leveled & { id: string }>(
  kind: 'captain' | 'artifact',
  was: readonly E[],
  after: readonly E[],
  nameOf: (entry: E) => string,
  rodeBefore: readonly string[],
  rodeAfter: readonly string[],
  lineLabel: string,
): ChangeItem[] {
  const items: ChangeItem[] = [];
  for (const entry of after) {
    const old = was.find((e) => e.id === entry.id);
    const rolled = old !== undefined && JSON.stringify(old.lines) !== JSON.stringify(entry.lines);
    if (old !== undefined && old.level === entry.level && old.star === entry.star && !rolled) continue;
    items.push(
      item(kind, entry.id, nameOf(entry), levelText(old), `${levelText(entry)}${rolled ? ' · lines' : ''}`, {
        now: levelSaid(old),
        after: `${levelSaid(entry)}${rolled ? ', new random lines' : ''}`,
      }),
    );
  }
  // Nothing rode before and every one that rides now is a row above: the rows already say it.
  const implied =
    rodeBefore.length === 0 && rodeAfter.every((name) => items.some((row) => row.label === name));
  if (rodeBefore.join('|') !== rodeAfter.join('|') && !implied)
    items.push(item(kind, 'line-up', lineLabel, list(rodeBefore), list(rodeAfter)));
  return items;
}

function captainItems(profile: Profile, setup: BattleSetup, after: Scenario): ChangeItem[] {
  const rode = (roster: Profile['sources']['captains'], ids: readonly string[]) =>
    ids.flatMap((id) => {
      const entry = roster.find((e) => e.id === id);
      return entry === undefined ? [] : [captainName(entry.captainId)];
    });
  return rosterItems(
    'captain',
    profile.sources.captains,
    after.sources.captains,
    (entry) => captainName(entry.captainId),
    rode(profile.sources.captains, setup.active.captains),
    rode(after.sources.captains, after.active.captains),
    'Riding',
  );
}

function artifactItems(profile: Profile, setup: BattleSetup, after: Scenario): ChangeItem[] {
  const carried = (roster: Profile['sources']['artifacts'], ids: readonly string[]) =>
    ids.flatMap((id) => {
      const entry = roster.find((e) => e.id === id);
      return entry === undefined ? [] : [artifactName(entry.artifactId)];
    });
  return rosterItems(
    'artifact',
    profile.sources.artifacts,
    after.sources.artifacts,
    (entry) => artifactName(entry.artifactId),
    carried(profile.sources.artifacts, setup.active.artifacts),
    carried(after.sources.artifacts, after.active.artifacts),
    'Carrying',
  );
}

function equipmentItems(profile: Profile, setup: BattleSetup, after: Scenario): ChangeItem[] {
  const nameOfEntry = (id: string): string => {
    const entry = profile.sources.equipment.find((e) => e.id === id);
    return entry === undefined ? id : equipmentName(entry.equipmentId);
  };
  const was = new Set(setup.active.equipment);
  const next = new Set(after.active.equipment);
  return [
    ...[...was].filter((id) => !next.has(id)).map((id) => item('piece', id, nameOfEntry(id), 'Worn', dash)),
    ...[...next].filter((id) => !was.has(id)).map((id) => item('piece', id, nameOfEntry(id), dash, 'Worn')),
  ];
}

export function adaptLines(
  report: BattleReport,
  profile: Profile,
  setup: BattleSetup,
): Record<ReportSection, SectionLines> {
  const alone = (section: ReportSection): Scenario =>
    adaptScenario(report, profile, setup, new Set([section]));
  const events = (s: BattleSetup['active']): string => list(s.events.map(eventName));

  const target = alone('target');
  const dragon = alone('dragon');
  const tiers = alone('tiers');

  const targetItems: ChangeItem[] = [];
  if (target.marchType !== setup.marchType)
    targetItems.push(
      item('march', 'march', 'March type', capital(setup.marchType), capital(target.marchType)),
    );
  if (events(setup.active) !== events(target.active))
    targetItems.push(item('event', 'event', 'Event', events(setup.active), events(target.active)));

  const dragonItems: ChangeItem[] = [];
  if (report.dragon !== null) {
    const figure = (label: string, was: number | undefined, now: number | undefined) =>
      (was ?? 0) === (now ?? 0) ? [] : [item('dragon', label, label, String(was ?? 0), String(now ?? 0))];
    dragonItems.push(
      ...figure('Army strength', profile.sources.dragon.strength.army, dragon.sources.dragon.strength.army),
      ...figure('Army health', profile.sources.dragon.health.army, dragon.sources.dragon.health.army),
    );
    if (setup.active.dragon !== dragon.active.dragon)
      dragonItems.push(item('dragon', 'on', 'Dragon', 'Off', 'On'));
  }

  const tierItems = TIER_ROW_ORDER.flatMap((group) => {
    const was = profile.troops[group]?.max ?? null;
    const now = tiers.troops[group]?.max ?? null;
    if (was === now || now === null) return [];
    const changed = item('tier', group, capital(group), roman(was), roman(now), {
      now: was === null ? 'none' : `tier ${roman(was)}`,
      after: `tier ${roman(now)}`,
    });
    return [{ ...changed, tier: { group, now: was, after: now } }];
  });

  return {
    target: { items: targetItems },
    captains: { items: captainItems(profile, setup, alone('captains')) },
    artifacts: { items: artifactItems(profile, setup, alone('artifacts')) },
    equipment: { items: equipmentItems(profile, setup, alone('equipment')) },
    dragon: { items: dragonItems },
    tiers: { items: tierItems },
  };
}

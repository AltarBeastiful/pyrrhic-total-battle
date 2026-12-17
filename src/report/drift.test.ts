/**
 * B-75: where Pyrrhic has drifted from the battle. The first block reads the full Arachne report against a
 * constructed account; the second builds small reports whose figures are worked by hand.
 */
import { beforeEach, describe, expect, test } from 'vitest';

import { newRoot } from '@/state/defaults';
import type { BattleSetup, Profile } from '@/state/schema';
import { selectActiveProfile, selectActiveSetup, useStore } from '@/state/store';

import { bonusDrift } from './drift';
import type { BonusDrift, DriftRow } from './drift';
import sample from './fixtures/pyrrhic-v1-arachne-full.json?raw';
import { parseReport } from './parse';
import type { BattleReport, ReportSource, ReportUnitBonus } from './parse';

let profile: Profile;
let setup: BattleSetup;
beforeEach(() => {
  useStore.getState().replaceDocument(newRoot());
  profile = selectActiveProfile(useStore.getState())!;
  setup = selectActiveSetup(useStore.getState())!;
});

const permanent = (id: string, health: object, strength: object) => {
  profile = {
    ...profile,
    sources: {
      ...profile.sources,
      permanent: profile.sources.permanent.map((row) =>
        row.builtin === id ? { ...row, health, strength } : row,
      ),
    },
  };
};

const text = (row: DriftRow): string =>
  [
    row.list,
    row.stat,
    row.scope.name ?? row.scope.keys.join('+'),
    row.source ?? 'unlisted',
    `${String(row.pyrrhic)}>${String(row.battle)}`,
    String(row.delta),
    row.explain
      .map((one) =>
        one.kind === 'possible'
          ? `?${one.label}`
          : one.kind === 'unaccounted'
            ? `x${String(one.amount)}`
            : 'up',
      )
      .join(','),
  ].join(' | ');
const lines = (drift: BonusDrift) => drift.rows.map(text).sort();

/** The account the full report is read against: the owner's figures, without his ids. */
function arachneAccount() {
  permanent(
    'heroTalents',
    { guardsmen: 1.5, melee: 0.5, mounted: 0.5, ranged: 0.5 },
    { engineers: 1.5, guardsmen: 130.5, melee: 45, monster: 130.5, mounted: 45, ranged: 45, specialist: 1.5 },
  );
  permanent('hallOfFame', { army: 26.25 }, { army: 26.25 });
  permanent('customization', { army: 5, flying: -1 }, {});
  permanent(
    'armyModernization',
    { army: 19, melee: 18, mounted: 3, ranged: 3 },
    { army: 19, flying: 20, melee: 34, mounted: 33, ranged: 33 },
  );
  permanent('monstersBoost', {}, { beast: 4 });
  const piece = (id: string, quality: 'poor' | 'uncommon' | 'rare') => ({
    id,
    equipmentId: 'guardsmens-courage',
    quality,
  });
  profile = {
    ...profile,
    sources: {
      ...profile.sources,
      vipLevel: 8,
      equipment: [
        piece('r', 'rare'),
        piece('u1', 'uncommon'),
        piece('u2', 'uncommon'),
        piece('p1', 'poor'),
        piece('p2', 'poor'),
      ],
    },
  };
  setup = {
    ...setup,
    active: { ...setup.active, vip: true, otherPills: ['personal-strength-bonus'] },
  };
}

const full = (): BattleReport => {
  const parsed = parseReport(sample);
  if (!parsed.ok) throw new Error(parsed.reason);
  return parsed.report;
};

describe('the full Arachne report', () => {
  test('army rows, then the rows by type', () => {
    arachneAccount();
    expect(lines(bonusDrift(full(), profile, setup))).toEqual(
      [
        'army | strength | army | unlisted | 73>105.5 | 32.5 | ?+25,x7.5',
        'army | health | army | Hall of Fame | 26.25>22.5 | -3.75 | up',
        'type | strength | guardsmen | Equipment | 21>31 | 10 | ',
        'type | health | guardsmen | Equipment | 21>31 | 10 | ',
        'type | crit | guardsmen | Equipment · Hero Talents | 1.2>4.8 | 3.6 | ',
        'type | crit | monster | Hero Talents | 0>3 | 3 | ',
        'type | health | mounted | unlisted | 53>58 | 5 | x5',
        'type | health | Epic Monster Hunter | unlisted | 53>48 | -5 | ?Customization army 5',
      ].sort(),
    );
  });

  test('an upgrade made since the fight sorts after the real gaps', () => {
    arachneAccount();
    const { rows } = bonusDrift(full(), profile, setup);
    expect(rows.at(-1)!.source).toBe('Hall of Fame');
  });
});

/** Base figures of the units the hand-built reports use. */
const BASE: Record<string, { id: number; strength: number; health: number }> = {
  'Archer I': { id: 1, strength: 50, health: 150 },
  'Archer II': { id: 2, strength: 90, health: 270 },
  'Spearman I': { id: 5, strength: 50, health: 150 },
  'Rider III': { id: 11, strength: 320, health: 960 },
};

interface Fighter {
  name: keyof typeof BASE;
  /** The unlisted strength and health it fought with; null leaves it without a clean line. */
  strength: number | null;
  health: number | null;
  sources?: ReportSource[];
}

const line = (effectId: number, stat: ReportSource['stat'], percent: number, name = 'x'): ReportSource => ({
  effectId,
  stat,
  percent,
  name,
});

/** A report whose damage lines say exactly these unlisted figures. */
function battle(fighters: Fighter[]): BattleReport {
  const unitBonuses: ReportUnitBonus[] = fighters.map(({ name, sources = [] }) => {
    const total = (stat: ReportSource['stat']) =>
      sources.filter((one) => one.stat === stat).reduce((sum, one) => sum + one.percent, 0);
    const base = BASE[name]!;
    return {
      unitId: base.id,
      name: String(name),
      count: 1000,
      strength: total('strength'),
      health: total('health'),
      crit: total('crit'),
      epicStrength: total('epic'),
      baseStrength: base.strength,
      baseHealth: base.health,
      sources,
    };
  });
  const steps = fighters.flatMap(({ name, strength, health }, index) => {
    const base = BASE[name]!;
    const bonus = unitBonuses[index]!;
    const hit = { bonusDamage: 0, critDamage: 0, strikers: 1000 };
    return [
      ...(strength === null
        ? []
        : [
            {
              ...hit,
              side: 'A' as const,
              striker: base.id,
              target: 99,
              damage: 1000 * base.strength * (1 + (bonus.strength + strength) / 100),
              countAfter: 1,
            },
          ]),
      ...(health === null
        ? []
        : [
            {
              ...hit,
              side: 'D' as const,
              striker: 99,
              target: base.id,
              damage: 1000 * base.health * (1 + (bonus.health + health) / 100),
              countAfter: 0,
            },
          ]),
    ];
  });
  return {
    entryId: 'e',
    target: { name: 'Troll Camp', level: 1 },
    fought: null,
    captains: [],
    artifacts: [],
    equipment: [],
    hitOrder: [],
    dragon: null,
    warnings: [],
    unitBonuses,
    steps,
  };
}

const HOF_STRENGTH = 53034; // army strength, level 35: 26.25
const HOF_HEALTH = 54029; // army health, level 30: 22.5

const all = (strength: number, health: number, sources: ReportSource[] = []): Fighter[] =>
  (['Archer I', 'Spearman I', 'Rider III'] as const).map((name) => ({ name, strength, health, sources }));

test('an account that matches the battle has no row, and says what it compared', () => {
  permanent('hallOfFame', { army: 22.5 }, { army: 26.25 });
  setup = { ...setup, active: { ...setup.active, otherPills: ['personal-strength-bonus'] } };
  const listed = [line(HOF_STRENGTH, 'strength', 26.25), line(HOF_HEALTH, 'health', 22.5)];
  const drift = bonusDrift(battle(all(25, 0, listed)), profile, setup);
  expect(drift.rows).toEqual([]);
  expect(drift.matches).toEqual([
    { source: 'Hall of Fame', stats: ['strength', 'health'] },
    { source: null, stats: ['strength', 'health'] },
  ]);
});

test('a gap under 25 that nothing fits stays unaccounted: 7.5 is never 25 less 17.5', () => {
  const drift = bonusDrift(battle(all(7.5, 0)), profile, setup);
  expect(lines(drift)).toEqual(['army | strength | army | unlisted | 0>7.5 | 7.5 | x7.5']);
});

test('a +25 pill that is off is a candidate, one that is on is one for -25', () => {
  expect(lines(bonusDrift(battle(all(25, 0)), profile, setup))).toEqual([
    'army | strength | army | unlisted | 0>25 | 25 | ?Clan +25,?Kingdom +25,?Personal +25,?Title +25',
  ]);
  setup = { ...setup, active: { ...setup.active, otherPills: ['personal-strength-bonus'] } };
  expect(lines(bonusDrift(battle(all(0, 0)), profile, setup))).toEqual([
    'army | strength | army | unlisted | 25>0 | -25 | ?Personal Strength Bonus',
  ]);
});

test('VIP is a candidate only when one level gives the gap on strength and health both', () => {
  const labels = (strength: number, health: number) =>
    bonusDrift(battle(all(strength, health)), profile, setup).rows.flatMap((row) =>
      row.explain.map((one) => (one.kind === 'possible' ? one.label : one.kind)),
    );
  // VIP off: level 8 is 4 % of both.
  expect(labels(4, 4)).toEqual(['VIP 8', 'VIP 8']);
  expect(labels(4, 0)).toEqual(['unaccounted']);
});

test('a family with no clean line is not measured, and takes no figure from another', () => {
  const [archer, spearman, rider] = all(7.5, 0);
  const drift = bonusDrift(
    battle([archer!, spearman!, { ...rider!, strength: null, health: null }]),
    profile,
    setup,
  );
  expect(drift.notMeasured).toEqual([
    { stat: 'strength', scope: { keys: ['mounted'], name: null } },
    { stat: 'health', scope: { keys: ['mounted'], name: null } },
  ]);
});

test('with one family measured nothing is called army-wide', () => {
  const drift = bonusDrift(battle([{ name: 'Rider III', strength: 7.5, health: 0 }]), profile, setup);
  expect(drift.rows.map((row) => row.list)).toEqual(['type']);
});

test('a listed effect Pyrrhic holds in another listed row is no difference', () => {
  permanent('armyModernization', {}, { army: 26.25 });
  const drift = bonusDrift(battle(all(0, 0, [line(HOF_STRENGTH, 'strength', 26.25)])), profile, setup);
  expect(drift.rows).toEqual([]);
});

test('nor when it is typed as a source of your own', () => {
  const custom = { id: 'mine', name: 'Mine', health: {}, strength: { army: 26.25 }, special: {} };
  profile = { ...profile, sources: { ...profile.sources, custom: [custom] } };
  setup = { ...setup, active: { ...setup.active, custom: ['mine'] } };
  const drift = bonusDrift(battle(all(0, 0, [line(HOF_STRENGTH, 'strength', 26.25)])), profile, setup);
  expect(drift.rows).toEqual([]);
});

test('a line that only looks like research goes by its own name', () => {
  const mystery = line(999999, 'strength', 5, 'Army strength I, research level 99');
  const drift = bonusDrift(battle(all(0, 0, [mystery])), profile, setup);
  expect(drift.rows.map((row) => row.source)).toEqual(['Army strength I, research level 99']);
});

test('a talent below what Pyrrhic holds by one level is marked, any other excess is not', () => {
  const at = (held: number) => {
    permanent('hallOfFame', { army: held }, {});
    return bonusDrift(battle(all(0, 0, [line(HOF_HEALTH, 'health', 22.5)])), profile, setup).rows[0]!.explain;
  };
  expect(at(26.25)).toEqual([{ kind: 'upgraded' }]);
  expect(at(26)).toEqual([]);
});

test('a report with no dragon switches the dragon off for the compare', () => {
  profile = {
    ...profile,
    sources: { ...profile.sources, dragon: { ...profile.sources.dragon, level: 97, grade: 3 } },
  };
  setup = { ...setup, active: { ...setup.active, dragon: true } };
  expect(bonusDrift(battle(all(0, 0)), profile, setup).rows).toEqual([]);
});

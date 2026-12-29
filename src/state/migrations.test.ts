import { describe, expect, it, vi } from 'vitest';

import { newRoot, newSavedStack } from './defaults';
import {
  migrate,
  migrateProfile,
  migrateSavedStack,
  migrations,
  readSchemaVersion,
  splitTroopExclusions,
} from './migrations';
import { SCHEMA_VERSION } from './schema';

/**
 * A hand-written v1 document: the fixture ADR-0004 asks for, so the migration chain is exercised by a
 * literal payload and not only by whatever `newRoot()` happens to produce today.
 *
 * Its `troops.excludedUnitIds` carries all three cases v1 → v2 has to tell apart: a guardsman the
 * March left out (`rider-1`), a monster of a tier the account *has* passed (`battle-boar`, M3 under
 * an M3–M4 range), and a monster of the top tier it has not unlocked (`magic-dragon`, M4). Only the
 * last one is technology; the other two are march decisions and move to the setups.
 */
function v1Fixture(): Record<string, unknown> {
  const setup = {
    id: '11111111-1111-4111-8111-111111111111',
    updatedAt: 1_757_000_000_000,
    rev: 2,
    deviceId: 'device-a',
    name: 'Epic bear',
    active: {
      captains: ['captain-entry-1'],
      equipment: [],
      artifacts: [],
      titles: [],
      hero: false,
      events: ['ragnarok-fenrir'],
      otherPills: ['personal'],
      vip: true,
      dragon: true,
      unknown: false,
      custom: [],
    },
    housing: { leadership: 4100, authority: 300, dominance: 120 },
    enemy: { melee: 1, ranged: 1, mounted: 1, flying: 1 },
    options: {
      method: 'elite',
      strictMercsAboveMonsters: false,
      monstersLast: false,
      roundTo10: true,
    },
    priority: 'avgDamage',
    recoveryPlan: { mode: 'selective', selectiveTop: 3 },
  };
  const second = { ...setup, id: '44444444-4444-4444-8444-444444444444', name: 'Arachne 8-stack' };
  return {
    schemaVersion: 1,
    dataVersion: 1,
    deviceId: 'device-a',
    deviceName: "Rémi's phone",
    activeProfileId: '22222222-2222-4222-8222-222222222222',
    profiles: [
      {
        id: '22222222-2222-4222-8222-222222222222',
        updatedAt: 1_757_000_000_000,
        rev: 7,
        deviceId: 'device-a',
        name: 'Main account',
        createdAt: 1_756_000_000_000,
        troops: {
          guardsmen: { min: 1, max: 3 },
          specialists: { min: 1, max: 2 },
          engineers: { min: 1, max: 2 },
          monsters: { min: 3, max: 4 },
          topTierExcluded: { guardsmen: ['mounted'], specialists: [] },
          excludedUnitIds: ['rider-1', 'battle-boar', 'magic-dragon'],
        },
        mercenaries: {
          selected: [
            { id: 'mercenary-1', cap: 22 },
            { id: 'mercenary-2', cap: null },
          ],
          custom: [
            {
              id: 'custom-merc-1',
              name: 'Event brute',
              health: 1200,
              strength: 340,
              cost: 12,
              revivalGold: 4,
              doubleDamageChance: 5,
              role: 'guardsmen',
              category: 'melee',
            },
          ],
        },
        sources: {
          permanent: [
            {
              id: 'heroTalents',
              name: 'Hero Talents',
              builtin: 'heroTalents',
              health: { army: 3 },
              strength: {},
            },
          ],
          captains: [{ id: 'captain-entry-1', captainId: 'aydae', level: 40, star: 3 }],
          equipment: [{ id: 'equip-1', equipmentId: 'helmet', quality: 'legendary' }],
          artifacts: [{ id: 'artifact-1', artifactId: 'crown', level: 20, star: '2.0' }],
          titles: ['baron'],
          vipLevel: 9,
          dragon: { health: { army: 2 }, strength: { army: 2 } },
          unknown: { health: {}, strength: {} },
          custom: [],
        },
        recovery: {
          templeLevel: 20,
          trainingCostReduction: { guardsmen: 12.5 },
          trainingSpeed: {},
          plan: { mode: 'retrain' },
        },
        setups: [setup, second],
        activeSetupId: setup.id,
        savedStacks: [],
      },
    ],
    tombstones: [{ id: '33333333-3333-4333-8333-333333333333', deletedAt: 1_756_500_000_000 }],
    ui: { theme: 'dark' },
  };
}

/**
 * The same account as written by a v6 build: the v1 fixture with every field v2–v6 removed taken out,
 * and no `upgrades` list, which v7 adds (W17 C2).
 */
function v6Fixture(): Record<string, unknown> {
  const fixture = v1Fixture();
  const profile = (fixture.profiles as Record<string, unknown>[])[0]!;
  const sources = profile.sources as Record<string, unknown>;
  delete sources.unknown;
  for (const setup of profile.setups as Record<string, Record<string, unknown>>[]) {
    delete setup.active!.unknown;
    setup.recoveryPlan = { mode: 'selective', reviveFamilies: ['monsters'] };
  }
  return { ...fixture, schemaVersion: 6 };
}

/**
 * The same account as written by a v7 build: the v6 fixture with its `upgrades` list, plus a saved
 * march whose captured setup was written at v7 too. No setup names a march type, which v8 adds (W17
 * C5-0).
 */
function v7Fixture(): Record<string, unknown> {
  const fixture = v6Fixture();
  const profile = (fixture.profiles as Record<string, unknown>[])[0]!;
  profile.upgrades = [];
  const [first] = profile.setups as Record<string, unknown>[];
  profile.savedStacks = [
    {
      id: '55555555-5555-4555-8555-555555555555',
      updatedAt: 1_757_000_000_000,
      rev: 1,
      deviceId: 'device-a',
      name: 'Bear, saved',
      createdAt: 1_757_000_000_000,
      setup: structuredClone(first),
      totals: { health: { army: 3 }, strength: {}, special: {} },
      counts: [{ unitId: 'archer-1', count: 930 }],
      summary: {
        minDamage: 1,
        maxDamage: 3,
        avgDamage: 2,
        damagePerSilver: 0,
        damagePerGold: 0,
        damagePerDragonCoin: 0,
        recovery: { silver: 0, gold: 0, dragonCoins: 0, seconds: 0 },
      },
      dataVersion: 1,
    },
  ];
  return { ...fixture, schemaVersion: 7 };
}

/**
 * The same account as written by a v8 build: the v7 fixture with every setup, saved ones included, naming
 * its march type. No profile carries settings, which v9 adds (`docs/plans/burn-ceiling.md` §3.1).
 */
function v8Fixture(): Record<string, unknown> {
  const fixture = v7Fixture();
  const profile = (fixture.profiles as Record<string, unknown>[])[0]!;
  const named = (setup: unknown) => ({ ...(setup as Record<string, unknown>), marchType: 'unspecified' });
  profile.setups = (profile.setups as unknown[]).map(named);
  profile.savedStacks = (profile.savedStacks as Record<string, unknown>[]).map((stack) => ({
    ...stack,
    setup: named(stack.setup),
  }));
  return { ...fixture, schemaVersion: 8 };
}

/**
 * The same account as written by a v9 build: the v8 fixture with every profile carrying its settings, and
 * one piece of equipment carrying the wearer name v10 retires (B-19).
 */
function v9Fixture(): Record<string, unknown> {
  const fixture = v8Fixture();
  const profile = (fixture.profiles as Record<string, unknown>[])[0]!;
  profile.settings = { poolLine: 'neither', poolLineRule: 'push' };
  const sources = profile.sources as Record<string, unknown>;
  sources.equipment = [{ id: 'equip-1', equipmentId: 'helmet', quality: 'legendary', name: 'Aydae' }];
  return { ...fixture, schemaVersion: 9 };
}

describe('readSchemaVersion', () => {
  it('reads an integer version and falls back to 0', () => {
    expect(readSchemaVersion({ schemaVersion: 3 })).toBe(3);
    expect(readSchemaVersion({})).toBe(0);
    expect(readSchemaVersion('nonsense')).toBe(0);
  });
});

describe('migrate', () => {
  it('accepts a v1 fixture and carries everything it said forward', () => {
    const doc = migrate(v1Fixture());
    expect(doc.schemaVersion).toBe(SCHEMA_VERSION);
    expect(doc.profiles).toHaveLength(1);
    expect(doc.profiles[0]?.setups[0]?.priority).toBe('avgDamage');
    expect(doc.profiles[0]?.mercenaries.custom[0]?.name).toBe('Event brute');
    expect(doc.tombstones).toHaveLength(1);
    expect(doc.ui.theme).toBe('dark');
  });

  it('v1 → v2 moves march exclusions to the setups and leaves the technology alone', () => {
    // The step on its own: v3 takes the setups' list away again, so the end of the chain cannot
    // show what this one did.
    const fixture = v1Fixture();
    const profile = splitTroopExclusions((fixture.profiles as Record<string, unknown>[])[0]!);
    const troops = profile.troops as Record<string, unknown>;

    // Only the top-tier monster the account has not unlocked stays on the profile.
    expect(troops.excludedUnitIds).toEqual(['magic-dragon']);
    // The two march decisions land on every setup, because which march they were taken out of is
    // not knowable from a v1 document — and each march keeps the army the player last saw.
    const setups = profile.setups as Record<string, unknown>[];
    for (const setup of setups) {
      expect(setup.excludedUnitIds).toEqual(['rider-1', 'battle-boar']);
    }
    expect(setups).toHaveLength(2);
  });

  it('v1 → v2 keeps a monster exclusion that is not at the top tier out of the profile', () => {
    const fixture = v1Fixture();
    const profile = (fixture.profiles as Record<string, unknown>[])[0]!;
    // No monster row at all: nothing about a monster id can be technology.
    (profile.troops as Record<string, unknown>).monsters = null;

    const split = splitTroopExclusions(profile);
    expect((split.troops as Record<string, unknown>).excludedUnitIds).toEqual([]);
    expect((split.setups as Record<string, unknown>[])[0]?.excludedUnitIds).toEqual([
      'rider-1',
      'battle-boar',
      'magic-dragon',
    ]);
    // …and the whole chain then keeps the technology empty: nothing here was ever technology.
    expect(migrate(fixture).profiles[0]?.troops.excludedUnitIds).toEqual([]);
  });

  it('v2 → v3 discards the setup’s pinned and left-out lists, and keeps the technology', () => {
    const fixture = v1Fixture();
    const profile = (fixture.profiles as Record<string, unknown>[])[0]!;
    (profile.troops as Record<string, unknown>).excludedUnitIds = ['magic-dragon'];
    const setups = profile.setups as Record<string, unknown>[];
    setups[0]!.excludedUnitIds = ['archer-2'];
    setups[0]!.pinnedUnitIds = ['rider-1'];
    setups[1]!.excludedUnitIds = [];

    const migrated = migrate({ ...fixture, schemaVersion: 2 }).profiles[0];
    // What a march left out and what it kept are gone: both were march state, and a march's own
    // left-out list now lives with the result on screen (S-53).
    for (const setup of migrated?.setups ?? []) {
      expect(setup).not.toHaveProperty('excludedUnitIds');
      expect(setup).not.toHaveProperty('pinnedUnitIds');
    }
    // The technology is untouched.
    expect(migrated?.troops.excludedUnitIds).toEqual(['magic-dragon']);
  });

  it('carries a v1 document all the way to the current version with neither list on any setup', () => {
    const doc = migrate(v1Fixture());
    expect(doc.schemaVersion).toBe(SCHEMA_VERSION);
    for (const setup of doc.profiles[0]?.setups ?? []) {
      expect(setup).not.toHaveProperty('excludedUnitIds');
      expect(setup).not.toHaveProperty('pinnedUnitIds');
    }
    expect(newRoot().profiles[0]?.setups[0]).not.toHaveProperty('excludedUnitIds');
  });

  it('reads a v3 setup that chose Complete optimization as a plan, and drops the campaign card', () => {
    // S-56: the S-54 method was removed as superseded by the plan, and the two fields it shared with it
    // left the card. The horizon and the silver are policy numbers now (`src/config.ts`), so a stored
    // `campaign` has nowhere left to be read — dropping it *is* the migration.
    const fixture = v1Fixture();
    const setups = (fixture.profiles as Record<string, unknown>[])[0]!.setups as Record<string, unknown>[];
    setups[0]!.options = { ...(setups[0]!.options as Record<string, unknown>), method: 'complete' };
    setups[0]!.campaign = { marches: 4, silverBudget: 1_000_000 };

    const migrated = migrate({ ...fixture, schemaVersion: 3 });
    expect(migrated.profiles[0]?.setups[0]?.options.method).toBe('plan');
    expect(migrated.profiles[0]?.setups[0]).not.toHaveProperty('campaign');
    // A setup that chose something else keeps its method, and loses the campaign all the same.
    expect(migrated.profiles[0]?.setups[1]?.options.method).toBe('elite');
    expect(migrated.profiles[0]?.setups[1]).not.toHaveProperty('campaign');
  });

  it('reaches inside a saved stack, whose captured setup chose the removed method', () => {
    // A saved stack is a whole setup, frozen; `3 → 4` has to edit *its* copy or the stack stops parsing.
    const root = newRoot('desktop');
    const setup = root.profiles[0]?.setups[0];
    if (setup === undefined) throw new Error('newRoot() must create one setup');
    const raw = JSON.parse(JSON.stringify(newSavedStack('Bear', setup, 'device-a'))) as {
      setup: Record<string, unknown>;
    };
    raw.setup.options = { ...(raw.setup.options as Record<string, unknown>), method: 'complete' };
    raw.setup.campaign = { marches: 4 };

    const migrated = migrateSavedStack(raw, 3);
    expect(migrated.setup.options.method).toBe('plan');
    expect(migrated.setup).not.toHaveProperty('campaign');
  });

  it('v4 → v5 drops the unexplained remainder, both what was typed and whether it counted', () => {
    // Owner, 2026-09-19: the remainder left the card, so a figure typed into it has nowhere left to
    // be read, switched on or corrected. A source that still fed the totals with no chip to show for
    // it would be worse than one that is simply gone, so both halves go.
    const fixture = v1Fixture();
    const profile = (fixture.profiles as Record<string, unknown>[])[0]!;
    (profile.sources as Record<string, unknown>).unknown = { health: { army: 11.5 }, strength: {} };
    const setups = profile.setups as Record<string, unknown>[];
    setups[0]!.active = { ...(setups[0]!.active as Record<string, unknown>), unknown: true };

    const migrated = migrate({ ...fixture, schemaVersion: 4 });
    expect(migrated.profiles[0]?.sources).not.toHaveProperty('unknown');
    for (const setup of migrated.profiles[0]?.setups ?? []) {
      expect(setup.active).not.toHaveProperty('unknown');
    }
    // Everything else the Other section holds is untouched.
    expect(migrated.profiles[0]?.sources.dragon.health).toEqual({ army: 2 });
    expect(migrated.profiles[0]?.setups[0]?.active.otherPills).toEqual(['personal']);
  });

  it('v4 → v5 reaches inside a saved stack, whose captured setup carried the same flag', () => {
    const root = newRoot('desktop');
    const setup = root.profiles[0]?.setups[0];
    if (setup === undefined) throw new Error('newRoot() must create one setup');
    const raw = JSON.parse(JSON.stringify(newSavedStack('Bear', setup, 'device-a'))) as {
      setup: { active: Record<string, unknown> };
    };
    raw.setup.active = { ...raw.setup.active, unknown: true };

    const migrated = migrateSavedStack(raw, 4);
    expect(migrated.setup.active).not.toHaveProperty('unknown');
  });

  it('v5 → v6 drops the count of top types from every recovery plan', () => {
    // Owner, 2026-09-21: a selective recovery is chosen in families now, so the count of types it used
    // to be says nothing. A plan that names no family revives all five (`engine/types.ts`), which is
    // the nearest thing to "the top three types" an old document meant.
    const fixture = v1Fixture();
    const migrated = migrate({ ...fixture, schemaVersion: 5 });
    for (const setup of migrated.profiles[0]?.setups ?? []) {
      expect(setup.recoveryPlan).toEqual({ mode: 'selective' });
    }
  });

  it('v5 → v6 reaches inside a saved stack, whose captured setup carried the same count', () => {
    const root = newRoot('desktop');
    const setup = root.profiles[0]?.setups[0];
    if (setup === undefined) throw new Error('newRoot() must create one setup');
    const raw = JSON.parse(JSON.stringify(newSavedStack('Bear', setup, 'device-a'))) as {
      setup: { recoveryPlan: Record<string, unknown> };
    };
    raw.setup.recoveryPlan = { mode: 'selective', selectiveTop: 3 };

    const migrated = migrateSavedStack(raw, 5);
    expect(migrated.setup.recoveryPlan).toEqual({ mode: 'selective' });
  });

  it('v7 → v8 reaches inside an exported saved stack, whose captured setup named no march type', () => {
    const raw = (v7Fixture().profiles as Record<string, unknown>[])[0]!.savedStacks as unknown[];
    expect(migrateSavedStack(raw[0], 7).setup.marchType).toBe('unspecified');
  });

  it('v6 → v7 gives every profile an empty list of typed upgrades, and moves nothing else', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const fixture = v6Fixture();
    const migrated = migrate(fixture);
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
    expect(migrations[6]?.(fixture).schemaVersion).toBe(7);
    expect(migrated.schemaVersion).toBe(SCHEMA_VERSION);
    expect(migrated.profiles[0]?.upgrades).toEqual([]);
    // The same document written at v7 with the empty list already there: the migration adds only that.
    const profile = (fixture.profiles as Record<string, unknown>[])[0]!;
    expect(migrated).toEqual(
      migrate({ ...fixture, schemaVersion: 7, profiles: [{ ...profile, upgrades: [] }] }),
    );
  });

  it('keeps a typed upgrade through a load, and refuses one that changes nothing', () => {
    const doc = migrate(v6Fixture());
    const upgrade = {
      id: 'upgrade-1',
      label: 'Talent tier 4',
      deltas: { health: { army: 1.5 }, housing: { leadership: 200 } },
      cost: { amount: 3, unit: 'talent points' },
    };
    const stored = { ...doc, profiles: [{ ...doc.profiles[0]!, upgrades: [upgrade] }] };
    expect(migrate(JSON.parse(JSON.stringify(stored))).profiles[0]?.upgrades).toEqual([upgrade]);

    const empty = { ...upgrade, deltas: { health: {} } };
    const broken = { ...doc, profiles: [{ ...doc.profiles[0]!, upgrades: [empty] }] };
    expect(() => migrate(broken)).toThrow(/at least one bonus line/);
  });

  it('v7 → v8 names no march type on any setup, saved ones included, and moves nothing else', () => {
    // W17 C5-0: a march that names no type counts every captain, which is what a v7 document did, so
    // `'unspecified'` is the migration and every reading stays where it was.
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const fixture = v7Fixture();
    const migrated = migrate(fixture);
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
    expect(migrations[7]?.(fixture).schemaVersion).toBe(8);
    expect(migrated.schemaVersion).toBe(SCHEMA_VERSION);
    const [profile] = migrated.profiles;
    expect(profile?.setups.map((setup) => setup.marchType)).toEqual(['unspecified', 'unspecified']);
    expect(profile?.savedStacks[0]?.setup.marchType).toBe('unspecified');

    // The same document written at v8 with the type already there: the migration adds only that.
    const raw = (fixture.profiles as Record<string, unknown>[])[0]!;
    const named = (setup: unknown) => ({ ...(setup as Record<string, unknown>), marchType: 'unspecified' });
    const asV8 = {
      ...raw,
      setups: (raw.setups as unknown[]).map(named),
      savedStacks: (raw.savedStacks as Record<string, unknown>[]).map((stack) => ({
        ...stack,
        setup: named(stack.setup),
      })),
    };
    expect(migrated).toEqual(migrate({ ...fixture, schemaVersion: 8, profiles: [asV8] }));
  });

  it('keeps the march type a march names through a load, and refuses one it does not know', () => {
    const doc = migrate(v7Fixture());
    const profile = doc.profiles[0]!;
    const [first, second] = profile.setups;
    if (first === undefined || second === undefined) throw new Error('the fixture has two setups');
    const stored = {
      ...doc,
      profiles: [
        {
          ...profile,
          setups: [
            { ...first, marchType: 'epic' },
            { ...second, marchType: 'group' },
          ],
        },
      ],
    };
    const loaded = migrate(JSON.parse(JSON.stringify(stored)));
    expect(loaded.profiles[0]?.setups.map((setup) => setup.marchType)).toEqual(['epic', 'group']);

    const broken = { ...doc, profiles: [{ ...profile, setups: [{ ...first, marchType: 'raid' }] }] };
    expect(() => migrate(broken)).toThrow();
  });

  it('v8 → v9 gives every profile the default settings, and moves nothing else', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const fixture = v8Fixture();
    const migrated = migrate(fixture);
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
    expect(migrations[8]?.(fixture).schemaVersion).toBe(9);
    expect(migrated.schemaVersion).toBe(SCHEMA_VERSION);
    expect(migrated.profiles[0]?.settings).toEqual({ poolLine: 'neither', poolLineRule: 'push' });
    // The same document written at v9 with the defaults already there: the migration adds only that.
    const profile = (fixture.profiles as Record<string, unknown>[])[0]!;
    const asV9 = { ...profile, settings: { poolLine: 'neither', poolLineRule: 'push' } };
    expect(migrated).toEqual(migrate({ ...fixture, schemaVersion: 9, profiles: [asV9] }));
  });

  it('keeps the settings a profile chose through a load, and refuses a pool line it does not know', () => {
    const doc = migrate(v8Fixture());
    const profile = doc.profiles[0]!;
    const chosen = { poolLine: 'mercs', poolLineRule: 'round' } as const;
    const stored = { ...doc, profiles: [{ ...profile, settings: chosen }] };
    expect(migrate(JSON.parse(JSON.stringify(stored))).profiles[0]?.settings).toEqual(chosen);

    const broken = { ...doc, profiles: [{ ...profile, settings: { ...chosen, poolLine: 'some' } }] };
    expect(() => migrate(broken)).toThrow();
  });

  it('v9 → v10 drops the wearer name of every piece, and moves nothing else', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const fixture = v9Fixture();
    const migrated = migrate(fixture);
    warn.mockRestore();
    expect(migrations[9]?.(fixture).schemaVersion).toBe(10);
    const piece = migrated.profiles[0]?.sources.equipment[0];
    expect(piece).toEqual({ id: 'equip-1', equipmentId: 'helmet', quality: 'legendary' });
    expect(migrated.profiles[0]?.sources.equipment).toHaveLength(1);
  });

  it('v10 → v11 gives every profile an empty talents plan at level 1, and moves nothing else', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const fixture = v9Fixture();
    const migrated = migrate(fixture);
    warn.mockRestore();
    expect(migrations[10]?.({ ...fixture, schemaVersion: 11, profiles: [] }).schemaVersion).toBe(11);
    expect(migrated.profiles[0]?.talents).toEqual({
      heroLevel: 1,
      ranks: {},
      goals: ['battle', 'archeology', 'economy'],
      ignored: [],
      strength: 'focus',
      mode: 'blended',
      weights: {},
      forcedUnitKinds: [],
      crypts: ['common', 'rare', 'epic'],
      groupOverrides: {},
      pointsOverride: null,
    });
    expect(migrated.profiles[0]?.settings).toEqual({ poolLine: 'neither', poolLineRule: 'push' });
  });

  /** A v11 document as B-21 saved it: one `goal`, everything else typed by the player. */
  function v11Doc(goal: unknown): Record<string, unknown> {
    const doc = newRoot('device');
    const {
      goals: _goals,
      ignored: _ignored,
      strength: _strength,
      mode: _mode,
      ...rest
    } = doc.profiles[0]!.talents;
    const talents = {
      ...rest,
      heroLevel: 110,
      ranks: { '26005': 3 },
      goal,
      weights: { economy: { UNIT_HEALTH: 2 } },
      forcedUnitKinds: ['flying', 'monsters'],
      pointsOverride: 40,
    };
    return JSON.parse(
      JSON.stringify({ ...doc, schemaVersion: 11, profiles: [{ ...doc.profiles[0], talents }] }),
    ) as Record<string, unknown>;
  }

  it('v11 → v12 makes the saved goal rank 1, keeps every other talents field, and starts at Focus, Blended', () => {
    const fixture = v11Doc('economy');
    expect(migrations[11]?.(fixture).schemaVersion).toBe(12);
    expect(migrate(fixture).profiles[0]?.talents).toEqual({
      heroLevel: 110,
      ranks: { '26005': 3 },
      goals: ['economy', 'battle', 'archeology'],
      ignored: [],
      strength: 'focus',
      mode: 'blended',
      weights: { economy: { UNIT_HEALTH: 2 } },
      forcedUnitKinds: ['flying', 'monsters'],
      // 40 typed + 3 for the three held ranks of node 26005 (v14 → v15 makes the points the whole stock).
      pointsOverride: 43,
      crypts: ['common', 'rare', 'epic'],
      groupOverrides: {},
    });
  });

  it('v12 → v13 adds the crypt types, all ticked, and keeps every other talents field', () => {
    const doc = newRoot('device');
    const profile = doc.profiles[0]!;
    const { crypts: _crypts, ...old } = profile.talents;
    const fixture = JSON.parse(
      JSON.stringify({
        ...doc,
        schemaVersion: 12,
        profiles: [
          { ...profile, talents: { ...old, heroLevel: 120, weights: { battle: { UNIT_HEALTH: 2 } } } },
        ],
      }),
    ) as Record<string, unknown>;
    expect(migrations[12]?.(fixture).schemaVersion).toBe(13);
    const talents = migrate(fixture).profiles[0]?.talents;
    expect(talents?.crypts).toEqual(['common', 'rare', 'epic']);
    expect(talents?.heroLevel).toBe(120);
    expect(talents?.weights).toEqual({ battle: { UNIT_HEALTH: 2 } });
  });

  it('v13 → v14 adds the troop-group overrides, none, and keeps every other talents field', () => {
    const doc = newRoot('device');
    const profile = doc.profiles[0]!;
    const { groupOverrides: _overrides, ...old } = profile.talents;
    const fixture = JSON.parse(
      JSON.stringify({
        ...doc,
        schemaVersion: 13,
        profiles: [{ ...profile, talents: { ...old, heroLevel: 130, crypts: ['rare'] } }],
      }),
    ) as Record<string, unknown>;
    expect(migrations[13]?.(fixture).schemaVersion).toBe(14);
    const talents = migrate(fixture).profiles[0]?.talents;
    expect(talents?.groupOverrides).toEqual({});
    expect(talents?.heroLevel).toBe(130);
    expect(talents?.crypts).toEqual(['rare']);
  });

  it('v14 → v15 turns the points to spend into the whole stock: what the held ranks cost is added', () => {
    const doc = newRoot('device');
    const profile = doc.profiles[0]!;
    const fixture = JSON.parse(
      JSON.stringify({
        ...doc,
        schemaVersion: 14,
        profiles: [
          { ...profile, talents: { ...profile.talents, ranks: { '25000': 3 }, pointsOverride: 40 } },
        ],
      }),
    ) as Record<string, unknown>;
    expect(migrations[14]?.(fixture).schemaVersion).toBe(15);
    const talents = migrate(fixture).profiles[0]?.talents;
    expect(talents?.pointsOverride).toBe(43);
    expect(talents?.ranks).toEqual({ '25000': 3 });
  });

  describe('v15 → v16 (B-25) keeps only the lines a talent can give in Hero Talents', () => {
    const v15Doc = (): Record<string, unknown> => {
      const doc = newRoot('device');
      const profile = doc.profiles[0]!;
      const permanent = profile.sources.permanent.map((entry) => {
        if (entry.builtin === 'heroTalents') {
          return {
            ...entry,
            health: { army: 5, melee: 2, beast: 9, dragon: 1 },
            strength: { monster: 3, giant: 4, flying: 6 },
            special: { doubleDamageChance: 7 },
          };
        }
        if (entry.builtin === 'hallOfFame') {
          return {
            ...entry,
            health: { beast: 8 },
            strength: { army: 1 },
            special: { doubleDamageChance: 2 },
          };
        }
        return entry;
      });
      return JSON.parse(
        JSON.stringify({
          ...doc,
          schemaVersion: 15,
          profiles: [{ ...profile, sources: { ...profile.sources, permanent } }],
        }),
      ) as Record<string, unknown>;
    };

    it('deletes the values outside the nine keys, strength and health only, and nothing else', () => {
      const fixture = v15Doc();
      expect(migrations[15]?.(fixture).schemaVersion).toBe(16);
      const permanent = migrate(fixture).profiles[0]!.sources.permanent;
      const talents = permanent.find((entry) => entry.builtin === 'heroTalents')!;
      expect(talents.health).toEqual({ army: 5, melee: 2 });
      expect(talents.strength).toEqual({ monster: 3, flying: 6 });
      expect(talents.special ?? {}).toEqual({});
    });

    it('leaves every other source and all other data as it was', () => {
      const fixture = v15Doc();
      const before = migrate({ ...fixture, schemaVersion: 16 });
      const after = migrate(fixture);
      const strip = (doc: typeof after) => ({
        ...doc,
        profiles: doc.profiles.map((p) => ({
          ...p,
          sources: {
            ...p.sources,
            permanent: p.sources.permanent.filter((e) => e.builtin !== 'heroTalents'),
          },
        })),
      });
      expect(strip(after)).toEqual(strip(before));
      const hall = after.profiles[0]!.sources.permanent.find((e) => e.builtin === 'hallOfFame')!;
      expect(hall.health).toEqual({ beast: 8 });
      expect(hall.special).toEqual({ doubleDamageChance: 2 });
    });

    it('a clean account is unchanged apart from the version', () => {
      const doc = newRoot('device');
      const fixture = JSON.parse(JSON.stringify({ ...doc, schemaVersion: 15 })) as Record<string, unknown>;
      expect(migrate(fixture)).toEqual(doc);
    });
  });

  it('v14 → v15 leaves an empty points field empty', () => {
    const doc = newRoot('device');
    const profile = doc.profiles[0]!;
    const fixture = JSON.parse(
      JSON.stringify({
        ...doc,
        schemaVersion: 14,
        profiles: [
          { ...profile, talents: { ...profile.talents, ranks: { '25000': 3 }, pointsOverride: null } },
        ],
      }),
    ) as Record<string, unknown>;
    expect(migrate(fixture).profiles[0]?.talents.pointsOverride).toBeNull();
  });

  it('v11 → v12 falls back to the default order when the saved goal is not one it knows', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const talents = migrate(v11Doc('war')).profiles[0]?.talents;
    warn.mockRestore();
    expect(talents?.goals).toEqual(['battle', 'archeology', 'economy']);
    expect(talents?.heroLevel).toBe(110);
  });

  it('keeps the talent priorities a player saved through a load', () => {
    const doc = newRoot('device');
    const profile = doc.profiles[0]!;
    const talents = {
      heroLevel: 110,
      ranks: { '26005': 3 },
      goals: ['archeology', 'economy', 'battle'] as const,
      ignored: ['battle'] as const,
      strength: 'even',
      mode: 'strict',
      weights: { economy: { UNIT_HEALTH: 2 } },
      forcedUnitKinds: ['flying', 'monsters'],
      pointsOverride: 40,
      crypts: ['rare'],
      groupOverrides: { specialist: false },
    };
    const stored = { ...doc, profiles: [{ ...profile, talents }] };
    expect(migrate(JSON.parse(JSON.stringify(stored))).profiles[0]?.talents).toEqual(talents);
  });

  it.each([
    ['an order missing a goal', { goals: ['battle', 'battle', 'economy'] }],
    ['an order of unknown goals', { goals: ['war', 'peace', 'trade'] }],
    ['a strength it does not know', { strength: 'max' }],
    ['a mode it does not know', { mode: 'chaos' }],
    ['every goal ignored', { ignored: ['battle', 'economy', 'archeology'] }],
  ])('falls back to the default on %s, and keeps the rest', (_label, patch) => {
    const doc = newRoot('device');
    const profile = doc.profiles[0]!;
    const saved = {
      ...profile.talents,
      heroLevel: 77,
      goals: ['economy', 'archeology', 'battle'],
      ignored: ['battle'],
      strength: 'lean',
      mode: 'strict',
    };
    const talents = { ...saved, ...patch };
    const stored = JSON.parse(JSON.stringify({ ...doc, profiles: [{ ...profile, talents }] })) as unknown;
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const loaded = migrate(stored).profiles[0]?.talents;
    warn.mockRestore();
    const defaults = {
      goals: ['battle', 'archeology', 'economy'],
      ignored: [],
      strength: 'focus',
      mode: 'blended',
    };
    const key = Object.keys(patch)[0] as keyof typeof defaults;
    expect(loaded).toEqual({ ...saved, [key]: defaults[key] });
  });

  it('keeps the set a piece belongs to and the name of the set through a load', () => {
    const doc = migrate(v9Fixture());
    const profile = doc.profiles[0]!;
    const sources = {
      ...profile.sources,
      equipment: [{ id: 'equip-1', equipmentId: 'helmet', quality: 'rare' as const, setId: 'set-1' }],
      equipmentSetNames: { 'set-1': 'Alexander' },
    };
    const stored = { ...doc, profiles: [{ ...profile, sources }] };
    const loaded = migrate(JSON.parse(JSON.stringify(stored))).profiles[0]?.sources;
    expect(loaded?.equipment[0]?.setId).toBe('set-1');
    expect(loaded?.equipmentSetNames).toEqual({ 'set-1': 'Alexander' });
  });

  it('round-trips a freshly created document', () => {
    const root = newRoot('desktop');
    expect(migrate(JSON.parse(JSON.stringify(root)))).toEqual(root);
  });

  it('runs the migration chain for an unversioned (v0) document', () => {
    const { schemaVersion: _dropped, ...unversioned } = v1Fixture();
    expect(readSchemaVersion(unversioned)).toBe(0);
    expect(migrations[0]).toBeTypeOf('function');
    expect(migrate(unversioned).schemaVersion).toBe(SCHEMA_VERSION);
  });

  it('drops unknown fields and warns instead of crashing', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const fixture = v1Fixture();
    const profiles = fixture.profiles as Record<string, unknown>[];
    const profile = profiles[0] as Record<string, unknown>;
    profile.legacyKillOrder = ['archer-1'];
    // Housing used to live on the profile; a document written before it moved must still load.
    profile.housing = { leadership: 4100, authority: 300, dominance: 120 };
    (fixture as Record<string, unknown>).experiment = true;

    const doc = migrate(fixture);
    expect(doc.profiles[0]).not.toHaveProperty('legacyKillOrder');
    expect(doc.profiles[0]).not.toHaveProperty('housing');
    expect(doc).not.toHaveProperty('experiment');
    expect(warn).toHaveBeenCalledOnce();
    expect(warn.mock.calls[0]?.[0]).toContain('profiles[0].legacyKillOrder');
    expect(warn.mock.calls[0]?.[0]).toContain('profiles[0].housing');
    expect(warn.mock.calls[0]?.[0]).toContain('experiment');
  });

  it('refuses a document written by a newer app', () => {
    expect(() => migrate({ ...v1Fixture(), schemaVersion: SCHEMA_VERSION + 1 })).toThrow(/newer version/);
  });

  it('rejects a document the current schema cannot accept', () => {
    const broken = v1Fixture();
    (broken.profiles as Record<string, unknown>[])[0]!.troops = { guardsmen: 'all' };
    expect(() => migrate(broken)).toThrow();
  });
});

describe('migrateProfile', () => {
  it('validates a profile payload on its own', () => {
    const fixture = v1Fixture();
    const profile = (fixture.profiles as Record<string, unknown>[])[0]!;
    expect(migrateProfile(profile, 1).name).toBe('Main account');
    expect(migrateProfile(profile, 0).name).toBe('Main account');
    expect(() => migrateProfile({ name: 'nope' }, 1)).toThrow();
  });

  it('runs the whole chain on an imported or shared profile too', () => {
    const fixture = v1Fixture();
    const profile = (fixture.profiles as Record<string, unknown>[])[0]!;

    const migrated = migrateProfile(profile, 1);
    // v1 → v2 kept only the technology on the profile, and v2 → v3 dropped what it had moved onto
    // the setups: an imported profile arrives with the army the account owns and no march decision.
    expect(migrated.troops.excludedUnitIds).toEqual(['magic-dragon']);
    expect(migrated.setups[0]).not.toHaveProperty('excludedUnitIds');
  });

  it('gives a v6 profile an empty upgrade list on import', () => {
    const profile = (v6Fixture().profiles as Record<string, unknown>[])[0]!;
    expect(migrateProfile(profile, 6).upgrades).toEqual([]);
  });

  it('gives a v7 profile’s marches, saved ones included, no march type on import', () => {
    const profile = (v7Fixture().profiles as Record<string, unknown>[])[0]!;
    const migrated = migrateProfile(profile, 7);
    expect(migrated.setups.map((setup) => setup.marchType)).toEqual(['unspecified', 'unspecified']);
    expect(migrated.savedStacks[0]?.setup.marchType).toBe('unspecified');
  });

  it('gives a v8 profile the default settings on import, and a v8 saved stack arrives unchanged', () => {
    const profile = (v8Fixture().profiles as Record<string, unknown>[])[0]!;
    expect(migrateProfile(profile, 8).settings).toEqual({ poolLine: 'neither', poolLineRule: 'push' });
    const [stack] = profile.savedStacks as unknown[];
    expect(migrateSavedStack(stack, 8).setup.marchType).toBe('unspecified');
  });

  it('drops a v9 profile’s wearer names on import, with the same pieces', () => {
    const profile = (v9Fixture().profiles as Record<string, unknown>[])[0]!;
    const migrated = migrateProfile(profile, 9);
    expect(migrated.sources.equipment).toEqual([
      { id: 'equip-1', equipmentId: 'helmet', quality: 'legendary' },
    ]);
  });

  it('drops a v2 profile’s pins on import', () => {
    const fixture = v1Fixture();
    const profile = (fixture.profiles as Record<string, unknown>[])[0]!;
    (profile.setups as Record<string, unknown>[])[0]!.pinnedUnitIds = ['archer-1'];

    expect(migrateProfile(profile, 2).setups[0]).not.toHaveProperty('pinnedUnitIds');
  });
  describe('v16 → v17 (B-36) gives every profile its Prime Arena inputs, empty', () => {
    const v16Doc = (): Record<string, unknown> => {
      const doc = newRoot('device');
      const profile = doc.profiles[0]!;
      const { primeArena: _arena, ...old } = profile as unknown as Record<string, unknown>;
      return JSON.parse(JSON.stringify({ ...doc, schemaVersion: 16, profiles: [old] })) as Record<
        string,
        unknown
      >;
    };

    it('adds the default inputs to a profile that has none, and moves nothing else', () => {
      const fixture = v16Doc();
      expect(migrations[16]?.(fixture).schemaVersion).toBe(17);
      const profile = migrate(fixture).profiles[0]!;
      expect(migrations[16]?.(fixture).profiles).toEqual([
        expect.objectContaining({
          primeArena: {
            tier: 0,
            leadership: 0,
            dominance: 0,
            captains: [],
            equipment: [],
            artifacts: [],
            toggles: {},
            seeded: false,
          },
        }),
      ]);
      expect(profile.primeArena).toMatchObject({ toggles: {}, seeded: false });
      expect(profile.talents).toEqual(newRoot('device').profiles[0]!.talents);
    });

    it('keeps inputs a profile already carries', () => {
      const fixture = v16Doc();
      const profiles = fixture.profiles as Record<string, unknown>[];
      profiles[0]!.primeArena = {
        tier: 9,
        leadership: 5,
        dominance: 7,
        captains: ['a'],
        equipment: [],
        artifacts: [],
        toggles: {},
        seeded: true,
      };
      const arena = migrate(fixture).profiles[0]!.primeArena;
      expect(arena).toMatchObject({ seeded: true });
      expect('troops' in arena).toBe(false); // the arena reads the account's troops since v22
      expect(arena.setup.active.captains).toEqual(['a']);
      expect(arena.setup.housing).toMatchObject({ leadership: 5, dominance: 7, authority: 0 });
    });

    it('upgrades a v16 exported profile on import', () => {
      const profile = (v16Doc().profiles as Record<string, unknown>[])[0]!;
      expect(migrateProfile(profile, 16).primeArena.seeded).toBe(false);
    });
  });

  describe('v17 → v18 turns the Prime Arena inputs into a battle setup', () => {
    const v17Doc = (arena: Record<string, unknown>): Record<string, unknown> => {
      const doc = newRoot('device');
      const profile = JSON.parse(JSON.stringify(doc.profiles[0])) as Record<string, unknown>;
      return {
        ...JSON.parse(JSON.stringify(doc)),
        schemaVersion: 17,
        profiles: [{ ...profile, primeArena: arena }],
      };
    };
    const legacy = {
      tier: 8,
      leadership: 700,
      dominance: 300,
      captains: ['a', 'b'],
      equipment: ['e'],
      artifacts: ['x'],
      toggles: { captains: false, dragon: false, talents: false, hallOfFame: false, clanTechnologies: true },
      seeded: true,
    };

    it('moves gear and pools into the setup and keeps only the switches that still exist', () => {
      const arena = migrate(v17Doc(legacy)).profiles[0]!.primeArena;
      expect('troops' in arena).toBe(false); // the arena reads the account's troops since v22
      expect(arena.seeded).toBe(true);
      expect(arena.toggles).toEqual({ talents: false, hallOfFame: false });
      expect(arena.setup.marchType).toBe('unspecified');
      expect(arena.setup.active).toMatchObject({
        captains: [], // its switch was off, so the same army counts
        equipment: ['e'],
        artifacts: ['x'],
        dragon: false,
        titles: [],
        hero: false,
      });
      expect(arena.setup.housing).toEqual({ leadership: 700, authority: 0, dominance: 300 });
    });

    it('upgrades an exported v17 profile on import, and leaves a v18 one alone', () => {
      const profile = (v17Doc(legacy).profiles as Record<string, unknown>[])[0]!;
      const once = migrateProfile(profile, 17);
      expect(once.primeArena.setup.active.equipment).toEqual(['e']);
      expect(
        migrateProfile(JSON.parse(JSON.stringify(once)) as Record<string, unknown>, 19).primeArena,
      ).toEqual(once.primeArena);
    });
  });

  describe('v18 → v19 turns the arena division into the Guardsmen level of its own troops', () => {
    const v18Doc = (tier: number): Record<string, unknown> => {
      const doc = newRoot('device');
      const profile = JSON.parse(JSON.stringify(doc.profiles[0])) as Record<string, unknown>;
      const { troops: _troops, ...arena } = profile.primeArena as Record<string, unknown>;
      return {
        ...JSON.parse(JSON.stringify(doc)),
        schemaVersion: 18,
        profiles: [{ ...profile, primeArena: { ...arena, tier } }],
      };
    };

    // The step itself (v22 later drops the arena's own troops, so the full chain no longer shows them).
    const stepOnly = (doc: Record<string, unknown>) =>
      (migrations[18]!(doc).profiles as { primeArena: Record<string, unknown> }[])[0]!.primeArena as {
        troops: {
          guardsmen: unknown;
          specialists: unknown;
          engineers: unknown;
          monsters: unknown;
          excludedUnitIds: unknown;
        } | null;
      };

    it('writes a saved division as the Guardsmen "to" level and drops the tier', () => {
      const arena = stepOnly(v18Doc(7));
      expect(arena.troops?.guardsmen).toEqual({ min: 1, max: 7 });
      expect(arena.troops?.specialists).toBeNull();
      expect(arena.troops?.engineers).toBeNull();
      expect(arena.troops?.monsters).toBeNull();
      expect(arena.troops?.excludedUnitIds).toEqual([]);
      expect('tier' in arena).toBe(false);
    });

    it('leaves the top level to the page when no division was ever chosen', () => {
      expect(stepOnly(v18Doc(0)).troops).toBeNull();
    });

    it('upgrades an exported v18 profile on import', () => {
      const profile = (v18Doc(5).profiles as Record<string, unknown>[])[0]!;
      expect('troops' in migrateProfile(profile, 18).primeArena).toBe(false);
    });
  });
  describe('v19 → v20 adds the Monuments and Personal Technologies rows and drops the arena switches that vanished', () => {
    const v19Doc = (): Record<string, unknown> => {
      const doc = newRoot('device');
      const profile = JSON.parse(JSON.stringify(doc.profiles[0])) as {
        sources: { permanent: { id: string; builtin?: string; strength: Record<string, number> }[] };
        primeArena: { toggles: Record<string, boolean> };
      };
      profile.sources.permanent = profile.sources.permanent.filter(
        (row) => row.builtin !== 'monuments' && row.builtin !== 'personalTechnologies',
      );
      const hall = profile.sources.permanent.find((row) => row.builtin === 'hallOfFame');
      if (hall !== undefined) hall.strength = { army: 4 };
      profile.primeArena.toggles = {
        hallOfFame: false,
        customization: false,
        monstersBoost: true,
        talents: false,
      };
      return { ...JSON.parse(JSON.stringify(doc)), schemaVersion: 19, profiles: [profile] };
    };

    it('appends two empty named rows and leaves the typed ones alone', () => {
      const permanent = migrate(v19Doc()).profiles[0]!.sources.permanent;
      const row = (builtin: string) => permanent.find((entry) => entry.builtin === builtin);
      expect(row('monuments')).toMatchObject({
        id: 'monuments',
        name: 'Monuments',
        health: {},
        strength: {},
      });
      expect(row('personalTechnologies')).toMatchObject({
        id: 'personalTechnologies',
        name: 'Personal Technologies',
      });
      expect(row('hallOfFame')?.strength).toEqual({ army: 4 });
      expect(permanent.filter((entry) => entry.builtin === 'monuments')).toHaveLength(1);
    });

    it('keeps only the arena switches that still exist', () => {
      expect(migrate(v19Doc()).profiles[0]!.primeArena.toggles).toEqual({
        hallOfFame: false,
        talents: false,
      });
    });

    it('upgrades an exported v19 profile on import, once', () => {
      const profile = (v19Doc().profiles as Record<string, unknown>[])[0]!;
      const once = migrateProfile(profile, 19);
      expect(once.sources.permanent.some((entry) => entry.builtin === 'monuments')).toBe(true);
      expect(migrateProfile(JSON.parse(JSON.stringify(once)) as Record<string, unknown>, 19)).toEqual(once);
    });
  });
  describe('v20 → v21 gives the arena a role (and a stack cap, until v28 drops it)', () => {
    const v20Doc = (): Record<string, unknown> => {
      const doc = JSON.parse(JSON.stringify(newRoot('device'))) as Record<string, unknown>;
      const profile = (doc.profiles as { primeArena: Record<string, unknown> }[])[0]!;
      delete profile.primeArena.role;
      delete profile.primeArena.maxStacks;
      return { ...doc, schemaVersion: 20 };
    };

    it('adds attacker, the planner default', () => {
      expect(migrate(v20Doc()).profiles[0]!.primeArena.role).toBe('attacker');
    });

    it('keeps a role already typed, and upgrades an exported v20 profile once', () => {
      const profile = (v20Doc().profiles as Record<string, unknown>[])[0]!;
      const once = migrateProfile(profile, 20);
      expect(once.primeArena.role).toBe('attacker');
      expect(migrateProfile(JSON.parse(JSON.stringify(once)) as Record<string, unknown>, 20)).toEqual(once);
    });
  });
  describe('v21 → v22 drops the arena’s own troops: it reads the account’s', () => {
    const v21Doc = (): Record<string, unknown> => {
      const doc = JSON.parse(JSON.stringify(newRoot('device'))) as Record<string, unknown>;
      const profile = (doc.profiles as { primeArena: Record<string, unknown> }[])[0]!;
      profile.primeArena.troops = {
        guardsmen: { min: 1, max: 6 },
        specialists: null,
        engineers: null,
        monsters: null,
        topTierExcluded: { guardsmen: [], specialists: [] },
        excludedUnitIds: [],
      };
      return { ...doc, schemaVersion: 21 };
    };

    it('removes the field and leaves the account’s troops and the rest of the arena as they were', () => {
      const before = (v21Doc().profiles as { troops: unknown }[])[0]!.troops;
      const profile = migrate(v21Doc()).profiles[0]!;
      expect('troops' in profile.primeArena).toBe(false);
      expect(profile.troops).toEqual(before);
      expect(profile.primeArena).toMatchObject({ role: 'attacker', seeded: false });
    });

    it('upgrades an exported v21 profile once', () => {
      const profile = (v21Doc().profiles as Record<string, unknown>[])[0]!;
      const once = migrateProfile(profile, 21);
      expect('troops' in once.primeArena).toBe(false);
      expect(migrateProfile(JSON.parse(JSON.stringify(once)) as Record<string, unknown>, 22)).toEqual(once);
    });
  });

  describe('v22 → v23: artifact values come from the game (B-39)', () => {
    const v22Doc = (): Record<string, unknown> => {
      const doc = JSON.parse(JSON.stringify(newRoot('device'))) as Record<string, unknown>;
      const profile = (doc.profiles as { sources: Record<string, unknown> }[])[0]!;
      profile.sources.artifacts = [
        {
          id: 'a1',
          artifactId: 'ruby-brooch',
          level: 0,
          star: '0.0',
          manual: { health: { melee: 120 }, strength: { melee: 90 } },
          random: { option: 'meleeHealth', value: 12 },
        },
        { id: 'a2', artifactId: 'heart-of-the-forest', level: 20, star: '2.1' },
      ];
      return { ...doc, schemaVersion: 22 };
    };
    const upgraded = [
      {
        id: 'a1',
        artifactId: 'ruby-brooch',
        level: 1,
        star: '0.1',
        // The typed random bonus goes on to be line 1 (B-42).
        lines: [{ option: 'meleeHealth', rarity: 'rare' }],
      },
      { id: 'a2', artifactId: 'heart-of-the-forest', level: 20, star: '2.1' },
    ];

    it('removes the typed values, lifts a level below 1 to 1 and star 0.0 to 0.1, and keeps the rest', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      expect(migrate(v22Doc()).profiles[0]!.sources.artifacts).toEqual(upgraded);
      // The migration removes the fields itself: nothing is left for the schema to drop and report.
      expect(warn).not.toHaveBeenCalled();
    });

    it('upgrades an exported v22 profile once', () => {
      const profile = (v22Doc().profiles as Record<string, unknown>[])[0]!;
      const once = migrateProfile(profile, 22);
      expect(once.sources.artifacts).toEqual(upgraded);
      expect(migrateProfile(JSON.parse(JSON.stringify(once)) as Record<string, unknown>, 22)).toEqual(once);
    });
  });

  describe('v23 → v24: the arena gains the other capacity bonus % and no capacity basis (B-43)', () => {
    const v23Doc = (): Record<string, unknown> => {
      const doc = JSON.parse(JSON.stringify(newRoot('device'))) as Record<string, unknown>;
      const profile = (doc.profiles as { primeArena: Record<string, unknown> }[])[0]!;
      delete profile.primeArena.otherCapacity;
      delete profile.primeArena.capacityBasis;
      const setup = profile.primeArena.setup as { housing: Record<string, number> };
      setup.housing = { leadership: 700, authority: 0, dominance: 300 };
      return { ...doc, schemaVersion: 23 };
    };

    it('adds 0 % and a null basis, and keeps the typed pools', () => {
      const arena = migrate(v23Doc()).profiles[0]!.primeArena;
      expect(arena).toMatchObject({ otherCapacity: 0, capacityBasis: null });
      expect(arena.setup.housing).toEqual({ leadership: 700, authority: 0, dominance: 300 });
    });

    it('upgrades an exported v23 profile once', () => {
      const profile = (v23Doc().profiles as Record<string, unknown>[])[0]!;
      const once = migrateProfile(profile, 23);
      expect(once.primeArena).toMatchObject({ otherCapacity: 0, capacityBasis: null });
      expect(migrateProfile(JSON.parse(JSON.stringify(once)) as Record<string, unknown>, 23)).toEqual(once);
    });
  });

  describe('v24 → v25: the typed random bonus becomes line 1 (B-42)', () => {
    /** One entry per old random bonus, `a1` onwards, at level 20 ★2.1. */
    const v24Doc = (rolls: [string, string?, number?][]): Record<string, unknown> => {
      const doc = JSON.parse(JSON.stringify(newRoot('device'))) as Record<string, unknown>;
      const profile = (doc.profiles as { sources: Record<string, unknown> }[])[0]!;
      profile.sources.artifacts = rolls.map(([artifactId, option, value], index) => ({
        id: `a${String(index + 1)}`,
        artifactId,
        level: 20,
        star: '2.1',
        ...(option === undefined ? {} : { random: { option, value } }),
      }));
      return { ...doc, schemaVersion: 24 };
    };
    const linesOf = (rolls: [string, string?, number?][]) =>
      migrate(v24Doc(rolls)).profiles[0]!.sources.artifacts.map((entry) => entry.lines);

    it('takes the rarity whose value is nearest to the typed one', () => {
      // Heart of the Forest rolls army strength at 20, 40 or 100.
      const typed = [0, 12, 29, 31, 69, 71, 999];
      expect(
        linesOf(typed.map((value) => ['heart-of-the-forest', 'armyStrength', value])).map(
          (lines) => lines?.[0]?.rarity,
        ),
      ).toEqual(['rare', 'rare', 'rare', 'epic', 'epic', 'legendary', 'legendary']);
    });

    it('takes the lower value on a tie, whatever the decimals', () => {
      expect(
        linesOf([
          ['heart-of-the-forest', 'armyStrength', 30], // 20 or 40
          ['heart-of-the-forest', 'armyStrength', 70], // 40 or 100
          ['zeus-lightning', 'doubleDamageChance', 0.45], // 0.3 or 0.6
          ['mars-twin-blades', 'strikeTwoSquadsChance', 0.7], // 0.4 or 1
        ]).map((lines) => lines?.[0]?.rarity),
      ).toEqual(['rare', 'epic', 'rare', 'epic']);
    });

    it('drops a bonus the artifact cannot roll, and keeps the level and the star', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const doc = v24Doc([
        ['ruby-brooch', 'armyStrength', 20],
        ['ruby-brooch', '', 20],
        ['no-such-artifact', 'armyStrength', 20],
        ['ruby-brooch'],
        ['ruby-brooch', 'meleeStrength', 20],
      ]);
      const entry = (id: string, artifactId: string) => ({ id, artifactId, level: 20, star: '2.1' });
      expect(migrate(doc).profiles[0]!.sources.artifacts).toEqual([
        entry('a1', 'ruby-brooch'),
        entry('a2', 'ruby-brooch'),
        entry('a3', 'no-such-artifact'),
        entry('a4', 'ruby-brooch'),
        { ...entry('a5', 'ruby-brooch'), lines: [{ option: 'meleeStrength', rarity: 'epic' }] },
      ]);
      // The migration removes the old field itself: nothing is left for the schema to drop and report.
      expect(warn).not.toHaveBeenCalled();
    });

    it('upgrades an exported v24 profile once', () => {
      const profile = (
        v24Doc([['ruby-brooch', 'meleeHealth', 50]]).profiles as Record<string, unknown>[]
      )[0]!;
      const once = migrateProfile(profile, 24);
      expect(once.sources.artifacts[0]?.lines).toEqual([{ option: 'meleeHealth', rarity: 'legendary' }]);
      expect(migrateProfile(JSON.parse(JSON.stringify(once)) as Record<string, unknown>, 24)).toEqual(once);
    });
  });

  describe('v25 → v26: the capacity basis may name capacity artifacts (B-44)', () => {
    const basis = { captains: [{ captainId: 'aydae', level: 40 }], other: 5 };
    const v25Doc = (): Record<string, unknown> => {
      const doc = JSON.parse(JSON.stringify(newRoot('device'))) as Record<string, unknown>;
      const profile = (doc.profiles as { primeArena: Record<string, unknown> }[])[0]!;
      profile.primeArena.capacityBasis = basis;
      return { ...doc, schemaVersion: 25 };
    };

    it('moves nothing: a basis without artifacts stays as it was', () => {
      const migrated = migrate(v25Doc());
      expect(migrated.schemaVersion).toBe(SCHEMA_VERSION);
      expect(migrated.profiles[0]!.primeArena.capacityBasis).toEqual(basis);
    });

    it('upgrades an exported v25 profile once', () => {
      const profile = (v25Doc().profiles as Record<string, unknown>[])[0]!;
      const once = migrateProfile(profile, 25);
      expect(once.primeArena.capacityBasis).toEqual(basis);
    });
  });

  describe('v26 → v27: the other Arena bonus row and the typed enemy (B-46)', () => {
    type Loose = Record<string, unknown> & {
      sources: { permanent: Record<string, unknown>[] };
      primeArena: Record<string, unknown>;
    };
    const v26Doc = (): Record<string, unknown> => {
      const doc = JSON.parse(JSON.stringify(newRoot('device'))) as Record<string, unknown>;
      const profile = (doc.profiles as Loose[])[0]!;
      profile.sources.permanent = profile.sources.permanent.filter(
        (row) => row.builtin !== 'otherArenaBonus',
      );
      delete profile.primeArena.enemy;
      profile.primeArena.toggles = { monuments: false };
      profile.primeArena.otherCapacity = 6;
      return { ...doc, schemaVersion: 26 };
    };

    it('adds the empty row and an empty enemy, and keeps the squad and the switches', () => {
      const doc = v26Doc();
      const old = (doc.profiles as Loose[])[0]!;
      const migrated = migrate(structuredClone(doc)).profiles[0]!;
      expect(migrated.sources.permanent.filter((row) => row.builtin === 'otherArenaBonus')).toEqual([
        {
          id: 'otherArenaBonus',
          name: 'Other Arena bonus',
          builtin: 'otherArenaBonus',
          health: {},
          strength: {},
        },
      ]);
      expect(migrated.sources.permanent).toHaveLength(old.sources.permanent.length + 1);
      expect(migrated.primeArena).toEqual({ ...old.primeArena, enemy: [] });
    });

    it('upgrades an exported v26 profile once', () => {
      const profile = (v26Doc().profiles as Loose[])[0]!;
      const once = migrateProfile(profile, 26);
      expect(once.primeArena.enemy).toEqual([]);
      expect(migrateProfile(JSON.parse(JSON.stringify(once)) as Record<string, unknown>, 26)).toEqual(once);
    });
  });

  describe('v27 → v28: the arena has no stack cap', () => {
    const v27Doc = (): Record<string, unknown> => {
      const doc = JSON.parse(JSON.stringify(newRoot('device'))) as Record<string, unknown>;
      const profile = (doc.profiles as { primeArena: Record<string, unknown> }[])[0]!;
      profile.primeArena.maxStacks = 6;
      profile.primeArena.role = 'defender';
      return { ...doc, schemaVersion: 27 };
    };

    it('drops the saved cap and keeps the rest, without a dropped-field warning', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const doc = v27Doc();
      const { maxStacks: _cap, ...kept } = (doc.profiles as { primeArena: Record<string, unknown> }[])[0]!
        .primeArena;
      const migrated = migrate(doc);
      expect(migrated.schemaVersion).toBe(SCHEMA_VERSION);
      expect(migrated.profiles[0]!.primeArena).toEqual(kept);
      expect(warn).not.toHaveBeenCalled();
    });

    it('upgrades an exported v27 profile once', () => {
      const profile = (v27Doc().profiles as Record<string, unknown>[])[0]!;
      const once = migrateProfile(profile, 27);
      expect('maxStacks' in once.primeArena).toBe(false);
      expect(migrateProfile(JSON.parse(JSON.stringify(once)) as Record<string, unknown>, 27)).toEqual(once);
    });
  });

  describe('v28 → v29: the VIP bonus comes from the game table (B-71)', () => {
    const v28Doc = (): Record<string, unknown> => {
      const doc = JSON.parse(JSON.stringify(newRoot('device'))) as Record<string, unknown>;
      const profile = (doc.profiles as { sources: Record<string, unknown> }[])[0]!;
      profile.sources.vipLevel = 8;
      profile.sources.vipManual = { health: 40, strength: 45 };
      return { ...doc, schemaVersion: 28 };
    };

    it('keeps the level and drops the typed values, without a dropped-field warning', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const migrated = migrate(v28Doc());
      expect(migrated.schemaVersion).toBe(SCHEMA_VERSION);
      expect(migrated.profiles[0]!.sources.vipLevel).toBe(8);
      expect('vipManual' in migrated.profiles[0]!.sources).toBe(false);
      expect(warn).not.toHaveBeenCalled();
    });

    it('upgrades an exported v28 profile once', () => {
      const profile = (v28Doc().profiles as Record<string, unknown>[])[0]!;
      const once = migrateProfile(profile, 28);
      expect('vipManual' in once.sources).toBe(false);
      expect(migrateProfile(JSON.parse(JSON.stringify(once)) as Record<string, unknown>, 28)).toEqual(once);
    });
  });

  describe('v29 → v30: the permanent source "Frames and skins" (B-87)', () => {
    const v29Doc = (): Record<string, unknown> => {
      const doc = JSON.parse(JSON.stringify(newRoot('device'))) as Record<string, unknown>;
      const profile = (doc.profiles as { sources: { permanent: { builtin?: string }[] } }[])[0]!;
      profile.sources.permanent = profile.sources.permanent.filter((row) => row.builtin !== 'framesAndSkins');
      return { ...doc, schemaVersion: 29 };
    };

    it('adds the empty entry and keeps the typed Customization', () => {
      const migrated = migrate(v29Doc());
      expect(migrated.schemaVersion).toBe(SCHEMA_VERSION);
      const rows = migrated.profiles[0]!.sources.permanent;
      expect(rows.filter((row) => row.builtin === 'framesAndSkins')).toEqual([
        {
          id: 'framesAndSkins',
          name: 'Frames and skins',
          builtin: 'framesAndSkins',
          health: {},
          strength: {},
        },
      ]);
      expect(rows.some((row) => row.builtin === 'customization')).toBe(true);
    });

    it('upgrades an exported v29 profile once', () => {
      const profile = (v29Doc().profiles as Record<string, unknown>[])[0]!;
      const once = migrateProfile(profile, 29);
      expect(migrateProfile(JSON.parse(JSON.stringify(once)) as Record<string, unknown>, 29)).toEqual(once);
    });
  });

  describe('v30 → v31: the citadel last picked (B-99)', () => {
    const v30Doc = (): Record<string, unknown> => {
      const doc = JSON.parse(JSON.stringify(newRoot('device'))) as Record<string, unknown>;
      delete (doc.profiles as Record<string, unknown>[])[0]!.citadel;
      return { ...doc, schemaVersion: 30 };
    };

    it('starts every profile on the first citadel, once', () => {
      const migrated = migrate(v30Doc());
      expect(migrated.profiles[0]!.citadel).toEqual({ citadelId: 'elven-10' });
      const profile = (v30Doc().profiles as Record<string, unknown>[])[0]!;
      const once = migrateProfile(profile, 30);
      expect(migrateProfile(JSON.parse(JSON.stringify(once)) as Record<string, unknown>, 30)).toEqual(once);
    });
  });
});

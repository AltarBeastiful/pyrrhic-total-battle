/**
 * Factory functions for every stored shape (S-03). They are the only place that knows what a *new*
 * profile or setup looks like, and they double as the "defaults" templates the share codec strips
 * against (ADR-0005): `SHARE_PROFILE_TEMPLATE` / `SHARE_SETUP_TEMPLATE` are the same objects built
 * with fixed ids and timestamps so they are deterministic.
 */
import versionJson from '../data/tables/version.json';
import { BUILTIN_PERMANENT_SOURCES, DEFAULT_TALENT_GOAL_ORDER, SCHEMA_VERSION } from './schema';
import type {
  BattleSetup,
  BuiltinPermanentSource,
  Profile,
  ProfileSettings,
  Talents,
  PrimeArenaSaved,
  RootDocument,
  SavedStack,
} from './schema';

/** Game-table version the app currently ships, as `version.json` states it. */
export const CURRENT_DATA_VERSION: number = versionJson.dataVersion;

/**
 * **The account's preferences as a new profile has them** (schema v9; `docs/plans/burn-ceiling.md` §3.1): a
 * Generate opens no pool line — a first run shows the plan's own marches — and the rule a setting would open
 * is the push, until the player switches the round on from a pool line.
 */
export const DEFAULT_SETTINGS: ProfileSettings = { poolLine: 'neither', poolLineRule: 'push' };

/**
 * A new profile's talent plan: level 1, nothing bought, Battle then Archeology then Economy with none ignored,
 * Focus, Blended, every stat weighing 1, the level table deciding the points.
 */
export const DEFAULT_TALENTS: Talents = {
  heroLevel: 1,
  ranks: {},
  goals: [...DEFAULT_TALENT_GOAL_ORDER],
  ignored: [],
  strength: 'focus',
  mode: 'blended',
  weights: {},
  forcedUnitKinds: [],
  crypts: ['common', 'rare', 'epic'],
  groupOverrides: {},
  pointsOverride: null,
};

/**
 * A new profile's Prime Arena inputs: an empty setup that names no march type (the arena has
 * none), the dragon counted as the rules do by default, the rules' switches.
 */
export function defaultPrimeArena(deviceId: string): PrimeArenaSaved {
  const setup = defaultSetup(deviceId, 'Prime Arena');
  setup.marchType = 'unspecified';
  setup.active.dragon = true;
  return {
    toggles: {},
    setup,
    enemy: [],
    seeded: false,
    role: 'attacker',
    otherCapacity: 0,
    capacityBasis: null,
  };
}

export function uuid(): string {
  return crypto.randomUUID();
}

/**
 * The one table of source names, beside `BUILTIN_PERMANENT_SOURCES`: the calculator's permanent chips, the
 * default rows of a new profile and the Prime Arena's switches all read it. `talents` and `dragon` are switches
 * of the arena that are not permanent rows, so they are named here too rather than in a page.
 */
export const SOURCE_LABELS: Record<BuiltinPermanentSource | 'talents' | 'dragon', string> = {
  heroTalents: 'Hero Talents',
  hallOfFame: 'Hall of Fame',
  customization: 'Customization',
  framesAndSkins: 'Frames and skins',
  armyModernization: 'Army Modernization',
  monstersBoost: 'Monsters Boost',
  clanTechnologies: 'Clan Technologies',
  clanCapitalAppearance: 'Clan Capital Appearance',
  unionOfTriumph: 'Union of Triumph',
  monuments: 'Monuments',
  personalTechnologies: 'Personal Technologies',
  otherArenaBonus: 'Other Arena bonus',
  talents: 'Talents',
  dragon: 'Dragon',
};

/** The always-present editors of PLAN §3.1. Their entry id is the builtin key, so the same editor
 * keeps its identity across profiles, exports and share links. */
export function defaultPermanentSources(): Profile['sources']['permanent'] {
  return BUILTIN_PERMANENT_SOURCES.map((builtin) => ({
    id: builtin,
    name: SOURCE_LABELS[builtin],
    builtin,
    health: {},
    strength: {},
  }));
}

/** Standard enemy: one squad of each category (PLAN §3.5). */
export function defaultEnemyFormation(): BattleSetup['enemy'] {
  return { melee: 1, ranged: 1, mounted: 1, flying: 1 };
}

export function defaultHousing(): BattleSetup['housing'] {
  return { leadership: 0, authority: 0, dominance: 0 };
}

function buildSetup(id: string, deviceId: string, name: string, now: number): BattleSetup {
  return {
    id,
    updatedAt: now,
    rev: 0,
    deviceId,
    name,
    active: {
      captains: [],
      equipment: [],
      artifacts: [],
      titles: [],
      hero: false,
      events: [],
      otherPills: [],
      // Off until the player says otherwise (owner, 2026-09-19). A fresh account has VIP 0 and an
      // empty dragon, so both used to stand on and empty: two chips claiming to count for a march
      // they add nothing to, and two lines in the header's "sources on" that were never chosen.
      vip: false,
      dragon: false,
      custom: [],
    },
    // No type named: every captain counts and Amanitore's and Hercules' restrictions stay caveats,
    // today's readings exactly. Applying them is the player's choice (W17 C5-0, an owner's trade).
    marchType: 'unspecified',
    housing: defaultHousing(),
    enemy: defaultEnemyFormation(),
    options: {
      // The tier ladder, still — and the owner knows it is not the method he would pick. He asked
      // on 2026-09-19 for Complete optimization to be "first and default"; it is first on the card
      // now (`sections/battle/choices.ts`), and the default is **left here to revisit**, because the
      // plan refuses an army that hires nothing: a first-run profile holds no mercenary, so the
      // opening Generate answered "There is no campaign to plan from this army" instead of a march
      // (measured on the built app, 26 e2e journeys). It is safe the day the plan can plan a
      // mercenary-free army, or the day a first run is expected to ask for mercenaries first.
      method: 'elite',
      // PLAN §3.3: the "mercs above monsters" chain is not what the captured run does, so it is off.
      strictMercsAboveMonsters: false,
      monstersLast: false,
      roundTo10: false,
      // Investigation 0003: opt-in, because it lets monsters die before the troops MP is meant to protect.
      relaxedPreservation: false,
    },
    priority: 'none',
    /**
     * **Revive the top monster, retrain the rest** (owner, 2026-09-21). It was "retrain everything",
     * which is the cheapest plan in silver and the one nobody plays: a monster stack is the slowest
     * thing in the queue and the Temple is what a player opens after an epic march. Only the monsters
     * are ticked, at every tier (owner, 2026-10-25: a camp's lower monster tiers would otherwise be
     * trained again at full price), because reviving a top troop type is a choice a player makes, and this is the plan
     * they start from (`ui/sections/battle/BattleSection.tsx`).
     */
    recoveryPlan: { mode: 'selective', reviveFamilies: ['monsters'], reviveAllTiers: ['monsters'] },
  };
}

/** The implicit setup every profile starts with, so a casual user never has to name one (ADR-0004). */
export function defaultSetup(deviceId: string = uuid(), name = 'Default'): BattleSetup {
  return buildSetup(uuid(), deviceId, name, Date.now());
}

function buildProfile(id: string, deviceId: string, name: string, now: number, setup: BattleSetup): Profile {
  return {
    id,
    updatedAt: now,
    rev: 0,
    deviceId,
    name,
    createdAt: now,
    troops: {
      // First-run account: Guardsmen I–III and Specialists I unlocked, no engineers, no monsters.
      guardsmen: { min: 1, max: 3 },
      specialists: { min: 1, max: 1 },
      engineers: null,
      monsters: null,
      topTierExcluded: { guardsmen: [], specialists: [] },
      excludedUnitIds: [],
    },
    mercenaries: { selected: [], custom: [] },
    sources: {
      permanent: defaultPermanentSources(),
      captains: [],
      equipment: [],
      artifacts: [],
      titles: [],
      vipLevel: 0,
      dragon: { health: {}, strength: {} },
      custom: [],
    },
    recovery: {
      templeLevel: 0,
      trainingCostReduction: {},
      trainingSpeed: {},
      plan: { mode: 'retrain' },
    },
    setups: [setup],
    activeSetupId: setup.id,
    savedStacks: [],
    upgrades: [],
    settings: { ...DEFAULT_SETTINGS },
    talents: structuredClone(DEFAULT_TALENTS),
    primeArena: defaultPrimeArena(deviceId),
    citadel: { citadelId: 'elven-10' },
  };
}

export function newProfile(name: string, deviceId: string = uuid()): Profile {
  return buildProfile(uuid(), deviceId, name, Date.now(), defaultSetup(deviceId));
}

/**
 * A profile name that is not already used. "Alpha" imported next to an existing "Alpha" becomes
 * "Alpha (imported)", then "Alpha (imported 2)", so the profile switcher never shows two identical rows.
 */
export function uniqueProfileName(name: string, taken: Iterable<string>, suffix = 'imported'): string {
  const used = new Set(taken);
  if (!used.has(name)) return name;
  const base = `${name} (${suffix}`;
  for (let index = 1; ; index += 1) {
    const candidate = index === 1 ? `${base})` : `${base} ${index})`;
    if (!used.has(candidate)) return candidate;
  }
}

/** The name *New profile* suggests: "Account 3", or the next number nobody uses yet. */
export function nextProfileName(taken: readonly string[]): string {
  const used = new Set(taken);
  for (let index = taken.length + 1; ; index += 1) {
    const candidate = `Account ${String(index)}`;
    if (!used.has(candidate)) return candidate;
  }
}

/** The name every browser's first profile starts with: short, and plainly not an account's. */
export const DEFAULT_PROFILE_NAME = 'Guest';

export function newRoot(deviceName = ''): RootDocument {
  const deviceId = uuid();
  const profile = newProfile(DEFAULT_PROFILE_NAME, deviceId);
  return {
    schemaVersion: SCHEMA_VERSION,
    dataVersion: CURRENT_DATA_VERSION,
    deviceId,
    deviceName,
    activeProfileId: profile.id,
    profiles: [profile],
    tombstones: [],
    ui: { theme: 'system' },
  };
}

/** Empty result shell; the engine fills `totals` / `counts` / `summary` in M2–M3. */
export function newSavedStack(name: string, setup: BattleSetup, deviceId: string): SavedStack {
  const now = Date.now();
  return {
    id: uuid(),
    updatedAt: now,
    rev: 0,
    deviceId,
    name,
    createdAt: now,
    setup,
    totals: { health: {}, strength: {}, special: {} },
    counts: [],
    summary: {
      minDamage: 0,
      maxDamage: 0,
      avgDamage: 0,
      damagePerSilver: 0,
      damagePerGold: 0,
      damagePerDragonCoin: 0,
      recovery: { silver: 0, gold: 0, dragonCoins: 0, seconds: 0 },
    },
    dataVersion: CURRENT_DATA_VERSION,
  };
}

/**
 * A copy of `profile` where every document (the profile, its setups, its saved stacks) gets a fresh id and
 * `rev` 0. Used by "duplicate profile" and by "import as new": two copies must never share a sync identity.
 */
export function cloneProfileWithNewIds(profile: Profile, deviceId: string, name?: string): Profile {
  const now = Date.now();
  const setupIds = new Map(profile.setups.map((setup) => [setup.id, uuid()]));
  return {
    ...profile,
    id: uuid(),
    rev: 0,
    updatedAt: now,
    createdAt: now,
    deviceId,
    name: name ?? profile.name,
    setups: profile.setups.map((setup) => ({
      ...setup,
      id: setupIds.get(setup.id) ?? uuid(),
      rev: 0,
      updatedAt: now,
      deviceId,
    })),
    activeSetupId: setupIds.get(profile.activeSetupId) ?? profile.activeSetupId,
    savedStacks: profile.savedStacks.map((stack) => ({
      ...stack,
      id: uuid(),
      rev: 0,
      updatedAt: now,
      deviceId,
    })),
  };
}

// ---- Deterministic templates used by the share codec ------------------------------------------------
const TEMPLATE_ID = '00000000-0000-4000-8000-000000000000';
const TEMPLATE_DEVICE = '00000000-0000-4000-8000-000000000001';

/** A setup with every field at its default value, for `stripDefaults` (ADR-0005). */
export const SHARE_SETUP_TEMPLATE: BattleSetup = buildSetup(TEMPLATE_ID, TEMPLATE_DEVICE, 'Default', 0);

/**
 * The same template as it stood at schemaVersion 4, because `4 → 5` changed two *defaults*: VIP and
 * the dragon went from on to off. A stripped payload can only be restored with the defaults of its
 * own version (`share/codec.ts`), and a v4 link that left both out meant **on** — restoring it
 * against today's template would quietly switch off two sources the sender was counting.
 */
export const SHARE_SETUP_TEMPLATE_V4: BattleSetup = {
  ...SHARE_SETUP_TEMPLATE,
  active: { ...SHARE_SETUP_TEMPLATE.active, vip: true, dragon: true },
};

/** A profile with every field at its default value and no setups/stacks (those are stripped separately). */
export const SHARE_PROFILE_TEMPLATE: Profile = {
  ...buildProfile(TEMPLATE_ID, TEMPLATE_DEVICE, '', 0, SHARE_SETUP_TEMPLATE),
  setups: [],
  activeSetupId: TEMPLATE_ID,
};

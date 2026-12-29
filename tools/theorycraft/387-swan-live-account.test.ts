/**
 * 387 — TotalStack's methods run live on the owner's army (2026-12-29: 11 815 / 2 000 / 2 000, G1–G3, S1–S2, M3, six
 * mercenaries, "By Battle Report" bonuses equal to the export's totals, enemy 1/1/1/1), replayed in our engine beside our
 * priority search, our plan and the free climb of experiment 384. Only TotalStack's counts and figures are written here;
 * the account is read from the export at run time.
 *
 * `THEORY=1 pnpm vitest run tools/theorycraft/387-swan-live-account.test.ts`
 */
import { describe, it } from 'vitest';

import { planCampaign } from '../../src/engine/plan';
import { searchPriority } from '../../src/engine/search';
import type { StackRequest } from '../../src/engine/types';
import { strengthPercent } from '../../src/engine/units';
import { climb, scorer } from './swan-climb';
import { countsOf, evaluateCounts, feasible, loadOwner, Report } from './harness';

const EXPORT = '/home/remi/Downloads/pyrrhic-my-account-2026-10-22.json';

const ID: Record<string, string> = {
  A1: 'archer-1',
  A2: 'archer-2',
  A3: 'archer-3',
  S1: 'spearman-1',
  S2: 'spearman-2',
  S3: 'spearman-3',
  R1: 'rider-1',
  R2: 'rider-2',
  R3: 'rider-3',
  W1: 'swordsman-1',
  W2: 'swordsman-2',
  SG: 'stone-gargoyle',
  ED: 'emerald-dragon',
  BB: 'battle-boar',
  WE: 'water-elemental',
  EM: 'epic-monster-hunter-6',
  SX: 'sphynx-6',
  CH: 'chariot-6',
  KN: 'knight-6',
  TS: 'trailseeker-6',
  AB: 'arbalester-6',
};

/** TotalStack's answers: method, its displayed average damage, its counts. */
const THEIRS: [string, number, string][] = [
  [
    'Swan Song, max damage',
    48_914_646,
    'A2.2261 S2.1940 R2.745 A3.1274 S3.1093 R3.634 W2.2489 SG.55 ED.64 BB.112 WE.145 EM.6 SX.8 CH.30 KN.56 TS.137 AB.107',
  ],
  [
    'Swan Song, damage/silver',
    40_783_353,
    'A1.2316 S1.2246 R1.1144 A2.392 S2.1094 R2.195 A3.717 S3.615 R3.357 W1.1043 SG.59 ED.58 BB.110 WE.154 EM.6 SX.6 CH.30 KN.56 TS.137 AB.114',
  ],
  [
    'Total Optimization, max damage',
    46_025_145,
    'A2.1986 S2.1698 R2.996 A3.1114 S3.952 R3.555 W2.2951 SG.61 ED.72 BB.83 WE.169 SX.8 CH.30 EM.6 AB.86 KN.56 TS.137',
  ],
  [
    'Total Optimization, damage/silver',
    39_872_224,
    'A1.2804 S1.2403 R1.1400 S2.1327 A3.868 S3.744 R3.432 SG.52 ED.60 BB.69 WE.144 SX.7 CH.30 EM.6 AB.72 KN.56 TS.137',
  ],
  [
    "M's Preservation, max damage",
    43_601_272,
    'A2.1986 S2.1698 R2.995 A3.1114 S3.952 R3.555 W2.2964 SG.62 ED.72 BB.82 WE.169 SX.8 CH.30 EM.6 AB.84 KN.56 TS.137',
  ],
  [
    "M's Preservation, damage/silver",
    38_138_616,
    'A1.2219 S1.1902 R1.1113 A2.1228 S2.1050 R2.613 A3.687 S3.587 R3.344 SG.41 ED.47 BB.54 WE.113 SX.5 CH.27 EM.6 AB.55 KN.56 TS.110',
  ],
  [
    'Elite Preservation, max damage',
    43_497_678,
    'A2.2649 S2.2270 R2.1328 A3.1487 S3.1271 R3.741 SG.62 ED.72 BB.82 WE.169 SX.8 CH.30 EM.6 AB.114 KN.56 TS.137',
  ],
  [
    'Elite Preservation, damage/silver',
    37_949_249,
    'S1.2339 R1.1368 A2.1512 S2.1292 R2.758 A3.846 S3.725 R3.422 SG.62 ED.72 BB.82 WE.169 SX.8 CH.30 EM.6 AB.114 KN.56 TS.137',
  ],
  [
    'Total Optimization, no priority',
    33_820_112,
    'A1.1551 S1.1326 R1.777 A2.852 S2.728 R2.427 A3.477 S3.407 R3.239 W1.2312 W2.1273 SG.62 ED.71 BB.82 WE.168 SX.4 CH.17 EM.6 AB.36 KN.51 TS.71',
  ],
  [
    "M's Preservation, no priority",
    30_226_946,
    'A1.1550 S1.1325 R1.776 A2.854 S2.730 R2.428 A3.477 S3.407 R3.239 W1.2312 W2.1273 SG.28 ED.31 BB.36 WE.78 SX.3 CH.17 EM.6 AB.36 KN.50 TS.71',
  ],
  [
    'Elite Preservation, no priority',
    33_933_812,
    'A1.1551 S1.1326 R1.777 A2.852 S2.728 R2.427 A3.477 S3.407 R3.239 W1.2312 W2.1273 SG.62 ED.72 BB.82 WE.169 SX.8 CH.30 EM.6 AB.114 KN.56 TS.137',
  ],
];
/** With "Army Strength against Epic Monsters" set to 500: Swan Song's army and the order its journal strikes in. */
const EPIC500: [number, string] = [
  82_719_629,
  'A2.1823 S2.1563 R2.667 A3.1752 S3.1612 R3.875 W2.1981 SG.61 ED.72 BB.83 WE.170 EM.6 SX.6 CH.30 KN.56 TS.137 AB.85',
];
const EPIC500_ORDER = 'S3 A3 R3 BB WE ED SG TS W2 A2 AB R2 CH SX KN EM';

const counts = (text: string): Record<string, number> =>
  Object.fromEntries(text.split(' ').map((p) => [ID[p.split('.')[0]!]!, Number(p.split('.')[1])]));

describe.skipIf(!process.env.THEORY)('387 Swan Song on the owner, live', () => {
  it('replays and compares', () => {
    const out = new Report('387-swan-live-account');
    const request: StackRequest = loadOwner(EXPORT).twelve;
    request.units = request.units.filter((u) => Object.values(ID).includes(u.id));
    out.add('# 387 — TotalStack live on the owner army, replayed\n');
    out.add(
      `Units ${request.units.length}; housing ${Object.values(request.housing).join(' / ')}; enemy ${JSON.stringify(request.enemy)}; method ${request.options.method}.\n`,
    );
    out.add(
      '| march | their shown | their rule, replayed | our min | our avg | our max | silver | gold | stacks | hired | fits |',
    );
    out.add('|---|---|---|---|---|---|---|---|---|---|---|');
    const row = (name: string, shown: number | undefined, c: Record<string, number>): void => {
      const { summary } = evaluateCounts(request, c);
      const hired = request.units
        .filter((u) => u.kind === 'mercenary')
        .reduce((sum, u) => sum + (c[u.id] ?? 0), 0);
      const vector = request.units.map((u) => c[u.id] ?? 0);
      out.add(
        `| ${name} | ${shown ?? '–'} | ${Math.round(scorer(request, true)(vector))} | ${summary.minDamage} | ${summary.avgDamage} | ${summary.maxDamage} | ${summary.recovery.silver} | ${summary.recovery.gold} | ${summary.stackCount} | ${hired} | ${feasible(request, c)} |`,
      );
    };
    for (const [name, shown, text] of THEIRS) row(name, shown, counts(text));

    const search = searchPriority({ request, objective: 'avgDamage', budgetMs: 60_000, seed: 1 });
    const start = countsOf(search.result);
    row('our priority search (max damage)', undefined, start);
    const plan = planCampaign({ request, marchTarget: 4 });
    row('our plan, repeated march', undefined, plan.march.counts);
    if (plan.finale) row('our plan, finale', undefined, plan.finale.counts);
    // From each start apart, so the gain from our own army is not hidden behind a start from theirs.
    for (const [from, s] of [
      ['our search', start],
      ['Swan', counts(THEIRS[0]![2])],
    ] as const) {
      const best = [11, 12, 13]
        .map((seed) => climb(request, s, false, 20_000, seed))
        .sort((a, b) => b.value - a.value)[0]!;
      row(`free climb from ${from}`, undefined, best.counts);
    }
    // TotalStack was given health and strength only, so it cannot know the account's guardsmen double damage.
    const unknowing: StackRequest = {
      ...request,
      totals: { ...request.totals, special: { ...request.totals.special, guardsmenDoubleDamageChance: 0 } },
    };
    out.add('\n## Their shown figure against their rule, without the account’s guardsmen double damage\n');
    for (const [name, shown, text] of THEIRS) {
      const c = counts(text);
      const got = scorer(unknowing, true)(unknowing.units.map((u) => c[u.id] ?? 0));
      out.add(`- ${name}: shown ${shown}, replayed ${Math.round(got)}`);
    }
    out.add(`\nplan marches ${plan.marches}; binding ${JSON.stringify(plan.binding)}\n`);

    // Attack order at +500 % against epic monsters.
    const epic: StackRequest = {
      ...request,
      totals: {
        ...request.totals,
        special: { ...request.totals.special, armyStrengthAgainstEpicMonsters: 500 },
      },
    };
    const c = counts(EPIC500[1]);
    const code = Object.fromEntries(Object.entries(ID).map(([k, v]) => [v, k]));
    const order = (bonus: number): string =>
      epic.units
        .filter((u) => (c[u.id] ?? 0) > 0)
        .map((u) => ({
          id: u.id,
          key: c[u.id]! * u.strength * (100 + strengthPercent(u, epic.totals) + bonus),
        }))
        .sort((a, b) => b.key - a.key)
        .map((x) => code[x.id])
        .join(' ');
    out.add('\n## Attack order, +500 % against epic monsters\n');
    out.add(`- their journal: ${EPIC500_ORDER}`);
    out.add(`- base damage without the epic bonus: ${order(0)}`);
    out.add(`- base damage with it: ${order(500)}`);
    out.add(
      `- shown ${EPIC500[0]}; their rule replayed ${Math.round(scorer(epic, true)(epic.units.map((u) => c[u.id] ?? 0)))}; our engine ${evaluateCounts(epic, c).summary.avgDamage}`,
    );
    out.save();
  }, 900_000);
});

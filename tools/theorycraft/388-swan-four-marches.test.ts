/**
 * 388 — four marches: TotalStack's Swan Song, run march after march on a shrinking mercenary stock (2026-12-29, the
 * owner's army as in 387), against the app's own four-march plan. Both sides are priced here by one function: every
 * march's journal and recovery bill from our engine, and `ceil(n/10)` of each fielded mercenary stack lost for good.
 * Only TotalStack's counts are written here; the account is read from the export at run time.
 *
 * `THEORY=1 pnpm vitest run tools/theorycraft/388-swan-four-marches.test.ts`
 */
import { describe, it } from 'vitest';

import { CAMPAIGN } from '../../src/config';
import { planCampaign } from '../../src/engine/plan';
import { rate, type Bill } from '../../src/engine/rating';
import { evaluateCounts, feasible, Report } from './harness';
import { ID, ownerPlanInput } from './388-swan-four-marches.plan';

type March = string;

// Each row: TotalStack's counts for one march, under the caps named beside it (AB/CH/EM/KN/SX/TS).
const N1 =
  'A2.2261 S2.1940 R2.745 A3.1274 S3.1093 R3.634 W2.2489 SG.55 ED.64 BB.112 WE.145 EM.6 SX.8 CH.30 KN.56 TS.137 AB.107'; // 114/30/6/56/8/137
const N2 =
  'S1.307 A2.2176 S2.1867 R2.777 A3.1226 S3.1052 R3.611 W2.2411 SG.53 ED.62 BB.120 WE.139 EM.5 SX.7 CH.27 KN.50 TS.123 AB.103'; // 103/27/5/50/7/123
const N3 =
  'A2.1829 S2.2196 R2.880 A3.1436 S3.1221 R3.721 W2.1931 SG.63 ED.73 BB.80 WE.166 EM.4 SX.6 CH.24 KN.45 TS.110 AB.83'; // 92/24/4/45/6/110
const N4 =
  'S1.104 A2.1819 S2.2235 R2.890 A3.1463 S3.1244 R3.734 W2.1702 SG.62 ED.71 BB.82 WE.170 EM.3 SX.5 CH.21 KN.40 TS.98 AB.83'; // 83/21/3/40/5/99
const D1 =
  'A1.2316 S1.2246 R1.1144 A2.392 S2.1094 R2.195 A3.717 S3.615 R3.357 W1.1043 SG.59 ED.58 BB.110 WE.154 EM.6 SX.6 CH.30 KN.56 TS.137 AB.114'; // 114/30/6/56/8/137
const D2 =
  'A1.2323 S1.2017 R1.1150 A2.758 S2.1095 R2.638 A3.715 S3.617 R3.357 SG.60 ED.73 BB.80 WE.172 EM.5 SX.6 CH.27 KN.50 TS.123 AB.60'; // 102/27/5/50/7/123
const D3 =
  'A1.1949 S1.1853 R1.968 A2.645 S2.928 R2.539 A3.608 S3.513 R3.299 W1.1707 SG.70 ED.48 BB.89 WE.190 EM.4 SX.5 CH.24 KN.45 TS.110 AB.92'; // 96/24/4/45/6/110
const D4 =
  'A1.1888 S1.2664 R1.1358 A2.571 S2.902 R2.524 A3.591 S3.847 R3.294 SG.60 ED.69 BB.80 WE.164 EM.3 SX.5 CH.21 KN.40 TS.99 AB.81'; // 86/21/3/40/5/99
// Caps = a quarter of the stock (28/7/1/14/2/34), the same march four times.
const QM =
  'A1.360 S1.431 R1.179 A2.1819 S2.2235 R2.890 A3.1463 S3.1244 R3.734 W2.657 SG.62 ED.71 BB.82 WE.170 EM.1 SX.2 CH.7 KN.14 TS.34 AB.28';
const QD =
  'A1.1774 S1.1527 R1.886 A2.987 S2.847 R2.355 A3.553 S3.476 R3.276 W1.1961 W2.656 SG.74 ED.28 BB.99 WE.206 EM.1 SX.2 CH.7 KN.14 TS.34 AB.28';
// Caps = what the plan's sweet spot fields: 40/20/4/46/4/79 for three marches, 40/20/3/41/4/79 for the last.
const SM =
  'S1.261 R1.152 A2.1819 S2.2235 R2.890 A3.1463 S3.1244 R3.734 W2.1241 SG.62 ED.71 BB.82 WE.170 EM.4 SX.4 CH.19 KN.42 TS.79 AB.39';
const SD =
  'A1.1505 S1.2213 R1.909 A2.837 S2.866 R2.411 A3.472 S3.405 R3.230 W1.2417 SG.90 ED.40 BB.119 WE.94 EM.4 SX.4 CH.19 KN.42 TS.79 AB.39';
const SMf =
  'A2.1819 S2.2235 R2.890 A3.1463 S3.1244 R3.734 W2.1806 SG.62 ED.71 BB.82 WE.170 EM.3 SX.4 CH.19 KN.41 TS.79 AB.39';
const SDf =
  'A1.1655 S1.1419 R1.811 A2.879 S2.773 R2.439 A3.473 S3.424 R3.236 W1.2450 W2.770 SG.30 ED.35 BB.41 WE.79 EM.3 SX.4 CH.19 KN.41 TS.79 AB.39';
// Caps = what the plan's steady max fields, 59/24/4/46/6/113, three marches, then the finale's caps.
const TM =
  'A2.1819 S2.2239 R2.894 A3.1463 S3.1258 R3.734 W2.1780 SG.62 ED.71 BB.82 WE.170 EM.4 SX.5 CH.24 KN.46 TS.113 AB.56';

const SWAN: [string, March[]][] = [
  ['Swan, max damage, stock shrinking', [N1, N2, N3, N4]],
  ['Swan, damage/silver, stock shrinking', [D1, D2, D3, D4]],
  ['Swan, max damage, caps = stock / 4', [QM, QM, QM, QM]],
  ['Swan, damage/silver, caps = stock / 4', [QD, QD, QD, QD]],
  ['Swan, max damage, caps = sweet spot’s mercs', [SM, SM, SM, SMf]],
  ['Swan, damage/silver, caps = sweet spot’s mercs', [SD, SD, SD, SDf]],
  ['Swan, max damage, caps = steady max’s mercs', [TM, TM, TM, SMf]],
];

const counts = (text: string): Record<string, number> =>
  Object.fromEntries(text.split(' ').map((p) => [ID[p.split('.')[0]!]!, Number(p.split('.')[1])]));

type WholeBill = { [K in keyof Bill]-?: NonNullable<Bill[K]> };
interface Campaign extends WholeBill {
  average: number;
  fielded: number;
  rows: string[];
}

describe.skipIf(!process.env.THEORY)('388 four marches', () => {
  it('compares the campaigns', () => {
    const out = new Report('388-swan-four-marches');
    const input = ownerPlanInput();
    const request = input.request;
    const mercs = request.units.filter((u) => u.kind === 'mercenary');

    const price = (marches: Record<string, number>[]): Campaign => {
      const stock: Record<string, number> = { ...request.caps } as Record<string, number>;
      const total: Campaign = {
        damage: 0,
        average: 0,
        silver: 0,
        gold: 0,
        hired: 0,
        dragonCoins: 0,
        seconds: 0,
        fielded: 0,
        rows: [],
      };
      marches.forEach((march, at) => {
        const now = { ...request, caps: { ...stock } };
        if (!feasible(now, march)) throw new Error(`march ${at + 1} does not fit`);
        const { summary } = evaluateCounts(now, march);
        let lost = 0;
        let fielded = 0;
        for (const unit of mercs) {
          const n = march[unit.id] ?? 0;
          fielded += n;
          lost += Math.ceil(n / 10);
          stock[unit.id] = stock[unit.id]! - Math.ceil(n / 10);
        }
        const bill = summary.recovery;
        total.damage += summary.minDamage;
        total.average += summary.avgDamage;
        total.silver += bill.silver;
        total.gold += bill.gold;
        total.dragonCoins += bill.dragonCoins;
        total.seconds += bill.seconds;
        total.hired += lost;
        total.fielded += fielded;
        total.rows.push(
          `${at + 1} | ${summary.minDamage} | ${summary.avgDamage} | ${bill.silver} | ${bill.gold} | ${fielded} | ${lost}`,
        );
      });
      return total;
    };

    const plan = planCampaign(input);
    const stops = plan.alternatives.map((stop): [string, Campaign] => {
      const tail = stop.tail?.marches ?? 0;
      const repeats = stop.marches - tail - (stop.finaleCounts ? 1 : 0);
      const marches = stop.sequence ?? [
        ...Array.from({ length: repeats }, () => stop.counts),
        ...(stop.finaleCounts ? [stop.finaleCounts] : []),
        ...Array.from({ length: tail }, () => stop.tail!.counts),
      ];
      return [`plan, ${stop.pick}`, price(marches)];
    });
    const swan = SWAN.map(([name, list]): [string, Campaign] => [name, price(list.map(counts))]);
    const all = [...stops, ...swan];
    const sweet = stops.find(([name]) => name === 'plan, sweet-spot')![1];
    const steady = stops.find(([name]) => name === 'plan, steady-max')![1];

    out.add('# 388 — four marches: Swan Song against the plan\n');
    out.add(
      `Stock ${mercs.map((u) => `${u.id} ${request.caps[u.id]}`).join(', ')}; marches ${CAMPAIGN.marches}; rates ${JSON.stringify(CAMPAIGN.markerRates)}. The plan's own totals: ${plan.alternatives.map((s) => `${s.pick} ${s.totalDamage}`).join(', ')}.\n`,
    );
    out.add(
      '| campaign | worst damage | average damage | silver | revival gold | dragon coins | queue h | mercs fielded | mercs lost | rated vs sweet spot (worst / avg) | rated vs steady max (worst / avg) |',
    );
    out.add('|---|---|---|---|---|---|---|---|---|---|---|');
    for (const [name, c] of all) {
      const rated = (base: Campaign): string =>
        `${rate(base, c, CAMPAIGN.markerRates).toFixed(1)} / ${rate({ ...base, damage: base.average }, { ...c, damage: c.average }, CAMPAIGN.markerRates).toFixed(1)}`;
      out.add(
        `| ${name} | ${c.damage} | ${c.average} | ${c.silver} | ${c.gold} | ${c.dragonCoins} | ${Math.round(c.seconds / 3600)} | ${c.fielded} | ${c.hired} | ${rated(sweet)} | ${rated(steady)} |`,
      );
    }
    for (const [name, c] of all) {
      out.add(`\n## ${name}\n\n| march | worst | average | silver | gold | mercs fielded | lost |`);
      out.add('|---|---|---|---|---|---|---|');
      for (const r of c.rows) out.add(`| ${r} |`);
    }
    out.save();
  }, 600_000);
});

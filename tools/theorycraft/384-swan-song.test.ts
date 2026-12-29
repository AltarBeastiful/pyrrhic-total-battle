/**
 * 384 — TotalStack v2.5.0 "Swan Song": replay the armies its public benchmark lists in our engine, look at who dies and
 * who strikes, and set our own sizer and priority search on the same account.
 *
 * `THEORY=1 pnpm vitest run tools/theorycraft/384-swan-song.test.ts`
 */
import { describe, it } from 'vitest';

import { searchPriority } from '../../src/engine/search';
import { ACCOUNTS } from './384-swan-song.data';
import { climb, find, pairs, requestOf, scorer } from './swan-climb';
import { countsOf, evaluate, evaluateCounts, feasible, lines, Report, withMethod } from './harness';

const m = (v: number): string => (v / 1e6).toLocaleString('en-US', { maximumFractionDigits: 1 });
const pct = (a: number, b: number): string => `${((a / b - 1) * 100).toFixed(1)} %`;

describe.skipIf(!process.env.THEORY)('384 swan song', () => {
  it('replays the benchmark armies and sets our own beside them', () => {
    const out = new Report('384-swan-song');
    const rows: string[] = [];
    const shape: string[] = [];
    let sample = '';
    const fit: string[] = [];
    const free: string[] = [];
    for (const a of ACCOUNTS) {
      const request = requestOf(a);
      const counts = Object.fromEntries(pairs(a.army).map(([name, n]) => [find(name).id, n]));
      const swan = evaluateCounts(request, counts);
      const elite = evaluate(request);
      const ms = evaluate(withMethod(request, 'ms'));
      const search = searchPriority({ request, objective: 'avgDamage', budgetMs: 20_000, seed: 1 });
      const s = swan.summary;
      rows.push(
        `| ${a.name} | ${m(a.ss)} | ${m(s.minDamage)} | ${m(s.avgDamage)} | ${m(s.maxDamage)} | ${m(elite.summary.avgDamage)} | ${m(ms.summary.avgDamage)} | ${m(search.summary.avgDamage)} | ${pct(s.avgDamage, search.summary.avgDamage)} | ${pct(s.minDamage, search.summary.minDamage)} | ${Math.round(s.recovery.silver / 1000)}k / ${Math.round(search.summary.recovery.silver / 1000)}k | ${s.recovery.gold} / ${search.summary.recovery.gold} | ${s.stackCount} / ${search.summary.stackCount} |`,
      );

      const asArray = (c: Record<string, number>): number[] => request.units.map((u) => c[u.id] ?? 0);
      const theirs = scorer(request, true);
      const oursModel = scorer(request, false);
      if (Math.abs(oursModel(asArray(counts)) - (s.minDamage + s.maxDamage) / 2) > s.avgDamage * 1e-4)
        throw new Error(`${a.name}: local scorer disagrees with battle.ts`);
      const searched = countsOf(search.result);
      fit.push(
        `| ${a.name} | ${m(a.ss)} | ${m(theirs(asArray(counts)))} | ${pct(theirs(asArray(counts)), a.ss)} | ${m(theirs(asArray(searched)))} | ${m(a.to)} | ${pct(a.ss, theirs(asArray(searched)))} |`,
      );
      // Our own sizer on only the types Swan Song fields: how much of the gap is the choice of types.
      const only = evaluate({ ...request, units: request.units.filter((u) => (counts[u.id] ?? 0) > 0) });
      const cells = [only.summary.avgDamage];
      for (const model of [false, true]) {
        const starts = [searched, countsOf(elite.result), countsOf(only.result)];
        const runs = starts.map((start, k) => climb(request, start, model, 8_000, 11 + k));
        const top = runs.sort((x, y) => y.value - x.value)[0]!;
        if (!feasible(request, top.counts)) throw new Error(`${a.name}: climb left the housing`);
        const fought = evaluateCounts(request, top.counts);
        cells.push(top.value);
        const target = model ? theirs(asArray(counts)) : s.avgDamage;
        cells.push(target);
        cells.push(fought.summary.recovery.silver);
        cells.push(fought.summary.stackCount);
      }
      const [subset, v1, t1, silver1, stacks1, v2, t2, silver2, stacks2] = cells as number[];
      free.push(
        `| ${a.name} | ${m(subset!)} | ${m(t1!)} | ${m(v1!)} | ${pct(v1!, t1!)} | ${stacks1} | ${Math.round(silver1! / 1000)}k | ${m(t2!)} | ${m(v2!)} | ${pct(v2!, t2!)} | ${stacks2} | ${Math.round(silver2! / 1000)}k | ${Math.round(s.recovery.silver / 1000)}k |`,
      );

      const table = lines(swan);
      const n = table.length;
      const pool = (p: string): string => {
        const at = table.filter((l) => l.pool === p).map((l) => l.position);
        return at.length ? `${Math.min(...at)}-${Math.max(...at)}` : '—';
      };
      // A stack's last strike: it strikes in the round it dies, i.e. hits = its death round.
      const enemySquads = a.mountedSquads === 0 ? 3 : 4;
      const lastStrike = (t: typeof table, hits: 'hitsEnemyFirst' | 'hitsArmyFirst'): number =>
        t.filter((l) => l[hits] >= Math.ceil(l.position / enemySquads)).length;
      const ours = lines(search);
      const hp = table.map((l) => l.totalHp);
      const eliteHp = elite.result.stacks.map((x) => x.totalHp);
      const spread = (v: number[]): string => ((v[0]! / v[v.length - 1]! - 1) * 100).toFixed(1) + ' %';
      shape.push(
        `| ${a.name} | ${n} | ${pool('leadership')} | ${pool('dominance')} | ${pool('authority')} | ${lastStrike(table, 'hitsEnemyFirst')}/${n} | ${lastStrike(ours, 'hitsEnemyFirst')}/${ours.length} | ${spread(hp)} | ${spread(eliteHp)} |`,
      );
      if (a.name === 'Early account') {
        const show = (title: string, t: typeof table): string =>
          `### ${title}\n\n| dies | unit | count | total HP | base damage | hit | hits (enemy first) | hits (army first) |\n|---|---|---|---|---|---|---|---|\n` +
          t
            .map(
              (l) =>
                `| ${l.position} | ${l.label} | ${l.count} | ${l.totalHp} | ${Math.round(l.baseDamage)} | ${l.damagePerHit} | ${l.hitsEnemyFirst} | ${l.hitsArmyFirst} |`,
            )
            .join('\n');
        sample = `${show('Swan Song army', table)}\n\n${show('Our priority search', ours)}`;
      }
    }
    out.add('# 384 — Swan Song armies in our engine (damage in millions)\n');
    out.add(
      '| account | their figure | replay min | replay avg | replay max | our elite avg | our ms avg | our search avg | swan vs search (avg) | swan vs search (min) | silver swan / ours | gold swan / ours | stacks swan / ours |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|',
    );
    out.add(rows.join('\n'));
    out.add(
      "\n## TotalStack's own arithmetic, fitted (epic strength in the attack order, expected double damage)\n",
    );
    out.add(
      '| account | their Swan Song | our replay of it | error | our search army, same arithmetic | their Total Optimization | Swan over our search |\n|---|---|---|---|---|---|---|',
    );
    out.add(fit.join('\n'));
    out.add(
      '\n## A free climb over the counts (8 s from each of three starts), against the Swan Song army\n',
    );
    out.add(
      "| account | our sizer on Swan's types | our model: Swan | climb | climb over Swan | stacks | silver | their model: Swan | climb | climb over Swan | stacks | silver | Swan silver |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|",
    );
    out.add(free.join('\n'));
    out.add('\n## Shape of the Swan Song armies (kill positions, 1 = dies first)\n');
    out.add(
      '| account | stacks | troops die at | monsters die at | mercs die at | strikes in its death round, swan (enemy first) | same, ours | swan HP spread | elite HP spread |\n|---|---|---|---|---|---|---|---|---|',
    );
    out.add(shape.join('\n'));
    out.add('\n## Early account, stack by stack\n');
    out.add(sample);
    out.save();
  }, 1_800_000);
});

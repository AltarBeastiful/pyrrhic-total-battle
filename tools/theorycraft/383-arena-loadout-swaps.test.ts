/**
 * 383 — which of the two swaps found in 382 matters (Alexander -> Sofia, Ghostflame Lantern -> Ruby Brooch), and does it hold when the
 * squad is planned again for the new totals? Played on the seven real defenders. Run:
 * ARENA_PROFILE=<{payload}> ARENA_REPORTS=<dir> pnpm vitest run tools/theorycraft/383
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { describe, it } from 'vitest';

import { primeArenaFielded, primeArenaFieldedMatch, primeArenaScore } from '../../src/engine/primeArena';
import type { PrimeArenaFielded, PrimeArenaStack } from '../../src/engine/primeArena';
import { primeArenaInputs } from '../../src/engine/primeArenaInputs';
import { planPrimeArena } from '../../src/engine/primeArenaPlanner';
import { fielded, parse } from './arenaReports';

describe.skipIf(!process.env.ARENA_PROFILE || !process.env.ARENA_REPORTS)('383 loadout swaps', () => {
  it('measures', () => {
    const profile = JSON.parse(readFileSync(process.env.ARENA_PROFILE!, 'utf8')).payload;
    const arena = profile.primeArena;
    const idOf = (list: { id: string; captainId?: string; artifactId?: string }[], key: string): string =>
      list.find((x) => x.captainId === key || x.artifactId === key)!.id;
    const alexander = idOf(profile.sources.captains, 'alexander');
    const sofia = idOf(profile.sources.captains, 'sofia');
    const lantern = idOf(profile.sources.artifacts, 'ghostflame-lantern');
    const ruby = idOf(profile.sources.artifacts, 'ruby-brooch');
    const swap = (list: string[], from: string, to: string): string[] =>
      list.map((x) => (x === from ? to : x));
    const baseC: string[] = arena.setup.active.captains;
    const baseA: string[] = arena.setup.active.artifacts;
    const loadouts: [string, string[], string[]][] = [
      ['app pick', baseC, baseA],
      ['Alexander -> Sofia', swap(baseC, alexander, sofia), baseA],
      ['Lantern -> Ruby Brooch', baseC, swap(baseA, lantern, ruby)],
      ['both swaps', swap(baseC, alexander, sofia), swap(baseA, lantern, ruby)],
    ];
    const reports = readdirSync(process.env.ARENA_REPORTS!)
      .filter((f) => f.endsWith('.md'))
      .sort()
      .map((f) => {
        const text = readFileSync(`${process.env.ARENA_REPORTS}/${f}`, 'utf8');
        const usIsA = /### A: `Zololar`/.test(text);
        return {
          usIsA,
          foe: fielded(parse(text).sides[usIsA ? 'D' : 'A'], true, true) as PrimeArenaFielded[],
        };
      });
    const inputsFor = (c: string[], a: string[]) =>
      primeArenaInputs({
        troops: profile.troops,
        profile,
        setup: { ...arena.setup, active: { ...arena.setup.active, captains: c, artifacts: a } },
        toggles: arena.toggles,
      });
    const play = (stacks: PrimeArenaStack[], totals: ReturnType<typeof inputsFor>['totals']): string => {
      const ours = primeArenaFielded({ stacks, totals });
      let wins = 0;
      let rounds = 0;
      const per: string[] = [];
      for (const r of reports) {
        const s = primeArenaScore(
          r.usIsA ? primeArenaFieldedMatch(ours, r.foe) : primeArenaFieldedMatch(r.foe, ours),
          r.usIsA ? 'attacker' : 'defender',
        );
        wins += s.result === 2 ? 1 : 0;
        rounds += s.roundsWon;
        per.push(s.result === 2 ? 'W' : s.roundsWon ? 'r' : '-');
      }
      return `wins ${wins}/7, rounds ${rounds}/14 [${per.join('')}]`;
    };
    const baseInputs = inputsFor(baseC, baseA);
    const fixedSquad = planPrimeArena({
      pool: baseInputs.pool,
      level: baseInputs.level,
      housing: baseInputs.housing,
      totals: baseInputs.totals,
      maxMillis: 30000,
    }).stacks;
    const out = [
      '# 383 — the two loadout swaps of 382, on the seven real defenders (W win, r a round won, - nothing)\n',
    ];
    for (const [name, c, a] of loadouts) {
      const inputs = inputsFor(c, a);
      const own = planPrimeArena({
        pool: inputs.pool,
        level: inputs.level,
        housing: inputs.housing,
        totals: inputs.totals,
        maxMillis: 30000,
      }).stacks;
      out.push(
        `- ${name}: today's squad ${play(fixedSquad, inputs.totals)}; squad planned for this loadout ${play(own, inputs.totals)}`,
      );
    }
    writeFileSync('tools/theorycraft/out/383-arena-loadout-swaps.md', out.join('\n') + '\n');
    console.log(out.join('\n'));
  }, 600_000);
});

/**
 * 381 — would an all-round plan made against REAL defenders do better on defenders it has not seen? Leave one out: the planner
 * is ranked on the other six reports' defenders (their real bonuses, dragon and trait lines, fielded as in 377), and its squad
 * played on the seventh. Compared with the squad the app plans today (generated enemies) and the even fill, same account totals.
 * Run: ARENA_PROFILE=<{payload}> ARENA_REPORTS=<dir> pnpm vitest run tools/theorycraft/381
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { describe, it } from 'vitest';

import { primeArenaFielded, primeArenaFieldedMatch, primeArenaScore } from '../../src/engine/primeArena';
import type { PrimeArenaFielded, PrimeArenaStack } from '../../src/engine/primeArena';
import { evenArenaArmy } from '../../src/engine/primeArenaEnemies';
import { primeArenaInputs } from '../../src/engine/primeArenaInputs';
import { planPrimeArena } from '../../src/engine/primeArenaPlanner';
import { fielded, parse } from './arenaReports';

describe.skipIf(!process.env.ARENA_PROFILE || !process.env.ARENA_REPORTS)(
  '381 plan on real defenders, leave one out',
  () => {
    it('measures', () => {
      const profile = JSON.parse(readFileSync(process.env.ARENA_PROFILE!, 'utf8')).payload;
      const arena = profile.primeArena;
      const inputs = primeArenaInputs({
        troops: profile.troops,
        profile,
        setup: arena.setup,
        toggles: arena.toggles,
      });
      const base = {
        pool: inputs.pool,
        level: inputs.level,
        housing: inputs.housing,
        totals: inputs.totals,
        role: 'attacker' as const,
        maxMillis: 45000,
      };
      const reports = readdirSync(process.env.ARENA_REPORTS!)
        .filter((f) => f.endsWith('.md'))
        .sort()
        .map((f) => {
          const text = readFileSync(`${process.env.ARENA_REPORTS}/${f}`, 'utf8');
          const usIsA = /### A: `Zololar`/.test(text);
          return { usIsA, foe: fielded(parse(text).sides[usIsA ? 'D' : 'A'], true, true) };
        });
      const label = (s: PrimeArenaStack[]): string => s.map((x) => `${x.unit.label} ${x.count}`).join(', ');
      const play = (
        stacks: PrimeArenaStack[],
        r: { usIsA: boolean; foe: PrimeArenaFielded[] },
      ): ReturnType<typeof primeArenaScore> => {
        const ours = primeArenaFielded({ stacks, totals: inputs.totals });
        const m = r.usIsA ? primeArenaFieldedMatch(ours, r.foe) : primeArenaFieldedMatch(r.foe, ours);
        return primeArenaScore(m, r.usIsA ? 'attacker' : 'defender');
      };
      const today = planPrimeArena(base).stacks;
      const even = evenArenaArmy(inputs.level, inputs.housing);
      const tally: Record<'today' | 'even' | 'real', [number, number]> = {
        today: [0, 0],
        even: [0, 0],
        real: [0, 0],
      };
      const out = [
        '# 381 — plan on six real defenders, play the seventh\n',
        `today's plan: ${label(today)}`,
        `even fill: ${label(even)}\n`,
      ];
      reports.forEach((held, i) => {
        const plan = planPrimeArena({
          ...base,
          enemies: reports.filter((_, j) => j !== i).map((r) => r.foe),
        });
        const row = (name: keyof typeof tally, stacks: PrimeArenaStack[]): string => {
          const s = play(stacks, held);
          tally[name][0] += s.result === 2 ? 1 : 0;
          tally[name][1] += s.roundsWon;
          return `${name} ${['LOSS', 'draw', 'WIN'][s.result]} ${s.roundsWon}/2 (${(s.survivorShare * 100).toFixed(0)})`;
        };
        out.push(`- held out ${i + 1}: planned on the other six: ${label(plan.stacks)}`);
        out.push(`  ${row('today', today)} | ${row('even', even)} | ${row('real', plan.stacks)}`);
      });
      out.push('\n## Held-out totals (matches won / rounds won of 14)');
      for (const [k, [w, r]] of Object.entries(tally))
        out.push(
          `- ${k === 'real' ? 'planned on real defenders' : k === 'today' ? "today's plan" : 'even fill'}: ${w}/7, ${r}/14`,
        );
      writeFileSync('tools/theorycraft/out/381-arena-plan-on-real-defenders-loo.md', out.join('\n') + '\n');
      console.log(out.join('\n'));
    }, 900_000);
  },
);

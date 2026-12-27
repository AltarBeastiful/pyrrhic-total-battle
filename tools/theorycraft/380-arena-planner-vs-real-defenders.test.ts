/**
 * 380 — the app's own planner against the real defenders: the all-round squad it plans for the owner's account, the squad it
 * plans when the defender's troops are typed (our bonuses on their side), and the default even fill, each played against the
 * defender as the report shows it (its real bonuses, its dragon, its trait lines) with the engine verified in 377. Our side
 * carries the app's totals. Double damage is left out. Run:
 * ARENA_PROFILE=<{payload}> ARENA_REPORTS=<dir> pnpm vitest run tools/theorycraft/380
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { describe, it } from 'vitest';

import { primeArenaFielded, primeArenaFieldedMatch, primeArenaScore } from '../../src/engine/primeArena';
import type { PrimeArenaStack } from '../../src/engine/primeArena';
import { primeArenaInputs } from '../../src/engine/primeArenaInputs';
import { evenArenaArmy } from '../../src/engine/primeArenaEnemies';
import { planPrimeArena } from '../../src/engine/primeArenaPlanner';
import { def, fielded, parse } from './arenaReports';

describe.skipIf(!process.env.ARENA_PROFILE || !process.env.ARENA_REPORTS)(
  '380 planner vs real defenders',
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
        maxMillis: 40000,
      };
      const out = ['# 380 — the app planner against the real defenders\n'];
      const label = (s: PrimeArenaStack[]): string => s.map((x) => `${x.unit.label} ${x.count}`).join(', ');
      const allRound = planPrimeArena({ ...base, role: 'attacker' });
      const even = evenArenaArmy(inputs.level, inputs.housing);
      out.push(`all-round squad: ${label(allRound.stacks)}`);
      out.push(`even fill: ${label(even)}\n`);
      const tally: Record<string, { wins: number; rounds: number; n: number }> = {};
      const bump = (k: string, m: ReturnType<typeof primeArenaScore>): void => {
        const t = (tally[k] ??= { wins: 0, rounds: 0, n: 0 });
        t.wins += m.result === 2 ? 1 : 0;
        t.rounds += m.roundsWon;
        t.n += 1;
      };
      let n = 0;
      for (const file of readdirSync(process.env.ARENA_REPORTS!)
        .filter((f) => f.endsWith('.md'))
        .sort()) {
        const text = readFileSync(`${process.env.ARENA_REPORTS}/${file}`, 'utf8');
        const rep = parse(text);
        const usIsA = /### A: `Zololar`/.test(text);
        const them = rep.sides[usIsA ? 'D' : 'A'];
        n += 1;
        const foe = fielded(them, true, true);
        const typed: PrimeArenaStack[] = [...them.army].map(([name, count]) => ({ unit: def(name), count }));
        const counter = planPrimeArena({ ...base, role: usIsA ? 'attacker' : 'defender', enemy: typed });
        out.push(
          `## report ${n} (we ${usIsA ? 'attacked' : 'defended'}); typed-enemy squad: ${label(counter.stacks)}`,
        );
        for (const [name, stacks] of [
          ['all-round plan', allRound.stacks],
          ['typed-enemy plan', counter.stacks],
          ['even fill', even],
        ] as const) {
          const ours = primeArenaFielded({ stacks, totals: inputs.totals });
          const m = usIsA ? primeArenaFieldedMatch(ours, foe) : primeArenaFieldedMatch(foe, ours);
          const s = primeArenaScore(m, usIsA ? 'attacker' : 'defender');
          bump(name, s);
          out.push(
            `- ${name}: ${['LOSS', 'draw', 'WIN'][s.result]}, rounds ${s.roundsWon}/2, survivor shares ${(s.survivorShare * 100).toFixed(0)} pts`,
          );
        }
      }
      out.push('\n## Totals');
      for (const [k, t] of Object.entries(tally))
        out.push(`- ${k}: wins ${t.wins}/${t.n}, rounds ${t.rounds}/${2 * t.n}`);
      writeFileSync('tools/theorycraft/out/380-arena-planner-vs-real-defenders.md', out.join('\n') + '\n');
      console.log(out.join('\n'));
    }, 600_000);
  },
);

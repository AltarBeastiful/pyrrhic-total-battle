/**
 * 382 — do other captains or artifacts than the app's picks make the all-round squad stronger against the real defenders?
 * A fixed squad (today's plan) is played against the seven real defenders under each loadout; a loadout is scored by the mean
 * lead (our surviving share minus theirs, both rounds), matches and rounds won. Greedy swaps from the app's pick, captains
 * then artifacts; the best loadout is then re-planned and played again. Run:
 * ARENA_PROFILE=<{payload}> ARENA_REPORTS=<dir> pnpm vitest run tools/theorycraft/382
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { describe, it } from 'vitest';

import { primeArenaFielded, primeArenaFieldedMatch, primeArenaScore } from '../../src/engine/primeArena';
import type { PrimeArenaFielded, PrimeArenaStack } from '../../src/engine/primeArena';
import { primeArenaInputs } from '../../src/engine/primeArenaInputs';
import { planPrimeArena } from '../../src/engine/primeArenaPlanner';
import { fielded, parse } from './arenaReports';

describe.skipIf(!process.env.ARENA_PROFILE || !process.env.ARENA_REPORTS)(
  '382 captains and artifacts',
  () => {
    it('measures', () => {
      const profile = JSON.parse(readFileSync(process.env.ARENA_PROFILE!, 'utf8')).payload;
      const arena = profile.primeArena;
      const owned: { id: string; captainId: string; level: number }[] = profile.sources.captains.filter(
        (c: { level: number }) => c.level >= 1,
      );
      const artifacts: { id: string; artifactId: string }[] = profile.sources.artifacts;
      const reports = readdirSync(process.env.ARENA_REPORTS!)
        .filter((f) => f.endsWith('.md'))
        .sort()
        .map((f) => {
          const text = readFileSync(`${process.env.ARENA_REPORTS}/${f}`, 'utf8');
          const usIsA = /### A: `Zololar`/.test(text);
          return { usIsA, foe: fielded(parse(text).sides[usIsA ? 'D' : 'A'], true, true) };
        });
      const inputsFor = (captains: string[], arts: string[]) =>
        primeArenaInputs({
          troops: profile.troops,
          profile,
          setup: { ...arena.setup, active: { ...arena.setup.active, captains, artifacts: arts } },
          toggles: arena.toggles,
        });
      const evaluate = (stacks: PrimeArenaStack[], totals: ReturnType<typeof inputsFor>['totals']) => {
        const ours = primeArenaFielded({ stacks, totals });
        let lead = 0;
        let wins = 0;
        let rounds = 0;
        for (const r of reports) {
          const m = r.usIsA
            ? primeArenaFieldedMatch(ours, r.foe as PrimeArenaFielded[])
            : primeArenaFieldedMatch(r.foe as PrimeArenaFielded[], ours);
          const side = r.usIsA ? 'attacker' : 'defender';
          const other = r.usIsA ? 'defender' : 'attacker';
          const s = primeArenaScore(m, side);
          wins += s.result === 2 ? 1 : 0;
          rounds += s.roundsWon;
          lead +=
            (m.rounds[0][side].share -
              m.rounds[0][other].share +
              m.rounds[1][side].share -
              m.rounds[1][other].share) /
            2;
        }
        return { wins, rounds, lead: lead / reports.length };
      };
      let captains: string[] = [...arena.setup.active.captains];
      let arts: string[] = [...arena.setup.active.artifacts];
      const base = inputsFor(captains, arts);
      const baseSquad = planPrimeArena({
        pool: base.pool,
        level: base.level,
        housing: base.housing,
        totals: base.totals,
        maxMillis: 30000,
      }).stacks;
      const name = (id: string): string =>
        owned.find((c) => c.id === id)?.captainId ?? artifacts.find((a) => a.id === id)?.artifactId ?? id;
      const out = [
        "# 382 — captains and artifacts, scored on the seven real defenders (today's squad held fixed)\n",
      ];
      const show = (label: string, c: string[], a: string[], e: ReturnType<typeof evaluate>): void =>
        void out.push(
          `- ${label}: captains ${c.map(name).join(', ')}; artifacts ${a.map(name).join(', ')} -> wins ${e.wins}/7, rounds ${e.rounds}/14, mean lead ${(e.lead * 100).toFixed(1)} pts`,
        );
      let best = evaluate(baseSquad, base.totals);
      show('app pick', captains, arts, best);
      const better = (a: typeof best, b: typeof best): boolean =>
        a.wins - b.wins || a.rounds - b.rounds || a.lead - b.lead
          ? (a.wins - b.wins || a.rounds - b.rounds || a.lead - b.lead) > 0
          : false;
      for (const kind of ['captains', 'artifacts'] as const) {
        for (let pass = 0; pass < 3; pass += 1) {
          let improved = false;
          const current = kind === 'captains' ? captains : arts;
          const pool = kind === 'captains' ? owned.map((c) => c.id) : artifacts.map((a) => a.id);
          for (let slot = 0; slot < current.length; slot += 1) {
            for (const cand of pool) {
              const list = kind === 'captains' ? captains : arts;
              if (list.includes(cand)) continue;
              const next = [...list];
              next[slot] = cand;
              const c = kind === 'captains' ? next : captains;
              const a = kind === 'artifacts' ? next : arts;
              const inputs = inputsFor(c, a);
              const e = evaluate(baseSquad, inputs.totals);
              if (better(e, best)) {
                best = e;
                if (kind === 'captains') captains = next;
                else arts = next;
                improved = true;
              }
            }
          }
          if (!improved) break;
        }
      }
      show('best loadout found (squad fixed)', captains, arts, best);
      const tuned = inputsFor(captains, arts);
      const replanned = planPrimeArena({
        pool: tuned.pool,
        level: tuned.level,
        housing: tuned.housing,
        totals: tuned.totals,
        maxMillis: 40000,
      });
      show('same loadout, squad re-planned', captains, arts, evaluate(replanned.stacks, tuned.totals));
      out.push(`- squad then: ${replanned.stacks.map((s) => `${s.unit.label} ${s.count}`).join(', ')}`);

      // Leave one out: pick the loadout on six fights (same greedy swaps), score it on the seventh, squad held fixed.
      type Row = { win: number; rounds: number; lead: number };
      const memo = new Map<string, Row[]>();
      const rowsFor = (c: string[], a: string[]): Row[] => {
        const key = `${c.join(',')}|${a.join(',')}`;
        let rows = memo.get(key);
        if (rows === undefined) {
          const ours = primeArenaFielded({ stacks: baseSquad, totals: inputsFor(c, a).totals });
          rows = reports.map((r) => {
            const m = r.usIsA
              ? primeArenaFieldedMatch(ours, r.foe as PrimeArenaFielded[])
              : primeArenaFieldedMatch(r.foe as PrimeArenaFielded[], ours);
            const side = r.usIsA ? 'attacker' : 'defender';
            const other = r.usIsA ? 'defender' : 'attacker';
            const sc = primeArenaScore(m, side);
            return {
              win: sc.result === 2 ? 1 : 0,
              rounds: sc.roundsWon,
              lead:
                (m.rounds[0][side].share -
                  m.rounds[0][other].share +
                  m.rounds[1][side].share -
                  m.rounds[1][other].share) /
                2,
            };
          });
          memo.set(key, rows);
        }
        return rows;
      };
      const sumOf = (rows: Row[], skip: number) =>
        rows.reduce(
          (t, r, i) =>
            i === skip ? t : { win: t.win + r.win, rounds: t.rounds + r.rounds, lead: t.lead + r.lead },
          { win: 0, rounds: 0, lead: 0 },
        );
      const beats = (x: Row, y: Row): boolean =>
        (x.win - y.win || x.rounds - y.rounds || x.lead - y.lead) > 0;
      const held = { app: { win: 0, rounds: 0 }, tuned: { win: 0, rounds: 0 } };
      out.push('\n## Leave one out (loadout chosen on six fights, squad fixed)');
      reports.forEach((_, skip) => {
        let c = [...arena.setup.active.captains] as string[];
        let a = [...arena.setup.active.artifacts] as string[];
        let cur = sumOf(rowsFor(c, a), skip);
        for (const kind of ['captains', 'artifacts'] as const) {
          for (let pass = 0; pass < 3; pass += 1) {
            let improved = false;
            const poolIds = kind === 'captains' ? owned.map((x) => x.id) : artifacts.map((x) => x.id);
            for (let slot = 0; slot < 5; slot += 1)
              for (const cand of poolIds) {
                const list = kind === 'captains' ? c : a;
                if (list.includes(cand)) continue;
                const next = [...list];
                next[slot] = cand;
                const nc = kind === 'captains' ? next : c;
                const na = kind === 'artifacts' ? next : a;
                const v = sumOf(rowsFor(nc, na), skip);
                if (beats(v, cur)) {
                  cur = v;
                  c = nc;
                  a = na;
                  improved = true;
                }
              }
            if (!improved) break;
          }
        }
        const appRow = rowsFor(arena.setup.active.captains, arena.setup.active.artifacts)[skip]!;
        const tunedRow = rowsFor(c, a)[skip]!;
        held.app.win += appRow.win;
        held.app.rounds += appRow.rounds;
        held.tuned.win += tunedRow.win;
        held.tuned.rounds += tunedRow.rounds;
        out.push(
          `- held out ${skip + 1}: picked captains ${c.map(name).join(', ')}; artifacts ${a.map(name).join(', ')} -> app ${appRow.win ? 'WIN' : 'no win'} ${appRow.rounds}/2, picked ${tunedRow.win ? 'WIN' : 'no win'} ${tunedRow.rounds}/2`,
        );
      });
      out.push(
        `- held-out totals: app pick ${held.app.win}/7 wins, ${held.app.rounds}/14 rounds; picked on the other six ${held.tuned.win}/7 wins, ${held.tuned.rounds}/14 rounds`,
      );
      writeFileSync('tools/theorycraft/out/382-arena-captains-and-artifacts.md', out.join('\n') + '\n');
      console.log(out.join('\n'));
    }, 900_000);
  },
);

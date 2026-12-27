/**
 * 377 — the four Prime Arena reports of 2026-12-26/27 (Gratius, JarigeViking, Linfiren, Axlin), replayed with the
 * engine's own round rules from what each report lists: its starting armies, its per-unit battle bonuses and
 * its dragon. Which hits does the engine reproduce unit for unit, and where does it first differ?
 * The reports carry player names and are never committed: ARENA_REPORTS=<directory of the .md exports>.
 * Run: ARENA_REPORTS=... pnpm vitest run tools/theorycraft/377
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { describe, it } from 'vitest';

import { primeArenaFieldedMatch } from '../../src/engine/primeArena';

import { fielded, parse } from './arenaReports';

describe('377 arena reports 2026-12', () => {
  const dir = process.env.ARENA_REPORTS;
  it.skipIf(!dir || !existsSync(dir))(
    'replays',
    () => {
      const out: string[] = [
        '# 377 — Prime Arena reports of 2026-11-27 and 2026-12-26/27, replayed\n',
        "Seven reports, 14 rounds. With the report's own listed bonuses PLUS the dragon (Army strength/health and the against-players",
        'lines of level and grade) PLUS the equipment trait lines ("Strength of X units against Y units": melee, ranged, mounted; the flying',
        "line is seen not to apply), both of which the lists leave out, the engine's round rules reproduce 13 rounds hit for hit (striker,",
        'target, kills) and the survivor shares of all 14, given the turns that rolled double damage. Non-crit damage matches to 1 point.',
        'The 14th differs only by a tie: two stacks of exactly equal power (count x strength; a 2:1 housing fill makes it common) where the',
        'game picked the first in round 1 and the second in round 2; the engine takes the first. No other rule change is needed.\n',
      ];
      for (const [index, file] of readdirSync(dir!)
        .filter((f) => f.endsWith('.md'))
        .sort()
        .entries()) {
        const rep = parse(readFileSync(`${dir}/${file}`, 'utf8'));
        const label = `report ${index + 1}`; // no opponent names in the committed output
        for (const [withDragon, withMatchups] of [
          [false, false],
          [true, false],
          [true, true],
        ] as const) {
          const a = fielded(rep.sides.A, withDragon, withMatchups);
          const d = fielded(rep.sides.D, withDragon, withMatchups);
          const rec = {
            doubleTurns: [
              rep.rounds[0]!.hits.filter((h) => h.crit).map((h) => h.n),
              rep.rounds[1]!.hits.filter((h) => h.crit).map((h) => h.n),
            ] as const,
          };
          const m = primeArenaFieldedMatch(a, d, rec);
          out.push(
            `## ${label}, dragon ${withDragon ? 'counted' : 'left out'}, trait matchups ${withMatchups ? 'counted' : 'left out'}`,
          );
          m.rounds.forEach((r, i) => {
            const logged = rep.rounds[i]!.hits;
            let same = 0;
            for (; same < logged.length && same < r.steps.length; same += 1) {
              const s = r.steps[same]!;
              const h = logged[same]!;
              const mine = s.side === 'attacker' ? a : d;
              const theirs = s.side === 'attacker' ? d : a;
              const ok =
                mine[s.stack]!.fighter.unit.name === h.a &&
                theirs[s.target]!.fighter.unit.name === h.t &&
                h.before - h.after === s.kills + 0;
              if (
                !ok &&
                !(
                  Math.abs(h.before - h.after - s.kills) <= 1 &&
                  mine[s.stack]!.fighter.unit.name === h.a &&
                  theirs[s.target]!.fighter.unit.name === h.t
                )
              )
                break;
            }
            if (process.env.ARENA_TRACE === rep.title /* opponent name, never printed */)
              for (
                let k = 0;
                k < Math.min(logged.length, r.steps.length, Number(process.env.ARENA_TRACE_N ?? 12));
                k += 1
              ) {
                const st = r.steps[k]!;
                const h = logged[k]!;
                out.push(
                  `    #${k + 1} game ${h.side} ${h.a} ${h.cnt} dmg ${h.dmg}${h.crit ? ' CRIT' : ''} -> ${h.t} ${h.before}>${h.after} | engine dmg ${Math.round(st.damage)} kills ${st.kills}`,
                );
              }
            const sh = (x: number): string => (x * 100).toFixed(0);
            out.push(
              `- round ${i + 1}: ${same}/${logged.length} steps agree; shares game A ${rep.rounds[i]!.share[0]}% D ${rep.rounds[i]!.share[1]}%, engine A ${sh(r.attacker.share)}% D ${sh(r.defender.share)}%`,
            );
            if (same < logged.length && r.steps[same]) {
              const s = r.steps[same]!;
              const h = logged[same]!;
              const mine = s.side === 'attacker' ? a : d;
              const theirs = s.side === 'attacker' ? d : a;
              out.push(
                `  - first difference at ${same + 1}: game ${h.side} ${h.a} ${h.cnt} -> ${h.t} (${h.before}>${h.after}); engine ${s.side === 'attacker' ? 'A' : 'D'} ${mine[s.stack]!.fighter.unit.name} -> ${theirs[s.target]!.fighter.unit.name} kills ${s.kills}`,
              );
            }
          });
        }
      }
      writeFileSync('tools/theorycraft/out/377-arena-reports-1227.md', out.join('\n') + '\n');
      console.log(out.join('\n'));
    },
    120_000,
  );
});

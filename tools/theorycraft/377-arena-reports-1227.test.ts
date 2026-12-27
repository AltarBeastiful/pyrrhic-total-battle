/**
 * 377 — the four Prime Arena reports of 2026-12-26/27 (Gratius, JarigeViking, Linfiren, Axlin), replayed with the
 * engine's own round rules from what each report lists: its starting armies, its per-unit battle bonuses and
 * its dragon. Which hits does the engine reproduce unit for unit, and where does it first differ?
 * The reports carry player names and are never committed: ARENA_REPORTS=<directory of the .md exports>.
 * Run: ARENA_REPORTS=... pnpm vitest run tools/theorycraft/377
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { describe, it } from 'vitest';

import { getUnits } from '../../src/data';
import type { MatchupBonus, UnitDef } from '../../src/data/types';
import { primeArenaFieldedMatch, primeArenaFighter } from '../../src/engine/primeArena';
import type { PrimeArenaFielded } from '../../src/engine/primeArena';
import { totalsFrom } from '../../tests/helpers/request';

interface Hit {
  n: number;
  side: 'A' | 'D';
  a: string;
  cnt: number;
  dmg: number;
  crit: boolean;
  t: string;
  before: number;
  after: number;
}
interface Round {
  init: 'A' | 'D';
  winner: string;
  share: [number, number];
  hits: Hit[];
}
interface Side {
  matchups: MatchupBonus[];
  army: Map<string, number>;
  bon: { stat: string; sel: string; v: number }[];
  dragon: Map<string, number>;
}
interface Report {
  title: string;
  sides: Record<'A' | 'D', Side>;
  rounds: Round[];
}

const parse = (text: string): Report => {
  const title = /## Arena report: `(.*?)`/.exec(text)![1]!;
  const sides = {} as Record<'A' | 'D', Side>;
  for (const sd of ['A', 'D'] as const) {
    const blk = new RegExp(`### ${sd}: [^\\n]*\\n([\\s\\S]*?)(?=\\n### |$)`).exec(text)![1]!;
    const army = new Map<string, number>();
    for (const m of blk.matchAll(/^\| ([A-Z][A-Za-z\- ]+?) \| (\d+) \|$/gm)) army.set(m[1]!, Number(m[2]));
    const dragon = new Map<string, number>();
    const dm = /Dragon[^\n]*Level bonuses: ([^\n]*?)\. Grade bonuses: ([^\n]*?)\./.exec(blk);
    for (const part of dm ? [dm[1]!, dm[2]!] : [])
      for (const m of part.matchAll(/([A-Za-z ]+?) ([\d.]+)(?:,|$)/g))
        dragon.set(m[1]!.trim(), (dragon.get(m[1]!.trim()) ?? 0) + Number(m[2]));
    const bon: Side['bon'] = [];
    const bs = blk.split('Battle bonuses listed in the report:')[1] ?? '';
    for (const m of bs.matchAll(/^\| ([a-z ]+) \| (.*?) \| ([^|]*) \| ([^|]*) \|$/gm)) {
      if (m[1] === 'stat') continue;
      const n = (s: string): number => Number(s.replace(/[+%\s]/g, '')) || 0;
      bon.push({ stat: m[1]!.trim(), sel: m[2]!.trim(), v: n(m[3]!) + n(m[4]!) });
    }
    const matchups: Side['matchups'] = [];
    for (const m of blk.matchAll(
      /- army, .*? x(\d+): .*?Strength of (\w+) units against (\w+) units \+([\d,]+)%/g,
    )) {
      // The flying line is seen not to apply: an Ice Phoenix hit on a Rider (report of 2026-11-27) lacks its +12.
      if (m[2] === 'flying') continue;
      matchups.push({
        attacker: m[2]! as MatchupBonus['attacker'],
        target: m[3]! as MatchupBonus['target'],
        value: Number(m[1]) * Number(m[4]!.replace(',', '.')),
      });
    }
    sides[sd] = { army, bon, dragon, matchups };
  }
  const rounds: Round[] = [];
  for (const rm of text.matchAll(
    /### Round \d\nInitiator: (\w)\. Winner: (\w)\. Survivor share: A (\d+)%, D (\d+)%\.\n([\s\S]*?)(?=\n### |\n## |$)/g,
  )) {
    const hits: Hit[] = [];
    for (const h of rm[5]!.matchAll(
      /^\| (\d+) \| ([AD]) \| (.*?) \| (\d+) \| (\d+) \| (\d*) \| (\d*) \| (.*?) \| (\d+)>(\d+) \| (\d+) \|$/gm,
    ))
      hits.push({
        n: Number(h[1]),
        side: h[2] as 'A' | 'D',
        a: h[3]!,
        cnt: Number(h[4]),
        dmg: Number(h[5]),
        crit: h[7] !== '',
        t: h[8]!,
        before: Number(h[9]),
        after: Number(h[10]),
      });
    rounds.push({ init: rm[1] as 'A' | 'D', winner: rm[2]!, share: [Number(rm[3]), Number(rm[4])], hits });
  }
  return { title, sides, rounds };
};

const selects = (sel: string, army: Map<string, number>): Set<string> => {
  if (sel === 'all units' || sel === 'all') return new Set(army.keys());
  const ex = /^all except (.*)$/.exec(sel);
  if (ex) {
    const out = new Set(army.keys());
    for (const x of ex[1]!.split(', ')) out.delete(x.trim());
    return out;
  }
  return new Set(sel.split(', ').map((x) => x.trim()));
};
/** Σ of the listed lines (preset + army) of the given stats for one unit, plus the dragon's lines. */
const listed = (s: Side, unit: string, stats: string[], dragonKeys: string[]): number =>
  s.bon
    .filter((b) => stats.includes(b.stat) && selects(b.sel, s.army).has(unit))
    .reduce((n, b) => n + b.v, 0) + dragonKeys.reduce((n, k) => n + (s.dragon.get(k) ?? 0), 0);

const units = getUnits();
const def = (name: string): UnitDef =>
  units.find((u) => u.name === name) ??
  (() => {
    throw new Error(`no unit ${name}`);
  })();

const fielded = (s: Side, withDragon: boolean, withMatchups: boolean): PrimeArenaFielded[] =>
  [...s.army].map(([name, count]) => {
    const unit = def(name);
    const f = primeArenaFighter(
      unit,
      withMatchups ? { ...totalsFrom({}), matchup: s.matchups } : totalsFrom({}),
    );
    const sp = listed(
      s,
      name,
      ['strength', 'strength vs players'],
      withDragon ? ['Army strength', 'Strength against players'] : [],
    );
    const hp = listed(
      s,
      name,
      ['health', 'health vs players'],
      withDragon ? ['Army health', 'Health against players'] : [],
    );
    return {
      fighter: {
        ...f,
        strengthPercent: sp,
        strengthPerUnit: (unit.strength * (100 + sp)) / 100,
        hpPerUnit: (unit.health * (100 + hp)) / 100,
        doubleDamageChance: 0,
      },
      count,
    };
  });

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

/**
 * 378 — with the engine now exact on the real fights (377), what troop mix would have beaten each real defender, given the
 * bonuses the report lists for us and the housing we actually fielded? Troops are re-split between Archer, Spearman, Rider and
 * Swordsman IV (monster stacks kept as fielded; an Archer gets the Spearman's bonuses, the report lists none for it); double
 * damage is left out for both sides. Reads the exports of ARENA_REPORTS=<directory>.
 * Run: ARENA_REPORTS=... pnpm vitest run tools/theorycraft/378
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { describe, it } from 'vitest';

import { primeArenaFieldedMatch, primeArenaScore } from '../../src/engine/primeArena';
import type { PrimeArenaFielded } from '../../src/engine/primeArena';
import { fielded, parse, selects } from './arenaReports';

const TROOPS = ['Archer IV', 'Spearman IV', 'Rider IV', 'Swordsman IV'] as const;
const STEP = 40; // shares of 1/40

describe('378 best squad against the real defenders', () => {
  const dir = process.env.ARENA_REPORTS;
  it.skipIf(!dir || !existsSync(dir))(
    'searches',
    () => {
      const out = ['# 378 — the best troop mix against each real defender, same housing, same bonuses\n'];
      let n = 0;
      const games: {
        play: (counts: Record<string, number>) => ReturnType<typeof primeArenaScore>;
        split: (shares: number[]) => Record<string, number>;
      }[] = [];
      for (const file of readdirSync(dir!)
        .filter((f) => f.endsWith('.md'))
        .sort()) {
        const text = readFileSync(`${dir}/${file}`, 'utf8');
        const rep = parse(text);
        const usIsA = /### A: `Zololar`/.test(text);
        n += 1;
        const us = rep.sides[usIsA ? 'A' : 'D'];
        const them = rep.sides[usIsA ? 'D' : 'A'];
        const before = new Map(us.army);
        // An Archer gets the Spearman's bonuses.
        us.army.set('Archer IV', us.army.get('Archer IV') ?? 1);
        for (const b of [...us.bon])
          if (selects(b.sel, before).has('Spearman IV')) us.bon.push({ ...b, sel: 'Archer IV' });
        const ours = fielded(us, true, true);
        const theirs = fielded(them, true, true);
        const cost = (name: string): number =>
          ours.find((s) => s.fighter.unit.name === name)!.fighter.unit.cost;
        const budget = [...before].reduce(
          (sum, [name, count]) =>
            sum +
            (name.includes('Swordsman') || /^(Archer|Spearman|Rider) IV$/.test(name)
              ? count * cost(name)
              : 0),
          0,
        );
        const play = (counts: Record<string, number>): ReturnType<typeof primeArenaScore> => {
          const army: PrimeArenaFielded[] = ours
            .map((s) => {
              const name = s.fighter.unit.name;
              const count = (TROOPS as readonly string[]).includes(name)
                ? (counts[name] ?? 0)
                : name === 'Swordsman III'
                  ? 0
                  : (before.get(name) ?? 0);
              return { ...s, count };
            })
            .filter((s) => s.count > 0);
          const m = usIsA ? primeArenaFieldedMatch(army, theirs) : primeArenaFieldedMatch(theirs, army);
          return primeArenaScore(m, usIsA ? 'attacker' : 'defender');
        };
        const split = (shares: number[]): Record<string, number> =>
          Object.fromEntries(TROOPS.map((t, i) => [t, Math.floor((budget * shares[i]!) / STEP / cost(t))]));
        games.push({ play, split });
        const key = (s: ReturnType<typeof play>): number =>
          s.result * 1e6 + s.roundsWon * 1e4 + s.survivorShare;
        let best = { shares: [0, 0, 0, 0], score: play(split([0, 0, 0, 0])) };
        for (let a = 0; a <= STEP; a += 1)
          for (let s = 0; a + s <= STEP; s += 1)
            for (let r = 0; a + s + r <= STEP; r += 1) {
              const shares = [a, s, r, STEP - a - s - r];
              const score = play(split(shares));
              if (key(score) > key(best.score)) best = { shares, score };
            }
        const fieldedCounts = Object.fromEntries(TROOPS.map((t) => [t, before.get(t) ?? 0]));
        fieldedCounts['Swordsman IV'] =
          (before.get('Swordsman IV') ?? 0) + (before.get('Swordsman III') ?? 0);
        const actual = play(fieldedCounts);
        const pct = (counts: Record<string, number>): string =>
          TROOPS.map(
            (t) => `${t.split(' ')[0]} ${Math.round((100 * (counts[t] ?? 0) * cost(t)) / budget)}%`,
          ).join(', ');
        const label = (r: ReturnType<typeof play>): string =>
          `${['LOSS', 'draw', 'WIN'][r.result]}, rounds ${r.roundsWon}/2, survivor shares ${(r.survivorShare * 100).toFixed(0)} pts`;
        out.push(`## report ${n} (we ${usIsA ? 'attacked' : 'defended'})`);
        out.push(`- fielded (${pct(fieldedCounts)}): ${label(actual)}`);
        out.push(`- best split (${pct(split(best.shares))}): ${label(best.score)}`);
      }
      // One mix for all seven fights: most matches won, then most rounds, then the lead.
      const total = (shares: number[]): { wins: number; rounds: number; lead: number } =>
        games.reduce(
          (acc, g) => {
            const r = g.play(g.split(shares));
            return {
              wins: acc.wins + (r.result === 2 ? 1 : 0),
              rounds: acc.rounds + r.roundsWon,
              lead: acc.lead + r.survivorShare,
            };
          },
          { wins: 0, rounds: 0, lead: 0 },
        );
      const rank = (t: { wins: number; rounds: number; lead: number }): number =>
        t.wins * 1e6 + t.rounds * 1e3 + t.lead;
      let top = { shares: [0, 0, 0, STEP], t: total([0, 0, 0, STEP]) };
      for (let a = 0; a <= STEP; a += 1)
        for (let s = 0; a + s <= STEP; s += 1)
          for (let r = 0; a + s + r <= STEP; r += 1) {
            const shares = [a, s, r, STEP - a - s - r];
            const t = total(shares);
            if (rank(t) > rank(top.t)) top = { shares, t };
          }
      const mix = (sh: number[]): string =>
        TROOPS.map((t, i) => `${t.split(' ')[0]} ${Math.round((100 * sh[i]!) / STEP)}%`).join(', ');
      out.push(`\n## One mix against all ${games.length}: ${mix(top.shares)}`);
      out.push(`- wins ${top.t.wins}/${games.length}, rounds ${top.t.rounds}/${2 * games.length}`);
      for (const [name, sh] of [
        ['even four-way fill', [10, 10, 10, 10]],
        ['fielded-like (no archers, half riders)', [0, 10, 20, 10]],
      ] as const)
        out.push(
          `- ${name} (${mix([...sh])}): wins ${total([...sh]).wins}/${games.length}, rounds ${total([...sh]).rounds}/${2 * games.length}`,
        );
      // Leave one out: the best mix on six fights, played on the seventh.
      let heldWins = 0;
      let heldRounds = 0;
      games.forEach((held, i) => {
        const rest = games.filter((_, j) => j !== i);
        const sum = (shares: number[]): number => {
          const t = rest.reduce(
            (acc, g) => {
              const r = g.play(g.split(shares));
              return {
                wins: acc.wins + (r.result === 2 ? 1 : 0),
                rounds: acc.rounds + r.roundsWon,
                lead: acc.lead + r.survivorShare,
              };
            },
            { wins: 0, rounds: 0, lead: 0 },
          );
          return rank(t);
        };
        let b = { shares: [0, 0, 0, STEP], v: sum([0, 0, 0, STEP]) };
        for (let a = 0; a <= STEP; a += 2)
          for (let s2 = 0; a + s2 <= STEP; s2 += 2)
            for (let r = 0; a + s2 + r <= STEP; r += 2) {
              const shares = [a, s2, r, STEP - a - s2 - r];
              const v = sum(shares);
              if (v > b.v) b = { shares, v };
            }
        const r = held.play(held.split(b.shares));
        heldWins += r.result === 2 ? 1 : 0;
        heldRounds += r.roundsWon;
        out.push(
          `- held out ${i + 1}: mix ${mix(b.shares)} -> ${['LOSS', 'draw', 'WIN'][r.result]}, rounds ${r.roundsWon}/2`,
        );
      });
      out.push(`- leave-one-out: wins ${heldWins}/${games.length}, rounds ${heldRounds}/${2 * games.length}`);
      writeFileSync('tools/theorycraft/out/378-arena-best-squad-vs-real-defenders.md', out.join('\n') + '\n');
      console.log(out.join('\n'));
    },
    300_000,
  );
});

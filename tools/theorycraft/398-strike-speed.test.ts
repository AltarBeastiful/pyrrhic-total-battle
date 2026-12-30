/**
 * 398 — every last-strike search the benchmark armies ask for, replayed: on two builds of the kernel (same answers?
 * how much faster?), and at several numbers of tries (what does each buy?).
 *
 * `THEORY=1 OLD=<old kernel.wasm> pnpm vitest run tools/theorycraft/398-strike-speed.test.ts -t 398` (TRIES=…, EXTRA=…)
 */
import { readFileSync } from 'node:fs';
import { describe, it } from 'vitest';

import { planCampaign, withMethod } from '../../src/engine';
import { requiredPlanKernel, setKernel } from '../../src/engine/fast';
import { createPlanKernel } from '../../src/kernel/plan';
import type { StackRequest } from '../../src/engine/types';
import { runStrike } from '../../src/worker/jobs';
import { armies } from './396-strike-kernel.test';
import { Report } from './harness';

type Counts = Record<string, number>;

describe.skipIf(!process.env.THEORY)('398 the speed of the strike', () => {
  it('replays the searches', () => {
    const real = requiredPlanKernel();
    const calls: { label: string; request: StackRequest; counts: Counts; caps: Counts }[] = [];
    for (const { label, input } of armies()) {
      let rows;
      try {
        rows = planCampaign(input).alternatives;
      } catch {
        continue;
      }
      const request = withMethod(input.request, 'elite');
      setKernel({
        ...real,
        lastStrike: (r, counts, caps, tries) => {
          calls.push({ label, request: r, counts: { ...counts }, caps: { ...caps } });
          return real.lastStrike(r, counts, caps, tries);
        },
      });
      for (const row of rows) runStrike({ request, row, tries: 20_000 });
      setKernel(real);
    }
    const out = new Report('398-strike-speed');
    out.add(`# 398 — ${calls.length} last-strike searches replayed\n`);
    const gainOf = (call: (typeof calls)[number], next: Counts | null): number =>
      next === null
        ? 0
        : (real.marchBill(call.request, next)!.damage / real.marchBill(call.request, call.counts)!.damage -
            1) *
          100;
    if (process.env.OLD) {
      const old = createPlanKernel(new WebAssembly.Module(readFileSync(process.env.OLD)));
      let same = 0;
      const ms = [0, 0];
      for (const call of calls) {
        const answers = [old, real].map((kernel, at) => {
          // A request is bound to the kernel in place when its table is built, so each build gets its own copy.
          setKernel(kernel);
          const request = structuredClone(call.request);
          kernel.lastStrike(request, call.counts, call.caps, 4);
          const t0 = performance.now();
          const next = kernel.lastStrike(request, call.counts, call.caps, 100_000);
          ms[at] = ms[at]! + performance.now() - t0;
          setKernel(real);
          return JSON.stringify(next);
        });
        if (answers[0] === answers[1]) same += 1;
      }
      out.add(
        `Two builds at 100 000 tries: ${same} of ${calls.length} answers identical; ${(ms[0]! / calls.length).toFixed(1)} → ${(ms[1]! / calls.length).toFixed(1)} ms a search (×${(ms[0]! / ms[1]!).toFixed(2)}).\n`,
      );
    }
    out.add(
      'Damage gained, in percent, over four seeds (the tries differ by a few, which reshuffles the whole walk).\n',
    );
    out.add(
      '| tries | ms a search | mean, 20 000-dominance army | mean, the others | worst seed, the others |\n|---|---|---|---|---|',
    );
    for (const tries of (process.env.TRIES ?? '12500,25000,50000,100000,200000,300000')
      .split(',')
      .map(Number)) {
      let ms = 0;
      const big: number[] = [];
      const rest: number[] = [];
      const seeds = [0, 400, 800, 1200].map((shift) => {
        let sum = 0;
        for (const call of calls) {
          const t0 = performance.now();
          const next = real.lastStrike(call.request, call.counts, call.caps, tries + shift);
          ms += performance.now() - t0;
          const gain = gainOf(call, next);
          if (call.label.includes('20 000 dominance')) big.push(gain);
          else {
            rest.push(gain);
            sum += gain;
          }
        }
        return sum;
      });
      const mean = (list: number[]): number => list.reduce((a, b) => a + b, 0) / list.length;
      out.add(
        `| ${tries} | ${(ms / 4 / calls.length).toFixed(1)} | ${mean(big).toFixed(2)} | ${mean(rest).toFixed(3)} | ${((Math.min(...seeds) * 4) / rest.length).toFixed(3)} |`,
      );
    }
    out.save();
  }, 3_600_000);
});

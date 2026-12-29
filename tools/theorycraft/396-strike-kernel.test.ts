/**
 * 396 — the last-strike search in the kernel: how many tries a march needs, and what they cost.
 *
 * `THEORY=1 pnpm vitest run tools/theorycraft/396-strike-kernel.test.ts` (EXTRA=<export.json,…> adds accounts)
 */
import { existsSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { describe, it } from 'vitest';

import { CAMPAIGN } from '../../src/config';
import { planCampaign, planMarch, planRepeats, withMethod } from '../../src/engine';
import { requiredPlanKernel } from '../../src/engine/fast';
import type { CampaignInput } from '../../src/engine/plan';
import { marchBill } from '../../src/engine/retype';
import { parseImport } from '../../src/share/exportImport';
import { buildPlanRequest } from '../../src/state/derive';
import { positionTrades } from '../../src/ui/sections/march/positions';
import { troopFloor } from '../../src/ui/sections/march/raise';
import { commonScenarios, HORIZON, ownerProfile, ownerScenarios } from '../../tests/engine/plan-scenarios';
import { EXPORT, ownerPlanInput } from './388-swan-four-marches.plan';
import { Report } from './harness';

export function armies(): { label: string; input: CampaignInput }[] {
  const profile = ownerProfile();
  const list = existsSync(EXPORT) ? [{ label: 'owner 10-22', input: ownerPlanInput() }] : [];
  for (const file of (process.env.EXTRA ?? '').split(',').filter(Boolean)) {
    const parsed = parseImport(readFileSync(file, 'utf8'));
    if (parsed.kind === 'profile')
      list.push({
        label: basename(file),
        input: buildPlanRequest(parsed.payload, parsed.payload.setups[0]!),
      });
  }
  for (const s of [...commonScenarios(), ...(profile ? ownerScenarios(profile) : [])])
    list.push({
      label: s.label.slice(0, 60),
      input: { request: s.request, marchTarget: HORIZON, ...CAMPAIGN.planFixes, putBack: CAMPAIGN.putBack },
    });
  return list;
}

describe.skipIf(!process.env.THEORY)('396 the strike kernel', () => {
  it('sweeps the tries', () => {
    const TRIES = (process.env.TRIES ?? '10000,30000,100000,300000,1000000').split(',').map(Number);
    const out = new Report('396-strike-kernel');
    out.add('# 396 — tries of the last-strike search against what it finds\n');
    out.add('Worst-opening damage gained over the march as shown (Tight), no cost above it, in percent.\n');
    out.add(
      `| army | stop | ${TRIES.map((t) => t.toLocaleString('en-US')).join(' | ')} |\n|---|---|${TRIES.map(() => '---').join('|')}|`,
    );
    const sums = TRIES.map(() => ({ gain: 0, ms: 0 }));
    let rows = 0;
    for (const { label, input } of armies()) {
      let stops;
      try {
        stops = planCampaign(input).alternatives;
      } catch {
        continue;
      }
      for (const stop of stops) {
        if (stop.sequence) continue;
        const request = withMethod(input.request, 'elite');
        const plain = planMarch(request, stop.counts).result;
        const shown =
          troopFloor(plain) === null
            ? stop.counts
            : positionTrades(request, plain, ['tight']).rows[0]!.counts;
        const caps: Record<string, number> = {};
        const repeats = planRepeats(stop);
        for (const u of request.units) {
          const stock = request.caps[u.id];
          if (stock === undefined) continue;
          const later = stop.finaleCounts?.[u.id] ?? 0;
          let most = stock;
          while (
            most > 0 &&
            (most + (repeats - 1) * Math.ceil(most / 10) > stock ||
              repeats * Math.ceil(most / 10) + later > stock)
          )
            most -= 1;
          caps[u.id] = most;
        }
        const was = marchBill(request, shown);
        const cells = TRIES.map((tries, at) => {
          const t0 = performance.now();
          const next = requiredPlanKernel().lastStrike(request, shown, caps, tries);
          sums[at]!.ms += performance.now() - t0;
          const gain = next ? (marchBill(request, next).damage / was.damage - 1) * 100 : 0;
          sums[at]!.gain += gain;
          return gain.toFixed(2);
        });
        rows += 1;
        out.add(`| ${label} | ${stop.pick} | ${cells.join(' | ')} |`);
      }
    }
    out.add(`| **mean of ${rows}** | | ${sums.map((s) => (s.gain / rows).toFixed(2)).join(' | ')} |`);
    out.add(`| **ms a march** | | ${sums.map((s) => (s.ms / rows).toFixed(0)).join(' | ')} |`);
    out.save();
  }, 3_600_000);
});

/**
 * 379 — the totals the app builds for the owner's Prime Arena squad, against the totals the Prime Arena reports list for it
 * (preset + army + against players + the dragon). Run: ARENA_PROFILE=<account export or {payload}> ARENA_REPORTS=<dir> pnpm vitest run tools/theorycraft/379
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { describe, it } from 'vitest';

import { getUnits } from '../../src/data';
import { healthPercent } from '../../src/engine/units';
import { primeArenaFighter } from '../../src/engine/primeArena';
import { primeArenaInputs } from '../../src/engine/primeArenaInputs';
import { listed, parse } from './arenaReports';

describe.skipIf(!process.env.ARENA_PROFILE || !process.env.ARENA_REPORTS)('379 app totals vs reports', () => {
  it('measures', () => {
    const profile = JSON.parse(readFileSync(process.env.ARENA_PROFILE!, 'utf8')).payload;
    const arena = profile.primeArena;
    const inputs = primeArenaInputs({
      troops: profile.troops,
      profile,
      setup: arena.setup,
      toggles: arena.toggles,
    });
    const dir = process.env.ARENA_REPORTS!;
    const out = [
      '# 379 — app totals for the squad vs the totals the Arena reports list (strength % / health %)\n',
    ];
    for (const file of readdirSync(dir)
      .filter((f) => f.endsWith('.md'))
      .sort()) {
      const text = readFileSync(`${dir}/${file}`, 'utf8');
      if (!existsSync(dir)) continue;
      const rep = parse(text);
      const us = rep.sides[/### A: `Zololar`/.test(text) ? 'A' : 'D'];
      const when = /## Arena report: .*\((\d{4}-\d\d-\d\d)/.exec(text)?.[1] ?? '?';
      out.push(`## report of ${when}`);
      for (const name of us.army.keys()) {
        const unit = getUnits().find((u) => u.name === name);
        if (!unit) continue;
        const f = primeArenaFighter(unit, inputs.totals);
        const sp = listed(
          us,
          name,
          ['strength', 'strength vs players'],
          ['Army strength', 'Strength against players'],
        );
        const hp = listed(
          us,
          name,
          ['health', 'health vs players'],
          ['Army health', 'Health against players'],
        );
        out.push(
          `- ${name}: strength report ${sp.toFixed(1)} app ${f.strengthPercent.toFixed(1)} (${(f.strengthPercent - sp).toFixed(1)}); health report ${hp.toFixed(1)} app ${healthPercent(unit, inputs.totals).toFixed(1)} (${(healthPercent(unit, inputs.totals) - hp).toFixed(1)})`,
        );
      }
    }
    writeFileSync('tools/theorycraft/out/379-arena-app-totals-vs-reports.md', out.join('\n') + '\n');
    console.log(out.join('\n'));
  });
});

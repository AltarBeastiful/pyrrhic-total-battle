/**
 * `pnpm data:check` — the gate a data pull request has to pass (ADR-0007).
 *
 * Every file in `src/data/tables/` must parse, match its zod schema and already be in canonical form.
 * Problems are printed as `file: record · field: what is wrong`, so a contributor who has never opened
 * the code can fix the JSON from the message alone. Cross-table integrity (ids, tiers, kill orders) is
 * checked by `src/data/data.test.ts`, which `pnpm test` runs.
 */
import { KNOWN_SCHEMAS } from './data-fetch.ts';
import { inspectAllTables } from './data-tables.ts';
import type { DataVersion } from '../src/data/types.ts';

const reports = await inspectAllTables();
const problems: string[] = [];

for (const report of reports) {
  problems.push(...report.issues);
  if (report.canonical !== report.text) {
    problems.push(
      `${report.file}: not in canonical form (key order, sorting or indentation) — run \`pnpm data:format\``,
    );
  }
}

// A snapshot built on another schema than the converter knows is a warning, not a failure: the tables still pass.
const version = JSON.parse(
  reports.find((report) => report.file === 'version.json')?.text ?? '{}',
) as Partial<DataVersion>;
const snapshot = version.gameData?.schemas ?? {};
for (const [dataset, known] of Object.entries(KNOWN_SCHEMAS)) {
  if (snapshot[dataset] !== known)
    process.stderr.write(
      `data:check warning — ${dataset}: the snapshot is on schema ${snapshot[dataset] ?? 'none'}, the converter knows ${known} (scripts/data-fetch.ts)\n`,
    );
}

if (problems.length > 0) {
  process.stderr.write(
    `data:check failed — ${problems.length} problem(s) in src/data/tables:\n${problems
      .map((line) => `  ${line}`)
      .join('\n')}\n`,
  );
  process.exit(1);
}

process.stdout.write(`data:check — ${reports.length} tables valid and canonical\n`);

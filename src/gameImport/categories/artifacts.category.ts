/**
 * B-85: the profile's artifacts replace the saved ones. A profile artifact is `{ id, level, stars, name, lines }`
 * (`stars` in the in-game notation, a line `{ effectId, text, value, rarity }`). The built-in table has no game
 * ids, so an artifact is found by its name and a line by its text and rarity: the option whose game sentence it is
 * (`artifactSentences.ts`, not the calculator's label), in
 * the rarity the game rolled. Anything the table cannot place is listed, never guessed.
 */
import { artifacts as artifactTable } from '@/data';
import { ARTIFACT_RARITIES } from '@/data/types';
import type { ArtifactRecord, ArtifactRow } from '@/data/types';
import { artifactRecordOf } from '@/report/artifacts';
import { plain } from '@/report/names';
import { artifactBonus } from '@/state/derive';
import { uuid } from '@/state/defaults';
import { ARTIFACT_LINES } from '@/state/schema';
import type { ArtifactLine, ProfileSources } from '@/state/schema';

import { gameSentence } from '../artifactSentences';
import { figuresOf, sumLevels } from '../figures';
import type { Category, CategoryChange, NotAppliedLine } from '../types';

type Entry = ProfileSources['artifacts'][number];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The option and rarity a game line is for this artifact, or null. */
function lineOf(record: ArtifactRecord, raw: unknown): ArtifactLine {
  if (!isRecord(raw) || typeof raw.text !== 'string' || typeof raw.rarity !== 'string') return null;
  const rarity = ARTIFACT_RARITIES.find((r) => r === raw.rarity?.toString().toLowerCase());
  if (rarity === undefined) return null;
  const options = record.randomOptions.filter((o) => {
    const sentence = gameSentence(o.id);
    return sentence !== null && plain(sentence) === plain(String(raw.text));
  });
  const [option, ...others] = options;
  return option === undefined || others.length > 0 ? null : { option: option.id, rarity };
}

/** What the owned artifacts add up to, as the details show it: level row, star row and open lines of each. */
function figuresOfEntries(entries: readonly Entry[]) {
  const rows: ArtifactRow[] = [];
  for (const entry of entries) {
    const record = artifactTable.find((r) => r.id === entry.artifactId);
    if (record !== undefined) rows.push(artifactBonus(record, entry, 'unspecified'));
  }
  return sumLevels(rows);
}

const shape = (entries: readonly Entry[]) =>
  JSON.stringify(
    entries.map(({ artifactId, level, star, lines }) => [artifactId, level, star, lines ?? null]),
  );

export const category: Category = {
  order: 300,
  plan: ({ game, saved }) => {
    const owned = game.raw.artifacts;
    if (!Array.isArray(owned)) return { changes: [], notApplied: [] };

    const notApplied: NotAppliedLine[] = [];
    const reuse = [...saved.sources.artifacts];
    const entries: Entry[] = [];
    for (const raw of owned) {
      if (!isRecord(raw)) continue;
      const id = typeof raw.id === 'number' ? raw.id : String(raw.id);
      const name = typeof raw.name === 'string' ? raw.name : String(id);
      const record = artifactRecordOf(name);
      if (record === undefined) {
        notApplied.push({ category: 'artifacts', id, name, reason: 'unknown' });
        continue;
      }
      const level = typeof raw.level === 'number' ? raw.level : 0;
      const star = typeof raw.stars === 'string' ? raw.stars : '';
      if (
        record.levels[String(level)] === undefined ||
        (star !== '0.0' && record.stars[star] === undefined)
      ) {
        notApplied.push({ category: 'artifacts', id, name, reason: 'level' });
        continue;
      }
      const rawLines: unknown[] = (Array.isArray(raw.lines) ? raw.lines : []).slice(0, ARTIFACT_LINES);
      const lines = rawLines.map((rawLine) => lineOf(record, rawLine));
      lines.forEach((roll, index) => {
        if (roll !== null) return;
        const text = isRecord(rawLines[index]) ? rawLines[index].text : undefined;
        const what = typeof text === 'string' ? text : `line ${String(index + 1)}`;
        notApplied.push({ category: 'artifacts', id, name: `${name}: ${what}`, reason: 'unknown' });
      });
      const at = reuse.findIndex((e) => e.artifactId === record.id);
      const kept = at === -1 ? undefined : reuse.splice(at, 1)[0];
      entries.push({
        id: kept?.id ?? uuid(),
        artifactId: record.id,
        level,
        star,
        ...(lines.length > 0 ? { lines } : {}),
      });
    }

    if (shape(entries) === shape(saved.sources.artifacts)) return { changes: [], notApplied };
    const current = figuresOfEntries(saved.sources.artifacts);
    const next = figuresOfEntries(entries);
    const change: CategoryChange = {
      id: 'artifacts',
      label: 'Artifacts',
      current: figuresOf(current),
      next: figuresOf(next),
      writes: [{ path: ['sources', 'artifacts'], value: entries }],
    };
    return { changes: [change], notApplied };
  },
};

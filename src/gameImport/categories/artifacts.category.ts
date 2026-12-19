/**
 * B-85: the profile's artifacts replace the saved ones. A profile artifact is `{ id, level, stars, name, lines }`
 * (`stars` in the in-game notation, a line `{ effectId, text, value, rarity }`). The built-in table has no game
 * ids, so an artifact is found by its name and a line by its text and rarity: the option whose game sentence it is
 * (`artifactSentences.ts`, not the calculator's label), in
 * the rarity the game rolled. Anything the table cannot place is listed, never guessed.
 */
import { artifacts as artifactTable, itemsKnown } from '@/data';
import { ARTIFACT_RARITIES } from '@/data/types';
import type { ArtifactRecord, ArtifactRow } from '@/data/types';
import { artifactRecordOf } from '@/report/artifacts';
import { plain } from '@/report/names';
import { artifactBonus } from '@/state/derive';
import { uuid } from '@/state/defaults';
import { ARTIFACT_LINES } from '@/state/schema';
import type { ArtifactLine, ProfileSources } from '@/state/schema';

import { formatPercent, humanizeOption, optionFigure, RARITY_LABELS } from '@/ui/sections/bonuses/labels';

import { gameSentence } from '../artifactSentences';
import { figuresOf, sumLevels } from '../figures';
import { rankItems, type Rank } from '../items';
import type { Category, CategoryChange, ChangeItem, NotAppliedLine } from '../types';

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

const rankOf = (entry: Entry): Rank => ({ level: entry.level, star: `★${entry.star}` });

/** A rolled line as the artifact's editor writes it: what it is, its figure and its rarity. */
function lineText(record: ArtifactRecord | undefined, roll: ArtifactLine): string | undefined {
  if (roll === null) return undefined;
  const option = record?.randomOptions.find((o) => o.id === roll.option);
  const figure = option === undefined ? '' : ` ${formatPercent(optionFigure(option.values[roll.rarity]))}`;
  return `${humanizeOption(roll.option)}${figure} · ${RARITY_LABELS[roll.rarity]}`;
}

function lineItems(
  name: string,
  record: ArtifactRecord | undefined,
  before: Entry | undefined,
  after: Entry,
) {
  const items: ChangeItem[] = [];
  const count = Math.max(before?.lines?.length ?? 0, after.lines?.length ?? 0);
  for (let i = 0; i < count; i += 1) {
    const from = lineText(record, before?.lines?.[i] ?? null);
    const to = lineText(record, after.lines?.[i] ?? null);
    if (from === to) continue;
    const line = `${name} · line ${String(i + 1)}`;
    if (from === undefined) items.push({ kind: 'added', name: line, ...(to === undefined ? {} : { to }) });
    else if (to === undefined) items.push({ kind: 'removed', name: line, from });
    else items.push({ kind: 'changed', name: line, from, to });
  }
  return items;
}

/** Each artifact that moves (level, star, lines), in the account's order, then the ones that leave. */
function itemsOf(before: readonly Entry[], after: readonly Entry[]): ChangeItem[] {
  const was = new Map(before.map((e) => [e.id, e]));
  const recordOf = (entry: Entry) => artifactTable.find((r) => r.id === entry.artifactId);
  const nameOf = (entry: Entry) => recordOf(entry)?.name ?? entry.artifactId;
  const left = before.filter((e) => !after.some((n) => n.id === e.id));
  return [
    ...after.flatMap((e) => {
      const old = was.get(e.id);
      return [
        ...rankItems(nameOf(e), old && rankOf(old), rankOf(e)),
        ...lineItems(nameOf(e), recordOf(e), old, e),
      ];
    }),
    ...left.flatMap((e) => rankItems(nameOf(e), rankOf(e), undefined)),
  ];
}

export const category: Category = {
  order: 300,
  plan: ({ game, saved }) => {
    const owned = game.raw.artifacts;
    if (!Array.isArray(owned)) return { changes: [], notApplied: [] };

    const notApplied: NotAppliedLine[] = [];
    const quiet: NotAppliedLine[] = [];
    const reuse = [...saved.sources.artifacts];
    const entries: Entry[] = [];
    for (const raw of owned) {
      if (!isRecord(raw)) continue;
      const id = typeof raw.id === 'number' ? raw.id : String(raw.id);
      const name = typeof raw.name === 'string' ? raw.name : String(id);
      const record = artifactRecordOf(name);
      if (record === undefined) {
        const line = { category: 'artifacts', id, name };
        const known = itemsKnown.artifacts.find((one) => plain(one.name) === plain(name));
        if (known === undefined) notApplied.push({ ...line, reason: 'unknown' });
        else if (known.units !== undefined)
          notApplied.push({ ...line, reason: 'no scope', units: known.units });
        else
          quiet.push({
            ...line,
            reason: 'no effect',
            ...(known.gives === undefined ? {} : { gives: known.gives }),
          });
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

    if (shape(entries) === shape(saved.sources.artifacts)) return { changes: [], notApplied, quiet };
    const current = figuresOfEntries(saved.sources.artifacts);
    const next = figuresOfEntries(entries);
    const change: CategoryChange = {
      id: 'artifacts',
      label: 'Artifacts',
      current: figuresOf(current),
      next: figuresOf(next),
      items: itemsOf(saved.sources.artifacts, entries),
      writes: [{ path: ['sources', 'artifacts'], value: entries }],
    };
    return { changes: [change], notApplied, quiet };
  },
};

/**
 * B-47: reads a tba-analyze battle report export. Pure: text in, the few facts the importer needs out.
 * Everything else in the export (research, buffs, clan effects, city data) is ignored on purpose.
 */
import { z } from 'zod';

const heroSchema = z.object({
  HeroId: z.number(),
  SlotId: z.number(),
  Level: z.number(),
  BattlerStars: z.number(),
});

/** The tba-analyze `game_data` hashes and decoder versions this importer was tested against. */
export const TESTED_GAME_DATA: readonly string[] = ['88ab83f65253a51e'];
export const TESTED_DECODER_VERSIONS: readonly number[] = [3];

const envelopeSchema = z.object({
  entry_id: z.string(),
  type: z.string(),
  state: z.string(),
  decoder_version: z.number().nullable(),
  game_data: z.string().nullable(),
});

const exportSchema = z.object({
  document: z.object({
    entry: z.object({
      TargetStaticId: z.number(),
      AttackerAllies: z.array(z.object({ Atom: z.object({ Heroes: z.array(heroSchema) }) })).min(1),
    }),
    names: z.object({
      captains: z.record(z.string(), z.object({ name: z.string() })),
      targets: z.record(z.string(), z.object({ name: z.string(), level: z.number() })),
    }),
  }),
});

export interface ReportCaptain {
  heroId: number;
  name: string;
  /** March slot, 1 first. */
  slot: number;
  level: number;
  /** In-game stars. */
  stars: number;
}

export interface BattleReport {
  entryId: string;
  target: { name: string; level: number };
  /** In march slot order. */
  captains: ReportCaptain[];
  /** Things worth saying that do not stop the import. */
  warnings: string[];
}

export type ParsedReport = { ok: true; report: BattleReport } | { ok: false; reason: string };

export function parseReport(text: string): ParsedReport {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'This file is not a tba-analyze battle report.' };
  }
  const envelope = envelopeSchema.safeParse(json);
  if (!envelope.success) return { ok: false, reason: 'This file is not a tba-analyze battle report.' };
  if (envelope.data.type !== 'attack') {
    return { ok: false, reason: 'Only monster attack reports can be imported for now.' };
  }
  if (envelope.data.state !== 'complete') {
    return { ok: false, reason: 'This report has no complete battle yet. Try again later.' };
  }
  const parsed = exportSchema.safeParse(json);
  if (!parsed.success) return { ok: false, reason: 'This file is not a tba-analyze battle report.' };
  const { entry, names } = parsed.data.document;
  const { game_data: gameData, decoder_version: decoder } = envelope.data;
  const warnings =
    gameData !== null && TESTED_GAME_DATA.includes(gameData) && decoder !== null && TESTED_DECODER_VERSIONS.includes(decoder)
      ? []
      : ['The game data of this report is newer than the one this importer was tested on: unit data may be out of date.'];
  const target = names.targets[String(entry.TargetStaticId)];
  if (target === undefined) return { ok: false, reason: 'The report does not name its target.' };
  const captains = entry.AttackerAllies[0]!.Atom.Heroes.map((hero) => ({
    heroId: hero.HeroId,
    name: names.captains[String(hero.HeroId)]?.name ?? `Captain ${String(hero.HeroId)}`,
    slot: hero.SlotId,
    level: hero.Level,
    stars: hero.BattlerStars,
  })).sort((a, b) => a.slot - b.slot);
  return { ok: true, report: { entryId: envelope.data.entry_id, target, captains, warnings } };
}

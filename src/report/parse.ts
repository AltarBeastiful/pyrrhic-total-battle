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

const exportSchema = z.object({
  entry_id: z.string(),
  type: z.string(),
  entry_type: z.string(),
  state: z.string(),
  result: z.string(),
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
}

export type ParsedReport = { ok: true; report: BattleReport } | { ok: false; reason: string };

export function parseReport(text: string): ParsedReport {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'This file is not a tba-analyze battle report.' };
  }
  const parsed = exportSchema.safeParse(json);
  if (!parsed.success) return { ok: false, reason: 'This file is not a tba-analyze battle report.' };
  const { entry, names } = parsed.data.document;
  const target = names.targets[String(entry.TargetStaticId)];
  if (target === undefined) return { ok: false, reason: 'The report does not name its target.' };
  const captains = entry.AttackerAllies[0]!.Atom.Heroes.map((hero) => ({
    heroId: hero.HeroId,
    name: names.captains[String(hero.HeroId)]?.name ?? `Captain ${String(hero.HeroId)}`,
    slot: hero.SlotId,
    level: hero.Level,
    stars: hero.BattlerStars,
  })).sort((a, b) => a.slot - b.slot);
  return { ok: true, report: { entryId: parsed.data.entry_id, target, captains } };
}

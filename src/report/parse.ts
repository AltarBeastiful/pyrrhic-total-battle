/**
 * B-47: reads a tba-analyze battle report export. Pure: text in, the few facts the importer needs out.
 * Everything else in the export (research, buffs, clan effects, city data) is ignored on purpose.
 */
import { z } from 'zod';

import { parseV1 } from './parseV1';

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
  created: z.number(),
  decoder_version: z.number().nullable(),
  game_data: z.string().nullable(),
});

const artifactSchema = z.object({
  SlotId: z.object({ HeroId: z.number() }),
  Id: z.object({ Id: z.number() }),
  StarInfo: z.object({ UnlockedSegment: z.number() }),
  LevelInfo: z.object({ CurLevel: z.number() }),
  RandomEffects: z.record(z.string(), z.object({ EffectId: z.number() })),
});

const effectSchema = z.object({
  values: z
    .array(
      z.object({
        stat: z.string(),
        percent: z.number().optional(),
        applies_to: z.object({ total: z.number(), units: z.array(z.number()).optional() }).optional(),
      }),
    )
    .optional(),
});

const dragonLines = z.array(z.tuple([z.string(), z.number()]));

const exportSchema = z.object({
  document: z.object({
    entry: z.object({
      TargetStaticId: z.number(),
      BattleSteps: z.array(z.object({ IsAttacker: z.string(), StrikerUnitId: z.number() })),
      AttackerAllies: z
        .array(
          z.object({
            Atom: z.object({
              Heroes: z.array(heroSchema),
              Equipment: z.array(z.object({ EquipmentId: z.number() })),
              GeneratedEffects: z.array(z.object({ EffectId: z.number(), Count: z.number() })),
              BuffEffects: z.array(
                z.object({
                  EffectId: z.number(),
                  StartTs: z.number().optional(),
                  FinishTs: z.number().optional(),
                }),
              ),
              UnitsWithLifetime: z.array(z.object({ UnitId: z.number(), Count: z.number().optional() })),
              Dragons: z.record(z.string(), z.object({ Level: z.number(), Grade: z.number() })),
            }),
            Artifacts: z.array(artifactSchema),
          }),
        )
        .min(1),
    }),
    /** Optional ready table (unit id to percent), when tba-analyze computes it: preferred to summing effects. */
    unit_stats: z
      .record(z.string(), z.object({ strength: z.number(), health: z.number(), crit: z.number() }))
      .optional(),
    names: z.object({
      units: z.record(z.string(), z.object({ name: z.string() })),
      artifacts: z.record(z.string(), z.object({ name: z.string() })),
      equipment: z.record(
        z.string(),
        z.object({ name: z.string(), tier: z.number(), effects: z.array(z.number()) }),
      ),
      dragons: z.record(
        z.string(),
        z.object({
          levels: z.record(z.string(), dragonLines),
          grades: z.record(z.string(), dragonLines),
        }),
      ),
      effects: z.record(z.string(), effectSchema),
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

/** One stat a random line gives, as the report states it: the game's stat name and the percentage. */
export interface ReportStat {
  stat: string;
  percent: number;
}

export interface ReportArtifact {
  name: string;
  /** The captain slot of the hero that carries it, so artifacts follow the captains' order. */
  slot: number;
  level: number;
  /** Star segments unlocked, 1 for the first. */
  segment: number;
  /** Random line k (1 first) as the stats it gives. */
  lines: { line: number; stats: ReportStat[] }[];
}

/** What the dragon gives the whole army: its level's line plus its grade's, as the report's own table says. */
export interface ReportDragon {
  armyStrength: number;
  armyHealth: number;
}

/** A stat of a piece of equipment; `total` is how many unit types it applies to, which tells the family. */
export interface PieceStat extends ReportStat {
  total: number | null;
  /** The family when the report names it outright (pyrrhic-v1 derives it from the units); wins over `total`. */
  family?: string;
}

export interface ReportPiece {
  name: string;
  tier: number;
  stats: PieceStat[];
  /** Where it is worn, when the report says (pyrrhic-v1: the wearer and the report's slot id). */
  slot?: string;
}

/** What the report's effects give one unit of the army, in percent as the game states them. */
export interface ReportUnitBonus {
  unitId: number;
  name: string;
  /** How many of this type marched; 0 when the report does not say. */
  count: number;
  /** Army strength, plus the strength against epic monsters the artifacts give. */
  strength: number;
  health: number;
  /** Chance to deal double damage, from effects alone (a unit's own base chance is not in it). */
  crit: number;
  /** The part of `strength` that only counts against an epic monster (pyrrhic-v1 states it apart). */
  epicStrength?: number;
}

export interface ReportStriker {
  unitId: number;
  name: string;
}

export interface ReportHit extends ReportStriker {
  /** The first hit on this type left no unit of it standing. */
  wiped: boolean;
}

export interface BattleReport {
  entryId: string;
  target: { name: string; level: number };
  /** In march slot order. */
  captains: ReportCaptain[];
  /** In captain slot order. */
  artifacts: ReportArtifact[];
  /** Your unit types in the order they struck in the first round, until one struck a second time. */
  strikeOrder: ReportStriker[];
  /** B-58: your unit types in the order the enemy first targeted them, never-targeted ones after. Absent in the old format. */
  hitOrder?: ReportHit[];
  /** One per unit type of the army, in the report's order. */
  unitBonuses: ReportUnitBonus[];
  /** Every piece worn, as often as it is worn. */
  equipment: ReportPiece[];
  /** Null when the march had no dragon. */
  dragon: ReportDragon | null;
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
  if ((json as { format?: unknown } | null)?.format === 'pyrrhic-v1') return parseV1(json);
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
  const { entry, names, unit_stats: readyTable } = parsed.data.document;
  const { game_data: gameData, decoder_version: decoder } = envelope.data;
  const warnings =
    gameData !== null &&
    TESTED_GAME_DATA.includes(gameData) &&
    decoder !== null &&
    TESTED_DECODER_VERSIONS.includes(decoder)
      ? []
      : [
          'The game data of this report is newer than the one this importer was tested on: unit data may be out of date.',
        ];
  const target = names.targets[String(entry.TargetStaticId)];
  if (target === undefined) return { ok: false, reason: 'The report does not name its target.' };
  const captains = entry.AttackerAllies[0]!.Atom.Heroes.map((hero) => ({
    heroId: hero.HeroId,
    name: names.captains[String(hero.HeroId)]?.name ?? `Captain ${String(hero.HeroId)}`,
    slot: hero.SlotId,
    level: hero.Level,
    stars: hero.BattlerStars,
  })).sort((a, b) => a.slot - b.slot);
  const slotOf = new Map(captains.map((captain) => [captain.heroId, captain.slot]));
  const artifacts = entry.AttackerAllies[0]!.Artifacts.map((artifact) => ({
    name: names.artifacts[String(artifact.Id.Id)]?.name ?? `Artifact ${String(artifact.Id.Id)}`,
    slot: slotOf.get(artifact.SlotId.HeroId) ?? 99,
    level: artifact.LevelInfo.CurLevel,
    segment: artifact.StarInfo.UnlockedSegment,
    lines: Object.entries(artifact.RandomEffects)
      .map(([line, random]) => ({
        line: Number(line),
        stats: (names.effects[String(random.EffectId)]?.values ?? []).flatMap((value) =>
          value.percent === undefined ? [] : [{ stat: value.stat, percent: value.percent }],
        ),
      }))
      .sort((a, b) => a.line - b.line),
  })).sort((a, b) => a.slot - b.slot);
  const equipment = entry.AttackerAllies[0]!.Atom.Equipment.flatMap((worn) => {
    const piece = names.equipment[String(worn.EquipmentId)];
    if (piece === undefined) return [];
    const stats = piece.effects.flatMap((effectId) =>
      (names.effects[String(effectId)]?.values ?? []).flatMap((value) =>
        value.percent === undefined
          ? []
          : [{ stat: value.stat, percent: value.percent, total: value.applies_to?.total ?? null }],
      ),
    );
    return [{ name: piece.name, tier: piece.tier, stats }];
  });
  const atom = entry.AttackerAllies[0]!.Atom;
  // Generated effects count once per `Count`; the buffs that were running when the battle was fought count once.
  const live = [
    ...atom.GeneratedEffects.map(({ EffectId: id, Count: times }) => ({ id, times })),
    ...atom.BuffEffects.filter(
      (buff) =>
        (buff.StartTs === undefined || buff.StartTs <= envelope.data.created) &&
        (buff.FinishTs === undefined || envelope.data.created <= buff.FinishTs),
    ).map(({ EffectId: id }) => ({ id, times: 1 })),
  ];
  const unitBonuses = atom.UnitsWithLifetime.map(({ UnitId: unitId, Count: count }) => {
    const sum = (stats: readonly string[]): number =>
      live.reduce(
        (total, { id, times }) =>
          total +
          times *
            (names.effects[String(id)]?.values ?? [])
              .filter(
                (value) => stats.includes(value.stat) && value.applies_to?.units?.includes(unitId) === true,
              )
              .reduce((inner, value) => inner + (value.percent ?? 0), 0),
        0,
      );
    const name = names.units[String(unitId)]?.name ?? `Unit ${String(unitId)}`;
    const ready = readyTable?.[String(unitId)];
    if (ready !== undefined) return { unitId, name, count: count ?? 0, ...ready };
    return {
      unitId,
      name,
      count: count ?? 0,
      strength: sum(['UNIT_POWER', 'UNIT_POWER_EPIC_MONSTERS']),
      health: sum(['UNIT_HEALTH']),
      crit: sum(['UNIT_CRIT']),
    };
  });
  const strikeOrder: ReportStriker[] = [];
  for (const step of entry.BattleSteps) {
    if (step.IsAttacker !== 'true') continue;
    if (strikeOrder.some((striker) => striker.unitId === step.StrikerUnitId)) break;
    strikeOrder.push({
      unitId: step.StrikerUnitId,
      name: names.units[String(step.StrikerUnitId)]?.name ?? `Unit ${String(step.StrikerUnitId)}`,
    });
  }
  const dragonEntry = Object.entries(entry.AttackerAllies[0]!.Atom.Dragons)[0];
  let dragon: ReportDragon | null = null;
  if (dragonEntry !== undefined) {
    const [dragonId, { Level: level, Grade: grade }] = dragonEntry;
    const table = names.dragons[dragonId];
    const lines = [...(table?.levels[String(level)] ?? []), ...(table?.grades[String(grade)] ?? [])];
    const total = (label: string): number =>
      lines.filter(([name]) => name === label).reduce((sum, [, value]) => sum + value, 0);
    dragon = { armyStrength: total('Army strength'), armyHealth: total('Army health') };
  }
  return {
    ok: true,
    report: {
      entryId: envelope.data.entry_id,
      target,
      captains,
      artifacts,
      strikeOrder,
      unitBonuses,
      equipment,
      dragon,
      warnings,
    },
  };
}

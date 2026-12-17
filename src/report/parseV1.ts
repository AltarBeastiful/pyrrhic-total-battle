/**
 * B-55: reads a `pyrrhic-v1` battle report. Pure: parsed JSON in, the BattleReport the importer works from.
 * The format states per-unit bonuses outright (`bonuses_by_unit`), so nothing is summed from effects: strength,
 * health, crit and the epic-monster strength are read as given. Equipment and artifact lines are the `sources`
 * of those bonuses, found by the wearer's name or the effect id.
 */
import { z } from 'zod';

import type {
  ParsedReport,
  PieceStat,
  ReportArtifact,
  ReportHit,
  ReportPiece,
  ReportSource,
  ReportStat,
  ReportStep,
} from './parse';
import { NOT_A_REPORT, TESTED_DECODER_VERSIONS, TESTED_GAME_DATA } from './constants';
import { plain, unitNamed } from './names';
import { getUnits } from '@/data';

const sourceSchema = z.object({ effect_id: z.number(), name: z.string(), stat: z.string(), pct: z.number() });

const v1Schema = z.object({
  format: z.literal('pyrrhic-v1'),
  meta: z.object({
    entry_id: z.string(),
    type: z.string(),
    state: z.string(),
    created: z.number().nullable().optional(),
    decoder_version: z.number().nullable().optional(),
    game_data: z.string().nullable().optional(),
    target: z.object({ id: z.number(), name: z.string(), level: z.number() }),
  }),
  attacker: z.object({
    dragon: z.object({ level: z.number(), grade: z.number() }).optional(),
    captains: z.array(
      z.object({
        hero_id: z.number(),
        name: z.string(),
        slot: z.number(),
        level: z.number(),
        stars: z.number(),
      }),
    ),
    artifacts: z.array(
      z.object({
        id: z.number(),
        name: z.string(),
        hero_id: z.number(),
        level: z.number(),
        star_segment: z.number(),
        random_effect_ids: z.array(z.number()),
      }),
    ),
    equipment: z.array(
      z.object({
        equipment_id: z.number(),
        name: z.string(),
        tier: z.number(),
        slot_type: z.number(),
        hero_id: z.number(),
      }),
    ),
    units: z.array(
      z.object({
        unit_id: z.number(),
        name: z.string(),
        traits: z.array(z.string()),
        count_start: z.number(),
        strength: z.number().optional(),
        health: z.number().optional(),
      }),
    ),
  }),
  bonuses_by_unit: z.record(
    z.string(),
    z.object({
      strength_pct: z.number(),
      health_pct: z.number(),
      crit_pct: z.number(),
      strength_vs_epic_monsters_pct: z.number(),
      sources: z.array(sourceSchema),
    }),
  ),
  steps: z.array(
    z.object({
      side: z.string(),
      striker_unit: z.number(),
      target_unit: z.number().optional(),
      striker_count: z.number().optional(),
      damage: z.number().optional(),
      bonus_damage: z.number().optional(),
      crit_damage: z.number().optional(),
      target_count_after: z.number().optional(),
    }),
  ),
});

type V1 = z.infer<typeof v1Schema>;

/**
 * Pyrrhic's name for a unit. The report leaves the tier off some mercenaries ("Knight" for "Knight VI"), so those
 * are found by their base strength and health; anything else keeps the report's name.
 */
function sheetName({ name, strength, health }: V1['attacker']['units'][number]): string {
  if (unitNamed(name) !== undefined) return name;
  const sheet = getUnits().find(
    (unit) =>
      unit.strength === strength &&
      unit.health === health &&
      plain(unit.name.replace(/ [IVX]+$/, '')) === plain(name),
  );
  return sheet?.name ?? name;
}

/** The unit traits that name a family of equipment, in the order they are tried. */
const FAMILY_TRAITS: readonly [string, string][] = [
  ['GUARDSMEN', 'guardsmen'],
  ['SPECIALIST', 'specialist'],
  ['MELEE', 'melee'],
  ['RANGED', 'ranged'],
  ['MOUNTED', 'mounted'],
  ['FLYING', 'flying'],
];

/** The report's stat names, as the equipment and artifact matchers spell them. */
const STAT: Record<string, string> = {
  strength: 'UNIT_POWER',
  health: 'UNIT_HEALTH',
  crit: 'UNIT_CRIT',
  strength_vs_epic_monsters: 'UNIT_POWER_EPIC_MONSTERS',
};

/** The report's stat names the Bonuses tab compares. */
const METRIC: Record<string, ReportSource['stat']> = {
  strength: 'strength',
  health: 'health',
  strength_vs_epic_monsters: 'epic',
  crit: 'crit',
};

const stats = (lines: readonly { stat: string; pct: number }[]): ReportStat[] =>
  lines.flatMap(({ stat, pct }) => (STAT[stat] === undefined ? [] : [{ stat: STAT[stat], percent: pct }]));

/** The units each effect id reaches, and its lines (the same in every unit it reaches). */
function effectsOf(data: V1) {
  const effects = new Map<
    number,
    { name: string; unitIds: Set<number>; lines: { stat: string; pct: number }[] }
  >();
  for (const [unitKey, bonus] of Object.entries(data.bonuses_by_unit)) {
    for (const source of bonus.sources) {
      let effect = effects.get(source.effect_id);
      if (effect === undefined) {
        effect = { name: source.name, unitIds: new Set(), lines: [] };
        effects.set(source.effect_id, effect);
      }
      if (!effect.unitIds.has(Number(unitKey))) effect.unitIds.add(Number(unitKey));
      if (!effect.lines.some((line) => line.stat === source.stat))
        effect.lines.push({ stat: source.stat, pct: source.pct });
    }
  }
  return effects;
}

/** The family whose units are exactly the ones an effect reaches, among the units of the army. */
function familyOf(unitIds: ReadonlySet<number>, units: V1['attacker']['units']): string | undefined {
  return FAMILY_TRAITS.find(([trait]) => {
    const holders = units.filter((unit) => unit.traits.includes(trait));
    return holders.length === unitIds.size && holders.every((unit) => unitIds.has(unit.unit_id));
  })?.[1];
}

function piecesOf(data: V1): ReportPiece[] {
  const effects = effectsOf(data);
  const captainName = new Map(data.attacker.captains.map((captain) => [captain.hero_id, captain.name]));
  const worn = data.attacker.equipment;
  return worn.map((piece) => {
    // A name's effects, lowest id first, are its tiers lowest first; one effect serves every piece of the name.
    const ids = [...effects]
      .filter(([, effect]) => effect.name === piece.name)
      .map(([id]) => id)
      .sort((a, b) => a - b);
    const tiers = [
      ...new Set(worn.filter((other) => other.name === piece.name).map((other) => other.tier)),
    ].sort((a, b) => a - b);
    const id =
      ids.length === 1 ? ids[0] : ids.length === tiers.length ? ids[tiers.indexOf(piece.tier)] : undefined;
    const effect = id === undefined ? undefined : effects.get(id);
    const family = effect === undefined ? undefined : familyOf(effect.unitIds, data.attacker.units);
    const lines: PieceStat[] =
      effect === undefined || family === undefined
        ? []
        : stats(effect.lines).map((line) => ({ ...line, family }));
    const wearer = captainName.get(piece.hero_id) ?? `hero ${String(piece.hero_id)}`;
    return {
      name: piece.name,
      tier: piece.tier,
      stats: lines,
      slot: `${wearer}, slot ${String(piece.slot_type)}`,
    };
  });
}

function artifactsOf(data: V1): ReportArtifact[] {
  const effects = effectsOf(data);
  const slotOf = new Map(data.attacker.captains.map((captain) => [captain.hero_id, captain.slot]));
  return data.attacker.artifacts
    .map((artifact) => ({
      name: artifact.name,
      slot: slotOf.get(artifact.hero_id) ?? 99,
      level: artifact.level,
      segment: artifact.star_segment,
      lines: artifact.random_effect_ids.map((id, index) => ({
        line: index + 1,
        stats: stats(effects.get(id)?.lines ?? []),
      })),
    }))
    .sort((a, b) => a.slot - b.slot);
}

export function parseV1(json: unknown): ParsedReport {
  const parsed = v1Schema.safeParse(json);
  if (!parsed.success) return { ok: false, reason: NOT_A_REPORT };
  const data = parsed.data;
  const { meta, attacker } = data;
  if (meta.type !== 'attack')
    return { ok: false, reason: 'Only monster attack reports can be imported for now.' };
  if (meta.state !== 'complete' || !data.steps.some((step) => step.side === 'A')) {
    return { ok: false, reason: 'This report has no complete battle yet. Try again later.' };
  }
  const known =
    meta.game_data != null &&
    TESTED_GAME_DATA.includes(meta.game_data) &&
    meta.decoder_version != null &&
    TESTED_DECODER_VERSIONS.includes(meta.decoder_version);
  const warnings = known
    ? []
    : [
        'The game data of this report is newer than the one this importer was tested on: unit data may be out of date.',
      ];
  const units = attacker.units.map((unit) => ({ ...unit, name: sheetName(unit) }));
  const nameOf = new Map(units.map((unit) => [unit.unit_id, unit.name]));
  // B-58: the defender's steps name which of our types each hit lands on; the first one on a type places it.
  const hitOrder: ReportHit[] = [];
  for (const step of data.steps) {
    if (step.side !== 'D' || step.target_unit === undefined) continue;
    const unitId = step.target_unit;
    const name = nameOf.get(unitId);
    if (name === undefined) continue;
    const wiped = step.target_count_after === 0;
    const seen = hitOrder.find((hit) => hit.unitId === unitId);
    if (seen === undefined) hitOrder.push({ unitId, name, wiped });
    else if (wiped) seen.wiped = true;
  }
  for (const unit of units) {
    if (!hitOrder.some((hit) => hit.unitId === unit.unit_id))
      hitOrder.push({ unitId: unit.unit_id, name: unit.name, wiped: false });
  }
  const unitBonuses = units.map((unit) => {
    const bonus = data.bonuses_by_unit[String(unit.unit_id)];
    return {
      unitId: unit.unit_id,
      name: unit.name,
      count: unit.count_start,
      strength: bonus?.strength_pct ?? 0,
      health: bonus?.health_pct ?? 0,
      crit: bonus?.crit_pct ?? 0,
      epicStrength: bonus?.strength_vs_epic_monsters_pct ?? 0,
      baseStrength: unit.strength ?? 0,
      baseHealth: unit.health ?? 0,
      sources: (bonus?.sources ?? []).flatMap(({ effect_id, name, stat, pct }) => {
        const metric = METRIC[stat];
        return metric === undefined ? [] : [{ effectId: effect_id, name, stat: metric, percent: pct }];
      }),
    };
  });
  const captains = attacker.captains
    .map((captain) => ({
      heroId: captain.hero_id,
      name: captain.name,
      slot: captain.slot,
      level: captain.level,
      stars: captain.stars,
    }))
    .sort((a, b) => a.slot - b.slot);
  const steps: ReportStep[] = data.steps.flatMap((step) =>
    step.side !== 'A' && step.side !== 'D'
      ? []
      : [
          {
            side: step.side,
            striker: step.striker_unit,
            target: step.target_unit ?? null,
            strikers: step.striker_count ?? 0,
            damage: step.damage ?? 0,
            bonusDamage: step.bonus_damage ?? 0,
            critDamage: step.crit_damage ?? 0,
            countAfter: step.target_count_after ?? null,
          },
        ],
  );
  return {
    ok: true,
    report: {
      entryId: meta.entry_id,
      target: { name: meta.target.name, level: meta.target.level },
      fought: meta.created ?? null,
      steps,
      captains,
      artifacts: artifactsOf(data),
      hitOrder,
      unitBonuses,
      equipment: piecesOf(data),
      dragon:
        attacker.dragon === undefined ? null : { level: attacker.dragon.level, grade: attacker.dragon.grade },
      warnings,
    },
  };
}

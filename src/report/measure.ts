/**
 * B-75: the strength and health bonus a unit fought with that the report does not list. The report states the
 * listed percentages; the battle's damage lines carry the whole bonus, so what is left over is the rest. A figure
 * is only read from clean lines (no critical damage): our own hits for strength, the hit that wipes the stack for
 * health. Null when there is none, or when the lines disagree.
 */
import type { MeasuredUnit, ReportStep } from './parse';

/** Figures of one bonus closer than this, in points, are the same one. */
export const AGREE = 0.01;

export interface Unlisted {
  strength: number | null;
  health: number | null;
}

/** The one value the figures agree on, or null when there are none or they differ. */
export function agreed(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  if (Math.max(...values) - Math.min(...values) > AGREE) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

/** `ratio` is dealt damage over the unit's base figure times its head count. */
const unlistedPercent = (ratio: number, listed: number): number => (ratio - 1) * 100 - listed;

export function measureUnlisted(unit: MeasuredUnit, steps: readonly ReportStep[]): Unlisted {
  const strength = steps
    .filter((step) => step.side === 'A' && step.striker === unit.unitId)
    .filter((step) => step.critDamage === 0 && step.strikers > 0 && unit.baseStrength > 0)
    .map((step) =>
      unlistedPercent(
        (step.damage - step.bonusDamage) / (step.strikers * unit.baseStrength),
        unit.listedStrength,
      ),
    );
  let alive = unit.count;
  let health: number | null = null;
  for (const step of steps) {
    if (step.side !== 'D' || step.target !== unit.unitId || step.countAfter === null) continue;
    if (step.countAfter === 0) {
      if (step.critDamage === 0 && alive > 0 && unit.baseHealth > 0)
        health = unlistedPercent(step.damage / (alive * unit.baseHealth), unit.listedHealth);
      break;
    }
    alive = step.countAfter;
  }
  return { strength: agreed(strength), health };
}

/** Shared by experiments 384 and 385: TotalStack's fitted arithmetic, and a free climb over the counts. */
import { getUnits } from '../../src/data';
import { aggregateBonuses } from '../../src/engine/bonuses';
import { mulberry32 } from '../../src/engine/search';
import type { StackRequest, UnitDef } from '../../src/engine/types';
import { effectiveUnit, hitDamage, strengthPercent } from '../../src/engine/units';
import type { SwanAccount } from './384-swan-song.data';

/**
 * TotalStack's arithmetic as fitted to its server on 2026-12-29: the attack order is base damage **including** the
 * army's strength against epic monsters, and the figure is the two openings' average with the expected double damage.
 * With `theirs` false it is our engine's model (`battle.ts`): that bonus left out of the order, no double damage.
 */
export function scorer(request: StackRequest, theirs: boolean): (counts: number[]) => number {
  const epic = theirs ? request.totals.special.armyStrengthAgainstEpicMonsters : 0;
  const N = Object.values(request.enemy).reduce((sum, v) => sum + v, 0);
  const each = request.units.map((unit) => {
    const e = effectiveUnit(unit, request.totals, request.enemy, request.activeEvents);
    return {
      e,
      hp: e.hpPerUnit,
      key: unit.strength * (100 + strengthPercent(unit, request.totals) + epic),
      hit: (hitDamage(e, 1_000_000).damage / 1_000_000) * (theirs ? 1 + e.doubleDamageChance / 100 : 1),
    };
  });
  return (counts) => {
    const live: number[] = [];
    for (let i = 0; i < counts.length; i += 1) if (counts[i]! > 0) live.push(i);
    const n = live.length;
    const byHp = live.sort((a, b) => counts[b]! * each[b]!.hp - counts[a]! * each[a]!.hp || a - b);
    const hit = byHp.map((i) => counts[i]! * each[i]!.hit);
    const order = byHp
      .map((i, at) => ({ at, key: counts[i]! * each[i]!.key }))
      .sort((a, b) => b.key - a.key || a.at - b.at)
      .map((x) => x.at);
    let total = 0;
    for (const armyFirst of [false, true]) {
      const acted = new Uint8Array(n);
      let killed = 0;
      let cursor = 0;
      const strike = (): void => {
        while (cursor < n) {
          const at = order[cursor]!;
          if (at >= killed && !acted[at]) {
            acted[at] = 1;
            total += hit[at]!;
            return;
          }
          cursor += 1;
        }
      };
      if (armyFirst && n) strike();
      while (killed < n) {
        for (let k = 0; k < N && killed < n; k += 1) {
          killed += 1;
          if (k < N - 1 && killed < n) strike();
        }
        for (const at of order) if (at >= killed && !acted[at]) total += hit[at]!;
        acted.fill(0);
        cursor = 0;
      }
    }
    return total / 2;
  };
}

/** A blunt stochastic climb over the counts themselves: move housing between two types of one pool, keep if better. */
export function climb(
  request: StackRequest,
  start: Record<string, number>,
  theirs: boolean,
  ms: number,
  seed: number,
) {
  const score = scorer(request, theirs);
  const rand = mulberry32(seed);
  const units = request.units;
  const cap = units.map((u) => request.caps[u.id] ?? Number.MAX_SAFE_INTEGER);
  const pools = (['leadership', 'dominance', 'authority'] as const)
    .map((pool) => ({ pool, at: units.map((u, i) => (u.pool === pool ? i : -1)).filter((i) => i >= 0) }))
    .filter((p) => p.at.length > 0 && request.housing[p.pool] > 0);
  const counts = units.map((u) => start[u.id] ?? 0);
  let best = score(counts);
  const t0 = Date.now();
  let tries = 0;
  while (Date.now() - t0 < ms) {
    for (let burst = 0; burst < 500; burst += 1) {
      tries += 1;
      const { pool, at } = pools[Math.floor(rand() * pools.length)]!;
      const i = at[Math.floor(rand() * at.length)]!;
      const j = at[Math.floor(rand() * at.length)]!;
      const before = [counts[i]!, counts[j]!] as const;
      const room = request.housing[pool] - at.reduce((sum, k) => sum + counts[k]! * units[k]!.cost, 0);
      const kind = rand();
      // Take some (or all) of i, give the freed housing to j; sometimes only fill free room.
      const share = kind < 0.1 ? 1 : 0.5 ** Math.floor(rand() * 12);
      const take = i === j || kind > 0.85 ? 0 : Math.max(1, Math.floor(counts[i]! * share));
      const freed = Math.min(take, counts[i]!) * units[i]!.cost + room;
      counts[i] = counts[i]! - Math.min(take, counts[i]!);
      const give =
        kind > 0.85
          ? Math.max(1, Math.floor((room / units[j]!.cost) * share))
          : Math.floor(freed / units[j]!.cost);
      counts[j] = Math.min(
        cap[j]!,
        counts[j]! + Math.max(0, Math.min(give, Math.floor(freed / units[j]!.cost))),
      );
      const value = score(counts);
      if (value > best) best = value;
      else {
        counts[j] = before[1];
        counts[i] = before[0];
      }
    }
  }
  return { counts: Object.fromEntries(units.map((u, k) => [u.id, counts[k]!])), value: best, tries };
}

const ROMAN: Record<string, number> = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9 };

const all = getUnits();
/** A benchmark name to our unit: the exact name, else (monsters and camp mercs) name without numeral + tier. */
export function find(name: string): UnitDef {
  const exact = all.find((u) => u.name === name);
  if (exact) return exact;
  const m = /^(.*) (I|II|III|IV|V|VI|VII|VIII|IX)$/.exec(name);
  const base = m ? m[1]! : name;
  const same = all.filter((u) => u.name.replace(/ (I|II|III|IV|V|VI|VII|VIII|IX)$/, '') === base);
  const hit = m ? same.filter((u) => u.tier === ROMAN[m[2]!]) : same;
  if (hit.length !== 1) throw new Error(`cannot map "${name}" (${hit.map((u) => u.id).join(',')})`);
  return hit[0]!;
}

export const pairs = (text: string): [string, number][] =>
  text
    .split(', ')
    .filter(Boolean)
    .map((part) => {
      const at = part.lastIndexOf(' ');
      return [part.slice(0, at), Number(part.slice(at + 1))];
    });

export function requestOf(a: SwanAccount): StackRequest {
  const bonus = (text: string): Record<string, number> => Object.fromEntries(pairs(text));
  const totals = aggregateBonuses([
    {
      id: 'benchmark',
      label: a.name,
      kind: 'custom',
      health: bonus(a.health),
      strength: bonus(a.strength),
      special: { armyStrengthAgainstEpicMonsters: a.epic },
    },
  ]);
  const inRange = (range: string, tier: number): boolean => {
    if (!range) return false;
    const [lo, hi] = range.split('-').map(Number);
    return tier >= lo! && tier <= hi!;
  };
  const roster = all.filter((u) => {
    if (u.kind === 'troop') {
      const column = u.group === 'guardsmen' ? 0 : u.group === 'specialist' ? 1 : 2;
      return inRange(a.tiers[column], u.tier);
    }
    return u.kind === 'monster' && inRange(a.tiers[3], u.tier);
  });
  const mercs = pairs(a.mercs).map(([name, count]) => ({ unit: find(name), count }));
  return {
    units: [...roster, ...mercs.map((m) => m.unit)],
    caps: Object.fromEntries(mercs.map((m) => [m.unit.id, m.count])),
    housing: { leadership: a.housing[0], dominance: a.housing[1], authority: a.housing[2] },
    totals,
    options: { method: 'elite', roundTo10: false, strictMercsAboveMonsters: false, monstersLast: false },
    enemy: { melee: 1, ranged: 1, mounted: a.mountedSquads ?? 1, flying: 1 },
    activeEvents: [],
    recovery: { templeLevel: 0, trainingCostReduction: {}, trainingSpeed: {}, plan: { mode: 'retrain' } },
  };
}

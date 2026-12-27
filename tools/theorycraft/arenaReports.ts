/** Reads the Crypt Sweeper Arena report exports (Markdown) and fields their armies with the bonuses they list. Experiments only. */
import { getUnits } from '../../src/data';
import type { MatchupBonus, UnitDef } from '../../src/data/types';
import { primeArenaFighter } from '../../src/engine/primeArena';
import type { PrimeArenaFielded } from '../../src/engine/primeArena';
import { totalsFrom } from '../../tests/helpers/request';

export interface Hit {
  n: number;
  side: 'A' | 'D';
  a: string;
  cnt: number;
  dmg: number;
  crit: boolean;
  t: string;
  before: number;
  after: number;
}
export interface Round {
  init: 'A' | 'D';
  winner: string;
  share: [number, number];
  hits: Hit[];
}
export interface Side {
  matchups: MatchupBonus[];
  army: Map<string, number>;
  bon: { stat: string; sel: string; v: number }[];
  dragon: Map<string, number>;
}
export interface Report {
  title: string;
  sides: Record<'A' | 'D', Side>;
  rounds: Round[];
}

export const parse = (text: string): Report => {
  const title = /## Arena report: `(.*?)`/.exec(text)![1]!;
  const sides = {} as Record<'A' | 'D', Side>;
  for (const sd of ['A', 'D'] as const) {
    const blk = new RegExp(`### ${sd}: [^\\n]*\\n([\\s\\S]*?)(?=\\n### |$)`).exec(text)![1]!;
    const army = new Map<string, number>();
    for (const m of blk.matchAll(/^\| ([A-Z][A-Za-z\- ]+?) \| (\d+) \|$/gm)) army.set(m[1]!, Number(m[2]));
    const dragon = new Map<string, number>();
    const dm = /Dragon[^\n]*Level bonuses: ([^\n]*?)\. Grade bonuses: ([^\n]*?)\./.exec(blk);
    for (const part of dm ? [dm[1]!, dm[2]!] : [])
      for (const m of part.matchAll(/([A-Za-z ]+?) ([\d.]+)(?:,|$)/g))
        dragon.set(m[1]!.trim(), (dragon.get(m[1]!.trim()) ?? 0) + Number(m[2]));
    const bon: Side['bon'] = [];
    const bs = blk.split('Battle bonuses listed in the report:')[1] ?? '';
    for (const m of bs.matchAll(/^\| ([a-z ]+) \| (.*?) \| ([^|]*) \| ([^|]*) \|$/gm)) {
      if (m[1] === 'stat') continue;
      const n = (s: string): number => Number(s.replace(/[+%\s]/g, '')) || 0;
      bon.push({ stat: m[1]!.trim(), sel: m[2]!.trim(), v: n(m[3]!) + n(m[4]!) });
    }
    const matchups: Side['matchups'] = [];
    for (const m of blk.matchAll(
      /- army, .*? x(\d+): .*?Strength of (\w+) units against (\w+) units \+([\d,]+)%/g,
    )) {
      // The flying line is seen not to apply: an Ice Phoenix hit on a Rider (report of 2026-11-27) lacks its +12.
      if (m[2] === 'flying') continue;
      matchups.push({
        attacker: m[2]! as MatchupBonus['attacker'],
        target: m[3]! as MatchupBonus['target'],
        value: Number(m[1]) * Number(m[4]!.replace(',', '.')),
      });
    }
    sides[sd] = { army, bon, dragon, matchups };
  }
  const rounds: Round[] = [];
  for (const rm of text.matchAll(
    /### Round \d\nInitiator: (\w)\. Winner: (\w)\. Survivor share: A (\d+)%, D (\d+)%\.\n([\s\S]*?)(?=\n### |\n## |$)/g,
  )) {
    const hits: Hit[] = [];
    for (const h of rm[5]!.matchAll(
      /^\| (\d+) \| ([AD]) \| (.*?) \| (\d+) \| (\d+) \| (\d*) \| (\d*) \| (.*?) \| (\d+)>(\d+) \| (\d+) \|$/gm,
    ))
      hits.push({
        n: Number(h[1]),
        side: h[2] as 'A' | 'D',
        a: h[3]!,
        cnt: Number(h[4]),
        dmg: Number(h[5]),
        crit: h[7] !== '',
        t: h[8]!,
        before: Number(h[9]),
        after: Number(h[10]),
      });
    rounds.push({ init: rm[1] as 'A' | 'D', winner: rm[2]!, share: [Number(rm[3]), Number(rm[4])], hits });
  }
  return { title, sides, rounds };
};

export const selects = (sel: string, army: Map<string, number>): Set<string> => {
  if (sel === 'all units' || sel === 'all') return new Set(army.keys());
  const ex = /^all except (.*)$/.exec(sel);
  if (ex) {
    const out = new Set(army.keys());
    for (const x of ex[1]!.split(', ')) out.delete(x.trim());
    return out;
  }
  return new Set(sel.split(', ').map((x) => x.trim()));
};
/** Σ of the listed lines (preset + army) of the given stats for one unit, plus the dragon's lines. */
export const listed = (s: Side, unit: string, stats: string[], dragonKeys: string[]): number =>
  s.bon
    .filter((b) => stats.includes(b.stat) && selects(b.sel, s.army).has(unit))
    .reduce((n, b) => n + b.v, 0) + dragonKeys.reduce((n, k) => n + (s.dragon.get(k) ?? 0), 0);

export const units = getUnits();
export const def = (name: string): UnitDef =>
  units.find((u) => u.name === name) ??
  (() => {
    throw new Error(`no unit ${name}`);
  })();

export const fielded = (s: Side, withDragon: boolean, withMatchups: boolean): PrimeArenaFielded[] =>
  [...s.army].map(([name, count]) => {
    const unit = def(name);
    const f = primeArenaFighter(
      unit,
      withMatchups ? { ...totalsFrom({}), matchup: s.matchups } : totalsFrom({}),
    );
    const sp = listed(
      s,
      name,
      ['strength', 'strength vs players'],
      withDragon ? ['Army strength', 'Strength against players'] : [],
    );
    const hp = listed(
      s,
      name,
      ['health', 'health vs players'],
      withDragon ? ['Army health', 'Health against players'] : [],
    );
    return {
      fighter: {
        ...f,
        strengthPercent: sp,
        strengthPerUnit: (unit.strength * (100 + sp)) / 100,
        hpPerUnit: (unit.health * (100 + hp)) / 100,
        doubleDamageChance: 0,
      },
      count,
    };
  });

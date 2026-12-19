/**
 * Invented game profiles for the import tests (never a real export, CLAUDE.md). Ids are the game's own research
 * ids from the built-in table; the levels are made up. The worked totals are written in the tests as literals.
 */
export interface InventedTech {
  id: number;
  level: number;
  /** The name the extension read; defaults to `tech <id>`. */
  name?: string;
}

const group = (id: string, techs: InventedTech[]) => ({
  id,
  title: id,
  learned: techs.reduce((sum, t) => sum + t.level, 0),
  levels: 0,
  branches: [
    {
      id: 1,
      name: 'branch',
      learned: 0,
      levels: 0,
      techs: techs.map((t) => ({ id: t.id, name: t.name ?? `tech ${t.id}`, level: t.level, maxLevel: 180 })),
    },
  ],
});

export interface InventedProfile {
  format?: string;
  research?: InventedTech[];
  fame?: InventedTech[];
  /** Hero talent ranks: the game's talent ids (25xxx). */
  talents?: InventedTech[];
  /** `undefined` leaves the clan group out, as an extension that has not read the clan screen does. */
  clan?: InventedTech[];
  /** Ids of the owned frames and skins (`appearances`); `undefined` leaves the section out. */
  appearances?: number[];
}

/** The text of an invented `tb-trees-v2` profile file. */
export function inventedProfileText(spec: InventedProfile = {}): string {
  const groups = [
    group('research', spec.research ?? []),
    group('talents', spec.talents ?? []),
    group('fame', spec.fame ?? []),
    ...(spec.clan === undefined ? [] : [group('clan', spec.clan)]),
  ];
  return JSON.stringify({
    format: spec.format ?? 'tb-trees-v2',
    readAt: '2026-12-01T10:00:00.000Z',
    groups,
    ...(spec.appearances === undefined
      ? {}
      : {
          appearances: spec.appearances.map((id) => ({ id, kind: 'frame', name: `look ${id}`, effects: [] })),
        }),
    datasets: {},
  });
}

/** Research at known levels: the totals per entry are worked by hand in `plan.test.ts`. */
export const KNOWN_LEVELS: Required<Omit<InventedProfile, 'format' | 'appearances' | 'talents'>> = {
  research: [
    { id: 1700, level: 3 }, // Army strength I: army strength +1.5
    { id: 1701, level: 2 }, // Army health I: army health +1
    { id: 1702, level: 2 }, // Ranged units' strength I: ranged strength +1
    { id: 5102, level: 5 }, // Beasts' strength I: beast strength +3
  ],
  fame: [
    { id: 800, level: 4 }, // army strength +2
    { id: 801, level: 2 }, // army health +1
  ],
  clan: [{ id: 10103, level: 3 }], // Siege engines' health I: engineers health +3
};

/** Talent ranks at known values: the totals are worked by hand in `talents.test.ts`. */
export const KNOWN_TALENTS: InventedTech[] = [
  { id: 25030, level: 20 }, // Monsters' strength II, max rank: monster strength +45
  { id: 25014, level: 2 }, // Monsters' strength I: monster strength +1
  { id: 25007, level: 3 }, // Monsters' health I: monster health +1.5
  { id: 25015, level: 1 }, // Chance for monsters to deal double damage I: +1
  { id: 25031, level: 1 }, // ... II: +2
  { id: 25011, level: 1 }, // Chance for guardsmen to deal double damage I: +1
  { id: 25005, level: 4 }, // Monsters' march speed I: no battle effect, rank still held
];

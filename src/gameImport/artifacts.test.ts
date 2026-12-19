/**
 * B-85: the artifacts of an invented game profile replace the saved ones. Expected figures are worked by hand
 * from the built-in artifact table (level row + star row + the rolled lines' values), never recomputed with the
 * code under test.
 */
import { beforeEach, describe, expect, test } from 'vitest';

import { newProfile } from '@/state/defaults';
import type { Profile } from '@/state/schema';

import { applyImport, undoImport } from './apply';
import { inventedProfileText } from './fixtures';
import { planImport } from './plan';
import { readGameProfile } from './read';

interface InventedLine {
  effectId: number;
  text: string | null;
  value: string;
  rarity: string;
}
interface InventedArtifact {
  id: number;
  level: number;
  stars: string;
  name: string;
  lines: InventedLine[];
}

const line = (text: string, rarity: string): InventedLine => ({ effectId: 1, text, value: '+1%', rarity });

/** Level 10, one star, one epic "Army strength and health" line. */
const IFRIT: InventedArtifact = {
  id: 9001,
  level: 10,
  stars: '1.0',
  name: "Ifrit Lord's Belt",
  lines: [line('Army strength and health', 'EPIC')],
};
/** Level 23, star 2.2: two open lines, rare then epic "Army strength". */
const LANTERN: InventedArtifact = {
  id: 9002,
  level: 23,
  stars: '2.2',
  name: 'Ghostflame Lantern',
  lines: [line('Army strength', 'RARE'), line('Army strength', 'EPIC')],
};

const read = (artifacts: unknown[] | undefined) => {
  const parsed = JSON.parse(inventedProfileText()) as Record<string, unknown>;
  if (artifacts !== undefined) parsed.artifacts = artifacts;
  const result = readGameProfile(JSON.stringify(parsed));
  if (!result.ok) throw new Error(result.reason);
  return result.profile;
};

let saved: Profile;
beforeEach(() => {
  saved = newProfile('test', 'device');
});

const applied = (artifacts: unknown[]) => applyImport(saved, planImport(read(artifacts), saved)).profile;

describe('importing artifacts', () => {
  test('each artifact takes the profile level, star and rolled lines', () => {
    const after = applied([IFRIT, LANTERN]).sources.artifacts;
    expect(after.map(({ artifactId, level, star, lines }) => ({ artifactId, level, star, lines }))).toEqual([
      {
        artifactId: 'ifrit-lords-belt',
        level: 10,
        star: '1.0',
        lines: [{ option: 'armyStrengthAndHealth', rarity: 'epic' }],
      },
      {
        artifactId: 'ghostflame-lantern',
        level: 23,
        star: '2.2',
        lines: [
          { option: 'armyStrength', rarity: 'rare' },
          { option: 'armyStrength', rarity: 'epic' },
        ],
      },
    ]);
  });

  test('details show the artifact bonuses before and after', () => {
    const change = planImport(read([IFRIT, LANTERN]), saved).changes.find((c) => c.id === 'artifacts')!;
    expect(change.current).toEqual({ strength: {}, health: {} });
    // Belt: 15 + 15 + 10 = 40 each; Lantern: strength 10 + 20 = 30, special 105 + 152 = 257.
    expect(change.next).toEqual({
      strength: { army: 70 },
      health: { army: 40 },
      special: { armyStrengthAgainstEpicMonsters: 257 },
    });
  });

  test('a line the table cannot place is empty and listed, the rest of the artifact imports', () => {
    const odd = { ...IFRIT, lines: [line('Army strength and happiness', 'EPIC')] };
    const plan = planImport(read([odd]), saved);
    expect(plan.notApplied).toEqual([
      {
        category: 'artifacts',
        id: 9001,
        name: "Ifrit Lord's Belt: Army strength and happiness",
        reason: 'unknown',
      },
    ]);
    expect(applyImport(saved, plan).profile.sources.artifacts[0]).toMatchObject({
      artifactId: 'ifrit-lords-belt',
      level: 10,
      lines: [null],
    });
  });

  test('an artifact the table does not know is not applied and the rest still imports', () => {
    const plan = planImport(read([{ ...IFRIT, id: 1, name: 'Invented Relic' }, LANTERN]), saved);
    expect(plan.notApplied).toEqual([
      { category: 'artifacts', id: 1, name: 'Invented Relic', reason: 'unknown' },
    ]);
    expect(applyImport(saved, plan).profile.sources.artifacts.map((a) => a.artifactId)).toEqual([
      'ghostflame-lantern',
    ]);
  });

  test('a level or star beyond the table is not applied, never guessed', () => {
    const plan = planImport(
      read([
        { ...IFRIT, level: 61 },
        { ...LANTERN, stars: '9.9' },
      ]),
      saved,
    );
    expect(plan.notApplied.map((n) => [n.id, n.reason])).toEqual([
      [9001, 'level'],
      [9002, 'level'],
    ]);
    expect(plan.changes).toEqual([]);
  });

  test('an entry already saved for the artifact keeps its id, so setups still point at it', () => {
    saved = {
      ...saved,
      sources: {
        ...saved.sources,
        artifacts: [{ id: 'mine', artifactId: 'ifrit-lords-belt', level: 1, star: '0.1' }],
      },
    };
    expect(applied([IFRIT]).sources.artifacts.map((a) => a.id)).toEqual(['mine']);
  });

  test('the game wins: a saved artifact the profile does not hold is removed, nothing else is touched', () => {
    saved = {
      ...saved,
      sources: {
        ...saved.sources,
        artifacts: [{ id: 'old', artifactId: 'zeus-lightning', level: 5, star: '0.1' }],
      },
    };
    const after = applied([IFRIT]);
    expect(after.sources.artifacts.map((a) => a.artifactId)).toEqual(['ifrit-lords-belt']);
    expect({ ...after, sources: { ...after.sources, artifacts: [] } }).toEqual({
      ...saved,
      sources: { ...saved.sources, artifacts: [] },
    });
  });

  test('a profile without an artifacts section leaves the saved artifacts alone', () => {
    expect(planImport(read(undefined), saved).changes.map((c) => c.id)).not.toContain('artifacts');
  });

  test('a profile that matches the saved artifacts plans no change', () => {
    const once = applied([IFRIT, LANTERN]);
    expect(planImport(read([IFRIT, LANTERN]), once).changes).toEqual([]);
  });

  test('Apply then Undo is byte-identical', () => {
    saved = {
      ...saved,
      sources: {
        ...saved.sources,
        artifacts: [{ id: 'old', artifactId: 'zeus-lightning', level: 5, star: '0.1' }],
      },
    };
    const { profile, undo } = applyImport(saved, planImport(read([IFRIT, LANTERN]), saved), { hash: 'h' });
    expect(JSON.stringify(profile)).not.toBe(JSON.stringify(saved));
    expect(JSON.stringify(undoImport(profile, undo))).toBe(JSON.stringify(saved));
  });
});

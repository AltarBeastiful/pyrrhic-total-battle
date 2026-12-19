/**
 * The game words a random line in its own sentence ("Ranged units' strength and health", "Guardsmen's health"), which
 * is not how the calculator labels the option. Every option of every artifact in the built-in table must be placed
 * from the sentence the game writes. The sentences below are the game's, read off the `random_effects` of the
 * heroes_artifacts dataset (build 2026-12-18-c5d9eba7334a), listed by hand and not derived from the code under test.
 */
import { describe, expect, test } from 'vitest';

import { artifacts as artifactTable } from '@/data';
import { newProfile } from '@/state/defaults';

import { applyImport } from './apply';
import { inventedProfileText } from './fixtures';
import { planImport } from './plan';
import { readGameProfile } from './read';

const SET: Record<string, string> = {
  army: 'Army',
  guardsman: "Guardsmen's",
  specialist: "Specialists'",
  engineer: "Engineer corps'",
  monster: "Monsters'",
  melee: "Melee units'",
  ranged: "Ranged units'",
  mounted: "Mounted units'",
  flying: "Flying units'",
};
const WHAT: Record<string, string> = {
  Strength: 'strength',
  Health: 'health',
  StrengthAndHealth: 'strength and health',
};
const AGAINST = ' against other players';

/** The game's sentence for each option id, the unit-set ones composed from the two tables above. */
function sentenceOf(id: string): string {
  const fixed: Record<string, string> = {
    authority: 'Authority',
    dominance: 'Dominance',
    leadership: 'Leadership',
    doubleDamageChance: 'Chance to deal double damage',
    strikeTwoSquadsChance: 'Chance to strike two squads',
    experienceBonus: 'Experience points bonus',
    valorBonus: 'Valor points bonus',
    marchSpeed: 'March speed against monsters',
    armyStrengthAgainstEpicMonsters: 'Strength of your entire army against epic monsters',
  };
  const direct = fixed[id];
  if (direct !== undefined) return direct;
  const m = /^([a-z]+)(StrengthAndHealth|Strength|Health)(AgainstPlayers)?$/.exec(id);
  if (m === null) throw new Error(`the test has no game sentence for ${id}`);
  const [, set, what, against] = m;
  return `${SET[set!]!} ${WHAT[what!]!}${against === undefined ? '' : AGAINST}`;
}

const planFor = (artifactId: string, name: string, text: string, rarity: string) => {
  const parsed = JSON.parse(inventedProfileText()) as Record<string, unknown>;
  parsed.artifacts = [
    { id: 9100, level: 1, stars: '0.0', name, lines: [{ effectId: 1, text, value: '+1%', rarity }] },
  ];
  const result = readGameProfile(JSON.stringify(parsed));
  if (!result.ok) throw new Error(result.reason);
  const saved = newProfile('test', 'device');
  const plan = planImport(result.profile, saved);
  return { plan, applied: applyImport(saved, plan).profile.sources.artifacts, artifactId };
};

describe('a random line in the game words', () => {
  test('the sentence helper agrees with sentences read off the server', () => {
    expect(sentenceOf('rangedStrengthAndHealth')).toBe("Ranged units' strength and health");
    expect(sentenceOf('guardsmanStrengthAgainstPlayers')).toBe("Guardsmen's strength against other players");
    expect(sentenceOf('specialistHealth')).toBe("Specialists' health");
    expect(sentenceOf('engineerStrengthAndHealthAgainstPlayers')).toBe(
      "Engineer corps' strength and health against other players",
    );
    expect(sentenceOf('monsterStrengthAndHealth')).toBe("Monsters' strength and health");
    expect(sentenceOf('armyHealthAgainstPlayers')).toBe('Army health against other players');
    expect(sentenceOf('armyStrengthAgainstEpicMonsters')).toBe(
      'Strength of your entire army against epic monsters',
    );
  });

  test('a text with no letters places nothing', () => {
    const { plan, applied } = planFor('wardens-quiver', "Warden's Quiver", '???', 'EPIC');
    expect(plan.notApplied.map((n) => n.reason)).toEqual(['unknown']);
    expect(applied[0]?.lines).toEqual([null]);
  });

  for (const record of artifactTable) {
    for (const option of record.randomOptions ?? []) {
      for (const rarity of ['RARE', 'EPIC', 'LEGENDARY']) {
        test(`${record.name}: ${option.id} (${rarity}) is placed`, () => {
          const { plan, applied } = planFor(record.id, record.name, sentenceOf(option.id), rarity);
          expect(plan.notApplied).toEqual([]);
          expect(applied[0]?.lines).toEqual([{ option: option.id, rarity: rarity.toLowerCase() }]);
        });
      }
    }
  }
});

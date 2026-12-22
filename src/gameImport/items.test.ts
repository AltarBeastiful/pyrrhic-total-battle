/**
 * What an import changes, item by item. Invented profiles; names and levels are written here as literals.
 */
import { beforeEach, describe, expect, test } from 'vitest';

import { newProfile } from '@/state/defaults';
import { profileSettingsSchema, type Profile } from '@/state/schema';

import { applyImport, undoImport } from './apply';
import { inventedProfileText, KNOWN_LEVELS, type InventedProfile } from './fixtures';
import { inventedAccountText, type InventedAccount } from './fixturesAccount';
import { planImport } from './plan';
import { readGameProfile } from './read';

const read = (text: string) => {
  const result = readGameProfile(text);
  if (!result.ok) throw new Error(result.reason);
  return result.profile;
};
const planOf = (spec: InventedProfile, saved: Profile) => planImport(read(inventedProfileText(spec)), saved);
const accountPlan = (account: InventedAccount, saved: Profile) =>
  planImport(read(inventedAccountText(account)), saved);
const rawPlan = (section: Record<string, unknown>, saved: Profile) =>
  planImport(read(JSON.stringify({ ...JSON.parse(inventedProfileText()), ...section })), saved);
const itemsOf = (plan: ReturnType<typeof planImport>, id: string) =>
  plan.changes.find((c) => c.id === id)!.items;

let saved: Profile;
beforeEach(() => {
  saved = newProfile('test', 'device');
});

describe('research items', () => {
  test('a first import lists the contributing techs under their tree, with no invented "from"', () => {
    const plan = planOf(KNOWN_LEVELS, saved);
    expect(itemsOf(plan, 'armyModernization')).toEqual([
      { kind: 'now', place: 'Army modernization', name: 'Army strength I', to: '3' },
      { kind: 'now', place: 'Army modernization', name: 'Army health I', to: '2' },
      { kind: 'now', place: 'Army modernization', name: "Ranged units' strength I", to: '2' },
    ]);
    expect(itemsOf(plan, 'clanTechnologies')).toEqual([
      { kind: 'now', place: 'Allies', name: "Siege engines' health I", to: '3' },
    ]);
  });

  test('after an Apply, only the techs whose level moved are listed, from → to', () => {
    const after = applyImport(saved, planOf(KNOWN_LEVELS, saved)).profile;
    const plan = planOf(
      {
        ...KNOWN_LEVELS,
        research: [
          { id: 1700, level: 5 }, // 3 → 5
          { id: 1701, level: 2 }, // unchanged
          { id: 5102, level: 5 }, // unchanged; 1702 gone
        ],
      },
      after,
    );
    expect(itemsOf(plan, 'armyModernization')).toEqual([
      { kind: 'changed', place: 'Army modernization', name: 'Army strength I', from: '3', to: '5' },
      { kind: 'changed', place: 'Army modernization', name: "Ranged units' strength I", from: '2', to: '0' },
    ]);
  });

  test('a hand edit since the last Apply still names the techs that make the change', () => {
    const after = applyImport(saved, planOf(KNOWN_LEVELS, saved)).profile;
    const edited = {
      ...after,
      sources: {
        ...after.sources,
        permanent: after.sources.permanent.map((p) =>
          p.builtin === 'hallOfFame' ? { ...p, health: {} } : p,
        ),
      },
    };
    expect(itemsOf(planOf(KNOWN_LEVELS, edited), 'hallOfFame')).toEqual([
      { kind: 'now', place: 'Hall of Fame', name: 'Army health · +1% more against other players', to: '2' },
    ]);
  });
});

describe('Hall of Fame against other players', () => {
  test('an imported level carries what it gives against other players, per item', () => {
    const plan = planOf(
      {
        fame: [
          { id: 800, level: 180 },
          { id: 801, level: 1 },
        ],
      },
      saved,
    );
    expect(itemsOf(plan, 'hallOfFame').map((item) => item.name)).toEqual([
      'Army strength · +360% more against other players',
      'Army health · +0.5% more against other players',
    ]);
    // The entry holds the army totals alone; the Arena reads the rest from them.
    const after = applyImport(saved, plan).profile;
    const hall = after.sources.permanent.find((p) => p.builtin === 'hallOfFame')!;
    expect([hall.strength, hall.health]).toEqual([{ army: 250 }, { army: 0.5 }]);
  });
});

describe('the remembered tech levels', () => {
  test('Apply stores ids and levels; the schema keeps them', () => {
    const after = applyImport(saved, planOf(KNOWN_LEVELS, saved)).profile;
    const memory = after.settings.gameImport;
    expect(memory?.techLevels).toEqual({
      '1700': 3,
      '1701': 2,
      '1702': 2,
      '5102': 5,
      '800': 4,
      '801': 2,
      '10103': 3,
    });
    expect(profileSettingsSchema.parse(after.settings).gameImport?.techLevels).toEqual(memory?.techLevels);
  });

  test('a partial Apply stores only the applied categories, and keeps what was stored before', () => {
    const first = applyImport(saved, planOf(KNOWN_LEVELS, saved), { only: ['hallOfFame'] }).profile;
    expect(first.settings.gameImport?.techLevels).toEqual({ '800': 4, '801': 2 });
    const second = applyImport(first, planOf(KNOWN_LEVELS, first), { only: ['monstersBoost'] }).profile;
    expect(second.settings.gameImport?.techLevels).toEqual({ '800': 4, '801': 2, '5102': 5 });
  });

  test('Undo puts the previous map back exactly, absent included', () => {
    const first = applyImport(saved, planOf(KNOWN_LEVELS, saved), { hash: 'h1' });
    expect(undoImport(first.profile, first.undo).settings.gameImport).toBeUndefined();
    const second = applyImport(
      first.profile,
      planOf({ ...KNOWN_LEVELS, fame: [{ id: 800, level: 6 }] }, first.profile),
    );
    expect(second.profile.settings.gameImport?.techLevels?.['800']).toBe(6);
    expect(second.profile.settings.gameImport?.techLevels?.['801']).toBeUndefined();
    expect(undoImport(second.profile, second.undo).settings.gameImport).toEqual(
      first.profile.settings.gameImport,
    );
  });
});

describe('account items', () => {
  test('captains: added, level and stars, removed', () => {
    const first = applyImport(
      saved,
      accountPlan(
        {
          captains: [
            { id: 1, name: 'Alexander', level: 20, stars: 3 },
            { id: 2, name: 'Amanitore', level: 5, stars: 2 },
          ],
        },
        saved,
      ),
    ).profile;
    const next = accountPlan(
      {
        captains: [
          { id: 1, name: 'Alexander', level: 22, stars: 3 },
          { id: 3, name: 'Aurora', level: 7, stars: 1 },
        ],
      },
      first,
    );
    expect(itemsOf(next, 'captains')).toEqual([
      { kind: 'changed', name: 'Alexander', from: '20', to: '22' },
      { kind: 'added', name: 'Aurora', to: '7 ★1' },
      { kind: 'removed', name: 'Amanitore', from: '5 ★2' },
    ]);
  });

  test('titles: names added and removed', () => {
    saved = { ...saved, sources: { ...saved.sources, titles: ['101', '112'] } };
    expect(itemsOf(accountPlan({ titles: [112, 356] }, saved), 'titles')).toEqual([
      { kind: 'added', name: 'Battlemaster · +300 % health and strength (army) against other players' },
      { kind: 'removed', name: 'Blademaster' },
    ]);
  });

  test('VIP and dragon: from → to', () => {
    saved = {
      ...saved,
      sources: { ...saved.sources, vipLevel: 3, dragon: { ...saved.sources.dragon, level: 4, grade: 1 } },
    };
    const plan = accountPlan({ vip: 5, dragons: [{ id: 1, name: 'Red dragon', level: 6, grade: 1 }] }, saved);
    expect(itemsOf(plan, 'vip')).toEqual([{ kind: 'changed', name: 'Level', from: '3', to: '5' }]);
    expect(itemsOf(plan, 'dragon')).toEqual([{ kind: 'changed', name: 'Level', from: '4', to: '6' }]);
  });

  test('hero talents: talent, tree, rank from → to', () => {
    saved = { ...saved, talents: { ...saved.talents, ranks: { '25014': 2, '25005': 4 } } };
    const plan = planOf(
      {
        talents: [
          { id: 25014, level: 3 },
          { id: 25005, level: 0 },
        ],
      },
      saved,
    );
    expect(itemsOf(plan, 'heroTalents')).toEqual([
      { kind: 'changed', place: 'Battle tactics', name: "Monsters' march speed I", from: '4', to: '0' },
      { kind: 'changed', place: 'Battle tactics', name: "Monsters' strength I", from: '2', to: '3' },
    ]);
  });

  test('equipment: pieces added and removed with their quality', () => {
    const piece = (equipmentId: number) => ({ equipmentId, durability: 1, gems: [] });
    const first = applyImport(saved, rawPlan({ equipment: [piece(4002), piece(5503)] }, saved)).profile;
    expect(itemsOf(rawPlan({ equipment: [piece(4002), piece(5504)] }, first), 'equipment')).toEqual([
      { kind: 'added', name: 'Emerald Guardian · Weapon', to: 'Epic' },
      { kind: 'removed', name: 'Emerald Guardian · Weapon', from: 'Rare' },
    ]);
  });

  test('frames and skins: names added and removed', () => {
    const first = applyImport(saved, planOf({ appearances: [10_000_058, 29] }, saved)).profile;
    expect(itemsOf(planOf({ appearances: [10_000_058, 31] }, first), 'framesAndSkins')).toEqual([
      { kind: 'added', name: 'Fortress of Victory' },
      { kind: 'removed', name: 'Fortress of Triumph' },
    ]);
  });

  test('artifacts: added, level and stars, a changed line, removed', () => {
    const line = (rarity: string) => ({ effectId: 1, text: 'Army strength', value: '+1%', rarity });
    const lantern = (level: number, stars: string, rarity: string) => ({
      id: 2,
      level,
      stars,
      name: 'Ghostflame Lantern',
      lines: [line(rarity)],
    });
    const belt = { id: 1, level: 10, stars: '1.0', name: "Ifrit Lord's Belt", lines: [] };
    const first = applyImport(
      saved,
      rawPlan({ artifacts: [lantern(23, '1.2', 'RARE'), belt] }, saved),
    ).profile;
    const items = itemsOf(rawPlan({ artifacts: [lantern(25, '1.2', 'EPIC')] }, first), 'artifacts');
    expect(items).toEqual([
      { kind: 'changed', name: 'Ghostflame Lantern', from: '23', to: '25' },
      {
        kind: 'changed',
        name: 'Ghostflame Lantern · line 1',
        from: expect.stringMatching(/^Army strength .*%.*Rare/),
        to: expect.stringMatching(/^Army strength .*%.*Epic/),
      },
      { kind: 'removed', name: "Ifrit Lord's Belt", from: '10 ★1.0' },
    ]);
  });
});

test('a piece the app has no row for is named by its set and kind, as the others are', () => {
  const rows = [{ equipmentId: 4300, setName: 'Swift Wayfarer', slot: 'weapon' }];
  const { quiet } = rawPlan({ equipment: rows }, saved);
  expect(quiet.map((line) => line.name)).toContain('Swift Wayfarer · Weapon');
});

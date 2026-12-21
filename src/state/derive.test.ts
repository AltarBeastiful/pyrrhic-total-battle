import { describe, expect, it } from 'vitest';

import { captains as captainTable, findTitle, titles } from '../data';
import { BONUS_KEYS, MARCH_TYPES, SPECIAL_KEYS } from '../data/types';
import { CAMPAIGN } from '../config';
import { aggregateBonuses } from '../engine/bonuses';
import { defaultSetup, newProfile } from './defaults';
import {
  buildPlanRequest,
  buildStackRequest,
  buildUnits,
  captainCounts,
  captainValue,
  DEFAULT_TABLES,
  describeTotals,
  engineMethod,
  eventEnemyFormation,
  resolveSources,
  sourceCaveats,
} from './derive';
import type { ArtifactLine, BattleSetup, Profile, SetupMarchType } from './schema';

/** A fresh profile and its implicit setup, both mutable, for one test. */
function fixture(): { profile: Profile; setup: BattleSetup } {
  const profile = newProfile('Test', 'device-1');
  const setup = profile.setups[0];
  if (!setup) throw new Error('newProfile() must create exactly one setup');
  return { profile, setup };
}

const sourceById = (sources: ReturnType<typeof resolveSources>, id: string) =>
  sources.find((source) => source.id === id);

describe('resolveSources — the captains added from the hosted data', () => {
  const field = (captainId: string, level: number, marchType: SetupMarchType) => {
    const { profile, setup } = fixture();
    profile.sources.captains = [{ id: 'c1', captainId, level, star: 6 }];
    setup.active.captains = ['c1'];
    setup.marchType = marchType;
    return sourceById(resolveSources(profile, setup), `captain:${captainId}`);
  };

  it("counts Attila's guardsmen strength and health on every march, level only: the data has no star bonus", () => {
    for (const marchType of ['unspecified', 'solo', 'group', 'epic', 'arena'] as const) {
      const attila = field('attila', 100, marchType);
      expect(attila?.strength, marchType).toEqual({ guardsmen: 140 });
      expect(attila?.health, marchType).toEqual({ guardsmen: 140 });
    }
  });

  it('counts Artemisia against players in the Prime Arena only', () => {
    const arena = field('artemisia', 600, 'arena');
    expect(arena?.strength).toEqual({ army: 600 });
    expect(arena?.health).toEqual({ army: 600 });
    for (const marchType of ['unspecified', 'solo', 'group', 'epic'] as const) {
      const other = field('artemisia', 600, marchType);
      expect(other?.strength ?? {}, marchType).toEqual({});
      expect(other?.health ?? {}, marchType).toEqual({});
    }
  });

  it("gives Joan of Arc's health against players alone, in the Arena", () => {
    const arena = field('joan-of-arc', 100, 'arena');
    expect(arena?.health).toEqual({ army: 150 });
    expect(arena?.strength ?? {}).toEqual({});
    expect(field('joan-of-arc', 100, 'solo')?.health ?? {}).toEqual({});
  });

  it('says the star bonus is missing while one of them is on the march, and not before', () => {
    const { profile, setup } = fixture();
    profile.sources.captains = [{ id: 'c1', captainId: 'boudica', level: 1, star: 0 }];
    expect(sourceCaveats(profile, setup)).toEqual([]);
    setup.active.captains = ['c1'];
    expect(sourceCaveats(profile, setup)).toEqual([expect.stringMatching(/^Boudica: .*star/i)]);
  });
});

describe('resolveSources — captains', () => {
  it('applies level × perLevel + stars[star] on the captain key', () => {
    const { profile, setup } = fixture();
    profile.sources.captains = [
      { id: 'c1', captainId: 'aydae', level: 20, star: 0 },
      { id: 'c2', captainId: 'skadi', level: 10, star: 2 },
    ];
    setup.active.captains = ['c1', 'c2'];

    const sources = resolveSources(profile, setup);
    const aydae = sourceById(sources, 'captain:aydae');
    expect(aydae?.label).toBe('Aydae L20 ★0');
    expect(aydae?.kind).toBe('captain');
    expect(aydae?.health).toEqual({ guardsmen: 20 });
    expect(aydae?.strength).toEqual({ guardsmen: 20 });

    // Skadi's ×2 guardsmen multiplier is already in `perLevel`: 10 × 2 + stars[2] (280) = 300.
    const skadi = sourceById(sources, 'captain:skadi');
    expect(skadi?.strength).toEqual({ guardsmen: 300 });
    expect(skadi?.health).toEqual({ guardsmen: 300 });

    const totals = aggregateBonuses(sources);
    expect(totals.strength.guardsmen).toBe(320);
    expect(totals.health.guardsmen).toBe(320);
  });

  it('does not double-apply the Sofia ÷2 and Amanitore ×1.5 multipliers', () => {
    const { profile, setup } = fixture();
    profile.sources.captains = [
      { id: 'c1', captainId: 'sofia', level: 10, star: 1 },
      { id: 'c2', captainId: 'amanitore', level: 10, star: 1 },
    ];
    setup.active.captains = ['c1', 'c2'];

    const sources = resolveSources(profile, setup);
    expect(sourceById(sources, 'captain:sofia')?.health).toEqual({ army: 7.5 }); // 10 × 0.5 + 2.5
    expect(sourceById(sources, 'captain:sofia')?.strength).toBeUndefined(); // Sofia has no strength block
    expect(sourceById(sources, 'captain:amanitore')?.strength).toEqual({ army: 30 }); // 10 × 1.5 + 15
  });

  it('resolves a captain special key (Hercules) and keeps its note as a caveat', () => {
    const { profile, setup } = fixture();
    profile.sources.captains = [{ id: 'c1', captainId: 'hercules', level: 10, star: 1 }];
    setup.active.captains = ['c1'];

    const sources = resolveSources(profile, setup);
    expect(sourceById(sources, 'captain:hercules')?.special).toEqual({
      armyStrengthAgainstEpicMonsters: 50, // 10 × 2 + stars[1] (30)
    });
    expect(sourceCaveats(profile, setup)).toContain(
      'Hercules: These bonuses only apply on battles against epic monsters.',
    );
  });

  it('gives two entries of the same captain distinct ids', () => {
    const { profile, setup } = fixture();
    profile.sources.captains = [
      { id: 'a', captainId: 'aydae', level: 10, star: 0 },
      { id: 'b', captainId: 'aydae', level: 5, star: 0 },
    ];
    setup.active.captains = ['a', 'b'];

    const sources = resolveSources(profile, setup);
    expect(sources.map((source) => source.id)).toEqual(
      expect.arrayContaining(['captain:aydae', 'captain:aydae#b']),
    );
    expect(aggregateBonuses(sources).health.guardsmen).toBe(15);
  });

  it('exposes the captain formula on its own', () => {
    expect(captainValue({ perLevel: 2, stars: [0, 140, 280] }, 10, 2)).toBe(300);
    expect(captainValue({ perLevel: 1, stars: [0] }, 20, 3)).toBe(20); // missing star row = 0
  });
});

describe('resolveSources — the march type and the captains it limits (W17 C5-0)', () => {
  /** Amanitore (group marches only), Hercules (epic monsters only) and Aydae (no restriction), all on. */
  function threeCaptains(): { profile: Profile; setup: BattleSetup } {
    const { profile, setup } = fixture();
    profile.sources.captains = [
      { id: 'c1', captainId: 'amanitore', level: 10, star: 1 },
      { id: 'c2', captainId: 'hercules', level: 10, star: 1 },
      { id: 'c3', captainId: 'aydae', level: 20, star: 0 },
    ];
    setup.active.captains = ['c1', 'c2', 'c3'];
    return { profile, setup };
  }

  /** The tables as they stood before C5-0: the same numbers, no captain limited to any march. */
  const UNRESTRICTED = {
    ...DEFAULT_TABLES,
    captains: captainTable.map(({ onlyOn: _onlyOn, ...record }) => record),
  };

  it('names no type on a new march, and then counts every captain exactly as before', () => {
    const { profile, setup } = threeCaptains();
    expect(setup.marchType).toBe('unspecified');

    const sources = resolveSources(profile, setup);
    expect(sources.filter((source) => source.kind === 'captain').map((source) => source.id)).toEqual([
      'captain:amanitore',
      'captain:hercules',
      'captain:aydae',
    ]);
    expect(sources).toEqual(resolveSources(profile, setup, UNRESTRICTED));
    expect(buildPlanRequest(profile, setup)).toEqual(buildPlanRequest(profile, setup, UNRESTRICTED));
    const totals = aggregateBonuses(sources);
    expect(totals.strength.army).toBe(30); // Amanitore 10 × 1.5 + 15
    expect(totals.special.armyStrengthAgainstEpicMonsters).toBe(50); // Hercules 10 × 2 + 30
    expect(totals.strength.guardsmen).toBe(20); // Aydae 20 × 1

    // Both restrictions stay what they were: text for the player, in the game's own words.
    expect(sourceCaveats(profile, setup)).toEqual([
      'Amanitore: These bonuses only apply on group marches, in reinforcements, and in raids.',
      'Hercules: These bonuses only apply on battles against epic monsters.',
    ]);
  });

  it.each([
    ['solo', ['captain:aydae']],
    ['group', ['captain:amanitore', 'captain:aydae']],
    ['epic', ['captain:hercules', 'captain:aydae']],
  ] as const)('on a %s march counts only the captains the game grants there', (marchType, counted) => {
    const { profile, setup } = threeCaptains();
    setup.marchType = marchType;

    const sources = resolveSources(profile, setup);
    expect(sources.filter((source) => source.kind === 'captain').map((source) => source.id)).toEqual(counted);
    const totals = aggregateBonuses(sources);
    expect(totals.strength.army).toBe(marchType === 'group' ? 30 : 0);
    expect(totals.health.army).toBe(marchType === 'group' ? 30 : 0);
    expect(totals.special.armyStrengthAgainstEpicMonsters).toBe(marchType === 'epic' ? 50 : 0);
    expect(totals.strength.guardsmen).toBe(20); // a captain with no restriction counts on every march

    // What reaches the engine is the same derivation: the plan request carries these totals.
    expect(buildPlanRequest(profile, setup).request.totals).toEqual(totals);
  });

  it('says which captain a typed march leaves out, and nothing for a restriction it meets', () => {
    const { profile, setup } = threeCaptains();
    const caveats = (marchType: BattleSetup['marchType']) =>
      sourceCaveats(profile, { ...setup, marchType }).filter((caveat) => !caveat.startsWith('Aydae'));
    expect(caveats('solo')).toEqual([
      'Amanitore is not counted on a solo march. These bonuses only apply on group marches, in reinforcements, and in raids.',
      'Hercules is not counted on a solo march. These bonuses only apply on battles against epic monsters.',
    ]);
    expect(caveats('group')).toEqual([
      'Hercules is not counted on a group march. These bonuses only apply on battles against epic monsters.',
    ]);
    expect(caveats('epic')).toEqual([
      'Amanitore is not counted on a march against epic monsters. These bonuses only apply on group marches, in reinforcements, and in raids.',
    ]);
  });

  it('moves nothing for an army that marches no restricted captain, whatever the type', () => {
    const { profile, setup } = fixture();
    profile.sources.captains = [
      { id: 'c1', captainId: 'aydae', level: 50, star: 3 },
      { id: 'c2', captainId: 'skadi', level: 10, star: 2 },
      // Owned but not marching: a restriction on a captain who stays home changes nothing.
      { id: 'c3', captainId: 'amanitore', level: 30, star: 4 },
    ];
    setup.active.captains = ['c1', 'c2'];
    const unspecified = buildPlanRequest(profile, setup);
    for (const marchType of MARCH_TYPES) {
      expect(buildPlanRequest(profile, { ...setup, marchType })).toEqual(unspecified);
      expect(sourceCaveats(profile, { ...setup, marchType })).toEqual(sourceCaveats(profile, setup));
    }
  });

  it('decides each captain by its own restriction, and an unknown captain counts as before', () => {
    const amanitore = captainTable.find((record) => record.id === 'amanitore');
    const hercules = captainTable.find((record) => record.id === 'hercules');
    const aydae = captainTable.find((record) => record.id === 'aydae');
    expect([amanitore?.onlyOn, hercules?.onlyOn, aydae?.onlyOn]).toEqual(['group', 'epic', undefined]);
    for (const marchType of ['unspecified', ...MARCH_TYPES] as const) {
      expect(captainCounts(amanitore, marchType)).toBe(marchType === 'unspecified' || marchType === 'group');
      expect(captainCounts(hercules, marchType)).toBe(marchType === 'unspecified' || marchType === 'epic');
      expect(captainCounts(aydae, marchType)).toBe(true);
      expect(captainCounts(undefined, marchType)).toBe(true);
    }
  });
});

describe('resolveSources — permanent, titles, hero, pills, VIP, dragon, custom', () => {
  it('always includes permanent editors, active or not', () => {
    const { profile, setup } = fixture();
    profile.sources.permanent = [
      {
        id: 'heroTalents',
        name: 'Hero Talents',
        builtin: 'heroTalents',
        health: { army: 10 },
        strength: { army: 20 },
      },
    ];

    const sources = resolveSources(profile, setup);
    const permanent = sourceById(sources, 'permanent:heroTalents');
    expect(permanent?.kind).toBe('permanent');
    expect(permanent?.label).toBe('Hero Talents');
    expect(permanent?.health).toEqual({ army: 10 });
    expect(permanent?.strength).toEqual({ army: 20 });
  });

  it('reads a title by its game id, and by the old string id a saved profile may still hold (B-93)', () => {
    const { profile, setup } = fixture();
    setup.active.titles = ['356', 'administrator'];
    const sources = resolveSources(profile, setup);
    expect(sourceById(sources, 'title:356')?.health).toEqual({ army: 150 });
    expect(sourceById(sources, 'title:administrator')?.health).toEqual({ army: 25 });
  });

  it('reads titles and the "+25" pills from the tables', () => {
    const { profile, setup } = fixture();
    setup.active.titles = ['battlemaster'];
    setup.active.otherPills = ['clan-health-bonus'];

    const sources = resolveSources(profile, setup);
    expect(sourceById(sources, 'title:battlemaster')?.health).toEqual({ army: 150 });
    expect(sourceById(sources, 'title:battlemaster')?.special).toEqual({
      doubleDamageChance: 5,
      strikeTwoSquadsChance: 5,
    });
    expect(sourceById(sources, 'pill:clan-health-bonus')?.health).toEqual({ army: 25 });
  });

  it('applies Svyatogor and reports the "alone only" condition as a caveat', () => {
    const { profile, setup } = fixture();
    profile.sources.hero = 'svyatogor';
    setup.active.hero = true;

    const hero = sourceById(resolveSources(profile, setup), 'hero:svyatogor');
    expect(hero?.health).toEqual({ army: 50 });
    expect(hero?.strength).toEqual({ army: 50 });
    expect(sourceCaveats(profile, setup)).toContain('Svyatogor: applies only when marching alone.');
  });

  it('reads the VIP bonus from the table for a level it lists', () => {
    const { profile, setup } = fixture();
    profile.sources.vipLevel = 12;
    setup.active.vip = true;

    const vip = sourceById(resolveSources(profile, setup), 'vip');
    expect(vip?.health).toEqual({ army: 8 });
    expect(vip?.strength).toEqual({ army: 8 });
  });

  it('gives 0 for a VIP level the table has no row for', () => {
    const { profile, setup } = fixture();
    profile.sources.vipLevel = 30;
    setup.active.vip = true;

    const vip = sourceById(resolveSources(profile, setup), 'vip');
    expect(vip?.label).toBe('VIP 30');
    expect(vip?.health).toBeUndefined();
    expect(vip?.strength).toBeUndefined();
  });

  it('includes the dragon and custom sources when they are active', () => {
    const { profile, setup } = fixture();
    profile.sources.dragon = {
      health: { army: 12 },
      strength: { army: 12 },
      special: { doubleDamageChance: 1 },
    };
    profile.sources.custom = [{ id: 'x1', name: 'Guild buff', health: { army: 5 }, strength: { army: 5 } }];
    setup.active.dragon = true;
    setup.active.custom = ['x1'];

    const sources = resolveSources(profile, setup);
    expect(sourceById(sources, 'dragon')?.special).toEqual({ doubleDamageChance: 1 });
    expect(sourceById(sources, 'custom:x1')?.label).toBe('Guild buff');

    setup.active.dragon = false;
    setup.active.custom = [];
    const off = resolveSources(profile, setup);
    expect(sourceById(off, 'dragon')).toBeUndefined();
    expect(sourceById(off, 'custom:x1')).toBeUndefined();
  });
});

describe('resolveSources — equipment', () => {
  it('looks the quality row up and merges the gem / enchant extras', () => {
    const { profile, setup } = fixture();
    profile.sources.equipment = [
      { id: 'e1', equipmentId: 'emerald-guardian', quality: 'epic', extra: { health: { melee: 5 } } },
    ];
    setup.active.equipment = ['e1'];

    const piece = sourceById(resolveSources(profile, setup), 'equipment:emerald-guardian');
    expect(piece?.label).toBe('Emerald Guardian (Epic)');
    expect(piece?.health).toEqual({ melee: 65 }); // 60 from the epic row + 5 typed
    expect(piece?.strength).toEqual({ melee: 60 });
    expect(piece?.matchup).toEqual([{ attacker: 'melee', target: 'mounted', value: 30 }]);
  });

  it('reads an entry that names a game piece by its game id (B-76)', () => {
    const { profile, setup } = fixture();
    profile.sources.equipment = [{ id: 'e1', equipmentId: '4002', quality: 'uncommon' }];
    setup.active.equipment = ['e1'];

    const piece = sourceById(resolveSources(profile, setup), 'equipment:4002');
    expect(piece?.label).toBe('Glorious Hammer of the Gladiator (Uncommon)');
    expect(piece?.health).toEqual({ guardsmen: 5 });
    expect(piece?.strength).toEqual({ guardsmen: 5 });
    expect(piece?.special).toEqual({ guardsmenDoubleDamageChance: 0.3 });
  });

  it('uses the quality actually selected', () => {
    const { profile, setup } = fixture();
    profile.sources.equipment = [{ id: 'e1', equipmentId: 'emerald-guardian', quality: 'legendary' }];
    setup.active.equipment = ['e1'];

    const piece = sourceById(resolveSources(profile, setup), 'equipment:emerald-guardian');
    expect(piece?.health).toEqual({ melee: 78 });
    expect(piece?.matchup).toEqual([{ attacker: 'melee', target: 'mounted', value: 39 }]);
  });
});

describe('resolveSources — equipment sets (B-19)', () => {
  it('gives the same bonus for the same switched-on pieces, with or without sets', () => {
    const pieces = [
      { id: 'e1', equipmentId: 'emerald-guardian', quality: 'legendary' as const },
      { id: 'e2', equipmentId: 'war-master', quality: 'rare' as const },
    ];
    const loose = fixture();
    loose.profile.sources.equipment = pieces;
    loose.setup.active.equipment = ['e1', 'e2'];
    const grouped = fixture();
    grouped.profile.sources.equipment = pieces.map((piece) => ({ ...piece, setId: 's1' }));
    grouped.profile.sources.equipmentSetNames = { s1: 'Alexander' };
    grouped.setup.active.equipment = ['e1', 'e2'];

    expect(resolveSources(grouped.profile, grouped.setup)).toEqual(
      resolveSources(loose.profile, loose.setup),
    );
  });
});

describe('resolveSources — artifacts', () => {
  it('adds the base-level and star-level table rows', () => {
    const { profile, setup } = fixture();
    profile.sources.artifacts = [{ id: 'a1', artifactId: 'heart-of-the-forest', level: 20, star: '2.1' }];
    setup.active.artifacts = ['a1'];

    const artifact = sourceById(resolveSources(profile, setup), 'artifact:heart-of-the-forest');
    expect(artifact?.label).toBe('Heart of the Forest L20 ★2.1');
    expect(artifact?.strength).toEqual({ army: 258 }); // base[20] 80 + star[2.1] 178
    expect(sourceCaveats(profile, setup)).toHaveLength(0);
  });

  /** One artifact at (level, star), switched on and resolved for a march of this type. */
  const resolved = (
    artifactId: string,
    level: number,
    star: string,
    marchType: SetupMarchType = 'unspecified',
  ) => {
    const { profile, setup } = fixture();
    setup.marchType = marchType;
    profile.sources.artifacts = [{ id: 'a1', artifactId, level, star }];
    setup.active.artifacts = ['a1'];
    return sourceById(resolveSources(profile, setup), `artifact:${artifactId}`);
  };

  it('gives Medallion of Unity guardsmen health and no army strength', () => {
    const medallion = resolved('medallion-of-unity', 1, '0.1');
    expect(medallion?.health).toEqual({ guardsmen: 53.5 }); // level 1: 27.5, star 0.1: 26
    expect(medallion?.strength).toBeUndefined();
  });

  it('gives Ghostflame Lantern strength against epic monsters and no plain army strength', () => {
    const lantern = resolved('ghostflame-lantern', 1, '0.1');
    expect(lantern?.special).toEqual({ armyStrengthAgainstEpicMonsters: 90 }); // 42 + 48
    expect(lantern?.strength).toBeUndefined();
    expect(lantern?.health).toBeUndefined();
  });

  it('gives Zeus’ Lightning the double damage chance of its stars and no army strength', () => {
    const zeus = resolved('zeus-lightning', 20, '4.0');
    expect(zeus?.special).toEqual({ doubleDamageChance: 5.2 });
    expect(zeus?.strength).toBeUndefined();
    expect(zeus?.health).toBeUndefined();
  });

  it('ignores bonuses against other players on every march of the calculator', () => {
    for (const marchType of ['unspecified', 'solo', 'group', 'epic'] as const) {
      const crown = resolved('forest-crown', 1, '0.1', marchType);
      expect(crown?.health).toEqual({ army: 35.5 }); // level 1: 17.5, star 0.1: 18
      expect(crown?.strength).toEqual({ army: 35.5 });
      const blades = resolved('mars-twin-blades', 60, '5.0', marchType);
      expect(blades?.special).toEqual({ strikeTwoSquadsChance: 10 });
      expect(blades?.health).toBeUndefined();
      expect(blades?.strength).toBeUndefined();
    }
  });

  it('adds bonuses against other players to the same bracket in the Arena', () => {
    const crown = resolved('forest-crown', 1, '0.1', 'arena');
    expect(crown?.health).toEqual({ army: 71 }); // 17.5 + 18, and the same again against players
    expect(crown?.strength).toEqual({ army: 71 });
    const blades = resolved('mars-twin-blades', 60, '5.0', 'arena');
    expect(blades?.health).toEqual({ army: 360 }); // its levels give nothing else
    expect(blades?.strength).toEqual({ army: 360 });
    expect(blades?.special).toEqual({ strikeTwoSquadsChance: 10 });
  });

  it('feeds the unit set an artifact is for', () => {
    const brooch = resolved('ruby-brooch', 1, '0.1');
    expect(brooch?.health).toEqual({ melee: 18.5 }); // 9.5 + 9
    expect(brooch?.strength).toEqual({ melee: 18.5 });
  });

  /** `resolved`, with the random lines the player recorded. */
  const rolled = (
    artifactId: string,
    star: string,
    lines: ArtifactLine[],
    marchType: SetupMarchType = 'unspecified',
  ) => {
    const { profile, setup } = fixture();
    setup.marchType = marchType;
    profile.sources.artifacts = [{ id: 'a1', artifactId, level: 1, star, lines }];
    setup.active.artifacts = ['a1'];
    return sourceById(resolveSources(profile, setup), `artifact:${artifactId}`);
  };

  it('adds what the table gives for a line’s option and rarity', () => {
    // Level 1: 9.5, star 1.0: 13.5, the epic line: 10.
    const epic = rolled('wardens-quiver', '1.0', [{ option: 'rangedStrengthAndHealth', rarity: 'epic' }]);
    expect(epic?.health).toEqual({ ranged: 33 });
    expect(epic?.strength).toEqual({ ranged: 33 });
    const legendary = rolled('wardens-quiver', '1.0', [{ option: 'rangedHealth', rarity: 'legendary' }]);
    expect(legendary?.health).toEqual({ ranged: 73 });
    expect(legendary?.strength).toEqual({ ranged: 23 });
  });

  it('counts line k only from star k.0, and the same lines come back with the star', () => {
    const lines: ArtifactLine[] = [
      { option: 'armyStrength', rarity: 'rare' }, // 20, from star 1.0
      null,
      { option: 'armyStrength', rarity: 'legendary' }, // 100, from star 3.0
    ];
    const strength = (star: string) => rolled('heart-of-the-forest', star, lines)?.strength?.army;
    expect(strength('0.4')).toBe(129); // level 1: 42, star 0.4: 87, no line yet
    expect(strength('1.0')).toBe(162); // 42 + 100 + 20
    expect(strength('2.1')).toBe(240); // 42 + 178 + 20: line 3 waits
    expect(strength('3.0')).toBe(392); // 42 + 230 + 20 + 100
    expect(strength('5.0')).toBe(522); // 42 + 360 + 20 + 100
  });

  it('adds up an option that sits on several lines', () => {
    const line: ArtifactLine = { option: 'armyStrength', rarity: 'rare' };
    const heart = rolled('heart-of-the-forest', '5.0', [line, line, line, line, line]);
    expect(heart?.strength).toEqual({ army: 502 }); // 42 + 360 + 5 × 20
  });

  it('counts double damage, strength against epic monsters and strike two squads as their totals do', () => {
    const zeus = rolled('zeus-lightning', '2.0', [
      { option: 'doubleDamageChance', rarity: 'legendary' },
      { option: 'leadership', rarity: 'legendary' },
    ]);
    expect(zeus?.special).toEqual({ doubleDamageChance: 3.5 }); // star 2.0: 2, the line: 1.5
    // Capacity is no total: it only raises the Prime Arena maximum (B-44).
    expect(zeus?.health).toBeUndefined();
    expect(zeus?.strength).toBeUndefined();

    const lantern = rolled('ghostflame-lantern', '2.0', [
      { option: 'armyStrengthAgainstEpicMonsters', rarity: 'rare' },
      { option: 'marchSpeed', rarity: 'legendary' },
    ]);
    expect(lantern?.special).toEqual({ armyStrengthAgainstEpicMonsters: 188 }); // 42 + 126 + 20
    expect(lantern?.strength).toBeUndefined();

    const blades = rolled('mars-twin-blades', '1.0', [
      { option: 'strikeTwoSquadsChance', rarity: 'legendary' },
    ]);
    expect(blades?.special).toEqual({ strikeTwoSquadsChance: 2.6 }); // star 1.0: 1.6, the line: 1
  });

  it('counts a line against other players in the Arena and nowhere else', () => {
    const lines: ArtifactLine[] = [{ option: 'armyStrengthAgainstPlayers', rarity: 'legendary' }];
    for (const marchType of ['unspecified', 'solo', 'group', 'epic'] as const) {
      const crown = rolled('forest-crown', '1.0', lines, marchType);
      expect(crown?.health).toEqual({ army: 62.5 }); // level 1: 17.5, star 1.0: 45
      expect(crown?.strength).toEqual({ army: 62.5 });
    }
    const arena = rolled('forest-crown', '1.0', lines, 'arena');
    expect(arena?.health).toEqual({ army: 125 }); // the rows again, against players
    expect(arena?.strength).toEqual({ army: 325 }); // and the line's 200
  });

  it('counts a title against other players in the Arena only, and its plain bonus there never', () => {
    const { profile, setup } = fixture();
    // 356 Battlemaster has both; 394 Rudiarius only against other players.
    setup.active.titles = ['356', '394'];
    const titlesOn = (marchType: SetupMarchType) =>
      resolveSources(profile, { ...setup, marchType }).filter((source) => source.kind === 'title');
    for (const marchType of ['unspecified', 'solo', 'group', 'epic'] as const) {
      const [battlemaster, rudiarius] = titlesOn(marchType);
      expect(battlemaster?.strength?.army).toBe(findTitle(titles, '356')?.bonus.strength?.army);
      expect(rudiarius?.strength).toBeUndefined();
      expect(rudiarius?.health).toBeUndefined();
    }
    const arena = titlesOn('arena');
    expect(arena.map((source) => source.strength)).toEqual([{ army: 300 }, { army: 100 }]);
    expect(arena.map((source) => source.health)).toEqual([{ army: 300 }, { army: 100 }]);
  });

  it('adds nothing for an option the artifact cannot roll', () => {
    const brooch = rolled('ruby-brooch', '1.0', [{ option: 'armyStrength', rarity: 'legendary' }]);
    expect(brooch?.strength).toEqual({ melee: 23 }); // 9.5 + 13.5
  });
});

describe('Hall of Fame against other players', () => {
  // The top level: 250 % army, and 360 % more against other players. A total between two levels names none.
  const hallOn = (marchType: SetupMarchType, figures: { strength: number; health: number }) => {
    const { profile, setup } = fixture();
    for (const row of profile.sources.permanent) {
      if (row.builtin !== 'hallOfFame' && row.builtin !== 'monuments') continue;
      row.strength = { army: figures.strength };
      row.health = { army: figures.health };
    }
    const sources = resolveSources(profile, { ...setup, marchType });
    const of = (builtin: string) => {
      const row = profile.sources.permanent.find((p) => p.builtin === builtin)!;
      const source = sourceById(sources, `permanent:${row.id}`)!;
      return [source.strength?.army, source.health?.army];
    };
    return { hall: of('hallOfFame'), monuments: of('monuments') };
  };

  it('counts in the Arena only, added to the army figure, for Hall of Fame alone', () => {
    const top = { strength: 250, health: 250 };
    for (const marchType of ['unspecified', 'solo', 'group', 'epic'] as const) {
      expect(hallOn(marchType, top).hall).toEqual([250, 250]);
    }
    expect(hallOn('arena', top)).toEqual({ hall: [610, 610], monuments: [250, 250] });
  });

  it('counts nothing for a typed total no level gives', () => {
    expect(hallOn('arena', { strength: 249, health: 250 }).hall).toEqual([249, 610]);
  });
});

describe('events', () => {
  it("overrides the enemy formation and adds the event's strength", () => {
    const { profile, setup } = fixture();
    setup.enemy = { melee: 1, ranged: 1, mounted: 1, flying: 1 };
    setup.active.events = ['arachnes', 'ragnarok-fenrir'];

    expect(eventEnemyFormation(setup)).toEqual({ melee: 2, ranged: 2, mounted: 2, flying: 2 });
    const request = buildStackRequest(profile, setup);
    expect(request.enemy).toEqual({ melee: 2, ranged: 2, mounted: 2, flying: 2 });
    expect(request.totals.eventStrength).toBe(130);
    expect(request.activeEvents).toEqual(['arachnes', 'ragnarok-fenrir']);
    expect(sourceCaveats(profile, setup)).toContain(
      "Arachne's Invasion sets the enemy formation for this march.",
    );
  });

  it('keeps the setup formation when no event forces one', () => {
    const { profile, setup } = fixture();
    setup.enemy = { melee: 3, ranged: 0, mounted: 1, flying: 2 };
    setup.active.events = ['ragnarok-fenrir'];

    expect(eventEnemyFormation(setup)).toBeUndefined();
    expect(buildStackRequest(profile, setup).enemy).toEqual({ melee: 3, ranged: 0, mounted: 1, flying: 2 });
  });
});

describe('buildUnits', () => {
  it('applies tier ranges, top-tier category chips and per-unit exclusions', () => {
    const { profile } = fixture();
    profile.troops = {
      guardsmen: { min: 1, max: 3 },
      specialists: { min: 1, max: 1 },
      engineers: null,
      monsters: null,
      topTierExcluded: { guardsmen: ['mounted'], specialists: [] },
      excludedUnitIds: ['swordsman-1'],
    };

    const { units } = buildUnits(profile);
    const ids = units.map((unit) => unit.id);
    expect(ids).toContain('rider-1');
    expect(ids).toContain('rider-2');
    expect(ids).not.toContain('rider-3'); // mounted excluded at the top tier only
    expect(ids).toContain('archer-3');
    expect(ids).toContain('spearman-3');
    expect(ids).not.toContain('archer-4'); // above the range
    expect(ids).not.toContain('swordsman-1'); // per-unit exclusion
    expect(units.some((unit) => unit.group === 'engineers')).toBe(false);
    expect(units.some((unit) => unit.kind === 'monster')).toBe(false);
    expect(units.every((unit) => unit.pool === 'leadership')).toBe(true);
    expect(ids).toHaveLength(8); // 3 guardsmen tiers × 3 categories, minus rider-3
  });

  it('includes monsters when their row is enabled', () => {
    const { profile } = fixture();
    profile.troops.monsters = { min: 3, max: 4 };

    const { units } = buildUnits(profile);
    const monsters = units.filter((unit) => unit.kind === 'monster');
    expect(monsters.length).toBeGreaterThan(0);
    expect(monsters.every((unit) => unit.tier >= 3 && unit.tier <= 4)).toBe(true);
    expect(monsters.every((unit) => unit.pool === 'dominance')).toBe(true);
  });

  it('keeps selected mercenaries and records only the caps that are set', () => {
    const { profile } = fixture();
    profile.mercenaries.selected = [
      { id: 'bear-5', cap: 120 },
      { id: 'knight-6', cap: null },
    ];

    const { units, caps } = buildUnits(profile);
    const ids = units.map((unit) => unit.id);
    expect(ids).toContain('bear-5');
    expect(ids).toContain('knight-6');
    expect(ids).not.toContain('ent-6'); // not selected
    expect(caps).toEqual({ 'bear-5': 120 }); // `null` cap = unlimited = no entry
  });

  it('answers with everything the account can field, whatever a march leaves out (S-53)', () => {
    const { profile, setup } = fixture();
    // Technology: the account fields G1–G3 and S1, and owns every one of those ten types.
    const owned = buildUnits(profile).units.map((unit) => unit.id);
    expect(owned).toContain('archer-2');

    // A march is solved on the whole army: what one leaves out lives with its result on screen and
    // nothing about it is on the setup any more.
    expect(buildStackRequest(profile, setup).units.map((unit) => unit.id)).toEqual(owned);
  });

  it('turns a custom mercenary into a plain unit', () => {
    const { profile } = fixture();
    profile.mercenaries.custom = [
      {
        id: 'custom-test-merc',
        name: 'Test Merc',
        health: 1000,
        strength: 500,
        cost: 10,
        revivalGold: 5,
        doubleDamageChance: 3,
        role: 'monster',
        category: 'flying',
        race: 'dragon',
      },
    ];

    const unit = buildUnits(profile).units.find((candidate) => candidate.id === 'custom-test-merc');
    expect(unit?.kind).toBe('mercenary');
    expect(unit?.pool).toBe('authority');
    expect(unit?.keys).toEqual(['monster', 'flying', 'dragon', 'army']);
    expect(unit?.health).toBe(1000);
    expect(unit?.revival).toEqual({ gold: 5 });
    expect(unit?.training).toBeUndefined();
    expect(buildUnits(profile).caps['custom-test-merc']).toBeUndefined();
  });
});

describe('buildStackRequest', () => {
  it('is well formed for a brand new profile', () => {
    const profile = newProfile('Fresh', 'device-1');
    const setup = defaultSetup('device-1');
    const request = buildStackRequest(profile, setup);

    expect(Object.keys(request.totals.health)).toHaveLength(BONUS_KEYS.length);
    for (const key of BONUS_KEYS) {
      expect(request.totals.health[key]).toBe(0);
      expect(request.totals.strength[key]).toBe(0);
    }
    for (const key of SPECIAL_KEYS) expect(request.totals.special[key]).toBe(0);
    expect(request.totals.matchup).toEqual([]);
    expect(request.totals.eventStrength).toBe(0);

    expect(request.units.map((unit) => unit.id)).toHaveLength(10); // G1–G3 + S1
    expect(request.caps).toEqual({});
    expect(request.housing).toEqual({ leadership: 0, authority: 0, dominance: 0 });
    expect(request.enemy).toEqual({ melee: 1, ranged: 1, mounted: 1, flying: 1 });
    expect(request.activeEvents).toEqual([]);
    expect(request.options).toEqual({
      method: 'elite',
      strictMercsAboveMonsters: false,
      monstersLast: false,
      roundTo10: false,
      relaxedPreservation: false,
    });
    // A new setup opens on "revive the top types" with the monsters alone (owner, 2026-09-21;
    // `state/defaults.ts`), and the list is carried to the engine as it stands.
    expect(request.recovery).toEqual({
      templeLevel: 0,
      trainingCostReduction: {},
      trainingSpeed: {},
      plan: { mode: 'selective', reviveFamilies: ['monsters'], reviveAllTiers: ['monsters'] },
    });
  });

  it('carries housing, options and the recovery plan of the setup', () => {
    const { profile, setup } = fixture();
    profile.recovery.templeLevel = 30;
    profile.recovery.trainingCostReduction = { guardsmen: 12 };
    setup.housing = { leadership: 500000, authority: 1200, dominance: 900 };
    setup.options = {
      method: 'custom',
      strictMercsAboveMonsters: true,
      monstersLast: true,
      roundTo10: true,
      relaxedPreservation: false,
      customOrder: ['archer-1', 'rider-1'],
    };
    setup.recoveryPlan = { mode: 'selective', reviveFamilies: ['guardsmen', 'monsters'] };

    const request = buildStackRequest(profile, setup);
    expect(request.housing).toEqual({ leadership: 500000, authority: 1200, dominance: 900 });
    expect(request.options.customOrder).toEqual(['archer-1', 'rider-1']);
    expect(request.recovery.templeLevel).toBe(30);
    expect(request.recovery.trainingCostReduction).toEqual({ guardsmen: 12 });
    expect(request.recovery.plan).toEqual({
      mode: 'selective',
      reviveFamilies: ['guardsmen', 'monsters'],
    });
  });

  it('fields the same army from every march of the profile', () => {
    const { profile, setup } = fixture();
    const other: BattleSetup = defaultSetup('device-1', 'Second');
    profile.setups = [setup, other];

    const first = buildStackRequest(profile, setup).units.map((unit) => unit.id);
    const second = buildStackRequest(profile, other).units.map((unit) => unit.id);
    expect(first).toContain('rider-2');
    expect(first).toContain('archer-3');
    expect(second).toEqual(first);
  });

  it('subtracts the technology exclusions, and only those', () => {
    const { profile, setup } = fixture();
    profile.troops.monsters = { min: 3, max: 4 };
    // A top-tier monster the account has not unlocked: technology, and no march can put it back.
    profile.troops.excludedUnitIds = ['magic-dragon'];

    const ids = buildStackRequest(profile, setup).units.map((unit) => unit.id);
    expect(ids).not.toContain('magic-dragon');
    expect(ids).toContain('gorgon-medusa');
    expect(ids).toContain('ice-phoenix');
  });
});

describe('complete optimization (S-55)', () => {
  it('hands the engine a plain sizing: the plan is not one of its three', () => {
    const { profile, setup } = fixture();
    setup.options = { ...setup.options, method: 'plan' };

    // `planCampaign` sizes the army itself, so what the request carries is only ever a starting point —
    // and it must be a method the engine knows.
    expect(engineMethod('plan')).toBe('elite');
    expect(engineMethod('ms')).toBe('ms');
    expect(buildStackRequest(profile, setup).options.method).toBe('elite');
  });

  it('takes the horizon from the policy file, not from the setup', () => {
    const { profile, setup } = fixture();
    const request = buildPlanRequest(profile, setup);

    expect(request.marchTarget).toBe(CAMPAIGN.marches);
    // S-56 took the silver box off the card, so no budget is ever sent: the plan is always the free one
    // the army points to, and the frontier it returns shows which resource binds.
    expect(request.silverBudget).toBeUndefined();
    expect(request.request.units.length).toBeGreaterThan(0);
  });
});

describe('describeTotals', () => {
  it('returns one labelled row per key with its contributors', () => {
    const { profile, setup } = fixture();
    profile.sources.captains = [{ id: 'c1', captainId: 'aydae', level: 20, star: 0 }];
    setup.active.captains = ['c1'];
    setup.active.titles = ['battlemaster'];

    const sources = resolveSources(profile, setup);
    const described = describeTotals(aggregateBonuses(sources), sources);

    expect(described.health).toHaveLength(BONUS_KEYS.length);
    expect(described.strength).toHaveLength(BONUS_KEYS.length);
    expect(described.special).toHaveLength(SPECIAL_KEYS.length);

    const guardsmen = described.health.find((row) => row.key === 'guardsmen');
    expect(guardsmen?.label).toBe('Guardsmen');
    expect(guardsmen?.value).toBe(20);
    expect(guardsmen?.contributors).toEqual([
      { sourceId: 'captain:aydae', label: 'Aydae L20 ★0', value: 20 },
    ]);

    const army = described.health.find((row) => row.key === 'army');
    expect(army?.value).toBe(150);
    expect(army?.contributors.map((entry) => entry.label)).toEqual(['Battlemaster']);

    const double = described.special.find((row) => row.key === 'doubleDamageChance');
    expect(double?.label).toBe('Double damage chance');
    expect(double?.value).toBe(5);

    expect(described.health.find((row) => row.key === 'flying')?.contributors).toEqual([]);
  });

  it('falls back to the source id when no sources are given', () => {
    const totals = aggregateBonuses([
      { id: 'permanent:hallOfFame', label: 'Hall of Fame', kind: 'permanent', health: { army: 7 } },
    ]);
    const army = describeTotals(totals).health.find((row) => row.key === 'army');
    expect(army?.contributors).toEqual([
      { sourceId: 'permanent:hallOfFame', label: 'permanent:hallOfFame', value: 7 },
    ]);
  });
});

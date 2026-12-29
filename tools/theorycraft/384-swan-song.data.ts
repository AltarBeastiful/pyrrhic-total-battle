/**
 * TotalStack's published benchmark (https://totalstack.ca/benchmark, "Last full run December 23, 2026"), read off the
 * rendered page on 2026-12-29: the 15 example accounts and the army it lists for Swan Song on each. Public example data,
 * no player's account. `ss` / `to` are the page's rounded damage figures; `ceil` its "ceiling".
 */
export interface SwanAccount {
  name: string;
  housing: [leadership: number, dominance: number, authority: number];
  /** Tier ranges: guardsmen, specialists, engineers, monsters. */
  tiers: [string, string, string, string];
  mercs: string;
  health: string;
  strength: string;
  epic: number;
  mountedSquads?: number;
  ceil: number;
  ss: number;
  to: number;
  army: string;
}

export const ACCOUNTS: SwanAccount[] = [
  {
    name: 'Early account',
    housing: [14000, 2800, 0],
    tiers: ['3-5', '3-4', '', '3-4'],
    mercs: '',
    health: 'army 30, guardsmen 50, melee 40, ranged 55, mounted 30, flying 25',
    strength: 'army 40, guardsmen 50, melee 40, ranged 55, mounted 30, flying 25',
    epic: 30,
    ceil: 75.7e6,
    ss: 74.2e6,
    to: 71.3e6,
    army: 'Battle Griffin V 64, Spearman V 1254, Rider V 601, Archer V 1087, Swordsman IV 2753, Spearman IV 2251, Rider IV 1092, Archer IV 1989, Ice Phoenix 47, Many-Armed Guardian 62, Magic Dragon 48, Gorgon Medusa 61, Emerald Dragon 13, Stone Gargoyle 11',
  },
  {
    name: 'Mid account',
    housing: [70000, 14000, 0],
    tiers: ['5-7', '5-6', '', '5-7'],
    mercs: '',
    health:
      'army 210, guardsmen 135, specialist 20, monster 30, melee 150, ranged 160, mounted 110, flying 100',
    strength:
      'army 570, guardsmen 135, specialist 20, monster 30, melee 150, ranged 160, mounted 110, flying 100',
    epic: 200,
    ceil: 6.54e9,
    ss: 6.19e9,
    to: 5.85e9,
    army: 'Heavy Halberdier VII 4417, Heavy Arbalester VII 4339, Battle Griffin VII 192, Mounted Knight VII 1883, Lion Rider VI 4438, Heavy Knight VI 8781, Deadshot VI 8593, Heavy Halberdier VI 7069, Mounted Knight VI 3461, Battle Griffin VI 344, Heavy Arbalester VI 6517, Black Dragon 28, Ancient Terror 29, Wind Lord 26, Destructive Colossus 25, Troll Rider 74, Crystal Dragon 67, Ruby Golem 56, Jungle Destroyer 57, Flaming Centaur 47',
  },
  {
    name: 'Max account',
    housing: [1000000, 500000, 50000],
    tiers: ['7-9', '7-9', '8-9', '7-9'],
    mercs: 'Superior Epic Monster Hunter 6000, Wyvern 200, Jago 500, Pounder 12000, Quicksand 6000',
    health:
      'army 750, guardsmen 600, specialist 250, monster 300, beast 100, giant 100, dragon 100, elemental 100, melee 650, ranged 650, mounted 650, flying 1250, engineers 750',
    strength:
      'army 1900, guardsmen 700, specialist 250, monster 350, beast 100, giant 100, dragon 100, elemental 100, melee 650, ranged 650, mounted 650, flying 1650, engineers 750',
    epic: 3500,
    ceil: 3.11e12,
    ss: 2.94e12,
    to: 2.73e12,
    army: 'Josephine IX 10203, Duelist IX 81714, Whitemane IX 40816, Legitimist IX 81550, Punisher IX 76656, Smiter IX 38250, Purifier IX 76423, Royal Lion IX 3297, Corax IX 2978, Corax VIII 5418, Punisher VIII 50871, Purifier VIII 47626, Smiter VIII 23789, Royal Lion VIII 2178, Kraken IX 389, Trickster IX 408, Devastator IX 400, Fire Phoenix IX 347, Kraken VIII 701, Trickster VIII 738, Devastator VIII 719, Fire Phoenix VIII 625, Destructive Colossus 1627, Ancient Terror 1689, Wind Lord 1529, Black Dragon 1378, Quicksand 6000, Wyvern 185, Pounder 10518, Jago 500, Superior Epic Monster Hunter 5827',
  },
  {
    name: 'Siege engines',
    housing: [70000, 14000, 0],
    tiers: ['5-7', '5-6', '6-7', '6-8'],
    mercs: '',
    health:
      'army 210, guardsmen 135, specialist 20, monster 30, melee 150, ranged 160, mounted 110, flying 100, engineers 120',
    strength:
      'army 570, guardsmen 135, specialist 20, monster 30, melee 150, ranged 160, mounted 110, flying 100, engineers 120',
    epic: 200,
    ceil: 0,
    ss: 8.73e9,
    to: 8.31e9,
    army: 'Siege Ballistae VII 766, Heavy Halberdier VII 5530, Heavy Arbalester VII 5433, Mounted Knight VII 2394, Battle Griffin VII 220, Deadshot VI 10003, Heavy Halberdier VI 8316, Heavy Arbalester VI 8092, Battle Griffin VI 395, Mounted Knight VI 3939, Fire Phoenix VIII 16, Kraken VIII 14, Devastator VIII 14, Trickster VIII 14, Black Dragon 35, Wind Lord 33, Ancient Terror 33, Destructive Colossus 31, Ruby Golem 71, Jungle Destroyer 72, Troll Rider 8',
  },
  {
    name: 'T6 Mercenaries',
    housing: [9000, 1800, 200],
    tiers: ['2-4', '2-3', '', '3-4'],
    mercs: 'Epic Monster Hunter VI 30, Legionary VI 60, Arbalester VI 50, Ent VI 1',
    health: 'army 30, guardsmen 50, melee 40, ranged 55, mounted 30, flying 25',
    strength: 'army 40, guardsmen 50, melee 40, ranged 55, mounted 30, flying 25',
    epic: 30,
    ceil: 0,
    ss: 38.9e6,
    to: 36.4e6,
    army: 'Spearman IV 518, Archer IV 481, Rider IV 236, Swordsman III 1139, Spearman III 935, Archer III 873, Rider III 435, Spearman II 1660, Archer II 1446, Rider II 303, Many-Armed Guardian 18, Ice Phoenix 11, Magic Dragon 11, Gorgon Medusa 13, Battle Boar 49, Emerald Dragon 42, Stone Gargoyle 36, Water Elemental 96, Legionary VI 60, Arbalester VI 50, Ent VI 1, Epic Monster Hunter VI 30',
  },
  {
    name: 'T9 Mercenaries',
    housing: [180000, 35000, 4000],
    tiers: ['6-8', '6-8', '7-8', '6-8'],
    mercs: 'Superior Epic Monster Hunter 260, Wyvern 23, Scarface 580, Quicksand 175, Warregal 43',
    health: 'army 520, guardsmen 120, mounted 90',
    strength: 'army 900, guardsmen 150, dragon 60',
    epic: 800,
    ceil: 0,
    ss: 70.0e9,
    to: 65.7e9,
    army: 'Josephine VIII 607, Duelist VIII 6009, Royal Lion VIII 297, Legitimist VIII 5933, Whitemane VIII 2584, Punisher VIII 4874, Purifier VIII 4771, Corax VIII 238, Smiter VIII 2129, Siege Ballistae VII 1091, Heavy Knight VII 10805, Deadshot VII 10715, Vulture VII 10664, Lion Rider VII 4782, Heavy Halberdier VII 8968, Heavy Arbalester VII 8629, Battle Griffin VII 431, Mounted Knight VII 3946, Heavy Arbalester VI 15622, Battle Griffin VI 770, Mounted Knight VI 7214, Kraken VIII 27, Fire Phoenix VIII 27, Trickster VIII 28, Devastator VIII 23, Black Dragon 62, Destructive Colossus 62, Wind Lord 59, Ancient Terror 53, Crystal Dragon 154, Ruby Golem 141, Jungle Destroyer 139, Troll Rider 147, Wyvern 22, Warregal 43, Scarface 580, Quicksand 175, Superior Epic Monster Hunter 260',
  },
  {
    name: 'High Authority',
    housing: [400000, 80000, 40000],
    tiers: ['7-9', '7-8', '', '7-9'],
    mercs: 'Superior Epic Monster Hunter 6000, Wyvern 160, Jago 400, Pounder 9000, Quicksand 5000',
    health:
      'army 690, guardsmen 60, specialist 371, monster 90, melee 291, ranged 291, mounted 291, flying 291',
    strength:
      'army 1795, guardsmen 60, specialist 371, monster 90, melee 291, ranged 291, mounted 291, flying 291',
    epic: 700,
    ceil: 0,
    ss: 459e9,
    to: 424e9,
    army: 'Punisher IX 19377, Purifier IX 19298, Smiter IX 9628, Corax IX 957, Punisher VIII 36339, Purifier VIII 34856, Corax VIII 1741, Smiter VIII 17392, Duelist VIII 33067, Legitimist VIII 33033, Whitemane VIII 16500, Royal Lion VIII 1421, Vulture VII 51452, Mounted Knight VII 1579, Kraken IX 89, Fire Phoenix IX 90, Trickster IX 92, Devastator IX 88, Fire Phoenix VIII 164, Kraken VIII 159, Trickster VIII 168, Devastator VIII 163, Black Dragon 360, Ancient Terror 243, Wyvern 160, Quicksand 4828, Pounder 7844, Jago 387, Superior Epic Monster Hunter 4676',
  },
  {
    name: 'Half Dominance',
    housing: [160000, 16000, 0],
    tiers: ['6-8', '6-7', '', '6-8'],
    mercs: '',
    health:
      'army 410, guardsmen 40, specialist 30, monster 291, melee 221, ranged 241, mounted 211, flying 201',
    strength:
      'army 1010, guardsmen 40, specialist 30, monster 291, melee 221, ranged 241, mounted 211, flying 201',
    epic: 450,
    ceil: 0,
    ss: 33.9e9,
    to: 32.1e9,
    army: 'Punisher VIII 8390, Corax VIII 410, Smiter VIII 4091, Purifier VIII 8091, Vulture VII 15778, Heavy Knight VII 15620, Lion Rider VII 7776, Battle Griffin VII 776, Deadshot VII 15465, Mounted Knight VII 7577, Heavy Halberdier VII 15086, Heavy Arbalester VII 14548, Mounted Knight VI 2207, Fire Phoenix VIII 38, Kraken VIII 36, Trickster VIII 36, Devastator VIII 29, Wind Lord 64, Ancient Terror 70, Destructive Colossus 65',
  },
  {
    name: 'One captain',
    housing: [50000, 10000, 0],
    tiers: ['5-7', '5-6', '', '5-7'],
    mercs: '',
    health:
      'army 120, guardsmen 20, specialist 20, monster 30, melee 416, ranged 160, mounted 110, flying 100',
    strength:
      'army 190, guardsmen 20, specialist 20, monster 30, melee 646, ranged 160, mounted 110, flying 100',
    epic: 200,
    ceil: 0,
    ss: 3.94e9,
    to: 3.75e9,
    army: 'Battle Griffin VII 143, Mounted Knight VII 1421, Heavy Arbalester VII 2536, Heavy Halberdier VII 1585, Vulture VI 5414, Lion Rider VI 2638, Mounted Knight VI 2599, Deadshot VI 4745, Heavy Arbalester VI 4610, Battle Griffin VI 192, Heavy Knight VI 2958, Heavy Halberdier VI 2900, Spearman V 5236, Black Dragon 16, Ancient Terror 17, Destructive Colossus 14, Wind Lord 9, Troll Rider 45, Crystal Dragon 24, Ruby Golem 22, Jungle Destroyer 21, Flaming Centaur 109, Ettin 57, Desert Vanquisher 18',
  },
  {
    name: 'Three captains',
    housing: [180000, 36000, 0],
    tiers: ['6-8', '6-7', '', '6-8'],
    mercs: '',
    health:
      'army 180, guardsmen 40, specialist 30, monster 50, melee 507, ranged 500, mounted 211, flying 597',
    strength:
      'army 280, guardsmen 40, specialist 30, monster 50, melee 757, ranged 660, mounted 211, flying 777',
    epic: 450,
    ceil: 0,
    ss: 42.8e9,
    to: 38.7e9,
    army: 'Smiter VIII 7226, Punisher VIII 10426, Purifier VIII 10291, Corax VIII 462, Mounted Knight VII 13035, Heavy Knight VII 19262, Deadshot VII 19004, Heavy Halberdier VII 18805, Heavy Arbalester VII 18691, Vulture VII 17129, Battle Griffin VII 754, Lion Rider VII 775, Devastator VIII 66, Fire Phoenix VIII 49, Kraken VIII 47, Trickster VIII 49, Ancient Terror 157, Destructive Colossus 108, Wind Lord 103, Black Dragon 94, Jungle Destroyer 143',
  },
  {
    name: 'Guardsmen captains',
    housing: [420000, 84000, 0],
    tiers: ['7-9', '7-8', '', '7-9'],
    mercs: '',
    health:
      'army 620, guardsmen 1542, specialist 60, monster 90, melee 291, ranged 291, mounted 291, flying 291',
    strength:
      'army 750, guardsmen 1542, specialist 60, monster 90, melee 291, ranged 291, mounted 291, flying 291',
    epic: 700,
    ceil: 0,
    ss: 287e9,
    to: 274e9,
    army: 'Punisher IX 12553, Corax IX 625, Purifier IX 12487, Smiter IX 6237, Whitemane VIII 19958, Duelist VIII 39875, Royal Lion VIII 1989, Legitimist VIII 39740, Punisher VIII 22627, Corax VIII 1129, Smiter VIII 11277, Purifier VIII 22531, Heavy Arbalester VII 30203, Heavy Halberdier VII 30172, Battle Griffin VII 1504, Mounted Knight VII 14964, Fire Phoenix IX 99, Devastator IX 100, Kraken IX 96, Trickster IX 100, Fire Phoenix VIII 179, Kraken VIII 175, Devastator VIII 181, Trickster VIII 183, Destructive Colossus 285, Ancient Terror 298',
  },
  {
    name: 'Split bonuses',
    housing: [170000, 34000, 0],
    tiers: ['6-8', '6-7', '', '6-8'],
    mercs: '',
    health:
      'army 390, guardsmen 367, specialist 30, monster 50, melee 221, ranged 241, mounted 211, flying 201',
    strength:
      'army 895, guardsmen 40, specialist 30, monster 50, melee 221, ranged 476, mounted 211, flying 201',
    epic: 450,
    ceil: 0,
    ss: 43.4e9,
    to: 40.9e9,
    army: 'Corax VIII 557, Smiter VIII 5543, Punisher VIII 11033, Purifier VIII 9546, Vulture VII 19852, Lion Rider VII 9780, Heavy Knight VII 19275, Deadshot VII 15957, Battle Griffin VII 668, Mounted Knight VII 6680, Heavy Halberdier VII 13291, Heavy Arbalester VII 12540, Fire Phoenix VIII 48, Kraken VIII 47, Devastator VIII 48, Trickster VIII 42, Black Dragon 109, Ancient Terror 115, Wind Lord 102, Destructive Colossus 93, Ruby Golem 87, Jungle Destroyer 86',
  },
  {
    name: 'Wide roster',
    housing: [60000, 12000, 0],
    tiers: ['1-6', '1-5', '', '3-6'],
    mercs: '',
    health:
      'army 170, guardsmen 20, specialist 20, monster 30, melee 150, ranged 275, mounted 110, flying 100',
    strength:
      'army 433, guardsmen 20, specialist 20, monster 30, melee 150, ranged 275, mounted 110, flying 100',
    epic: 200,
    ceil: 0,
    ss: 2.41e9,
    to: 2.24e9,
    army: 'Battle Griffin VI 170, Mounted Knight VI 1690, Heavy Halberdier VI 3299, Heavy Arbalester VI 2422, Battle Griffin V 324, Vulture V 6238, Spearman V 6157, Swordsman V 6150, Lion Rider V 3070, Rider V 3005, Deadshot V 5540, Archer V 4784, Crystal Dragon 27, Troll Rider 29, Ruby Golem 24, Jungle Destroyer 21, Fearsome Manticore 70, Ettin 64, Desert Vanquisher 73, Flaming Centaur 69, Gorgon Medusa 190, Magic Dragon 66',
  },
  {
    name: 'Leadership only',
    housing: [150000, 0, 0],
    tiers: ['6-8', '6-7', '7-8', ''],
    mercs: '',
    health:
      'army 180, guardsmen 40, specialist 185, melee 221, ranged 527, mounted 361, flying 201, engineers 200',
    strength:
      'army 280, guardsmen 40, specialist 185, melee 221, ranged 697, mounted 551, flying 201, engineers 200',
    epic: 450,
    ceil: 0,
    ss: 12.6e9,
    to: 11.5e9,
    army: 'Josephine VIII 719, Punisher VIII 5405, Corax VIII 269, Smiter VIII 2070, Purifier VIII 3767, Siege Ballistae VII 1219, Heavy Halberdier VII 9719, Battle Griffin VII 485, Vulture VII 8775, Heavy Knight VII 8642, Lion Rider VII 3755, Mounted Knight VII 3722, Heavy Arbalester VII 6802, Deadshot VII 6247, Mounted Knight VI 6653, Heavy Arbalester VI 12289, Lion Rider VI 5506, Deadshot VI 10482',
  },
  {
    name: 'Three enemy squads',
    housing: [200000, 40000, 0],
    tiers: ['6-8', '6-7', '', '6-8'],
    mercs: '',
    health:
      'army 694, guardsmen 40, specialist 30, monster 50, melee 221, ranged 241, mounted 211, flying 201',
    strength:
      'army 1144, guardsmen 40, specialist 30, monster 50, melee 221, ranged 241, mounted 211, flying 201',
    epic: 840,
    mountedSquads: 0,
    ceil: 0,
    ss: 78.2e9,
    to: 72.7e9,
    army: 'Corax VIII 560, Punisher VIII 11117, Smiter VIII 5221, Purifier VIII 10385, Vulture VII 20204, Lion Rider VII 9931, Battle Griffin VII 992, Heavy Knight VII 19797, Heavy Halberdier VII 19650, Mounted Knight VII 9784, Deadshot VII 19261, Heavy Arbalester VII 18674, Kraken VIII 51, Fire Phoenix VIII 50, Devastator VIII 49, Trickster VIII 49, Black Dragon 111, Wind Lord 106, Ancient Terror 116, Destructive Colossus 110, Ruby Golem 247, Troll Rider 52',
  },
];

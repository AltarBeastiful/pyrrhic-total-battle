/**
 * Short words for the stats a line with no battle effect carries (`gives` in `researchKnown.json` and
 * `itemsKnown.json`). A stat with no word here reads as its own name in plain letters; the tests hold the committed
 * tables to this list.
 */
export const STAT_WORDS: Readonly<Record<string, string>> = {
  BUILDING_UPGRADE_SPEED: 'building speed',
  CARAVAN_CAPACITY: 'caravan capacity',
  CARAVAN_SPEED: 'caravan speed',
  CLAN_BUFF_TIME: 'clan buff time',
  CLAN_BUILDING_PRICE: 'clan building cost',
  CLAN_BUILDING_UPGRADE_SPEED: 'clan building speed',
  CLAN_CARAVAN_CAPACITY: 'clan caravan capacity',
  CLAN_CARAVAN_SPEED: 'clan caravan speed',
  CLAN_FACTORY_INSTANT_PRICE_CUT: 'clan instant production cost',
  CLAN_FACTORY_PRICE_CUT: 'clan production cost',
  CLAN_FACTORY_TECH_SPEED: 'clan research speed',
  CLAN_MAX_MEMBERS: 'clan size',
  COMBINE_SAVE_CHANCE: 'combine save chance',
  EATING_SPEED: 'eating speed',
  EQUIPMENT_REPAIR_PRICE: 'equipment repair cost',
  FACTORY_CRAFT_PRICE: 'crafting cost',
  FACTORY_CRAFT_SPEED: 'crafting speed',
  FACTORY_PRICE_CUT: 'production cost',
  FACTORY_PRODUCTION_SPEED: 'production speed',
  FACTORY_QUEUE_LENGTH: 'production queue',
  FACTORY_TECH_SPEED: 'research speed',
  FORT_MAX_COUNT: 'fort count',
  FREE_QUEST_SPEEDUP: 'free quest speed-up',
  FREE_SPEEDUP: 'free speed-up',
  HERO_LEADERSHIP: 'leadership',
  HERO_MARCH_SPEED: 'hero march speed',
  HERO_MAX_MARCH_TIME: 'hero march time',
  HERO_SHOP_SPEED: 'hero shop speed',
  MAP_MINING_SPEED: 'gathering speed',
  MARCH_SPEED: 'march speed',
  MINE_PRODUCTION_SPEED: 'resource production',
  PORTAL_MAX_LIFE_TIME: 'portal duration',
  QUEST_PACK_SIZE: 'quest pack size',
  REWARD_CURRENCY_BONUS: 'currency rewards',
  REWARD_EQUIPMENT_DURABILITY_BONUS: 'equipment durability',
  REWARD_EXP_BONUS: 'experience rewards',
  SKLEP_CRIT_PROBABILITY: 'crypt critical chance',
  SKLEP_PRICE_CUT: 'crypt cost',
  SKLEP_STRIKE_DAMAGE: 'crypt strike damage',
  STORAGE_BOOST: 'storage',
  UNIT_BLOCK_PROBABILITY: 'block chance',
  UNIT_HEALTH_PVP: 'health against other players',
  UNIT_POWER_PVP: 'strength against other players',
  UNIT_LOAD_CAPACITY: 'carry capacity',
  UNIT_MAX_MARCH_TIME: 'march time',
};

export const statWords = (stats: readonly string[], separator = ', '): string =>
  [...new Set(stats.map((stat) => STAT_WORDS[stat] ?? stat.replaceAll('_', ' ').toLowerCase()))].join(
    separator,
  );

/**
 * The sentence the game writes for a random artifact line, per option id of the built-in table. The calculator's own
 * labels (`humanizeOption`) read differently ("Ranged strength and health", "Guardsmen strength"), so the import
 * places a line by this sentence. Read off the `random_effects` of the crypts server's heroes_artifacts dataset.
 * An option this does not know has no sentence: its line is listed, never guessed.
 */
const SETS: Record<string, string> = {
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
const FIGURES: Record<string, string> = {
  Strength: 'strength',
  Health: 'health',
  StrengthAndHealth: 'strength and health',
};
const FIXED: Record<string, string> = {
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

/** The game's sentence for an option id, or null when the id is not one the game is known to write. */
export function gameSentence(option: string): string | null {
  const fixed = FIXED[option];
  if (fixed !== undefined) return fixed;
  const m = /^([a-z]+)(StrengthAndHealth|Strength|Health)(AgainstPlayers)?$/.exec(option);
  const set = m === null ? undefined : SETS[m[1] ?? ''];
  const figure = m === null ? undefined : FIGURES[m[2] ?? ''];
  if (m === null || set === undefined || figure === undefined) return null;
  return `${set} ${figure}${m[3] === undefined ? '' : ' against other players'}`;
}

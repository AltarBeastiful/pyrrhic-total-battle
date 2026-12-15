/** B-47: what the importer says about a report, kept apart so parse.ts and parseV1.ts do not import each other.
 * The `game_data` hashes and decoder versions the importer was tested against. */
export const TESTED_GAME_DATA: readonly string[] = ['88ab83f65253a51e'];
export const TESTED_DECODER_VERSIONS: readonly number[] = [3];

/** The refusal for anything that is not a report in the format this importer reads. */
export const NOT_A_REPORT = 'This file is not a battle report Pyrrhic reads.';

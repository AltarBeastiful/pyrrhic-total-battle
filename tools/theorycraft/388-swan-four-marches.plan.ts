/** 388's shared half: the owner's army as entered at TotalStack (experiment 387) and the app's own plan of it. */
import { readFileSync } from 'node:fs';

import { parseImport } from '../../src/share/exportImport';
import { buildPlanRequest } from '../../src/state/derive';

export const EXPORT = '/home/remi/Downloads/pyrrhic-my-account-2026-10-22.json';

export const ID: Record<string, string> = {
  A1: 'archer-1',
  A2: 'archer-2',
  A3: 'archer-3',
  S1: 'spearman-1',
  S2: 'spearman-2',
  S3: 'spearman-3',
  R1: 'rider-1',
  R2: 'rider-2',
  R3: 'rider-3',
  W1: 'swordsman-1',
  W2: 'swordsman-2',
  SG: 'stone-gargoyle',
  ED: 'emerald-dragon',
  BB: 'battle-boar',
  WE: 'water-elemental',
  EM: 'epic-monster-hunter-6',
  SX: 'sphynx-6',
  CH: 'chariot-6',
  KN: 'knight-6',
  TS: 'trailseeker-6',
  AB: 'arbalester-6',
};

export function ownerPlanInput() {
  const parsed = parseImport(readFileSync(EXPORT, 'utf8'));
  if (parsed.kind !== 'profile') throw new Error('not a profile export');
  const input = buildPlanRequest(parsed.payload, parsed.payload.setups[0]!);
  const known = new Set(Object.values(ID));
  input.request.units = input.request.units.filter((u) => known.has(u.id));
  return input;
}

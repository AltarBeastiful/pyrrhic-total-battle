import { z } from 'zod';

import {
  equipmentPieceById,
  equipmentRecordOf,
  equipmentKind,
  itemsKnown,
  resolveEquipmentId,
  slotKind,
} from '@/data';
import type { EquipmentPiece, ResearchLevel } from '@/data/types';
import type { Profile } from '@/state/schema';

import { sumLevels } from '../figures';
import type {
  Category,
  CategoryContext,
  ChangeItem,
  CategoryResult,
  Figures,
  NotAppliedLine,
  Write,
} from '../types';

type Entry = Profile['sources']['equipment'][number];

/** The pieces the data knows and the table has no row for, by game id. */
const KNOWN = new Map(
  itemsKnown.equipment.flatMap(({ pieces, gives, units }) =>
    pieces.map(({ id, name }) => [id, { name, gives, units }] as const),
  ),
);

/** The profile's owned pieces: the game id of each. Gems, enchants and durability are out of scope (B-86). */
const rowsSchema = z.array(
  z
    .object({
      equipmentId: z.union([z.number(), z.string()]),
      // Read only to name a piece the app's table has no row for, as the others are named.
      setName: z.string().optional().catch(undefined),
      slot: z.string().optional().catch(undefined),
    })
    .loose(),
);

/** The ticked pieces of the active setup, as the bonus they add. */
function tickedFigures(entries: Entry[], ticked: string[]): Figures {
  const levels: ResearchLevel[] = [];
  for (const entry of entries) {
    if (!ticked.includes(entry.id)) continue;
    const gameId = resolveEquipmentId(entry.equipmentId, entry.quality);
    const piece = gameId === undefined ? undefined : equipmentPieceById(gameId);
    if (piece !== undefined) levels.push(figuresOf(piece));
  }
  return sumLevels(levels);
}

const figuresOf = (piece: EquipmentPiece): ResearchLevel => ({
  effectId: piece.id,
  strength: piece.strength ?? {},
  health: piece.health ?? {},
  ...(piece.special !== undefined ? { special: piece.special } : {}),
});

const withKind = (name: string, kind: string | undefined): string =>
  kind === undefined ? name : `${name} · ${kind}`;

/** A piece in the import's details: its set's name and its kind. */
const titleOf = (gameId: number | undefined): string | undefined => {
  const record = gameId === undefined ? undefined : equipmentRecordOf(String(gameId));
  return record === undefined ? undefined : withKind(record.name, equipmentKind(record));
};

/** The quality as the game writes it. */
const grade = (quality: string): string => quality.charAt(0).toUpperCase() + quality.slice(1);

function plan({ game, saved }: CategoryContext): CategoryResult {
  const parsed = rowsSchema.safeParse(game.raw.equipment);
  if (!parsed.success) return { changes: [], notApplied: [] };

  const notApplied: NotAppliedLine[] = [];
  const quiet: NotAppliedLine[] = [];
  const owned: EquipmentPiece[] = [];
  for (const row of parsed.data) {
    const id = Number(row.equipmentId);
    const piece = Number.isInteger(id) ? equipmentPieceById(id) : undefined;
    if (piece !== undefined) {
      owned.push(piece);
      continue;
    }
    const known = KNOWN.get(id);
    const line = {
      category: 'equipment',
      id: row.equipmentId,
      name:
        row.setName === undefined
          ? (known?.name ?? `piece ${row.equipmentId}`)
          : withKind(row.setName, slotKind(row.slot)),
    };
    if (known === undefined) notApplied.push({ ...line, reason: 'unknown' });
    else if (known.units !== undefined) notApplied.push({ ...line, reason: 'no scope', units: known.units });
    else
      quiet.push({
        ...line,
        reason: 'no effect',
        ...(known.gives === undefined ? {} : { gives: known.gives }),
      });
  }

  // Entries the account still owns stay (same entry id, so their ticks and their set stay); the rest is replaced.
  const remaining = [...owned];
  const next: Entry[] = [];
  const removed: ChangeItem[] = [];
  for (const entry of saved.sources.equipment) {
    const gameId = resolveEquipmentId(entry.equipmentId, entry.quality);
    const at = remaining.findIndex((p) => p.id === gameId);
    if (at === -1) {
      removed.push({
        kind: 'removed',
        name: titleOf(gameId) ?? entry.equipmentId,
        from: grade(entry.quality),
      });
      continue;
    }
    remaining.splice(at, 1);
    next.push({ ...entry, equipmentId: String(gameId) });
  }
  const taken = new Set(saved.sources.equipment.map((e) => e.id));
  for (const piece of remaining) {
    let n = 1;
    while (taken.has(`game-${piece.id}-${n}`)) n++;
    const id = `game-${piece.id}-${n}`;
    taken.add(id);
    next.push({ id, equipmentId: String(piece.id), quality: piece.quality });
  }

  if (JSON.stringify(next) === JSON.stringify(saved.sources.equipment))
    return { changes: [], notApplied, quiet };

  const keptIds = new Set(next.map((e) => e.id));
  const writes: Write[] = [{ path: ['sources', 'equipment'], value: next }];
  const untick = (path: Write['path'], active: string[]) => {
    const kept = active.filter((id) => keptIds.has(id));
    if (kept.length !== active.length) writes.push({ path: [...path, 'active', 'equipment'], value: kept });
  };
  for (const setup of saved.setups) untick(['setups', { id: setup.id }], setup.active.equipment);
  untick(['primeArena', 'setup'], saved.primeArena.setup.active.equipment);

  const active = saved.setups.find((s) => s.id === saved.activeSetupId) ?? saved.setups[0];
  const ticked = active?.active.equipment ?? [];
  return {
    changes: [
      {
        id: 'equipment',
        label: 'Equipment',
        current: tickedFigures(saved.sources.equipment, ticked),
        next: tickedFigures(next, ticked),
        items: [
          ...remaining.map((p): ChangeItem => ({
            kind: 'added',
            name: titleOf(p.id) ?? p.name,
            to: grade(p.quality),
          })),
          ...removed,
        ],
        writes,
      },
    ],
    notApplied,
    quiet,
  };
}

export const category: Category = { order: 600, plan };

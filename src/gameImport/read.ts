import { z } from 'zod';

import type { GameProfile } from './types';

const techSchema = z.object({ id: z.number(), name: z.string().catch(''), level: z.number().catch(0) });
const groupSchema = z.object({
  id: z.string(),
  branches: z.array(z.object({ techs: z.array(techSchema).catch([]) })).catch([]),
});
const fileSchema = z.object({
  format: z.enum(['tb-trees-v1', 'tb-trees-v2']),
  readAt: z.string().catch(''),
  groups: z.array(groupSchema),
});

export type ReadResult = { ok: true; profile: GameProfile } | { ok: false; reason: string };

/** Reads the text of a game profile file (the extension's `tb-trees-v1` or `tb-trees-v2`). Nothing is sent anywhere. */
export function readGameProfile(text: string): ReadResult {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'This file is not JSON.' };
  }
  const parsed = fileSchema.safeParse(json);
  if (!parsed.success) return { ok: false, reason: 'This is not a Total Battle profile file.' };
  const { format, readAt, groups } = parsed.data;
  return {
    ok: true,
    profile: {
      format,
      readAt,
      groups: groups.map((g) => ({ id: g.id, techs: g.branches.flatMap((b) => b.techs) })),
      raw: json as Record<string, unknown>,
    },
  };
}

/** SHA-256 of the file's text as hex: the identity Dismiss and "already imported" are remembered by. */
export async function hashProfileText(text: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

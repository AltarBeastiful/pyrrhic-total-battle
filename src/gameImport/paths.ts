import type { PathSegment } from './types';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function step(container: unknown, segment: PathSegment): string | number | undefined {
  if (typeof segment === 'object') {
    return Array.isArray(container)
      ? container.findIndex((x) => isRecord(x) && x.id === segment.id)
      : undefined;
  }
  return segment;
}

/** The value at a path and whether the key exists there. */
export function readAt(root: unknown, path: PathSegment[]): { present: boolean; value: unknown } {
  let node: unknown = root;
  for (const segment of path) {
    const key = step(node, segment);
    if (key === undefined || key === -1 || typeof node !== 'object' || node === null) {
      return { present: false, value: undefined };
    }
    if (!(key in node)) return { present: false, value: undefined };
    node = (node as Record<string | number, unknown>)[key];
  }
  return { present: true, value: node };
}

/** A copy of `root` with the value written at the path (`undefined` removes the key); untouched branches are shared. */
export function writeAt<T>(root: T, path: PathSegment[], value: unknown): T {
  const [head, ...rest] = path;
  if (head === undefined) return value as T;
  const key = step(root, head);
  if (key === undefined || key === -1) throw new Error('writeAt: the path does not exist');
  if (Array.isArray(root)) {
    const copy = root.slice() as unknown[];
    copy[key as number] = writeAt(copy[key as number], rest, value);
    return copy as T;
  }
  const record = root as Record<string, unknown>;
  if (rest.length === 0 && value === undefined) {
    const { [key as string]: _removed, ...others } = record;
    return others as T;
  }
  return { ...record, [key]: writeAt(record[key as string], rest, value) } as T;
}

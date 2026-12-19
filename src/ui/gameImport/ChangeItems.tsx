/**
 * What a category changes, one line per thing, under the game's tree names: the name and its value side by side,
 * a sign for added and removed (colour second: rule 24). Every line is shown.
 */
import { Box, List, Text } from '@mantine/core';

import type { ChangeItem } from '@/gameImport/types';

const MARKS = { added: { sign: '+', name: 'added' }, removed: { sign: '−', name: 'removed' } } as const;

const valueOf = ({ kind, from, to }: ChangeItem): string => {
  if (kind === 'changed') return `${from ?? ''} → ${to ?? ''}`;
  if (kind === 'now') return `→ ${to ?? ''}`;
  return to ?? from ?? '';
};

const NOWRAP = { whiteSpace: 'nowrap' } as const;

function Line({ item }: { item: ChangeItem }) {
  const mark = item.kind === 'added' || item.kind === 'removed' ? MARKS[item.kind] : undefined;
  return (
    <Text span inherit {...(item.kind === 'removed' ? { c: 'danger' } : {})}>
      {mark !== undefined && (
        <>
          <span role="img" aria-label={mark.name}>
            {mark.sign}
          </span>{' '}
        </>
      )}
      {item.name}{' '}
      {valueOf(item) !== '' && (
        <>
          {/* A short value never breaks at its arrow; a rolled line's sentence has to. */}
          <Text span inherit fw={600} ml={4} {...(valueOf(item).length <= 16 ? { style: NOWRAP } : {})}>
            {valueOf(item)}
          </Text>
        </>
      )}
    </Text>
  );
}

export interface ChangeItemsProps {
  items: readonly ChangeItem[];
  /** The category's label: a tree of the same name is not written twice. */
  label: string;
}

export function ChangeItems({ items, label }: ChangeItemsProps) {
  const places = [...new Set(items.map((item) => item.place))];
  return places.map((place) => (
    <Box key={place ?? ''} mb={4}>
      {place !== undefined && place !== label && (
        <Text size="sm" c="dimmed">
          {place}
        </Text>
      )}
      <List listStyleType="none" size="sm" spacing={2} aria-label={`${place ?? label} changes`}>
        {items
          .filter((item) => item.place === place)
          .map((item, index) => (
            <List.Item key={`${item.name}-${String(index)}`}>
              <Line item={item} />
            </List.Item>
          ))}
      </List>
    </Box>
  ));
}

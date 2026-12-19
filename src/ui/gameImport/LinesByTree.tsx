/**
 * The lines the import does not write, under the game's tree names (else the name of what they are), each with what
 * is known of it. Every line is shown.
 */
import { Box, List, Text } from '@mantine/core';

import type { NotAppliedLine } from '@/gameImport/types';

/** The place of a line that names no tree of its own: its category, or its profile group. */
const PLACES: Record<string, string> = {
  research: 'Research',
  clan: 'Clan technologies',
  fame: 'Hall of Fame',
  talents: 'Hero talents',
  captains: 'Captains',
  artifacts: 'Artifacts',
  equipment: 'Equipment',
  appearances: 'Frames and skins',
  titles: 'Titles',
  dragon: 'Dragon',
  vip: 'VIP',
};

const placeOf = ({ tree, category }: NotAppliedLine): string => tree ?? PLACES[category] ?? category;

export interface LinesByTreeProps {
  lines: readonly NotAppliedLine[];
  /** What follows the name; empty says nothing. */
  note: (line: NotAppliedLine) => string;
}

export function LinesByTree({ lines, note }: LinesByTreeProps) {
  const places = [...new Set(lines.map(placeOf))].sort((a, b) => a.localeCompare(b));
  return places.map((place) => (
    <Box key={place}>
      <Text size="sm">{place}</Text>
      <List listStyleType="none" size="xs" c="dimmed" spacing={2} aria-label={place}>
        {lines
          .filter((line) => placeOf(line) === place)
          .map((line, index) => {
            const said = note(line);
            return (
              <List.Item key={`${line.category}-${String(line.id)}-${String(index)}`}>
                {line.name || `#${String(line.id)}`}
                {said === '' ? '' : ` · ${said}`}
              </List.Item>
            );
          })}
      </List>
    </Box>
  ));
}

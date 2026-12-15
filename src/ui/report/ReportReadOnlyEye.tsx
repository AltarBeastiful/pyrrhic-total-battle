/**
 * B-59: the read-only state is a badge, not a sentence: an eye with a tooltip and an accessible name
 * (design rules 22, 24: glyphs and colour over custom parts, colour never the only signal).
 */
import { Tooltip } from '@mantine/core';
import { Eye } from 'lucide-react';

export const READ_ONLY = 'Read only';

export function ReportReadOnlyEye() {
  return (
    <Tooltip label={READ_ONLY} events={{ hover: true, focus: true, touch: true }}>
      <span role="img" aria-label={READ_ONLY} style={{ display: 'inline-flex', alignItems: 'center' }}>
        <Eye size={16} aria-hidden />
      </span>
    </Tooltip>
  );
}

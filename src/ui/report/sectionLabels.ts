import type { ReportSection } from '@/report/apply';

/** The name of each report section, on its row and on the Undo button. */
export const SECTION_LABELS: Record<ReportSection, string> = {
  target: 'Target and march type',
  captains: 'Captains',
  artifacts: 'Artifacts',
  equipment: 'Equipment',
  dragon: 'Dragon',
  tiers: 'Tier ranges',
};

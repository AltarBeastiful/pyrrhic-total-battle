// @vitest-environment jsdom
/**
 * B-55: importing a pyrrhic-v1 report. The seam is the dialog; the sample is the 2026-12-15 Arachne's Swarm
 * level 50 attack (a loss), trimmed to the fields the importer reads.
 */
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest';

import { signatureOf } from '@/report/equipment';
import { parseReport } from '@/report/parse';
import type { PlanKernel } from '@/engine/fast';
import { setKernel } from '@/engine/fast';
import { createPlanKernel } from '@/kernel/plan';
import { newRoot } from '@/state/defaults';
import { useStore } from '@/state/store';
import { renderWithTheme } from '@/ui/kit/testRender';

import sample from '../../report/fixtures/pyrrhic-v1-arachne-loss.json?raw';
import { ReportImportDialog } from './ReportImportDialog';
import { decliningKernel } from '../../../tests/kernel/declining';
import { loadKernelModule } from '../../../tests/kernel/load';

const KERNEL = createPlanKernel(loadKernelModule());
const PATHS: [string, PlanKernel][] = [
  ['kernel', KERNEL],
  ['TypeScript', decliningKernel(KERNEL)],
];

beforeEach(() => {
  useStore.getState().replaceDocument(newRoot());
});
afterEach(() => {
  cleanup();
});

interface Doc {
  meta: Record<string, unknown>;
  attacker?: unknown;
  steps?: unknown;
}
const edited = (change: (report: Doc) => void): string => {
  const report = JSON.parse(sample) as Doc;
  change(report);
  return JSON.stringify(report);
};
const open = (text: string) => renderWithTheme(<ReportImportDialog text={text} onClose={() => {}} />);

test('the sample imports: the Adapt tab names the target and the captains', () => {
  open(sample);

  expect(screen.getByText("Arachne's Swarm Epic squad, level 50")).toBeTruthy();
  expect(screen.getByText('Leonidas 66, Cleopatra 100, Aurora 60')).toBeTruthy();
  expect(screen.queryByText(/unit data may be out of date/i)).toBeNull();
});

test('the Bonuses tab shows the values the report states for each unit, epic-monster strength included', async () => {
  open(sample);
  fireEvent.click(screen.getByRole('tab', { name: 'Bonuses' }));
  fireEvent.click(screen.getByRole('button', { name: /Ranged/ }));

  // Archer I: strength 439.75 plus 257 against epic monsters, health 112.5, double damage 4.8.
  const row = await screen.findByRole('row', { name: /^Archer I / });
  expect(within(row).getByText('696.8%')).toBeTruthy();
  expect(within(row).getByText('112.5%')).toBeTruthy();
  expect(within(row).getByText('4.8%')).toBeTruthy();
  expect(within(row).getByText(/of it only against epic monsters/)).toBeTruthy();
});

test('the pieces that match nothing are listed with the report slot', () => {
  open(sample);

  expect(screen.getByText('0 of 8 pieces matched, 8 missing')).toBeTruthy();
  expect(
    screen.getByText('Not in your equipment: Valiant Light Cuirass, tier 3 (Aurora, slot 260)'),
  ).toBeTruthy();
  expect(
    screen.getByText('Not in your equipment: Scale Helm of Valor, tier 4 (Cleopatra, slot 324)'),
  ).toBeTruthy();
  expect(
    screen.getByText('Not in your equipment: Roaring Light Manuscript, tier 1 (Leonidas, slot 421)'),
  ).toBeTruthy();
});

test('a piece takes its lines and family from the units its effect reaches, each tier of a name its own effect', () => {
  const parsed = parseReport(sample);
  if (!parsed.ok) throw new Error(parsed.reason);
  const [cuirass, hammer, , helm4, helm3] = parsed.report.equipment;
  expect(signatureOf(hammer!)).toEqual({
    'strength.guardsmen': 10,
    'health.guardsmen': 10,
    'special.guardsmenDoubleDamageChance': 0.6,
  });
  expect(signatureOf(cuirass!)?.['strength.guardsmen']).toBe(5);
  expect(signatureOf(helm4!)?.['strength.guardsmen']).toBe(8);
  expect(signatureOf(helm3!)?.['strength.guardsmen']).toBe(5);
});

test('artifact random lines come from the report effects', () => {
  const parsed = parseReport(sample);
  if (!parsed.ok) throw new Error(parsed.reason);
  const belt = parsed.report.artifacts.find((artifact) => artifact.name === "Ifrit Lord's Belt");
  expect(belt?.lines).toEqual([
    {
      line: 1,
      stats: [
        { stat: 'UNIT_POWER', percent: 5 },
        { stat: 'UNIT_HEALTH', percent: 5 },
      ],
    },
  ]);
});

describe('refusals and the stale-data banner', () => {
  test('a file that is not pyrrhic-v1 and not the old export is refused', () => {
    open(edited((report) => delete report.attacker));
    expect(screen.getByText('This file is not a pyrrhic-v1 battle report.')).toBeTruthy();
  });

  test('a report that is not a monster attack is refused', () => {
    open(edited((report) => (report.meta.type = 'arena')));
    expect(screen.getByText('Only monster attack reports can be imported for now.')).toBeTruthy();
  });

  test('a report with no battle steps is refused', () => {
    open(edited((report) => (report.steps = [])));
    expect(screen.getByText('This report has no complete battle yet. Try again later.')).toBeTruthy();
  });

  test('a report whose state is not complete is refused', () => {
    open(edited((report) => (report.meta.state = 'partial')));
    expect(screen.getByText('This report has no complete battle yet. Try again later.')).toBeTruthy();
  });

  test('an unknown game data version still imports, with a banner', () => {
    open(edited((report) => (report.meta.game_data = 'ffffffffffffffff')));
    expect(screen.getByText('Leonidas 66, Cleopatra 100, Aurora 60')).toBeTruthy();
    expect(screen.getByText(/unit data may be out of date/i)).toBeTruthy();
  });
});

describe.each(PATHS)('the Battle order tab, %s path', (_name, kernel) => {
  beforeAll(() => {
    setKernel(kernel);
  });
  afterAll(() => {
    setKernel(KERNEL);
  });

  test('sets the report strike order, taken from the attacker steps, beside the engine order', () => {
    open(sample);
    fireEvent.click(screen.getByRole('tab', { name: 'Battle order' }));

    expect(screen.getByRole('row', { name: /^1 Battle Boar / })).toBeTruthy();
    expect(screen.getByRole('row', { name: /^5 Emerald Dragon / })).toBeTruthy();
  });
});

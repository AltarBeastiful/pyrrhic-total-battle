// @vitest-environment jsdom
/**
 * B-58: the Battle order tab leads with who gets hit first. The sample is the full 2026-12-15 Arachne's Swarm
 * level 50 attack (a loss), with its defender steps; the assertion is written once and runs on both paths.
 */
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest';

import { parseReport } from '@/report/parse';
import type { PlanKernel } from '@/engine/fast';
import { setKernel } from '@/engine/fast';
import { createPlanKernel } from '@/kernel/plan';
import { newRoot } from '@/state/defaults';
import { useStore } from '@/state/store';
import { renderWithTheme } from '@/ui/kit/testRender';

import sample from '../../report/fixtures/pyrrhic-v1-arachne-full.json?raw';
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

describe.each(PATHS)('the Battle order tab, hit order, %s path', (_name, kernel) => {
  beforeAll(() => {
    setKernel(kernel);
  });
  afterAll(() => {
    setKernel(KERNEL);
  });

  test('sets the report hit order, from the defender steps, beside the engine kill order', () => {
    renderWithTheme(<ReportImportDialog text={sample} onClose={() => {}} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Battle order' }));

    expect(
      screen.getByText(
        'First difference at position 1: Rider I is hit first in the report, Swordsman I in Pyrrhic',
      ),
    ).toBeTruthy();
    // Both tables: the hit order first, the strike order under it.
    expect(screen.getByRole('row', { name: /^1 Rider I( wiped)? Swordsman I$/ })).toBeTruthy();
    expect(screen.getByRole('row', { name: /^2 Battle Boar( wiped)? Swordsman II$/ })).toBeTruthy();
    expect(screen.getByRole('row', { name: /^25 Arbalester( wiped)? Arbalester$/ })).toBeTruthy();
    expect(
      screen.getByText('First difference at position 1: Battle Boar in the report, Swordsman I in Pyrrhic'),
    ).toBeTruthy();
    expect(screen.getByRole('row', { name: /^20 Knight Knight$/ })).toBeTruthy();
    const headings = screen.getAllByText(/^Who (gets hit|strikes) first$/).map((node) => node.textContent);
    expect(headings).toEqual(['Who gets hit first', 'Who strikes first']);
  });
});

test('a stack the enemy never targets keeps its place after the targeted ones', () => {
  const report = JSON.parse(sample) as { steps: { side: string; target_unit?: number }[] };
  report.steps = report.steps.filter((step) => !(step.side === 'D' && step.target_unit === 1));
  const parsed = parseReport(JSON.stringify(report));
  if (!parsed.ok) throw new Error(parsed.reason);
  const names = parsed.report.hitOrder?.map((hit) => hit.name) ?? [];
  expect(names).toHaveLength(25);
  expect(names.slice(0, 3)).toEqual(['Rider I', 'Battle Boar', 'Rider II']);
  expect(names.at(-1)).toBe('Archer I');
  expect(parsed.report.hitOrder?.at(-1)?.wiped).toBe(false);
  expect(parsed.report.hitOrder?.[0]?.wiped).toBe(true);
});

test('a type is wiped when any hit on it left none, and the hit-order table says so', () => {
  const report = JSON.parse(sample) as {
    steps: { side: string; target_unit?: number; target_count_after?: number }[];
  };
  // Rider I (unit 11): the first hit leaves some standing, a later one wipes it.
  const first = report.steps.findIndex((step) => step.side === 'D' && step.target_unit === 11);
  const wipe = { ...report.steps[first]! };
  report.steps[first] = { ...wipe, target_count_after: 7 };
  report.steps.splice(first + 1, 0, wipe);
  const parsed = parseReport(JSON.stringify(report));
  if (!parsed.ok) throw new Error(parsed.reason);
  expect(parsed.report.hitOrder[0]?.wiped).toBe(true);

  renderWithTheme(<ReportImportDialog text={JSON.stringify(report)} onClose={() => {}} />);
  fireEvent.click(screen.getByRole('tab', { name: 'Battle order' }));
  const row = screen.getByRole('row', { name: /^1 Rider I/ });
  expect(within(row).getByText('wiped')).toBeTruthy();
  expect(screen.getAllByText('wiped')).toHaveLength(parsed.report.hitOrder.filter((hit) => hit.wiped).length);
});

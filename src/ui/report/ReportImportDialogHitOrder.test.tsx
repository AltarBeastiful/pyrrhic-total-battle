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
    fireEvent.click(screen.getByRole('tab', { name: /Battle order/ }));

    // The board: the report's place on the left, Pyrrhic's on the right, the shift as a badge.
    const left = screen.getByRole('button', { name: /^Report place 1: Rider I(,|$)/ });
    expect(left.getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByRole('button', { name: /^Pyrrhic place 1: Swordsman I/ })).toBeTruthy();
    const moved = screen.getByRole('button', { name: /^Pyrrhic place \d+: Rider I(,|$)/ });
    expect(within(moved).getByText(/^[▲▼] \d+$/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Report place 25: Arbalester/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Pyrrhic place 25: Arbalester/ })).toBeTruthy();
    // A loss: every stack is wiped, so no row carries the skull.
    expect(screen.queryAllByRole('img', { name: 'wiped' })).toHaveLength(0);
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
  // A stack the enemy never hits stands at the end, so this is not a loss and the skull means something.
  report.steps = report.steps.filter((step) => !(step.side === 'D' && step.target_unit === 1));
  // Rider I (unit 11): the first hit leaves some standing, a later one wipes it.
  const first = report.steps.findIndex((step) => step.side === 'D' && step.target_unit === 11);
  const wipe = { ...report.steps[first]! };
  report.steps[first] = { ...wipe, target_count_after: 7 };
  report.steps.splice(first + 1, 0, wipe);
  const parsed = parseReport(JSON.stringify(report));
  if (!parsed.ok) throw new Error(parsed.reason);
  expect(parsed.report.hitOrder[0]?.wiped).toBe(true);

  // Some stack survives (the never-hit stack), so the skull tells the two apart.
  expect(parsed.report.hitOrder.some((hit) => !hit.wiped)).toBe(true);
  renderWithTheme(<ReportImportDialog text={JSON.stringify(report)} onClose={() => {}} />);
  fireEvent.click(screen.getByRole('tab', { name: /Battle order/ }));
  const left = screen.getByRole('button', { name: /^Report place 1: Rider I(,|$)/ });
  expect(within(left).getByRole('img', { name: 'wiped' })).toBeTruthy();
  expect(screen.getAllByRole('img', { name: 'wiped' })).toHaveLength(
    parsed.report.hitOrder.filter((hit) => hit.wiped).length,
  );
});

test('hover and focus follow a stack across, a tap pins it, a second tap lets go', () => {
  renderWithTheme(<ReportImportDialog text={sample} onClose={() => {}} />);
  fireEvent.click(screen.getByRole('tab', { name: /Battle order/ }));
  const left = screen.getByRole('button', { name: /^Report place 1: Rider I(,|$)/ });
  const right = screen.getByRole('button', { name: /^Pyrrhic place \d+: Rider I(,|$)/ });
  const other = screen.getByRole('button', { name: /^Report place 2: Battle Boar/ });
  expect(left.getAttribute('data-on')).toBeNull();

  fireEvent.mouseEnter(left);
  expect(right.getAttribute('data-on')).toBe('true');
  expect(other.getAttribute('data-dim')).toBe('true');
  expect(document.querySelector('[data-line="Rider I"]')?.getAttribute('data-on')).toBe('true');
  fireEvent.mouseLeave(left);
  expect(right.getAttribute('data-on')).toBeNull();

  fireEvent.focus(right);
  expect(left.getAttribute('data-on')).toBe('true');
  fireEvent.blur(right);
  expect(left.getAttribute('data-on')).toBeNull();

  fireEvent.click(right);
  fireEvent.mouseLeave(right);
  expect(left.getAttribute('aria-pressed')).toBe('true');
  expect(left.getAttribute('data-on')).toBe('true');
  fireEvent.click(left);
  expect(left.getAttribute('aria-pressed')).toBe('false');
  expect(right.getAttribute('data-on')).toBeNull();
});

test('a hovered stack shows where its counterpart sits, on the pill under the pointer', () => {
  renderWithTheme(<ReportImportDialog text={sample} onClose={() => {}} />);
  fireEvent.click(screen.getByRole('tab', { name: /Battle order/ }));
  const left = screen.getByRole('button', { name: /^Report place 1: Rider I(,|$)/ });
  const right = screen.getByRole('button', { name: /^Pyrrhic place (\d+): Rider I(,|$)/ });
  const place = /Pyrrhic place (\d+)/.exec(right.getAttribute('aria-label') ?? '')?.[1];
  expect(within(left).queryByLabelText(/^Pyrrhic place/)).toBeNull();
  fireEvent.mouseEnter(left);
  expect(within(left).getByLabelText(`Pyrrhic place ${place ?? ''}`)).toBeTruthy();
  expect(within(right).getByLabelText('Report place 1')).toBeTruthy();
  fireEvent.mouseLeave(left);
  expect(within(left).queryByLabelText(/^Pyrrhic place/)).toBeNull();
});

test('a pinned stack scrolls its counterpart into view', () => {
  const scrolled: string[] = [];
  const original = Element.prototype.scrollIntoView;
  Element.prototype.scrollIntoView = function (this: Element) {
    scrolled.push(this.getAttribute('aria-label') ?? '');
  };
  try {
    renderWithTheme(<ReportImportDialog text={sample} onClose={() => {}} />);
    fireEvent.click(screen.getByRole('tab', { name: /Battle order/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Report place 1: Rider I(,|$)/ }));
    expect(scrolled.some((label) => /^Pyrrhic place \d+: Rider I/.test(label))).toBe(true);
  } finally {
    Element.prototype.scrollIntoView = original;
  }
});

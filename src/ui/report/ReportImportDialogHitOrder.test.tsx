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

const openOrder = (all = false) => {
  fireEvent.click(screen.getByRole('tab', { name: /Battle order/ }));
  if (all) fireEvent.click(screen.getByRole('button', { name: /^All 25 stacks$/ }));
};

describe.each(PATHS)('the Battle order tab, hit order, %s path', (_name, kernel) => {
  beforeAll(() => {
    setKernel(kernel);
  });
  afterAll(() => {
    setKernel(KERNEL);
  });

  test('sets the report hit order, from the defender steps, beside the engine kill order', () => {
    renderWithTheme(<ReportImportDialog text={sample} onClose={() => {}} />);
    openOrder();

    // The first ten places show; the rest sit behind one disclosure.
    expect(screen.getAllByRole('button', { name: /^Report place \d+:/ })).toHaveLength(10);
    expect(screen.queryByRole('button', { name: /^Report place 25:/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^All 25 stacks$/ }));
    expect(screen.getAllByRole('button', { name: /^Report place \d+:/ })).toHaveLength(25);

    // The board: the report's place on the left, Pyrrhic's on the right, the shift as a badge.
    const left = screen.getByRole('button', { name: /^Report place 1: Rider I(,|$)/ });
    expect(left.getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByRole('button', { name: /^Pyrrhic place 1: Stone Gargoyle/ })).toBeTruthy();
    const moved = screen.getByRole('button', { name: /^Pyrrhic place \d+: Rider I(,|$)/ });
    expect(within(moved).getByText(/^[▲▼] \d+$/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Report place 25: Arbalester/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Pyrrhic place \d+: Arbalester/ })).toBeTruthy();
    // No skull anywhere: the wiped state is not drawn on this tab.
    expect(screen.queryAllByRole('img', { name: 'wiped' })).toHaveLength(0);
    // No section heading above the board.
    expect(screen.queryByText('Who gets hit first')).toBeNull();
    // The strike-order comparison is gone (2026-12-15): the hit board says it all.
    expect(screen.queryByText(/Who strikes first/)).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();
  });

  test('B-66: Pyrrhic column ranks with the saved account, whatever the Adapt ticks', () => {
    const pyrrhicColumn = () =>
      screen.getAllByRole('button', { name: /^Pyrrhic place \d+:/ }).map((button) => {
        const label = button.getAttribute('aria-label') ?? '';
        return /^Pyrrhic place \d+: ([^,]+)/.exec(label)?.[1] ?? label;
      });
    const column = (): string[] => {
      renderWithTheme(<ReportImportDialog text={sample} onClose={() => {}} />);
      openOrder(true);
      const names = pyrrhicColumn();
      cleanup();
      return names;
    };
    const plain = column();
    expect(plain[0]).toBe('Stone Gargoyle');

    // The saved account gives the mounted type a health bonus the report's setup does not have.
    const root = useStore.getState().doc;
    const profile = root.profiles.find((entry) => entry.id === root.activeProfileId)!;
    useStore.getState().updateProfile(profile.id, {
      sources: {
        ...profile.sources,
        permanent: profile.sources.permanent.map((entry, index) =>
          index === 0 ? { ...entry, health: { mounted: 500 } } : entry,
        ),
      },
    });
    const boosted = column();
    // Total health per stack (count x health, mounted multiplied): a mounted stack now falls first.
    expect(boosted[0]).toBe('Battle Boar');
    expect(boosted).not.toEqual(plain);

    // Ticking or unticking Adapt sections leaves the column where it was.
    renderWithTheme(<ReportImportDialog text={sample} onClose={() => {}} />);
    for (const box of screen.getAllByRole('checkbox')) fireEvent.click(box);
    openOrder(true);
    expect(pyrrhicColumn()).toEqual(boosted);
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

test('a type is wiped when any hit on it left none, and the tab draws no skull', () => {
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

  // Some stack survives (the never-hit stack), and the tab still draws no skull.
  expect(parsed.report.hitOrder.some((hit) => !hit.wiped)).toBe(true);
  renderWithTheme(<ReportImportDialog text={JSON.stringify(report)} onClose={() => {}} />);
  openOrder();
  expect(screen.queryAllByRole('img', { name: 'wiped' })).toHaveLength(0);
});

test('hover and focus follow a stack across, a tap pins it, a second tap lets go', () => {
  renderWithTheme(<ReportImportDialog text={sample} onClose={() => {}} />);
  openOrder(true);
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
  openOrder(true);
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
    openOrder(true);
    fireEvent.click(screen.getByRole('button', { name: /^Report place 1: Rider I(,|$)/ }));
    expect(scrolled.some((label) => /^Pyrrhic place \d+: Rider I/.test(label))).toBe(true);
  } finally {
    Element.prototype.scrollIntoView = original;
  }
});

test('the dialog keeps one fixed box on every tab, the content scrolling inside it', () => {
  renderWithTheme(<ReportImportDialog text={sample} onClose={() => {}} />);
  const box = () => {
    const dialog = screen.getByRole('dialog');
    return `${dialog.style.height}|${dialog.style.width}|${dialog.closest('[class*="content"]')?.getAttribute('style') ?? ''}`;
  };
  const sizes = ['Adapt', 'Bonuses', 'Battle order'].map((name) => {
    fireEvent.click(screen.getByRole('tab', { name: new RegExp(name) }));
    expect(document.querySelector('[data-dialog-scroll]')).not.toBeNull();
    return box();
  });
  expect(new Set(sizes).size).toBe(1);
});

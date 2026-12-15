// @vitest-environment jsdom
/**
 * B-47: importing a real battle report. The seam is the dialog: what it shows for a tba-analyze export and
 * what the account holds once the owner presses Apply. The sample is the 2026-12-15 Arachne's Swarm level 50
 * attack (a loss), trimmed to the fields the importer reads.
 */
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest';

import type { PlanKernel } from '@/engine/fast';
import { setKernel } from '@/engine/fast';
import { createPlanKernel } from '@/kernel/plan';

import { newRoot } from '@/state/defaults';
import { updateSources } from '@/state/actions/bonuses';
import { selectActiveProfile, selectActiveSetup, useStore } from '@/state/store';
import { renderWithTheme } from '@/ui/kit/testRender';

import sample from '../../report/fixtures/arachne-loss.json?raw';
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

test('the Adapt tab names the target and the captains the report fought with', () => {
  renderWithTheme(<ReportImportDialog text={sample} onClose={() => {}} />);

  expect(screen.getByText("Arachne's Swarm Epic squad, level 50")).toBeTruthy();
  expect(screen.getByText('Leonidas 66, Cleopatra 100, Aurora 60')).toBeTruthy();
});

const edited = (change: (report: Record<string, unknown>) => void): string => {
  const report = JSON.parse(sample) as Record<string, unknown>;
  change(report);
  return JSON.stringify(report);
};

test('a file that is not a tba-analyze export is refused', () => {
  renderWithTheme(<ReportImportDialog text={'{"hello":"world"}'} onClose={() => {}} />);

  expect(screen.getByText('This file is not a tba-analyze battle report.')).toBeTruthy();
});

test('an arena report is refused: only monster attacks are imported', () => {
  const arena = edited((report) => {
    report.type = 'arena';
    report.document = null;
  });
  renderWithTheme(<ReportImportDialog text={arena} onClose={() => {}} />);

  expect(screen.getByText('Only monster attack reports can be imported for now.')).toBeTruthy();
});

test('a report whose battle is not complete is refused', () => {
  const partial = edited((report) => {
    report.state = 'partial';
  });
  renderWithTheme(<ReportImportDialog text={partial} onClose={() => {}} />);

  expect(screen.getByText('This report has no complete battle yet. Try again later.')).toBeTruthy();
});

test('an unknown game data version still imports, with a banner', () => {
  const stale = edited((report) => {
    report.game_data = 'ffffffffffffffff';
  });
  renderWithTheme(<ReportImportDialog text={stale} onClose={() => {}} />);

  expect(screen.getByText('Leonidas 66, Cleopatra 100, Aurora 60')).toBeTruthy();
  expect(screen.getByText(/unit data may be out of date/i)).toBeTruthy();
});

const profile = () => selectActiveProfile(useStore.getState())!;
const setup = () => selectActiveSetup(useStore.getState())!;
const apply = () => {
  fireEvent.click(screen.getByRole('button', { name: 'Apply to my account' }));
};
const rosterOf = (entryIds: readonly string[]) =>
  entryIds.map((id) => profile().sources.captains.find((entry) => entry.id === id)!);

test('applying sets the target and an epic march, and rides the report captains in slot order', () => {
  renderWithTheme(<ReportImportDialog text={sample} onClose={() => {}} />);
  apply();

  expect(setup().marchType).toBe('epic');
  expect(setup().active.events).toEqual(['arachnes']);
  expect(
    rosterOf(setup().active.captains).map(({ captainId, level, star }) => ({ captainId, level, star })),
  ).toEqual([
    { captainId: 'leonidas', level: 66, star: 2 },
    { captainId: 'cleopatra', level: 100, star: 0 },
    { captainId: 'aurora', level: 60, star: 3 },
  ]);
});

test('a captain the account already owns is adapted, not added again', () => {
  updateSources(profile().id, (sources) => ({
    ...sources,
    captains: [{ id: 'mine', captainId: 'leonidas', level: 30, star: 0 }],
  }));
  renderWithTheme(<ReportImportDialog text={sample} onClose={() => {}} />);
  apply();

  const leonidas = profile().sources.captains.filter((entry) => entry.captainId === 'leonidas');
  expect(leonidas).toEqual([{ id: 'mine', captainId: 'leonidas', level: 66, star: 2 }]);
  expect(setup().active.captains[0]).toBe('mine');
});

test('a section the owner unticks is left alone', () => {
  renderWithTheme(<ReportImportDialog text={sample} onClose={() => {}} />);
  fireEvent.click(screen.getByRole('checkbox', { name: 'Captains' }));
  apply();

  expect(setup().marchType).toBe('epic');
  expect(setup().active.captains).toEqual([]);
  expect(profile().sources.captains).toEqual([]);
});

const artifactsOf = (entryIds: readonly string[]) =>
  entryIds.map((id) => profile().sources.artifacts.find((entry) => entry.id === id)!);

test('applying adds the artifacts Pyrrhic knows, with their level, star and random lines', () => {
  renderWithTheme(<ReportImportDialog text={sample} onClose={() => {}} />);
  apply();

  expect(
    artifactsOf(setup().active.artifacts).map(({ artifactId, level, star, lines }) => ({
      artifactId,
      level,
      star,
      lines,
    })),
  ).toEqual([
    {
      artifactId: 'ifrit-lords-belt',
      level: 10,
      star: '1.0',
      lines: [{ option: 'armyStrengthAndHealth', rarity: 'rare' }],
    },
    {
      artifactId: 'ghostflame-lantern',
      level: 23,
      star: '2.2',
      lines: [
        { option: 'marchSpeed', rarity: 'epic' },
        { option: 'armyStrength', rarity: 'epic' },
      ],
    },
  ]);
});

test('an artifact Pyrrhic has no table for is listed, not added', () => {
  renderWithTheme(<ReportImportDialog text={sample} onClose={() => {}} />);
  expect(screen.getByText('Chronoglyph: not in Pyrrhic’s artifact table')).toBeTruthy();

  apply();
  expect(profile().sources.artifacts).toHaveLength(2);
});

test('the dragon keeps its place and takes the army strength and health the report gives it', () => {
  updateSources(profile().id, (sources) => ({
    ...sources,
    dragon: { ...sources.dragon, strength: { ...sources.dragon.strength, army: 40 } },
  }));
  renderWithTheme(<ReportImportDialog text={sample} onClose={() => {}} />);
  expect(screen.getByText('Army strength 40 → 44, army health 0 → 44')).toBeTruthy();
  apply();

  expect(profile().sources.dragon.strength.army).toBe(44);
  expect(profile().sources.dragon.health.army).toBe(44);
  expect(setup().active.dragon).toBe(true);
});

const owned = (id: string, quality: 'poor' | 'uncommon' | 'rare') => ({
  id,
  equipmentId: 'guardsmens-courage',
  quality,
});

test('equipment is matched by what a piece gives, from the sets the account already owns', () => {
  updateSources(profile().id, (sources) => ({
    ...sources,
    equipment: [
      owned('u1', 'uncommon'),
      owned('u2', 'uncommon'),
      owned('u3', 'uncommon'),
      owned('u4', 'uncommon'),
      owned('u5', 'uncommon'),
      owned('r1', 'rare'),
      owned('p1', 'poor'),
      owned('p2', 'poor'),
      owned('p3', 'poor'),
    ],
  }));
  useStore.getState().updateActiveSetup((current) => ({ active: { ...current.active, equipment: ['u5'] } }));
  renderWithTheme(<ReportImportDialog text={sample} onClose={() => {}} />);
  expect(screen.getByText('7 of 8 pieces matched, 1 missing')).toBeTruthy();
  expect(screen.getAllByText(/^Not in your equipment: /)).toHaveLength(1);
  apply();

  const on = setup().active.equipment;
  // Four uncommon pieces, the one rare and two poor ones; the piece already on stays on.
  expect(on.filter((id) => id.startsWith('u'))).toHaveLength(4);
  expect(on).toContain('u5');
  expect(on.filter((id) => id.startsWith('r'))).toEqual(['r1']);
  expect(on.filter((id) => id.startsWith('p'))).toHaveLength(2);
  expect(on).toHaveLength(7);
});

test('a piece the account has no entry for is never added', () => {
  renderWithTheme(<ReportImportDialog text={sample} onClose={() => {}} />);
  expect(screen.getByText('0 of 8 pieces matched, 8 missing')).toBeTruthy();
  apply();

  expect(profile().sources.equipment).toEqual([]);
});

test('the Bonuses tab sets what the report gave each unit against what Pyrrhic gives it', async () => {
  renderWithTheme(<ReportImportDialog text={sample} onClose={() => {}} />);
  fireEvent.click(screen.getByRole('tab', { name: 'Bonuses' }));
  fireEvent.click(screen.getByRole('button', { name: /Ranged/ }));

  // Worked out from the report's own effects (counts, buffs and the epic-monster artifact line included).
  const row = await screen.findByRole('row', { name: /^Archer I / });
  expect(within(row).getByText('808.3%')).toBeTruthy();
  expect(within(row).getByText('174.0%')).toBeTruthy();
  expect(within(row).getByText('4.8%')).toBeTruthy();
});

test('a ready per-unit table in the export gives the Bonuses tab its exact values', async () => {
  const withTable = edited((report) => {
    (report.document as Record<string, unknown>).unit_stats = {
      '1': { strength: 900.5, health: 200.25, crit: 7.5 },
    };
  });
  renderWithTheme(<ReportImportDialog text={withTable} onClose={() => {}} />);
  fireEvent.click(screen.getByRole('tab', { name: 'Bonuses' }));
  fireEvent.click(screen.getByRole('button', { name: /Ranged/ }));

  const row = await screen.findByRole('row', { name: /^Archer I / });
  expect(within(row).getByText('900.5%')).toBeTruthy();
  expect(within(row).getByText('200.3%')).toBeTruthy();
  expect(within(row).getByText('7.5%')).toBeTruthy();
  // A unit the table leaves out keeps the values worked out from the effects.
  const other = await screen.findByRole('row', { name: /^Archer II / });
  expect(within(other).queryByText('900.5%')).toBeNull();
});

test('the Bonuses tab says how much strength only counts against an epic monster, and says nothing off an epic march', async () => {
  renderWithTheme(<ReportImportDialog text={sample} onClose={() => {}} />);
  fireEvent.click(screen.getByRole('tab', { name: 'Bonuses' }));
  fireEvent.click(screen.getByRole('button', { name: /Ranged/ }));
  const row = await screen.findByRole('row', { name: /^Archer I / });
  expect(within(row).getByText(/of it only against epic monsters/)).toBeTruthy();

  // Without the target section the march stays as the account has it: not an epic march.
  fireEvent.click(screen.getByRole('tab', { name: 'Adapt' }));
  fireEvent.click(screen.getByRole('checkbox', { name: 'Target and march type' }));
  fireEvent.click(screen.getByRole('tab', { name: 'Bonuses' }));
  expect(screen.queryByText(/of it only against epic monsters/)).toBeNull();
});

describe.each(PATHS)('the Battle order tab, %s path', (_name, kernel) => {
  beforeAll(() => {
    setKernel(kernel);
  });
  afterAll(() => {
    setKernel(KERNEL);
  });

  test('sets the report’s strike order beside the engine’s order for the adapted army, mercenaries in place', () => {
    renderWithTheme(<ReportImportDialog text={sample} onClose={() => {}} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Battle order' }));

    // The report's first round opens with the Battle Boar; the engine ranks our stacks by base damage, where the
    // Stone Gargoyle (22 marched) comes first. The march's mercenaries are ranked like every other unit: the
    // Knight, absent from the battle selection table, sits at the engine's position 20 and not past the rest.
    expect(screen.getByText('First difference at position 1: Battle Boar in the report, Stone Gargoyle in Pyrrhic')).toBeTruthy();
    expect(screen.getByRole('row', { name: /^1 Battle Boar Stone Gargoyle/ })).toBeTruthy();
    expect(screen.getByRole('row', { name: /^5 Emerald Dragon Emerald Dragon/ })).toBeTruthy();
    expect(screen.getByRole('row', { name: /^17 Epic Monster Hunter VI Archer III/ })).toBeTruthy();
    expect(screen.getByRole('row', { name: /^20 Knight Knight/ })).toBeTruthy();
  });

  test('a unit the report gives no count for keeps its report position, like a type with no sheet', () => {
    const uncounted = edited((report) => {
      const atom = (report.document as { entry: { AttackerAllies: { Atom: { UnitsWithLifetime: { UnitId: number; Count?: number }[] } }[] } })
        .entry.AttackerAllies[0]!.Atom;
      // 181 is the Battle Boar, the report's first striker.
      for (const unit of atom.UnitsWithLifetime) if (unit.UnitId === 181) delete unit.Count;
    });
    renderWithTheme(<ReportImportDialog text={uncounted} onClose={() => {}} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Battle order' }));

    expect(screen.getByRole('row', { name: /^1 Battle Boar Battle Boar/ })).toBeTruthy();
  });
});

test('applying raises each row’s highest unlocked tier to the highest the report fought with', () => {
  renderWithTheme(<ReportImportDialog text={sample} onClose={() => {}} />);
  expect(screen.getByText('Guardsmen III → IV, specialists I → II, monsters none → IV')).toBeTruthy();
  apply();

  expect(profile().troops.guardsmen).toEqual({ min: 1, max: 4 });
  expect(profile().troops.specialists).toEqual({ min: 1, max: 2 });
  expect(profile().troops.monsters).toEqual({ min: 1, max: 4 });
  expect(profile().troops.engineers).toBeNull();
});

test('a row already at or above the report’s tier is left alone, and the tier line stays quiet', () => {
  useStore.getState().updateProfile(profile().id, () => ({
    troops: {
      ...profile().troops,
      guardsmen: { min: 2, max: 5 },
      specialists: { min: 1, max: 2 },
      monsters: { min: 1, max: 4 },
    },
  }));
  renderWithTheme(<ReportImportDialog text={sample} onClose={() => {}} />);
  expect(screen.queryByText(/→ IV|→ II/)).toBeNull();
  apply();

  expect(profile().troops.guardsmen).toEqual({ min: 2, max: 5 });
});

test('unticking the tier ranges leaves the troops alone', () => {
  renderWithTheme(<ReportImportDialog text={sample} onClose={() => {}} />);
  fireEvent.click(screen.getByRole('checkbox', { name: 'Tier ranges' }));
  apply();

  expect(profile().troops.guardsmen).toEqual({ min: 1, max: 3 });
});

test('each Adapt section shows what it holds now and what Apply would make it, and writes nothing until Apply', () => {
  updateSources(profile().id, (sources) => ({
    ...sources,
    captains: [
      { id: 'a', captainId: 'leonidas', level: 30, star: 0 },
      { id: 'b', captainId: 'cleopatra', level: 90, star: 0 },
    ],
  }));
  const before = JSON.stringify([profile(), setup()]);
  renderWithTheme(<ReportImportDialog text={sample} onClose={() => {}} />);

  expect(screen.getByText(/^March \w+ → epic, event none → Arachne/)).toBeTruthy();
  expect(screen.getByText(/^Carrying none → Ifrit .*Belt 10, Ghostflame Lantern 23$/)).toBeTruthy();
  expect(screen.getByText('0 pieces worn → 0 pieces')).toBeTruthy();
  expect(screen.getByText('Army strength 0 → 44, army health 0 → 44')).toBeTruthy();
  expect(JSON.stringify([profile(), setup()])).toBe(before);
});

test('captain changes fold into one expandable summary line', () => {
  updateSources(profile().id, (sources) => ({
    ...sources,
    captains: [
      { id: 'a', captainId: 'leonidas', level: 30, star: 0 },
      { id: 'b', captainId: 'cleopatra', level: 90, star: 0 },
    ],
  }));
  renderWithTheme(<ReportImportDialog text={sample} onClose={() => {}} />);

  const line = screen.getByRole('button', { name: /3 captains change; riding none → Leonidas 66, Cleopatra 100, Aurora 60/ });
  expect(line.getAttribute('aria-expanded')).toBe('false');
  fireEvent.click(line);
  expect(screen.getByText('Leonidas: level 30 → 66, star 0 → 2')).toBeTruthy();
  expect(screen.getByText('Cleopatra: level 90 → 100')).toBeTruthy();
  expect(screen.getByText('Aurora: added at level 60')).toBeTruthy();
});

test('a random line that maps to no option is listed with its stats and its artifact', () => {
  const odd = edited((report) => {
    const names = (report.document as { names: { effects: Record<string, { values: { percent: number }[] }> } }).names;
    names.effects['509505']!.values[0]!.percent = 77;
  });
  renderWithTheme(<ReportImportDialog text={odd} onClose={() => {}} />);

  expect(screen.getByText('Ghostflame Lantern, random line 2: unit power +77% has no matching option')).toBeTruthy();
  expect(screen.queryByText(/Ifrit Lord's Belt, random line/)).toBeNull();
});

test('the unmatched pieces are named with their tier and slot', () => {
  renderWithTheme(<ReportImportDialog text={sample} onClose={() => {}} />);

  expect(screen.getByText('0 of 8 pieces matched, 8 missing')).toBeTruthy();
  expect(screen.getByText('Not in your equipment: Scale Helm of Valor, tier 4 (helm)')).toBeTruthy();
  expect(screen.getByText('Not in your equipment: Shining Royal Shield, tier 1 (shield)')).toBeTruthy();
});

test('B-53: undo takes back one applied section at a time, last first, and reads the account in between', () => {
  renderWithTheme(<ReportImportDialog text={sample} onClose={() => {}} />);
  for (const name of ['Target and march type', 'Equipment', 'Dragon', 'Tier ranges']) {
    fireEvent.click(screen.getByRole('checkbox', { name }));
  }
  apply();
  expect(profile().sources.captains.length).toBe(3);
  expect(profile().sources.artifacts.length).toBeGreaterThan(0);

  fireEvent.click(screen.getByRole('button', { name: 'Undo Artifacts' }));
  expect(profile().sources.artifacts).toEqual([]);
  expect(setup().active.artifacts).toEqual([]);
  expect(profile().sources.captains.length).toBe(3);
  expect(setup().active.captains.length).toBe(3);

  fireEvent.click(screen.getByRole('button', { name: 'Undo Captains' }));
  expect(profile().sources.captains).toEqual([]);
  expect(setup().active.captains).toEqual([]);
  expect(screen.queryByRole('button', { name: /^Undo/ })).toBeNull();
});

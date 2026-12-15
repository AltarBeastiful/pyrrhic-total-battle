// @vitest-environment jsdom
/**
 * B-47, B-57: importing a real battle report. The seam is the dialog: what it shows for a pyrrhic-v1 report and
 * what the account holds once the owner presses Apply. The sample is the 2026-12-15 Arachne's Swarm level 50
 * attack (a loss), trimmed to the fields the importer reads.
 */
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest';

import { signatureOf } from '@/report/equipment';
import { parseReport } from '@/report/parse';
import type { PlanKernel } from '@/engine/fast';
import { setKernel } from '@/engine/fast';
import { createPlanKernel } from '@/kernel/plan';

import { newRoot } from '@/state/defaults';
import { updateSources } from '@/state/actions/bonuses';
import { selectActiveProfile, selectActiveSetup, useStore } from '@/state/store';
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
  attacker?: { units: { unit_id: number; count_start: number }[] } | undefined;
  bonuses_by_unit: Record<string, { sources: { effect_id: number; pct: number }[] }>;
  steps?: unknown;
}
const edited = (change: (report: Doc) => void): string => {
  const report = JSON.parse(sample) as Doc;
  change(report);
  return JSON.stringify(report);
};
const open = (text: string) => renderWithTheme(<ReportImportDialog text={text} onClose={() => {}} />);

describe('refusals and the stale-data banner', () => {
  const REFUSAL = 'This file is not a battle report Pyrrhic reads.';

  test('a file that is not a report is refused', () => {
    open('{"hello":"world"}');
    expect(screen.getByText(REFUSAL)).toBeTruthy();
  });

  test('a file in the old document and names export is refused', () => {
    open('{"entry_id":"x","type":"attack","state":"complete","document":{"entry":{}},"names":{}}');
    expect(screen.getByText(REFUSAL)).toBeTruthy();
  });

  test('a pyrrhic-v1 file missing what the importer needs is refused', () => {
    open(edited((report) => delete report.attacker));
    expect(screen.getByText(REFUSAL)).toBeTruthy();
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
    expect(screen.getByRole('checkbox', { name: 'Captains' })).toBeTruthy();
    expect(screen.getByText(/unit data may be out of date/i)).toBeTruthy();
  });
});

const profile = () => selectActiveProfile(useStore.getState())!;
const setup = () => selectActiveSetup(useStore.getState())!;
const apply = () => {
  fireEvent.click(screen.getByRole('button', { name: /^Apply \d+ sections?$/ }));
};
const rosterOf = (entryIds: readonly string[]) =>
  entryIds.map((id) => profile().sources.captains.find((entry) => entry.id === id)!);

test('applying sets the target and an epic march, and rides the report captains in slot order', () => {
  open(sample);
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
  open(sample);
  apply();

  const leonidas = profile().sources.captains.filter((entry) => entry.captainId === 'leonidas');
  expect(leonidas).toEqual([{ id: 'mine', captainId: 'leonidas', level: 66, star: 2 }]);
  expect(setup().active.captains[0]).toBe('mine');
});

test('a section the owner unticks is left alone', () => {
  open(sample);
  fireEvent.click(screen.getByRole('checkbox', { name: 'Captains' }));
  apply();

  expect(setup().marchType).toBe('epic');
  expect(setup().active.captains).toEqual([]);
  expect(profile().sources.captains).toEqual([]);
});

const artifactsOf = (entryIds: readonly string[]) =>
  entryIds.map((id) => profile().sources.artifacts.find((entry) => entry.id === id)!);

test('applying adds the artifacts Pyrrhic knows, with their level, star and random lines', () => {
  open(sample);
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
        // Line 1 (march speed) reaches no unit, so the format does not state it.
        null,
        { option: 'armyStrength', rarity: 'epic' },
      ],
    },
  ]);
});

test('an artifact Pyrrhic has no table for is listed, not added', () => {
  open(sample);
  expect(screen.getByLabelText('Chronoglyph: not in Pyrrhic’s artifact table')).toBeTruthy();

  apply();
  expect(profile().sources.artifacts).toHaveLength(2);
});

test('the dragon is not stated by the format: the Adapt tab has no Dragon line, and Apply leaves the dragon alone', () => {
  const before = JSON.stringify(profile().sources.dragon);
  open(sample);
  expect(screen.queryByRole('checkbox', { name: 'Dragon' })).toBeNull();
  expect(screen.queryByText(/^Army strength /)).toBeNull();
  apply();

  expect(JSON.stringify(profile().sources.dragon)).toBe(before);
  expect(setup().active.dragon).toBe(false);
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
  open(sample);
  // The two hammers and the arbalest are in no set the account owns.
  expect(screen.getByText('5/8')).toBeTruthy();
  expect(screen.getByLabelText('5 of 8 pieces matched, 3 missing')).toBeTruthy();
  expect(screen.getAllByLabelText(/^Not in your equipment: /)).toHaveLength(3);
  expect(screen.queryByText(/pieces matched/)).toBeNull();
  apply();

  const on = setup().active.equipment;
  // Two uncommon pieces (the one already on stays on), the one rare and two poor ones.
  expect(on.filter((id) => id.startsWith('u'))).toHaveLength(2);
  expect(on).toContain('u5');
  expect(on.filter((id) => id.startsWith('r'))).toEqual(['r1']);
  expect(on.filter((id) => id.startsWith('p'))).toHaveLength(2);
  expect(on).toHaveLength(5);
});

test('a piece the account has no entry for is never added', () => {
  open(sample);
  expect(screen.getByLabelText('0 of 8 pieces matched, 8 missing')).toBeTruthy();
  apply();

  expect(profile().sources.equipment).toEqual([]);
});

test('a Bonuses bar is Pyrrhic as a share of the report, so the gap can be read', () => {
  open(sample);
  fireEvent.click(screen.getByRole('tab', { name: /Bonuses/ }));
  const bars = [...document.querySelectorAll('[data-share]')];
  expect(bars.length).toBeGreaterThan(0);
  const shares = bars.map((bar) => Number(bar.getAttribute('data-share')));
  for (const share of shares) expect(share).toBeLessThanOrEqual(100);
  expect(new Set(shares).size).toBeGreaterThan(1);
});

test('the Bonuses tab opens on two totals and a card per group', () => {
  open(sample);
  fireEvent.click(screen.getByRole('tab', { name: /Bonuses/ }));

  const cards = [...document.querySelectorAll('[data-group]')].map((card) => card.getAttribute('data-group'));
  expect(cards.length).toBeGreaterThan(0);
  expect(document.querySelectorAll('[data-gap-level]').length).toBeGreaterThan(2);
  // A flat group is one collapsed line and does not open.
  for (const flat of document.querySelectorAll('[data-group][data-flat]'))
    expect(flat.querySelector('button')).toBeNull();
});

test('a group opens onto its units, each with a tier pill and a strength and a health chip', async () => {
  open(sample);
  fireEvent.click(screen.getByRole('tab', { name: /Bonuses/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Guardsmen' }));

  // Archer I as the report states it: strength 439.75 plus 257 against epic monsters, health 112.5.
  const unit = await screen.findByRole('listitem', { name: /^Archer I, ARC I/ });
  expect(within(unit).getByText('ARC')).toBeTruthy();
  expect(within(unit).getByText('I')).toBeTruthy();
  expect(unit.querySelectorAll('[data-gap-level]')).toHaveLength(2);
});

test('the epic share sits inside the strength figure on an epic march and is gone off one', async () => {
  open(sample);
  fireEvent.click(screen.getByRole('tab', { name: /Bonuses/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Guardsmen' }));
  const unit = await screen.findByRole('listitem', { name: /^Archer I, ARC I/ });
  // The report's own share beside Pyrrhic's: 257 against epic monsters in the report.
  expect(
    within(unit).getByRole('img', {
      name: /report 257\.0%, Pyrrhic \d+\.\d% of it only against epic monsters/,
    }),
  ).toBeTruthy();

  // Without the target section the march stays as the account has it: not an epic march.
  fireEvent.click(screen.getByRole('tab', { name: /Adapt/ }));
  fireEvent.click(screen.getByRole('checkbox', { name: 'Target and march type' }));
  fireEvent.click(screen.getByRole('tab', { name: /Bonuses/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Guardsmen' }));
  expect(screen.queryByRole('img', { name: /of it only against epic monsters/ })).toBeNull();
});

describe.each(PATHS)('the Battle order tab, %s path', (_name, kernel) => {
  beforeAll(() => {
    setKernel(kernel);
  });
  afterAll(() => {
    setKernel(KERNEL);
  });

  test('sets the report’s strike order beside the engine’s order for the adapted army, mercenaries in place', () => {
    open(sample);
    fireEvent.click(screen.getByRole('tab', { name: /Battle order/ }));

    // The report's first round opens with the Battle Boar; the engine ranks our stacks by base damage, where the
    // Swordsman I comes first. The march's mercenaries are ranked like every other unit: the Knight, absent from
    // the battle selection table, sits at the engine's position 20 and not past the rest.
    expect(
      screen.getByText('First difference at position 1: Battle Boar in the report, Swordsman I in Pyrrhic'),
    ).toBeTruthy();
    expect(screen.getByRole('row', { name: /^1 Battle Boar Swordsman I/ })).toBeTruthy();
    expect(screen.getByRole('row', { name: /^5 Emerald Dragon Emerald Dragon/ })).toBeTruthy();
    expect(screen.getByRole('row', { name: /^17 Epic Monster Hunter VI Archer III/ })).toBeTruthy();
    expect(screen.getByRole('row', { name: /^20 Knight Knight/ })).toBeTruthy();
  });

  test('a unit the report gives no count for keeps its report position, like a type with no sheet', () => {
    // 181 is the Battle Boar, the report's first striker.
    const uncounted = edited((report) => {
      for (const unit of report.attacker!.units) if (unit.unit_id === 181) unit.count_start = 0;
    });
    open(uncounted);
    fireEvent.click(screen.getByRole('tab', { name: /Battle order/ }));

    expect(screen.getByRole('row', { name: /^1 Battle Boar Battle Boar/ })).toBeTruthy();
  });
});

test('applying raises each row’s highest unlocked tier to the highest the report fought with', () => {
  open(sample);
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
  open(sample);
  expect(screen.queryByText(/→ IV|→ II/)).toBeNull();
  apply();

  expect(profile().troops.guardsmen).toEqual({ min: 2, max: 5 });
});

test('unticking the tier ranges leaves the troops alone', () => {
  open(sample);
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
  open(sample);

  expect(screen.getByText(/^March \w+ → epic, event none → Arachne/)).toBeTruthy();
  expect(screen.getByText(/^Carrying none → Ifrit .*Belt 10, Ghostflame Lantern 23$/)).toBeTruthy();
  expect(screen.getByText('0 pieces worn → 0 pieces')).toBeTruthy();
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
  open(sample);

  const line = screen.getByRole('button', {
    name: /3 captains change; riding none → Leonidas 66, Cleopatra 100, Aurora 60/,
  });
  expect(line.getAttribute('aria-expanded')).toBe('false');
  fireEvent.click(line);
  expect(screen.getByText('Leonidas: level 30 → 66, star 0 → 2')).toBeTruthy();
  expect(screen.getByText('Cleopatra: level 90 → 100')).toBeTruthy();
  expect(screen.getByText('Aurora: added at level 60')).toBeTruthy();
});

test('a random line that maps to no option is listed with its stats and its artifact', () => {
  const odd = edited((report) => {
    for (const bonus of Object.values(report.bonuses_by_unit))
      for (const source of bonus.sources) if (source.effect_id === 509505) source.pct = 77;
  });
  open(odd);

  expect(
    screen.getByLabelText('Ghostflame Lantern, random line 2: unit power +77% has no matching option'),
  ).toBeTruthy();
  expect(screen.queryByText(/Ifrit Lord's Belt, random line/)).toBeNull();
});

test('the pieces that match nothing are listed with the report slot', () => {
  open(sample);

  expect(screen.getByText('0/8')).toBeTruthy();
  expect(screen.getByLabelText('0 of 8 pieces matched, 8 missing')).toBeTruthy();
  expect(screen.getAllByLabelText(/^Not in your equipment: /)).toHaveLength(8);
  expect(
    screen.getByLabelText('Not in your equipment: Valiant Light Cuirass, tier 3 (Aurora, slot 260)'),
  ).toBeTruthy();
  expect(
    screen.getByLabelText('Not in your equipment: Scale Helm of Valor, tier 4 (Cleopatra, slot 324)'),
  ).toBeTruthy();
  expect(
    screen.getByLabelText('Not in your equipment: Roaring Light Manuscript, tier 1 (Leonidas, slot 421)'),
  ).toBeTruthy();
  expect(screen.queryByText(/^Not in your equipment/)).toBeNull();
});

test('Adapt does not repeat the target and captains the section cards already show', () => {
  open(sample);
  expect(screen.queryByText('Target')).toBeNull();
  expect(screen.queryByText('Captains', { selector: 'span' })).toBeNull();
  expect(screen.getByRole('checkbox', { name: 'Captains' })).toBeTruthy();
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

test('B-53: undo takes back one applied section at a time, last first, and reads the account in between', () => {
  open(sample);
  for (const name of ['Target and march type', 'Equipment', 'Tier ranges']) {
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

describe('B-59: only Adapt looks like an action', () => {
  test('the footer button counts the ticked sections and goes quiet at none', () => {
    open(sample);
    expect(screen.getByRole('button', { name: 'Apply 5 sections' })).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Captains' }));
    expect(screen.getByRole('button', { name: 'Apply 4 sections' })).toBeTruthy();
    for (const name of ['Artifacts', 'Equipment', 'Target and march type']) {
      fireEvent.click(screen.getByRole('checkbox', { name }));
    }
    expect(screen.getByRole('button', { name: 'Apply 1 section' })).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Tier ranges' }));
    expect(screen.getByRole('button', { name: 'Apply 0 sections' }).hasAttribute('disabled')).toBe(true);
  });

  test('the two checks wear the read-only eye with an accessible name, Adapt does not', () => {
    open(sample);
    const eyes = (tab: string) =>
      within(screen.getByRole('tab', { name: new RegExp(tab) })).queryAllByRole('img', { name: 'Read only' });
    expect(eyes('Adapt')).toHaveLength(0);
    expect(eyes('Bonuses')).toHaveLength(1);
    expect(eyes('Battle order')).toHaveLength(1);
  });

  test('on a check the footer holds Back to Adapt only: no Apply, no sentence', () => {
    open(sample);
    fireEvent.click(screen.getByRole('tab', { name: /Bonuses/ }));
    expect(screen.queryByRole('button', { name: /^Apply/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Back to Adapt' }));
    expect(screen.getByRole('button', { name: 'Apply 5 sections' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Back to Adapt' })).toBeNull();
  });
});

// @vitest-environment jsdom
/**
 * B-47, B-57: importing a real battle report. The seam is the dialog: what it shows for a pyrrhic-v1 report and
 * what the account holds once the owner presses Apply. The sample is the 2026-12-15 Arachne's Swarm level 50
 * attack (a loss), trimmed to the fields the importer reads.
 */
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';

import { signatureOf } from '@/report/equipment';
import { parseReport } from '@/report/parse';
import { newRoot } from '@/state/defaults';
import { updateSources } from '@/state/actions/bonuses';
import { selectActiveProfile, selectActiveSetup, useStore } from '@/state/store';
import { renderWithTheme } from '@/ui/kit/testRender';

import sample from '../../report/fixtures/pyrrhic-v1-arachne-loss.json?raw';
import full from '../../report/fixtures/pyrrhic-v1-arachne-full.json?raw';
import { ReportImportDialog } from './ReportImportDialog';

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

test('the dragon is its level and grade: Apply sets them, switches the dragon on and types no army line', () => {
  open(sample);
  expect(screen.getByRole('checkbox', { name: 'Dragon' })).toBeTruthy();
  apply();

  expect(profile().sources.dragon).toMatchObject({ level: 96, grade: 3, strength: {}, health: {} });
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

test('the Bonuses tab has no minus sign and every chip is a share with an arrow and a level', () => {
  open(sample);
  fireEvent.click(screen.getByRole('tab', { name: /Bonuses/ }));
  const panel = screen.getByRole('tabpanel');
  expect(panel.textContent).not.toMatch(/[−-]\s?\d/);
  const chips = [...panel.querySelectorAll('[data-share-text]')];
  expect(chips.length).toBeGreaterThan(4);
  for (const chip of chips) expect(chip.getAttribute('data-share-text')).toMatch(/^\d+(\.\d)? %$/);
  // The group rows carry no raw figures (they wait in a tooltip); the legend appears once.
  for (const row of panel.querySelectorAll('[data-group] button')) expect(row.textContent).not.toMatch(/→/);
  expect(panel.querySelectorAll('[data-legend]')).toHaveLength(1);
});

test('the sample reads as shares: tiles 56 % strength, 100 % epic and 91 % health', () => {
  open(sample);
  fireEvent.click(screen.getByRole('tab', { name: /Bonuses/ }));
  const panel = screen.getByRole('tabpanel');
  const tiles = [...panel.querySelectorAll('[data-gap-level]')].filter(
    (node) => node.tagName === 'DIV' && node.className.includes('Paper'),
  );
  expect(
    tiles.map((tile) => tile.querySelector('[data-share-text]')!.getAttribute('data-share-text')),
  ).toEqual(['56 %', '100 %', '91 %']);
  const guardsmen = panel.querySelector('[data-group="guardsmen"]')!;
  expect(
    [...guardsmen.querySelectorAll(':scope > button [data-share-text]')].map((chip) =>
      chip.getAttribute('data-share-text'),
    ),
  ).toEqual(['53 %', '100 %', '82 %']);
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

test('a group opens onto merged lines: identical units share one line with a tier range', async () => {
  open(sample);
  fireEvent.click(screen.getByRole('tab', { name: /Bonuses/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Guardsmen' }));

  const lines = await screen.findAllByRole('listitem', { name: /^(ARC|RD|SP) I II III IV/ });
  expect(lines).toHaveLength(3);
  const unit = lines[0]!;
  expect(within(unit).getByText(/^(ARC|RD|SP)$/)).toBeTruthy();
  expect(unit.getAttribute('data-tiers')).toBe('1,2,3,4');
  expect(unit.querySelectorAll('[data-gap-level]')).toHaveLength(3);
});

const openBonuses = (text: string) => {
  open(text);
  fireEvent.click(screen.getByRole('tab', { name: /Bonuses/ }));
  return screen.getByRole('tabpanel');
};
const tileShares = (panel: HTMLElement) =>
  [...panel.querySelectorAll('[data-tile]')].map((tile) => [
    tile.getAttribute('data-tile'),
    tile.querySelector('[data-share-text]')!.getAttribute('data-share-text'),
  ]);
const EPIC = 'strength against epic monsters';

test('B-69: plain strength and epic strength each have a tile, a group line and a unit chip', async () => {
  const panel = openBonuses(sample);
  expect(tileShares(panel).map(([metric]) => metric)).toEqual(['strength', 'epic', 'health']);
  const guardsmen = panel.querySelector<HTMLElement>('[data-group="guardsmen"]')!;
  expect(
    [...guardsmen.querySelectorAll(':scope > button [data-metric]')].map((n) =>
      n.getAttribute('data-metric'),
    ),
  ).toEqual(['strength', 'epic', 'health']);
  expect(within(guardsmen).getAllByRole('img', { name: EPIC }).length).toBeGreaterThan(0);
  fireEvent.click(screen.getByRole('button', { name: 'Guardsmen' }));
  const unit = await screen.findByRole('listitem', { name: /^RD I II III IV/ });
  expect(unit.querySelectorAll('[data-gap-level]')).toHaveLength(3);
});

test('B-69: a unit tooltip gives the report\u2019s plain strength and its epic strength apart', async () => {
  openBonuses(sample);
  fireEvent.click(screen.getByRole('button', { name: 'Guardsmen' }));
  const unit = await screen.findByRole('listitem', { name: /^RD I II III IV/ });
  fireEvent.mouseEnter(unit.querySelector('[data-metric="strength"]')!);
  expect((await screen.findByRole('tooltip')).textContent).toMatch(/439\.8% →/);
  fireEvent.mouseLeave(unit.querySelector('[data-metric="strength"]')!);
  fireEvent.mouseEnter(unit.querySelector('[data-metric="epic"]')!);
  await waitFor(() => {
    expect(screen.getByRole('tooltip').textContent).toMatch(/257\.0% →/);
  });
});

test('B-69: unticking the target and march type leaves the epic figures as they are', () => {
  const epicTile = () => tileShares(screen.getByRole('tabpanel')).find(([metric]) => metric === 'epic');
  updateSources(profile().id, (sources) => ({
    ...sources,
    captains: [{ id: 'a', captainId: 'leonidas', level: 66, star: 2 }],
  }));
  openBonuses(sample);
  const before = epicTile();
  fireEvent.click(screen.getByRole('tab', { name: /Adapt/ }));
  fireEvent.click(screen.getByRole('checkbox', { name: 'Target and march type' }));
  fireEvent.click(screen.getByRole('tab', { name: /Bonuses/ }));
  expect(setup().marchType).not.toBe('epic');
  expect(epicTile()).toEqual(before);
});

test('B-69: a report on a target that is no epic monster shows no epic metric', () => {
  const panel = openBonuses(
    edited((report) => ((report.meta.target as { name: string }).name = 'Troll Camp')),
  );
  expect(tileShares(panel).map(([metric]) => metric)).toEqual(['strength', 'health']);
  expect(panel.querySelector('[data-metric="epic"]')).toBeNull();
  expect(within(panel).queryByRole('img', { name: EPIC })).toBeNull();
});

test('B-70: the figures by source, with a dash and a warning for the side that has nothing', () => {
  const panel = openBonuses(full);
  const table = within(panel).getByRole('table', { name: 'By source' });
  expect([...table.querySelectorAll('tbody')].map((body) => body.getAttribute('data-category'))).toEqual([
    'captains',
    'artifacts',
    'equipment',
    'research',
    'other',
  ]);
  expect(within(table).getByRole('columnheader', { name: 'Report' })).toBeTruthy();
  expect(within(table).getByRole('columnheader', { name: 'Pyrrhic' })).toBeTruthy();
  // A fresh account has no research; the report names no VIP, clan or title.
  const research = table.querySelector<HTMLElement>('tbody[data-category="research"]')!;
  expect(within(research).getAllByRole('img', { name: 'Not in Pyrrhic' })).toHaveLength(2);
  const other = table.querySelector<HTMLElement>('tbody[data-category="other"]')!;
  expect(within(other).getAllByRole('img', { name: 'Not in the report' })).toHaveLength(2);
  expect(table.textContent).not.toMatch(/(^|[^\d.])0(\.0)?%/);
});

test('B-70: a source row opens onto the entry names', () => {
  const panel = openBonuses(full);
  expect(panel.textContent).not.toContain('Cleopatra, level 100');
  fireEvent.click(within(panel).getByRole('button', { name: 'Captains' }));
  expect(panel.textContent).toContain('Cleopatra, level 100');
});

test('applying raises each row’s highest unlocked tier to the highest the report fought with', () => {
  open(sample);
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
  expect(within(row('Tier ranges')).getByRole('img', { name: 'Nothing to change' })).toBeTruthy();
  apply();

  expect(profile().troops.guardsmen).toEqual({ min: 2, max: 5 });
});

test('unticking the tier ranges leaves the troops alone', () => {
  open(sample);
  fireEvent.click(screen.getByRole('checkbox', { name: 'Tier ranges' }));
  apply();

  expect(profile().troops.guardsmen).toEqual({ min: 1, max: 3 });
});

const row = (name: string): HTMLElement => screen.getByRole('group', { name });
const changeRows = (name: string) => within(row(name)).queryAllByRole('listitem');

test('B-67: on a fresh profile the sections that change carry a count chip and a checkbox, the one that matches is a check row', () => {
  const before = JSON.stringify([profile(), setup()]);
  open(sample);

  for (const name of ['Target and march type', 'Captains', 'Artifacts', 'Dragon', 'Tier ranges'])
    expect(screen.getByRole('checkbox', { name })).toBeTruthy();
  expect(within(row('Captains')).getByLabelText('3 changes')).toBeTruthy();
  expect(within(row('Target and march type')).getByLabelText('2 changes')).toBeTruthy();
  expect(within(row('Tier ranges')).getByLabelText('3 changes')).toBeTruthy();
  // Equipment: nothing in the sample matches the empty account, so it cannot match (B-68), not a check.
  expect(screen.queryByRole('checkbox', { name: 'Equipment' })).toBeNull();
  expect(within(row('Equipment')).queryByRole('img', { name: 'Nothing to change' })).toBeNull();
  expect(within(row('Equipment')).getByRole('img', { name: 'Cannot match' })).toBeTruthy();
  expect(within(row('Equipment')).getByText('0/8')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Apply 5 sections' })).toBeTruthy();
  expect(JSON.stringify([profile(), setup()])).toBe(before);
});

test('B-67: sections with changes come first, the check rows after', () => {
  open(sample);
  const names = screen.getAllByRole('group').map((group) => group.getAttribute('aria-label'));
  expect(names).toEqual([
    'Target and march type',
    'Captains',
    'Artifacts',
    'Dragon',
    'Tier ranges',
    'Equipment',
  ]);
});

test('B-67: a changed section lists only the items that change, as now and after', () => {
  updateSources(profile().id, (sources) => ({
    ...sources,
    captains: [
      { id: 'a', captainId: 'leonidas', level: 66, star: 2 },
      { id: 'b', captainId: 'cleopatra', level: 90, star: 0 },
    ],
  }));
  open(sample);

  // Leonidas already matches: not listed, and not counted.
  expect(within(row('Captains')).getByLabelText('3 changes')).toBeTruthy();
  const items = changeRows('Captains');
  expect(items.map((item) => item.getAttribute('aria-label'))).toEqual([
    'Cleopatra: level 90 to level 100',
    'Aurora: none to level 60, star 3',
    'Riding: none to Leonidas, Cleopatra, Aurora',
  ]);
  expect(within(items[0]!).getByText('Lv 90')).toBeTruthy();
  expect(within(items[0]!).getByText('Lv 100')).toBeTruthy();
  expect(screen.queryByLabelText(/^Leonidas: /)).toBeNull();

  const tiers = changeRows('Tier ranges').map((item) => item.getAttribute('aria-label'));
  expect(tiers).toEqual([
    'Guardsmen: tier III to tier IV',
    'Specialists: tier I to tier II',
    'Monsters: none to tier IV',
  ]);
});

test('B-67: after Apply every section matches: check rows, no checkbox, one check state, Apply disabled', () => {
  open(sample);
  apply();

  expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
  expect(screen.queryAllByRole('listitem')).toHaveLength(0);
  expect(screen.queryByText(/→/)).toBeNull();
  expect(screen.getAllByRole('img', { name: 'Nothing to change' }).length).toBeGreaterThanOrEqual(3);
  // Equipment is still short of the report: the top state is the warning, never the check.
  expect(screen.queryByRole('status', { name: 'Nothing to change' })).toBeNull();
  expect(screen.getByRole('status', { name: 'Some items cannot match' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Apply 0 sections' }).hasAttribute('disabled')).toBe(true);
});

test('B-67: an unticked section is not counted, and a section with no change is never counted', () => {
  open(sample);
  fireEvent.click(screen.getByRole('checkbox', { name: 'Captains' }));
  expect(screen.getByRole('button', { name: 'Apply 4 sections' })).toBeTruthy();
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
  for (const name of ['Target and march type', 'Tier ranges', 'Dragon']) {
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
    for (const name of ['Artifacts', 'Target and march type', 'Dragon']) {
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

test('B-68: three states: changes, matches and cannot match are drawn apart', () => {
  open(sample);
  // Cannot match: warning icon, no checkbox, the n/m chip and its pills, not counted by Apply.
  const equipment = row('Equipment');
  expect(within(equipment).getByRole('img', { name: 'Cannot match' })).toBeTruthy();
  expect(within(equipment).queryByRole('checkbox')).toBeNull();
  expect(within(equipment).getByLabelText('0 of 8 pieces matched, 8 missing')).toBeTruthy();
  expect(within(equipment).getAllByLabelText(/^Not in your equipment: /)).toHaveLength(8);
  expect(screen.getByRole('button', { name: 'Apply 5 sections' })).toBeTruthy();
  // Changes keep their checkbox; matches are the check rows.
  expect(screen.getByRole('checkbox', { name: 'Captains' })).toBeTruthy();
  apply();
  expect(within(row('Captains')).getByRole('img', { name: 'Nothing to change' })).toBeTruthy();
  expect(within(row('Equipment')).getByRole('img', { name: 'Cannot match' })).toBeTruthy();
});

test('B-68: the artifact lines Pyrrhic cannot take sit on the Artifacts row, never free-floating', () => {
  const odd = edited((report) => {
    for (const bonus of Object.values(report.bonuses_by_unit))
      for (const source of bonus.sources) if (source.effect_id === 509505) source.pct = 77;
  });
  open(odd);
  const lines = screen.getByLabelText(/^\d+ artifact lines Pyrrhic cannot take$/);
  expect(within(row('Artifacts')).getByLabelText(/^\d+ artifact lines Pyrrhic cannot take$/)).toBe(lines);
  // After Apply the section matches except for that line: it is a cannot-match row that keeps the chip.
  apply();
  expect(within(row('Artifacts')).getByLabelText(/^\d+ artifact lines Pyrrhic cannot take$/)).toBeTruthy();
  expect(within(row('Artifacts')).getByRole('img', { name: 'Cannot match' })).toBeTruthy();
});

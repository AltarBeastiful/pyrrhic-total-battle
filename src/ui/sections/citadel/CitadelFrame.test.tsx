// @vitest-environment jsdom
/**
 * B-99: the citadel page in the calculator's frame, checked as a player meets it: by role and by name, through the
 * real `Shell`. The army is invented.
 */
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test } from 'vitest';

import { newProfile, newRoot } from '@/state/defaults';
import { selectActiveProfile, useStore } from '@/state/store';
import { ThemeHarness } from '@/ui/kit/testRender';
import { DESKTOP_BAR } from '@/ui/shell/command';
import { Shell } from '@/ui/shell/Shell';
import { TWO_PANES } from '@/ui/shell/useMediaQuery';
import { useUiStore } from '@/ui/uiStore';

import { useCitadelStore } from './citadelStore';

const realMatchMedia = window.matchMedia;

function desktop(wide = true): void {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (media: string) => ({
      media,
      matches: media === '(min-width: 40em)' || (wide && (media === TWO_PANES || media === DESKTOP_BAR)),
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false,
    }),
  });
}

function seed(engineers: boolean): void {
  const root = newRoot();
  const profile = newProfile('citadel');
  profile.troops = {
    ...profile.troops,
    guardsmen: { min: 1, max: 3 },
    specialists: null,
    engineers: engineers ? { min: 1, max: 3 } : null,
    monsters: null,
  };
  profile.setups[0]!.housing = { leadership: 40_000, authority: 0, dominance: 0 };
  root.profiles = [profile];
  root.activeProfileId = profile.id;
  useStore.setState({ doc: root });
}

const show = (wide = true): void => {
  desktop(wide);
  useUiStore.setState({ page: 'citadel' });
  render(
    <ThemeHarness>
      <Shell />
    </ThemeHarness>,
  );
};

beforeEach(() => {
  useCitadelStore.getState().reset();
});

afterEach(() => {
  cleanup();
  useUiStore.setState({ page: 'calculator' });
  Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: realMatchMedia });
});

test('pick a citadel, plan, read the choices and the fight', { timeout: 60_000 }, async () => {
  seed(true);
  show();
  const user = userEvent.setup();

  const picker = await screen.findByRole('radiogroup', { name: 'Citadel' });
  await user.click(within(picker).getByRole('radio', { name: 'Elven 15' }));
  expect(selectActiveProfile(useStore.getState())?.citadel.citadelId).toBe('elven-15');
  await user.click(within(picker).getByRole('radio', { name: 'Elven 10' }));
  const enemies = screen.getByRole('region', { name: 'Enemy squads' });
  expect(within(enemies).getByText('Pegasus Rider')).toBeTruthy();

  await user.click(screen.getByRole('button', { name: 'Generate attack' }));

  const answer = await screen.findByRole('region', { name: 'Attack' }, { timeout: 30_000 });
  expect(await within(answer).findByText('Silver to recover', {}, { timeout: 30_000 })).toBeTruthy();
  // The march summary's own shape: what is lost in the figures, the pools as pills, the counts to copy.
  expect(within(answer).getByText('Units lost')).toBeTruthy();
  expect(within(answer).getByRole('group', { name: 'Leadership stacks' })).toBeTruthy();
  expect(within(answer).getByRole('button', { name: 'Copy all counts' })).toBeTruthy();

  // The march's one view choice on the pools.
  await user.click(within(answer).getByRole('checkbox', { name: 'Order by health' }));
  expect(within(answer).getByRole('checkbox', { name: 'Order by health' })).toHaveProperty('checked', true);

  // A stack's own loss is in its details.
  await user.click(within(answer).getAllByRole('button', { name: /^Details: / })[0]!);
  const sheet = await screen.findByRole('dialog');
  expect(within(sheet).getByText(/at most .* lost/i)).toBeTruthy();
  expect(within(sheet).queryByRole('button', { name: 'Leave out' })).toBeNull();
  await user.keyboard('{Escape}');

  await user.click(within(answer).getByRole('button', { name: /^Details The/ }));
  // Every fight the price covers can be read: either side first, at full strength or 5 % down.
  expect(await within(answer).findByRole('radiogroup', { name: 'Your strength' })).toBeTruthy();
  await user.click(within(answer).getByRole('button', { name: /^Raw journal/ }));
  expect(await within(answer).findByRole('table')).toBeTruthy();

  // Another citadel: the army planned for the last one is not offered against it.
  await user.click(within(picker).getByRole('radio', { name: 'Elven 15' }));
  expect(within(answer).queryByRole('group', { name: 'Leadership stacks' })).toBeNull();
  expect(within(answer).getByText('Generate to plan the attack.')).toBeTruthy();
});

test('without engineers it says the walls are why', { timeout: 30_000 }, async () => {
  seed(false);
  show();
  const user = userEvent.setup();

  await user.click(await screen.findByRole('button', { name: 'Generate attack' }));

  expect(await screen.findByRole('alert')).toHaveProperty(
    'textContent',
    expect.stringMatching(/No engineers/),
  );
});

test('the Bonuses card offers nothing a citadel does not count', async () => {
  seed(true);
  const root = useStore.getState().doc;
  const profile = root.profiles[0]!;
  profile.setups[0]!.active.dragon = true;
  profile.sources.dragon = { health: { army: 50 }, strength: { army: 50 } };
  show();

  const bonuses = await screen.findByRole('region', { name: 'Bonuses' });
  expect(within(bonuses).getByRole('checkbox', { name: /Attila/ })).toBeTruthy();
  expect(within(bonuses).queryByRole('checkbox', { name: /Dragon/ })).toBeNull();
  expect(within(bonuses).queryByRole('checkbox', { name: /Amanitore/ })).toBeNull();
  expect(within(bonuses).queryByRole('checkbox', { name: /Ragnarok/ })).toBeNull();
  // The total is the plan's: the Dragon that is switched on for marches is not in it.
  expect(within(bonuses).queryByText('50 %')).toBeNull();
});

test('on a phone the sheet keeps Generate with the answer', { timeout: 60_000 }, async () => {
  seed(true);
  show(false);
  const user = userEvent.setup();

  await user.click(await screen.findByRole('button', { name: 'Generate attack' }));

  const sheet = await screen.findByRole('dialog', {}, { timeout: 30_000 });
  expect(await within(sheet).findByText('Silver to recover')).toBeTruthy();
  expect(within(sheet).getByRole('button', { name: 'Generate attack' })).toBeTruthy();
});

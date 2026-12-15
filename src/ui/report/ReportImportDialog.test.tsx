// @vitest-environment jsdom
/**
 * B-47: importing a real battle report. The seam is the dialog: what it shows for a tba-analyze export and
 * what the account holds once the owner presses Apply. The sample is the 2026-12-15 Arachne's Swarm level 50
 * attack (a loss), trimmed to the fields the importer reads.
 */
import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, test } from 'vitest';

import { newRoot } from '@/state/defaults';
import { useStore } from '@/state/store';
import { renderWithTheme } from '@/ui/kit/testRender';

import sample from '../../report/fixtures/arachne-loss.json?raw';
import { ReportImportDialog } from './ReportImportDialog';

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

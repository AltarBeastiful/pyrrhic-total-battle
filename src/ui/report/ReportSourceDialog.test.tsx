// @vitest-environment jsdom
/**
 * B-56: the report source dialog. A URL that fetches hands its text on exactly as a dropped file does; a
 * blocked fetch says so and keeps the file picker in view. `fetch` is always stubbed: no real network, no
 * real report URL.
 */
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

import { renderWithTheme } from '@/ui/kit/testRender';

import { BLOCKED, ReportSourceDialog } from './ReportSourceDialog';

const URL_FOR_TEST = 'https://reports.example.test/r/abc';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const enterUrl = (): void => {
  fireEvent.change(screen.getByLabelText('Report URL'), { target: { value: URL_FOR_TEST } });
  fireEvent.click(screen.getByRole('button', { name: 'Fetch' }));
};

test('a URL that fetches passes its text on and closes', async () => {
  const fetchStub = vi.fn().mockResolvedValue({ ok: true, text: () => Promise.resolve('{"report":1}') });
  vi.stubGlobal('fetch', fetchStub);
  const onText = vi.fn();
  const onClose = vi.fn();
  renderWithTheme(<ReportSourceDialog opened onText={onText} onClose={onClose} />);

  enterUrl();

  await waitFor(() => {
    expect(onText).toHaveBeenCalledWith('{"report":1}');
  });
  expect(fetchStub).toHaveBeenCalledWith(URL_FOR_TEST);
  expect(onClose).toHaveBeenCalled();
});

test('a blocked fetch shows the fallback and keeps the file picker in view', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
  const onText = vi.fn();
  renderWithTheme(<ReportSourceDialog opened onText={onText} onClose={() => {}} />);

  enterUrl();

  expect(await screen.findByText(BLOCKED)).toBeTruthy();
  expect(BLOCKED).toBe('The site blocks this fetch. Download the file and drop it here.');
  expect(screen.getByLabelText('Battle report file')).toBeTruthy();
  expect(onText).not.toHaveBeenCalled();
});

test('an error status shows the same fallback', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({ ok: false, status: 405, text: () => Promise.resolve('') }),
  );
  renderWithTheme(<ReportSourceDialog opened onText={() => {}} onClose={() => {}} />);

  enterUrl();

  expect(await screen.findByText(BLOCKED)).toBeTruthy();
});

test('a dropped file passes its text on', async () => {
  const onText = vi.fn();
  renderWithTheme(<ReportSourceDialog opened onText={onText} onClose={() => {}} />);
  const file = new File(['{"a":1}'], 'r.json', { type: 'application/json' });

  fireEvent.drop(screen.getByText(/drop the report file here/i), {
    dataTransfer: { files: [file], types: ['Files'] },
  });

  await waitFor(() => {
    expect(onText).toHaveBeenCalledWith('{"a":1}');
  });
});

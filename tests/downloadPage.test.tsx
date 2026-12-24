// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import page from '../landing/index.html?raw';
import { version } from '../package.json';
import { DOWNLOAD_PAGE, DownloadPage } from '../src/components/DownloadPage';

afterEach(cleanup);

it('sends /download to the one download page, with a link in case that fails', () => {
  const go = vi.fn();
  render(<DownloadPage go={go} />);
  expect(go).toHaveBeenCalledWith(DOWNLOAD_PAGE);
  expect(screen.getByRole('link').getAttribute('href')).toBe(DOWNLOAD_PAGE);
});

it('that page offers every version of Pondo', () => {
  for (const file of ['Pondo-Android.apk', 'Pondo-Windows.exe']) {
    expect(page).toContain(`https://github.com/MJ-Baltasar-Developer/pondo/releases/latest/download/${file}`);
  }
  expect(page).toContain('https://pondo.mjbaltasar0428.workers.dev/app');
});

it('shows the version of the app, so it is changed with every release', () => {
  expect(page.match(/Version (\d+\.\d+\.\d+)/)?.[1]).toBe(version);
});

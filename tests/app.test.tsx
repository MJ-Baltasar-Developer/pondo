// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';
import {
  breakIndexedDb,
  breakLocalStorageWrites,
  readFallback,
  readMain,
  resetStorage,
  V1_RECORD,
  withMerchant,
  writeFallback,
  writeMain
} from './support/storageFakes';

// The landing page draws on a canvas, which jsdom does not have.
vi.mock('../src/components/DownloadPage', () => ({ DownloadPage: () => <p>Landing page</p> }));

const PROBLEM = "We couldn't open your records";
const persist = vi.fn(() => Promise.resolve(true));

beforeEach(() => {
  resetStorage();
  persist.mockClear();
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  Object.defineProperty(navigator, 'storage', { configurable: true, value: { persist } });
  window.history.replaceState({}, '', '/?tour=0&tab=ledger');
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function start() {
  render(
    <StrictMode>
      <App />
    </StrictMode>
  );
  return userEvent.setup();
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 50));
const deleteEntry = (merchant: string) => screen.findByRole('button', { name: `Delete ${merchant}` });

describe('the app screen', () => {
  it('shows a saved v1.0 record and saves nothing just by opening it', async () => {
    await writeMain(V1_RECORD);
    start();
    expect(await screen.findByText('Palengke run')).toBeTruthy();
    await settle();
    expect(await readMain()).toEqual(V1_RECORD);
    expect(persist).not.toHaveBeenCalled();
  });

  it('saves changes without false reload messages, then asks for persistent storage', async () => {
    await writeMain(V1_RECORD);
    const user = start();
    await user.click(await deleteEntry('Palengke run'));
    await waitFor(async () => expect(await readMain()).toMatchObject({ rev: 1, transactions: [] }));
    await user.click(screen.getByRole('button', { name: /Try Sample Data/ }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Try Sample Data' }));
    await waitFor(async () => expect((await readMain())?.rev).toBe(2));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(persist).toHaveBeenCalledTimes(1);
  });

  it('loads and saves sample data when both copies are empty', async () => {
    start();
    expect(await screen.findByText('Weekly Family Groceries')).toBeTruthy();
    await waitFor(async () => expect((await readMain())?.rev).toBe(1));
    expect(persist).not.toHaveBeenCalled();
  });

  it.each(['/?tour=0', '/app?tour=0'])('shows Retry on %s and saves nothing until a load works', async (path) => {
    window.history.replaceState({}, '', path);
    await writeMain(V1_RECORD);
    const broken = breakIndexedDb();
    const setItem = vi.spyOn(localStorage, 'setItem');
    const user = start();
    expect(await screen.findByRole('heading', { name: PROBLEM })).toBeTruthy();
    expect(screen.queryByText('Weekly Family Groceries')).toBeNull();
    await user.keyboard('n');
    await settle();
    expect(setItem.mock.calls.filter(([key]) => key === 'localledger-fallback-v1')).toEqual([]);
    broken.mockRestore();
    expect(await readMain()).toEqual(V1_RECORD);

    await user.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(screen.queryByRole('heading', { name: PROBLEM })).toBeNull());
    expect(await readMain()).toEqual(V1_RECORD);
  });

  it('opens the backup copy without saving over anything', async () => {
    await writeMain({ ...withMerchant('main'), rev: 2 });
    writeFallback({ ...withMerchant('backup entry'), rev: 1 });
    const broken = breakIndexedDb();
    const user = start();
    await user.click(await screen.findByRole('button', { name: /Look at the other copy \(1 entry/ }));
    await user.click(await deleteEntry('backup entry'));
    await settle();
    expect(screen.getByRole('alert').textContent).toMatch(/not being saved/i);
    expect(readFallback()).toMatchObject({ rev: 1, transactions: [{ merchant: 'backup entry' }] });
    broken.mockRestore();
    expect(await readMain()).toMatchObject({ rev: 2 });

    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('main')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it.each(['main', 'fallback'])('offers the other copy for good when the %s one is damaged', async (bad) => {
    if (bad === 'main') {
      await writeMain('garbled');
      writeFallback(withMerchant('kept entry'));
    } else {
      await writeMain(withMerchant('kept entry'));
      writeFallback('{not json');
    }
    const user = start();
    expect(await screen.findByRole('button', { name: /Look at the other copy/ })).toBeTruthy();
    expect(screen.getByText(/set aside, not deleted/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Use this copy from now on' }));
    await user.click(await deleteEntry('kept entry'));
    await waitFor(async () => expect(await readMain()).toMatchObject({ transactions: [] }));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('does not offer to replace a copy that could not be read', async () => {
    writeFallback(V1_RECORD);
    breakIndexedDb();
    start();
    expect(await screen.findByRole('button', { name: /Look at the other copy/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Use this copy from now on' })).toBeNull();
  });

  it('says so when the other copy cannot be taken into use', async () => {
    await writeMain(V1_RECORD);
    writeFallback('{not json');
    const user = start();
    const button = await screen.findByRole('button', { name: 'Use this copy from now on' });
    breakLocalStorageWrites();
    await user.click(button);
    expect((await screen.findByRole('alert')).textContent).toMatch(/couldn't save your choice/i);
  });

  it('shows the newer fallback copy', async () => {
    await writeMain({ ...withMerchant('older main'), rev: 1 });
    writeFallback({ ...withMerchant('newer fallback'), rev: 2 });
    start();
    expect(await screen.findByText('newer fallback')).toBeTruthy();
    expect(screen.queryByText('older main')).toBeNull();
  });

  it('asks which unnumbered copy to open and keeps both', async () => {
    await writeMain(withMerchant('main entry'));
    writeFallback(withMerchant('fallback entry'));
    const user = start();
    expect(await screen.findByRole('heading', { name: 'Which copy should we open?' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Open copy 2' }));
    expect(await screen.findByText('fallback entry')).toBeTruthy();
    expect(await readMain()).toMatchObject({ rev: 1, transactions: [{ merchant: 'fallback entry' }] });
    expect(await readMain('previous')).toMatchObject({ state: { transactions: [{ merchant: 'main entry' }] } });
  });

  it('tells an outdated tab to reload and saves nothing', async () => {
    await writeMain(V1_RECORD);
    const user = start();
    const button = await deleteEntry('Palengke run');
    await writeMain({ ...withMerchant('from another tab'), rev: 1 });
    await user.click(button);
    expect((await screen.findByRole('alert')).textContent).toMatch(/reload/i);
    expect(await readMain()).toMatchObject({ rev: 1, transactions: [{ merchant: 'from another tab' }] });
  });

  it('tells the user when both saves fail', async () => {
    await writeMain(V1_RECORD);
    const user = start();
    const button = await deleteEntry('Palengke run');
    breakIndexedDb();
    breakLocalStorageWrites();
    await user.click(button);
    expect((await screen.findByRole('alert')).textContent).toMatch(/not saved/i);
  });

  it('offers nothing to tap until the records are open', async () => {
    // A copy saved, or an entry added, before that would miss or lose the records.
    start();
    expect(screen.queryAllByRole('button')).toEqual([]);
    expect(screen.getByText('Opening your records…')).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Save a Copy' })).toBeTruthy();
    expect(screen.queryByText('Opening your records…')).toBeNull();
  });

  it('keeps the landing page free of the problem screen', async () => {
    window.history.replaceState({}, '', '/download');
    breakIndexedDb();
    start();
    expect(screen.getByText('Landing page')).toBeTruthy();
    await settle();
    expect(screen.queryByRole('heading', { name: PROBLEM })).toBeNull();
  });
});

// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IDBObjectStore } from 'fake-indexeddb';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';
import { DEFAULT_SCHEDULED_ITEMS } from '../src/domain/defaults';
import {
  breakIndexedDb,
  readMain,
  resetStorage,
  V1_RECORD,
  withMerchant,
  writeFallback,
  writeMain
} from './support/storageFakes';

const first = V1_RECORD.transactions[0];
const RECORD = {
  ...V1_RECORD,
  transactions: [first, { ...first, id: 'second', merchant: 'Jeepney fare', date: '2026-11-03' }],
  scheduledItems: DEFAULT_SCHEDULED_ITEMS.slice(0, 2)
};

beforeEach(() => {
  resetStorage();
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  window.history.replaceState({}, '', '/?tour=0&tab=ledger');
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function start() {
  render(
    <StrictMode>
      <App />
    </StrictMode>
  );
  await screen.findByRole('button', { name: 'Start fresh' });
  return userEvent.setup();
}

async function startWithRecords(path?: string) {
  if (path) window.history.replaceState({}, '', path);
  await writeMain(RECORD);
  const user = await start();
  await screen.findByText('Palengke run');
  return user;
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 50));
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const dialog = () => screen.getByRole('alertdialog');
const inDialog = (name: string) => within(dialog()).getByRole('button', { name });

async function stored() {
  const { rev: _rev, savedAt: _savedAt, ...state } = (await readMain())!;
  return state;
}

async function confirmStartFresh(user: ReturnType<typeof userEvent.setup>) {
  await user.click(button('Start fresh'));
  await user.click(inDialog('Start fresh'));
}

describe('asking first', () => {
  it.each([
    ['Cancel', (user: ReturnType<typeof userEvent.setup>) => user.click(inDialog('Cancel'))],
    ['Escape', (user: ReturnType<typeof userEvent.setup>) => user.keyboard('{Escape}')],
    ['a click outside', (user: ReturnType<typeof userEvent.setup>) => user.click(dialog().parentElement!)]
  ])('changes nothing on %s', async (_name, dismiss) => {
    const user = await startWithRecords();
    for (const name of ['Start fresh', 'Try sample data']) {
      await user.click(button(name));
      await dismiss(user);
      expect(screen.queryByRole('alertdialog')).toBeNull();
    }
    await settle();
    expect(await readMain()).toEqual(RECORD);
    expect(await readMain('previous')).toBeUndefined();
    expect(screen.getByText('Palengke run')).toBeTruthy();
  });

  it('says what will happen, with real counts', async () => {
    const user = await startWithRecords();
    await user.click(button('Start fresh'));
    expect(dialog().textContent).toContain('removes 2 entries, plus 2 bills or paydays. Your buckets and limits stay.');
    await user.click(inDialog('Cancel'));
    await user.click(button('Try sample data'));
    expect(dialog().textContent).toContain('replaces your entries, bills and buckets with sample ones.');
  });

  it('is a labelled dialog that works by keyboard', async () => {
    const user = await startWithRecords();
    button('Start fresh').focus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('alertdialog', { name: 'Start fresh?' })).toBeTruthy();
    expect(dialog().getAttribute('aria-modal')).toBe('true');
    expect(document.getElementById(dialog().getAttribute('aria-describedby')!)?.textContent).toMatch(/removes/);
    expect(document.activeElement).toBe(inDialog('Cancel'));
    await user.tab();
    expect(document.activeElement).toBe(inDialog('Start fresh'));
    await user.tab();
    expect(document.activeElement).toBe(inDialog('Cancel'));
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(inDialog('Start fresh'));
    await user.keyboard('n');
    expect(screen.queryByRole('dialog', { name: 'Add entry' })).toBeNull();
    await user.keyboard('{Escape}');
    expect(document.activeElement).toBe(button('Start fresh'));
  });
});

describe('Undo for big actions', () => {
  it('clears entries and bills and keeps buckets and limits', async () => {
    const user = await startWithRecords();
    await confirmStartFresh(user);
    await waitFor(async () => expect(await stored()).toEqual({ ...RECORD, transactions: [], scheduledItems: [] }));
  });

  it('writes the records and the undo copy in one transaction', async () => {
    const writes: [IDBValidKey | undefined, unknown][] = [];
    const realPut = IDBObjectStore.prototype.put;
    const user = await startWithRecords();
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, value, key) {
      writes.push([key as IDBValidKey, this.transaction]);
      return realPut.call(this, value, key);
    });
    await confirmStartFresh(user);
    await waitFor(() => expect(writes).toHaveLength(2));
    expect(writes.map(([key]) => key).sort()).toEqual(['ledger-v1', 'previous']);
    expect(writes[0][1]).toBe(writes[1][1]);
  });

  it.each([
    ['Start fresh', 'Undo start fresh'],
    ['Try sample data', 'Undo try sample data']
  ])('brings every record back after a reload (%s)', async (action, undo) => {
    let user = await startWithRecords();
    await user.click(button(action));
    await user.click(inDialog(action));
    await waitFor(async () => expect(await readMain('previous')).toBeDefined());
    cleanup();

    user = await start();
    await user.click(await screen.findByRole('button', { name: undo }));
    expect(dialog().textContent).toMatch(/This brings back your records from .*\d/);
    expect(dialog().textContent).not.toMatch(/added since/);
    await user.click(inDialog('Bring them back'));
    await waitFor(async () => expect(await stored()).toEqual(RECORD));
  });

  it('says how many newer entries it would replace, and can itself be undone', async () => {
    const user = await startWithRecords();
    await confirmStartFresh(user);
    await user.keyboard('n');
    await user.type(screen.getByLabelText('Amount'), '50');
    await user.type(screen.getByLabelText('Merchant or note'), 'Taho');
    await user.click(button('Save entry'));

    await user.click(button('Undo start fresh'));
    expect(dialog().textContent).toContain('1 entry added since then will be replaced.');
    await user.click(inDialog('Bring them back'));
    expect(screen.queryByText('Taho')).toBeNull();
    expect(screen.getByText('Palengke run')).toBeTruthy();

    await user.click(button('Undo the last undo'));
    await user.click(inDialog('Bring them back'));
    expect(screen.getByText('Taho')).toBeTruthy();
    expect(screen.queryByText('Palengke run')).toBeNull();
    await waitFor(async () => expect((await stored()).transactions).toMatchObject([{ merchant: 'Taho' }]));
  });

  it('offers to switch to the other copy after a conflict', async () => {
    await writeMain(withMerchant('main entry'));
    writeFallback(withMerchant('fallback entry'));
    render(<App />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Open copy 1' }));
    await user.click(await screen.findByRole('button', { name: 'Switch to the other copy' }));
    await user.click(inDialog('Switch copy'));
    expect(await screen.findByText('fallback entry')).toBeTruthy();
  });

  it('keeps the undo copy in memory after a fallback save, and stores it later', async () => {
    const user = await startWithRecords();
    const broken = breakIndexedDb();
    await confirmStartFresh(user);
    expect(await screen.findByText(/only until Pondo is closed/)).toBeTruthy();
    expect(button('Undo start fresh')).toBeTruthy();
    broken.mockRestore();
    await user.keyboard('n');
    await user.type(screen.getByLabelText('Amount'), '50');
    await user.type(screen.getByLabelText('Merchant or note'), 'Taho');
    await user.click(button('Save entry'));
    await waitFor(async () => expect(await readMain('previous')).toMatchObject({ reason: 'start-fresh' }));
    await waitFor(() => expect(screen.queryByText(/only until Pondo is closed/)).toBeNull());
  });

  it('is not offered when saves are stale', async () => {
    const user = await startWithRecords();
    await writeMain({ ...RECORD, rev: 9 });
    await confirmStartFresh(user);
    await screen.findByRole('alert');
    expect(screen.queryByRole('button', { name: /^Undo/ })).toBeNull();
  });

  it('is not offered while looking at a backup copy', async () => {
    await writeMain({ ...RECORD, rev: 2 });
    await writeMain({ reason: 'start-fresh', savedAt: new Date().toISOString(), state: RECORD }, 'previous');
    writeFallback(RECORD);
    breakIndexedDb();
    render(<App />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /Look at the other copy/ }));
    expect(screen.queryByRole('button', { name: /^Undo/ })).toBeNull();
  });
});

describe('Undo for one deleted entry', () => {
  const remove = (merchant: string) => fireEvent.click(button(`Delete ${merchant}`));
  const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
  const message = () => screen.getByRole('status');
  const undo = () => within(message()).getByRole('button', { name: 'Undo' });

  async function startWithFakeClock(path?: string) {
    await startWithRecords(path);
    // Only the clock the message uses; the fake database needs the rest to stay real.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  }

  it.each(['/?tour=0&tab=ledger', '/app?tour=0&tab=ledger'])('puts the same entry back unchanged on %s', async (path) => {
    await startWithFakeClock(path);
    expect(message().textContent).toBe('');
    remove('Palengke run');
    expect(message().textContent).toContain('Entry deleted');
    expect(screen.queryByRole('alertdialog')).toBeNull();
    fireEvent.click(undo());
    expect(message().textContent).toBe('');
    vi.useRealTimers();
    await settle();
    expect(await stored()).toEqual(RECORD);
    expect(await readMain('previous')).toBeUndefined();
  });

  it('leaves after 10 seconds', async () => {
    await startWithFakeClock();
    remove('Palengke run');
    wait(9999);
    expect(message().textContent).toContain('Entry deleted');
    wait(1);
    expect(message().textContent).toBe('');
  });

  it.each([
    ['pointed at', () => fireEvent.mouseEnter(undo().parentElement!), () => fireEvent.mouseLeave(undo().parentElement!)],
    ['focused', () => act(() => undo().focus()), () => act(() => undo().blur())]
  ])('pauses the time while %s', async (_name, pause, resume) => {
    await startWithFakeClock();
    remove('Palengke run');
    wait(6000);
    pause();
    wait(60000);
    expect(message().textContent).toContain('Entry deleted');
    resume();
    wait(3999);
    expect(message().textContent).toContain('Entry deleted');
    wait(1);
    expect(message().textContent).toBe('');
  });

  it('keeps the first deletion when a second follows, with a fresh 10 seconds', async () => {
    await startWithFakeClock();
    remove('Palengke run');
    wait(8000);
    remove('Jeepney fare');
    wait(8000);
    fireEvent.click(undo());
    expect(screen.getByText('Jeepney fare')).toBeTruthy();
    expect(screen.queryByText('Palengke run')).toBeNull();
  });

  it('goes away when a big action happens', async () => {
    await startWithFakeClock();
    remove('Palengke run');
    fireEvent.click(button('Start fresh'));
    fireEvent.click(inDialog('Start fresh'));
    expect(message().textContent).not.toContain('Entry deleted');
  });
});

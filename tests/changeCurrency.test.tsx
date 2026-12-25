// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import App from '../src/App';
import { convertRecords } from '../src/domain/convert';
import { breakIndexedDb, readFallback, readMain, resetStorage, V1_RECORD, writeFallback, writeMain } from './support/storageFakes';

const answer = (rows: unknown, ok = true) => vi.fn().mockResolvedValue({ ok, json: async () => rows });
const RATE = [{ date: '2026-12-25', base: 'USD', quote: 'PHP', rate: 64.157 }];
const DOLLARS = convertRecords(V1_RECORD, 'USD', { base: 'USD', quote: 'PHP', value: '64.157' });

beforeEach(async () => {
  resetStorage();
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.stubGlobal('fetch', answer(RATE));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function open(record: unknown = V1_RECORD, tab = 'ledger') {
  if (record) await writeMain(record);
  window.history.replaceState({}, '', `/?tour=0&tab=${tab}`);
  render(<App />);
  return userEvent.setup();
}

async function pick(user: ReturnType<typeof userEvent.setup>, code: string) {
  await user.click(await screen.findByRole('button', { name: /^Currency:/ }));
  await user.selectOptions(screen.getByLabelText('New currency'), code);
}

it('converts by today’s rate after showing it, saves it, and Undo brings the pesos back', async () => {
  const user = await open();
  expect(await screen.findByText(/₱450\.50/)).toBeTruthy();
  await pick(user, 'USD');
  await screen.findByText(/rate of Dec 25, 2026 is 64\.157/);
  expect(screen.getByText(/changes from -₱450\.50 to -\$7\.02/)).toBeTruthy();
  expect(await readMain()).toEqual(V1_RECORD); // nothing yet

  await user.click(screen.getByRole('button', { name: 'Change to US dollar' }));
  expect(screen.getByText(/\$7\.02/)).toBeTruthy();
  expect(document.body.textContent).not.toContain('₱');
  await waitFor(async () => expect(await readMain()).toMatchObject({ schemaVersion: 2, currency: 'USD' }));
  expect((await readMain<typeof DOLLARS>())!.transactions).toEqual(DOLLARS.transactions);

  await user.click(screen.getByRole('button', { name: 'Undo the currency change' }));
  expect(screen.getByRole('alertdialog').textContent).toContain('Pondo will use Philippine peso');
  await user.click(screen.getByRole('button', { name: 'Bring them back' }));
  expect(screen.getByText(/₱450\.50/)).toBeTruthy();
  await waitFor(async () => expect(await readMain()).toMatchObject({ schemaVersion: 1, currency: 'PHP', transactions: V1_RECORD.transactions }));
});

it('sends only the two currency codes, and only when a currency is picked', async () => {
  const user = await open();
  await user.click(await screen.findByRole('button', { name: /^Currency:/ }));
  expect(fetch).not.toHaveBeenCalled();
  await user.selectOptions(screen.getByLabelText('New currency'), 'USD');
  await screen.findByText(/rate of/);
  expect(vi.mocked(fetch).mock.calls.map(([url]) => url)).toEqual(['https://api.frankfurter.dev/v2/rates?base=USD&quotes=PHP']);
  expect(vi.mocked(fetch).mock.calls[0][1]?.body).toBeUndefined();
});

it.each([
  ['no internet', () => vi.fn().mockRejectedValue(new TypeError('offline'))],
  ['an error', () => answer(RATE, false)],
  ['nonsense', () => answer([{ base: 'USD', quote: 'PHP', rate: 'x', date: '2026-12-25' }])],
  ['zero', () => answer([{ base: 'USD', quote: 'PHP', rate: 0, date: '2026-12-25' }])],
  ['another pair', () => answer([{ base: 'EUR', quote: 'PHP', rate: 68, date: '2026-12-25' }])]
])('the rate can be typed after %s', async (_name, fake) => {
  vi.stubGlobal('fetch', fake());
  const user = await open();
  await pick(user, 'USD');
  await screen.findByText(/could not get today’s rate/);
  await user.click(screen.getByRole('button', { name: 'Change to US dollar' }));
  expect(screen.getByRole('alert').textContent).toBe('Enter the rate.');
  await user.type(screen.getByLabelText('1 USD is how many PHP?'), '50');
  await user.click(screen.getByRole('button', { name: 'Change to US dollar' }));
  expect(screen.getByText(/\$9\.01/)).toBeTruthy();
});

it('a rate typed while waiting is not replaced', async () => {
  let give!: (value: unknown) => void;
  vi.stubGlobal('fetch', vi.fn(() => new Promise((resolve) => { give = resolve; })));
  const user = await open();
  await pick(user, 'USD');
  const box = screen.getByLabelText('1 USD is how many PHP?') as HTMLInputElement;
  await user.type(box, '60');
  give({ ok: true, json: async () => RATE });
  await screen.findByText(/rate of/);
  expect(box.value).toBe('60');
});

it('opens again in the chosen currency on every page', async () => {
  for (const tab of ['overview', 'accounts', 'calendar', 'insights', 'envelopes', 'ledger']) {
    await open(DOLLARS, tab);
    await screen.findByRole('navigation', { name: 'Mobile navigation' });
    expect(document.body.innerHTML).not.toContain('₱');
    cleanup();
  }
  expect(await readMain()).toEqual(DOLLARS);
});

it('new entries and hints use the chosen currency', async () => {
  const user = await open(DOLLARS);
  await user.click((await screen.findAllByRole('button', { name: 'Add entry' }))[0]);
  const form = within(screen.getByRole('dialog', { name: 'Add entry' }));
  await user.type(form.getByPlaceholderText('$0.00'), '5');
  await user.type(form.getByLabelText('Merchant or note'), 'Coffee');
  await user.click(form.getByRole('button', { name: 'Save entry' }));
  await waitFor(async () =>
    expect((await readMain<typeof DOLLARS>())!.transactions[0]).toMatchObject({ merchant: 'Coffee', amountMinor: 500, currency: 'USD' })
  );
});

it('does not read a peso statement into dollars', async () => {
  const user = await open(DOLLARS);
  await user.click(await screen.findByRole('button', { name: /Import a bank/ }));
  expect(screen.getByRole('dialog', { name: 'Statements are read in pesos' })).toBeTruthy();
  expect(document.querySelector('textarea')).toBeNull();
});

it('keeps the currency when only the fallback can be written', async () => {
  const user = await open();
  await pick(user, 'USD');
  await screen.findByText(/rate of/);
  breakIndexedDb();
  await user.click(screen.getByRole('button', { name: 'Change to US dollar' }));
  await waitFor(() => expect(readFallback()).toMatchObject({ schemaVersion: 2, currency: 'USD' }));
});

it('a new bucket never takes over the suggested 3000 pesos as dollars', async () => {
  const user = await open(DOLLARS, 'envelopes');
  for (const name of ['Fare', 'Pets']) {
    await user.click(await screen.findByRole('button', { name: 'New bucket' }));
    expect((screen.getByLabelText('Monthly limit') as HTMLInputElement).value).toBe('');
    await user.type(screen.getByLabelText('Bucket name'), name);
    await user.type(screen.getByLabelText('Monthly limit'), '60');
    await user.click(screen.getByRole('button', { name: 'Create bucket' }));
  }
  await waitFor(async () =>
    expect((await readMain<typeof DOLLARS>())!.envelopes.slice(1).map((e) => e.monthlyLimitMinor)).toEqual([6000, 6000])
  );
});

it('two copies in different currencies say so', async () => {
  await writeMain({ ...V1_RECORD, rev: 3 });
  writeFallback({ ...DOLLARS, rev: 3 });
  await open(null);
  expect(await screen.findByText(/1 entry in US dollar/)).toBeTruthy();
});

it('the button at the top shows the sign in use, on every page and in both views', async () => {
  for (const path of ['/', '/app']) {
    for (const tab of ['overview', 'ledger']) {
      await writeMain(DOLLARS);
      window.history.replaceState({}, '', `${path}?tour=0&tab=${tab}`);
      render(<App />);
      const button = await screen.findByRole('button', { name: 'Currency: US dollar' });
      expect(button.textContent).toBe('$');
      expect(button.closest('header')).toBeTruthy();
      await userEvent.click(button);
      expect(screen.getByRole('dialog', { name: 'Change currency' })).toBeTruthy();
      cleanup();
    }
  }
});

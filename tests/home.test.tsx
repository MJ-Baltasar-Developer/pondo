// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';
import type { ScheduledItem, Transaction } from '../src/domain/types';
import { resetStorage, V1_RECORD, writeMain } from './support/storageFakes';

const [food] = V1_RECORD.transactions;
let n = 0;
const entry = (pesos: number, more: Partial<Transaction> = {}): Transaction => ({ ...food, id: `e${n++}`, date: '2026-12-24', amountMinor: pesos * 100, ...more });
const moneyIn = (pesos: number, more: Partial<Transaction> = {}) => entry(pesos, { type: 'income', envelopeId: 'income', merchant: 'Salary', ...more });
const bill = (title: string, dueDay: number): ScheduledItem => ({ id: title, title, dueDay, type: 'expense', amountMinor: 169900, envelopeId: 'bills', account: 'Maya', recurring: true });

let installed = false;
beforeEach(() => {
  resetStorage();
  localStorage.clear();
  installed = false;
  vi.useFakeTimers({ now: new Date(2026, 11, 25, 9), toFake: ['Date'] });
  vi.stubGlobal('matchMedia', () => ({ matches: installed }));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function open(records: { transactions?: Transaction[]; scheduledItems?: ScheduledItem[] } = {}, path = '/app?tour=0&tab=overview') {
  window.history.replaceState({}, '', path);
  await writeMain({ ...V1_RECORD, transactions: [], scheduledItems: [], ...records });
  render(<App />);
  await screen.findAllByRole('button', { name: /Add entry/ });
  await act(async () => {}); // until the page also listens for events
  return userEvent.setup();
}
const home = () => screen.getByRole('main');
const chosen = () => screen.getByText(/^(December|November|January) \d{4}$/).textContent;
const block = (name: string) => screen.queryByRole('region', { name });

describe('Home', () => {
  it('shows what is really coming up, not a bill that has passed', async () => {
    await open({ transactions: [moneyIn(1000)], scheduledItems: [bill('Meralco', 20), bill('Internet', 25), bill('Rent', 26)] });
    const text = block('Coming up')!.textContent;
    expect(text).toMatch(/Internet.*Today.*Rent.*Tomorrow.*Meralco.*Jan 20/);
  });

  it('does not repeat the menu', async () => {
    await open({ transactions: [moneyIn(1000)], scheduledItems: [bill('Internet', 25)] });
    expect(within(home()).queryByRole('heading', { name: /^(Charts|Calendar|Buckets|History|Helper)$/ })).toBeNull();
    expect(within(home()).getAllByRole('region')).toHaveLength(3);
  });

  it('shows the month and the three latest entries', async () => {
    await open({ transactions: [moneyIn(1000, { date: '2026-12-01' }), entry(300), entry(50, { merchant: 'Older', date: '2026-12-02' }), entry(20, { merchant: 'Newest', date: '2026-12-25' }), entry(5, { merchant: 'Too old', date: '2026-11-02' })] });
    expect(block('What you have')!.textContent).toContain('₱625.00');
    expect(block('What you have')!.textContent).toMatch(/December 2026.*In ₱1,000.00.*Out ₱370.00.*Left ₱630.00/);
    const latest = block('Latest entries')!.textContent!;
    expect(latest.indexOf('Newest')).toBeLessThan(latest.indexOf('Older'));
    expect(latest).not.toContain('Too old');
    expect(latest).not.toContain('Salary');
  });

  it('says how much more went out than came in', async () => {
    await open({ transactions: [moneyIn(100), entry(300)] });
    expect(home().textContent).toContain('₱200.00 more went out than came in');
    expect(home().textContent).not.toContain('Left');
  });

  it('says nothing about a month without entries', async () => {
    await open({ transactions: [moneyIn(100, { date: '2026-11-02' })] });
    expect(home().textContent).toContain('Nothing in or out yet');
    expect(home().textContent).not.toContain('₱0.00');
  });

  it('warns about buckets only when one is over its limit, and opens them', async () => {
    const limit = V1_RECORD.envelopes.find((e) => e.id === food.envelopeId)!.monthlyLimitMinor / 100;
    const user = await open({ transactions: [entry(limit)] });
    expect(home().textContent).not.toContain('over its limit');
    cleanup();
    await open({ transactions: [entry(limit + 1)] });
    await user.click(screen.getByRole('button', { name: /1 bucket is over its limit/ }));
    expect(screen.getByRole('heading', { name: /Monthly buckets/ })).toBeTruthy();
  });

  it('without entries, asks for the first one and still shows bills', async () => {
    const user = await open({ scheduledItems: [bill('Internet', 25)] });
    expect(home().textContent).toContain('No entries yet');
    expect(block('Coming up')).toBeTruthy();
    expect(block('Latest entries')).toBeNull();
    await user.click(within(home()).getByRole('button', { name: 'Add entry' }));
    expect(screen.getByRole('dialog', { name: 'Add entry' })).toBeTruthy();
  });

  it('leaves out Coming up when there are no bills', async () => {
    await open({ transactions: [entry(10)] });
    expect(block('Coming up')).toBeNull();
  });

  it('opens the calendar and the history by keyboard', async () => {
    const records = { transactions: [entry(10)], scheduledItems: [bill('Internet', 25)] };
    const user = await open(records);
    screen.getByRole('button', { name: 'Open calendar' }).focus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('heading', { name: 'Calendar' })).toBeTruthy();
    cleanup();
    await open(records);
    screen.getByRole('button', { name: 'See all' }).focus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('heading', { name: /History \(/ })).toBeTruthy();
  });

  it('always shows this month, whatever month Charts shows', async () => {
    const user = await open({ transactions: [moneyIn(100, { date: '2026-11-02' }), moneyIn(7)] }, '/app?tour=0&tab=insights');
    await user.click(screen.getByRole('button', { name: 'Previous month' }));
    expect(chosen()).toBe('November 2026');
    await user.click(screen.getByRole('button', { name: 'Home' }));
    expect(home().textContent).toMatch(/December 2026.*In ₱7.00/);
  });

  it('knows the new day when Pondo was left open overnight', async () => {
    await open({ transactions: [entry(10)], scheduledItems: [bill('Internet', 25)] });
    expect(block('Coming up')!.textContent).toContain('Today');
    vi.setSystemTime(new Date(2026, 11, 26, 9));
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    expect(block('Coming up')!.textContent).toContain('Jan 25');
  });
});

describe('the month of Calendar, Charts and Buckets', () => {
  it('is shared, crosses years and goes back to this month', async () => {
    const user = await open({}, '/app?tour=0&tab=insights');
    await user.click(screen.getByRole('button', { name: 'Next month' }));
    await user.click(screen.getByRole('button', { name: 'Calendar' }));
    expect(chosen()).toBe('January 2027');
    await user.click(screen.getByRole('button', { name: 'Buckets' }));
    expect(chosen()).toBe('January 2027');
    await user.click(screen.getByRole('button', { name: 'Back to this month' }));
    expect(chosen()).toBe('December 2026');
    expect(screen.queryByRole('button', { name: 'Back to this month' })).toBeNull();
  });

  it('is the new month when Pondo was left open into it', async () => {
    await open({}, '/app?tour=0&tab=envelopes');
    vi.setSystemTime(new Date(2027, 0, 1, 9));
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    expect(chosen()).toBe('January 2027');
  });
});

const TABS = ['accounts', 'overview', 'calendar', 'insights', 'envelopes', 'ledger', 'helper'];

it.each(['/', '/app'])('has five pages in the bottom menu and Calendar in the header, at %s', async (path) => {
  const user = await open({}, `${path}?tour=0&tab=overview`);
  const menu = within(screen.getByRole('navigation', { name: 'Mobile navigation' }));
  expect(menu.getAllByRole('button').map((b) => b.textContent)).toEqual(['Home', 'Charts', 'Buckets', 'History', 'Helper']);
  await user.click(within(document.querySelector('header')!).getByRole('button', { name: 'Calendar' }));
  expect(screen.getByRole('main').textContent).toContain('Tap any day');
});

it.each(['/', '/app'].flatMap((route) => TABS.map((tab) => `${route}?tour=0&tab=${tab}`)))('has an add button beside the menu on %s', async (path) => {
  const user = await open({ transactions: [entry(10)] }, path);
  const menu = screen.getByRole('navigation', { name: 'Mobile navigation' });
  await user.click(within(menu.parentElement!).getByRole('button', { name: 'Add entry' }));
  expect(screen.getByRole('dialog', { name: 'Add entry' })).toBeTruthy();
});

it.each(['/', '/app'])('Helper is closed, and says it is coming soon, at %s', async (path) => {
  const asked = vi.fn(() => Promise.reject(new Error('offline')));
  vi.stubGlobal('fetch', asked);
  const user = await open({}, `${path}?tour=0&tab=overview`);
  await user.click(within(screen.getByRole('navigation', { name: 'Mobile navigation' })).getByRole('button', { name: 'Helper' }));
  const page = within(screen.getByRole('main'));
  expect(page.getByRole('heading', { name: 'Helper is coming soon' })).toBeTruthy();
  expect(page.queryByRole('textbox')).toBeNull();
  expect(asked).not.toHaveBeenCalled(); // no search for a local AI
});

describe('light and dark', () => {
  const theme = () => document.documentElement.getAttribute('data-theme');

  it.each([[true, '/'], [true, '/app'], [false, '/app'], [false, '/']])('has one switch in the header, installed: %s, at %s', async (isInstalled, path) => {
    installed = isInstalled;
    const user = await open({}, `${path}?tour=0&tab=overview`);
    const header = within(document.querySelector('header')!);
    expect(screen.getAllByRole('switch')).toHaveLength(1);
    await user.click(header.getByRole('switch', { name: 'Dark mode', checked: false }));
    expect(theme()).toBe('dark');
    cleanup();
    await open({}, `${path}?tour=0&tab=ledger`);
    expect(theme()).toBe('dark');
    await user.click(screen.getByRole('switch', { name: 'Dark mode', checked: true }));
    expect(theme()).toBe('light');
  });
});

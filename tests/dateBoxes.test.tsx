// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';
import { LocalHelperView } from '../src/components/LocalHelperView';
import { DEFAULT_ENVELOPES } from '../src/domain/defaults';
import { computeLedgerSummary } from '../src/domain/ledger';
import { resetStorage, V1_RECORD, writeMain } from './support/storageFakes';

beforeEach(async () => {
  resetStorage();
  vi.useFakeTimers({ now: new Date(2026, 11, 25, 9), toFake: ['Date'] });
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function open(path: string, record: object = {}) {
  window.history.replaceState({}, '', path);
  await writeMain({ ...V1_RECORD, transactions: [], scheduledItems: [], ...record });
  render(<App />);
  await screen.findAllByRole('button', { name: /Add entry/ });
  await act(async () => {}); // until the page also listens for events
  return userEvent.setup();
}
const main = () => within(screen.getByRole('main'));
const formDate = () => screen.getByLabelText('Date') as HTMLInputElement;
const plus = () => document.querySelector<HTMLElement>('.dock-add')!;
const menu = (name: string) => within(screen.getByRole('navigation', { name: 'Mobile navigation' })).getByRole('button', { name });

describe('a bill made in Calendar', () => {
  it('always has a day, also as an entry', async () => {
    const user = await open('/app?tour=0&tab=calendar');
    await user.click(main().getByRole('button', { name: /Schedule a bill/ }));
    await user.type(screen.getByLabelText('Name'), 'Rent');
    await user.type(screen.getByLabelText('Amount'), '8000');
    await user.click(screen.getByRole('button', { name: /of every month/ }));
    await user.click(main().getAllByRole('button', { name: 'Add to history' })[0]);
    await user.click(menu('History'));
    expect(main().getByText('Dec 25, 2026')).toBeTruthy();
    await user.click(menu('Home'));
    expect(screen.getByRole('region', { name: 'Coming up' }).textContent).toContain('Jan 25');
  });
});

describe('the day in the entry form', () => {
  it('is today with +, also after another day was used in Calendar', async () => {
    const user = await open('/app?tour=0&tab=calendar');
    await user.click(main().getByRole('button', { name: '3' }));
    await user.click(main().getByRole('button', { name: /Add entry/ }));
    expect(formDate().value).toBe('2026-12-03');
    await user.click(screen.getByRole('button', { name: 'Close' }));
    await user.click(plus());
    expect(formDate().value).toBe('2026-12-25');
  });

  it.each(['+', 'the N key'])('is the new day with %s when Pondo stayed open overnight', async (way) => {
    const user = await open('/app?tour=0&tab=overview');
    vi.setSystemTime(new Date(2026, 11, 26, 9));
    if (way === '+') await user.click(plus());
    else await user.keyboard('n');
    expect(formDate().value).toBe('2026-12-26');
  });

  it('is not changed by the N key while the form is open', async () => {
    const user = await open('/app?tour=0&tab=overview');
    await user.click(plus());
    fireEvent.change(formDate(), { target: { value: '2026-12-01' } });
    screen.getByRole('button', { name: 'Close' }).focus();
    await user.keyboard('n');
    expect(formDate().value).toBe('2026-12-01');
  });

  it('must be filled in', async () => {
    const user = await open('/app?tour=0&tab=overview');
    await user.click(plus());
    await user.type(screen.getByLabelText('Amount'), '150');
    await user.type(screen.getByLabelText('Merchant or note'), 'Lunch');
    fireEvent.change(formDate(), { target: { value: '' } });
    await user.click(screen.getByRole('button', { name: 'Save entry' }));
    expect(screen.getByText('Choose a date.')).toBeTruthy();
    fireEvent.change(formDate(), { target: { value: '2026-12-24' } });
    await user.click(screen.getByRole('button', { name: 'Save entry' }));
    expect(screen.getByRole('region', { name: 'Latest entries' }).textContent).toContain('Lunch');
  });
});

it('the helper does not name a day for an old bill without one', async () => {
  const rent = { id: 'b', title: 'Rent', dueDay: null as unknown as number, type: 'expense' as const, amountMinor: 800000, envelopeId: 'bills', account: 'GCash', recurring: true };
  const user = userEvent.setup();
  render(<LocalHelperView todayIso="2026-12-25" summary={computeLedgerSummary([], DEFAULT_ENVELOPES, '2026-12')} scheduledItems={[rent]} transactions={[]} onAddParsedTransaction={() => {}} />);
  await user.click(screen.getByRole('button', { name: /bills are coming/ }));
  expect(screen.getByText(/Rent \(₱8,000.00, no day set\)/)).toBeTruthy();
});

it('keeps the minus sign of a very large balance on the same line', async () => {
  const [food] = V1_RECORD.transactions;
  await open('/app?tour=0&tab=overview', { transactions: [{ ...food, amountMinor: 12345678912 }] });
  expect(document.querySelector('.hero-big-num')!.className).toContain('long');
});

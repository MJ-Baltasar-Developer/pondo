// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Root } from '../src/Root';
import type { Account, Transaction } from '../src/domain/types';
import { readMain, resetStorage, V1_RECORD, writeMain } from './support/storageFakes';

const NOW = new Date(2026, 11, 25, 9);
const setAt = new Date(2026, 11, 25, 8).toISOString();
const [food] = V1_RECORD.transactions;
const entry = (id: string, account: string, pesos: number, date = '2026-12-01'): Transaction => ({ ...food, id, account, merchant: id, date, type: pesos < 0 ? 'expense' : 'income', amountMinor: Math.abs(pesos) * 100, createdAt: '2026-12-01T00:00:00.000Z' });
const OLD = { ...V1_RECORD, transactions: [entry('Salary', 'BDO', 5000), entry('Lunch', 'GCash', -200), entry('Load', 'Maya', -50)] };
const held = (id: string, name: string, pesos: number): Account => ({ id, name, amountMinor: pesos * 100, setOn: '2026-12-25', setAt });
const HELD = { ...OLD, accounts: [held('g', 'GCash', 300), held('c', 'Cash', 100)] };

let calm = true;
beforeEach(() => {
  resetStorage();
  calm = true;
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduced-motion') && calm }));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function open(record: object, tab = 'accounts') {
  window.history.replaceState({}, '', `/app?tour=0&tab=${tab}`);
  await writeMain(record);
  render(<Root />);
  await screen.findAllByRole('button', { name: /Add entry/ });
  await act(async () => {});
  return userEvent.setup();
}
type User = ReturnType<typeof userEvent.setup>;
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const form = () => within(screen.getByRole('dialog'));
const amount = (label: string | RegExp = /How much/) => form().getByLabelText(label);
const total = () => screen.getByRole('region', { name: 'All accounts together' }).textContent;
const saved = () => readMain<typeof HELD & { transfers?: unknown[] }>();
async function type(user: User, box: HTMLElement, text: string) {
  await user.clear(box);
  await user.type(box, text);
}

describe('accounts', () => {
  it('change nothing after the update until an amount is entered', async () => {
    await open(OLD);
    expect(total()).toContain('₱4,750.00');
    expect(screen.getByText('Not in an account').parentElement!.textContent).toContain('BDO, GCash, Maya');
  });

  it('can be added, showing the new total before it is saved, and are kept', async () => {
    const user = await open(OLD);
    await user.click(button('Add account'));
    await user.click(form().getByRole('button', { name: 'BDO' }));
    await user.type(amount(), '6,000');
    expect(form().getByText('"What you have" changes from ₱4,750.00 to ₱5,750.00.')).toBeTruthy();
    await user.click(form().getByRole('button', { name: 'Add account' }));
    expect(total()).toContain('₱5,750.00');
    await waitFor(async () => expect((await saved())!.accounts).toMatchObject([{ name: 'BDO', amountMinor: 600000, setOn: '2026-12-25' }]));
    cleanup();
    render(<Root />);
    await screen.findByText('Your accounts');
    expect(total()).toContain('₱5,750.00');
  });

  it('are not added twice, below zero, unreadable or without a name', async () => {
    const user = await open(HELD);
    await user.click(button('Add account'));
    expect(form().queryByRole('button', { name: 'GCash' })).toBeNull();
    const add = () => user.click(form().getByRole('button', { name: 'Add account' }));
    const says = () => screen.getByRole('alert').textContent;
    await add();
    expect(says()).toBe('Choose an account.');
    await user.click(form().getByRole('button', { name: 'Other name' }));
    await add();
    expect(says()).toBe('Enter a name.');
    await user.type(form().getByLabelText('Name'), ' gcash');
    await add();
    expect(says()).toBe('You already added this account.');
    await type(user, form().getByLabelText('Name'), 'Paluwagan');
    for (const [text, message] of [['-5', 'below zero'], ['12,50', "can't read"], ['200000000000', 'too large']]) {
      await type(user, amount(), text);
      await add();
      expect(says()).toContain(message);
    }
    await type(user, amount(), '0');
    await add();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(button(/^Paluwagan/).textContent).toContain('₱0.00');
  });

  it('get a new amount without an entry in History', async () => {
    const user = await open(HELD);
    await user.click(button(/^GCash/));
    expect((amount() as HTMLInputElement).value).toBe('300');
    await type(user, amount(), '250.50');
    await user.click(form().getByRole('button', { name: 'Update amount' }));
    expect(total()).toContain('₱5,300.50');
    await waitFor(async () => expect((await saved())!.accounts[0].amountMinor).toBe(25050));
    expect((await saved())!.transactions).toHaveLength(3);
  });

  it('move money without changing the total, and a move can be removed and put back', async () => {
    const user = await open(HELD);
    const before = total();
    await user.click(button('Move money'));
    await user.selectOptions(form().getByLabelText('To'), 'GCash');
    await user.type(amount('Amount'), '80');
    await user.click(form().getByRole('button', { name: 'Move money' }));
    expect(screen.getByRole('alert').textContent).toBe('Choose two different accounts.');
    await user.selectOptions(form().getByLabelText('To'), 'Cash on hand');
    await user.click(form().getByRole('button', { name: 'Move money' }));
    expect(button(/^GCash/).textContent).toContain('₱220.00');
    expect(button(/^Cash on hand/).textContent).toContain('₱180.00');
    expect(total()).toBe(before);
    await user.click(button(/Remove the move/));
    expect(button(/^GCash/).textContent).toContain('₱300.00');
    await user.click(button('Undo'));
    expect(button(/^GCash/).textContent).toContain('₱220.00');
    await waitFor(async () => expect((await saved())!.transfers).toHaveLength(1));
    // An account with moves stays until they are removed.
    await user.click(button(/^GCash/));
    await user.click(form().getByRole('button', { name: 'Remove this account' }));
    expect(screen.getByRole('alert').textContent).toContain('Remove those moves first');
  });

  it('are removed only after a question that names the new total, and Undo brings them back', async () => {
    const user = await open(HELD);
    await user.click(button(/^GCash/));
    await user.click(form().getByRole('button', { name: 'Remove this account' }));
    const question = within(screen.getByRole('alertdialog', { name: 'Remove GCash?' }));
    expect(question.getByText(/changes from ₱5,350.00 to ₱4,850.00/)).toBeTruthy();
    await user.click(question.getByRole('button', { name: 'Remove account' }));
    expect(total()).toContain('₱4,850.00');
    await user.click(button('Undo'));
    expect(total()).toContain('₱5,350.00');
  });

  it('are gone after Start fresh, which says so and can be undone', async () => {
    const user = await open(HELD, 'ledger');
    await user.click(button('Start fresh'));
    const question = within(screen.getByRole('alertdialog'));
    expect(question.getByText(/3 entries and no bills or paydays, and 2 accounts/)).toBeTruthy();
    await user.click(question.getByRole('button', { name: 'Start fresh' }));
    await waitFor(async () => expect((await saved())!.accounts).toBeUndefined());
    await user.click(button('Undo start fresh'));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Bring them back' }));
    await waitFor(async () => expect((await saved())!.accounts).toHaveLength(2));
  });

  it('close a form with Escape and never open the entry form behind it', async () => {
    const user = await open(HELD);
    await user.click(button('Add account'));
    await user.keyboard('n');
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('Home', () => {
  it('has a card for the total and for each account, with its own month', async () => {
    await open({ ...HELD, transactions: [...OLD.transactions, { ...entry('Snack', 'gcash', -40, '2026-12-25'), createdAt: NOW.toISOString() }] }, 'overview');
    expect(screen.getAllByRole('group').map((g) => g.getAttribute('aria-label'))).toEqual(['Total', 'GCash', 'Cash on hand']);
    const gcash = screen.getByRole('group', { name: 'GCash' }).textContent;
    expect(gcash).toMatch(/What you have in GCashG₱260.00December 2026 In ₱0.00 Out ₱240.00/);
    expect(screen.getByRole('group', { name: 'Total' }).textContent).toContain('₱5,310.00');
  });

  it('opens the forms from a card', async () => {
    const user = await open(HELD, 'overview');
    const cash = within(screen.getByRole('group', { name: 'Cash on hand' }));
    await user.click(cash.getByRole('button', { name: 'Move money' }));
    expect((form().getByLabelText('From') as HTMLSelectElement).value).toBe('c');
    await user.keyboard('{Escape}');
    await user.click(cash.getByRole('button', { name: 'Update amount' }));
    expect(screen.getByRole('dialog', { name: 'Cash on hand' })).toBeTruthy();
  });
});

it('the entry form says when an older entry does not change an account', async () => {
  const user = await open(HELD, 'ledger');
  await user.click(screen.getAllByRole('button', { name: 'Add entry' })[0]);
  expect(form().queryByText(/does not change it/)).toBeNull();
  fireEvent.change(form().getByLabelText('Date'), { target: { value: '2026-12-24' } });
  expect(form().getByText(/amount in GCash on Dec 25, 2026/)).toBeTruthy();
  await user.selectOptions(form().getByLabelText('Account'), 'Maya');
  expect(form().queryByText(/does not change it/)).toBeNull();
});

describe('a name that leaves the list', () => {
  const EXTRA = { ...HELD, accounts: [held('s', 'Savings', 10), held('b', 'BPI', 20)] };

  it('is never saved behind another name in the entry form', async () => {
    const user = await open(EXTRA);
    const plus = () => user.click(document.querySelector<HTMLElement>('.dock-add')!);
    await plus();
    await user.selectOptions(form().getByLabelText('Account'), 'Savings');
    await user.click(form().getByRole('button', { name: 'Close' }));
    await user.click(button(/^Savings/));
    await user.click(form().getByRole('button', { name: 'Remove this account' }));
    await user.click(button('Remove account'));
    await plus();
    const shown = (form().getByLabelText('Account') as HTMLSelectElement).value;
    await user.type(amount('Amount'), '5');
    await user.type(form().getByLabelText('Merchant or note'), 'Taho');
    await user.click(form().getByRole('button', { name: 'Save entry' }));
    await waitFor(async () => expect((await saved())!.transactions[0]).toMatchObject({ merchant: 'Taho', account: shown }));
    expect(shown).not.toBe('Savings');
  });

  it('matches old entries that spell a name differently', async () => {
    const user = await open({ ...HELD, accounts: [held('b', 'BPI', 20)], transactions: [entry('x', 'GCASH', -1)] });
    await user.click(document.querySelector<HTMLElement>('.dock-add')!);
    expect((form().getByLabelText('Account') as HTMLSelectElement).value).toBe('GCASH');
  });

  it('does not leave History filtered on nothing', async () => {
    const user = await open(EXTRA, 'ledger');
    await user.selectOptions(screen.getByLabelText('Account'), 'Savings');
    expect(screen.getByText(/No entries match/)).toBeTruthy();
    await user.click(button('Home'));
    await user.click(within(screen.getByRole('group', { name: 'Savings' })).getByRole('button', { name: 'Update amount' }));
    await user.click(form().getByRole('button', { name: 'Remove this account' }));
    await user.click(button('Remove account'));
    await user.click(button('History'));
    expect(screen.getByRole('heading', { name: 'History (3)' })).toBeTruthy();
  });
});

it('Undo says which accounts it removes', async () => {
  const user = await open(HELD, 'ledger');
  await user.click(button('Start fresh'));
  await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Start fresh' }));
  await user.click(button('Home'));
  await user.click(button('Add your GCash, bank or cash'));
  await user.click(form().getByRole('button', { name: 'BPI' }));
  await user.type(amount(), '900');
  await user.click(form().getByRole('button', { name: 'Add account' }));
  await user.click(button('History'));
  await user.click(button('Undo start fresh'));
  expect(screen.getByRole('alertdialog').textContent).toContain('This account will be removed: BPI.');
});

it('a bill added to history says when it does not change the account', async () => {
  const bill = { id: 'b', title: 'Rent', dueDay: 20, type: 'expense', amountMinor: 100, envelopeId: 'food', account: 'GCash', recurring: true };
  const user = await open({ ...HELD, scheduledItems: [bill] }, 'calendar');
  await user.click(within(screen.getByRole('main')).getByRole('button', { name: '20' }));
  await user.click(button(/Add to history/));
  expect(screen.getByText(/GCash stays the same.*Dec 25, 2026/)).toBeTruthy();
});

describe('importing a statement', () => {
  const FILE = 'Date,Description,Amount\n2026-12-20,Old,-500\n2026-12-21,Pay,20';
  async function paste(user: User, csv: string) {
    await user.click(button(/Import a bank/));
    await user.click(screen.getByLabelText('CSV text'));
    await user.paste(csv);
  }

  it('asks for the account, so an older statement does not change the total, and knows it the next time', async () => {
    const user = await open({ ...HELD, transactions: [], accounts: [held('m', 'MariBank', 1000)] }, 'ledger');
    await paste(user, FILE);
    expect((button('Choose the account first') as HTMLButtonElement).disabled).toBe(true);
    await user.selectOptions(screen.getByLabelText(/Which account/), 'MariBank');
    await user.click(button('Yes, import 2'));
    await waitFor(async () => expect((await saved())!.transactions.map((t) => t.account)).toEqual(['MariBank', 'MariBank']));
    await user.click(button('Home'));
    expect(screen.getByRole('group', { name: 'Total' }).textContent).toContain('₱1,000.00');
    await user.click(button('History'));
    await paste(user, FILE);
    expect(screen.getByText('2 duplicates skipped')).toBeTruthy();
  });

  it('does not ask when the file names the account itself', async () => {
    const user = await open(HELD, 'ledger');
    await paste(user, 'Date,Description,Amount,Account\n2026-12-20,Old,-500,Maya');
    expect(screen.queryByLabelText(/Which account/)).toBeNull();
  });
});

describe('the opening', () => {
  const opening = () => document.querySelector('.opening');

  it('plays once, and a tap skips it', async () => {
    calm = false;
    const user = await open(OLD, 'overview');
    expect(opening()).toBeTruthy();
    await user.click(opening()!);
    expect(opening()).toBeNull();
    await user.click(button('Charts'));
    await user.click(button('Home'));
    expect(opening()).toBeNull();
  });

  it('ends by itself with its last movement, not with the coin', async () => {
    calm = false;
    await open(OLD, 'overview');
    fireEvent.animationEnd(document.querySelector('.opening-coin')!);
    expect(opening()).toBeTruthy();
    fireEvent.animationEnd(opening()!);
    expect(opening()).toBeNull();
  });

  it('is skipped when the device asks for less motion', async () => {
    await open(OLD, 'overview');
    expect(opening()).toBeNull();
  });

  it('never covers records that do not open', async () => {
    calm = false;
    await writeMain('garbled');
    window.history.replaceState({}, '', '/app?tour=0');
    render(<Root />);
    await screen.findByRole('button', { name: /Retry|again/i });
    expect(opening()).toBeNull();
  });
});

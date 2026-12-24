// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import App from '../src/App';
import type { Transaction } from '../src/domain/types';
import { resetStorage, V1_RECORD, writeMain } from './support/storageFakes';

const [food] = V1_RECORD.transactions;
const out = (amountMinor: number, envelopeId = 'food'): Transaction => ({ ...food, id: `out-${amountMinor}`, amountMinor, envelopeId });
const moneyIn = (amountMinor: number): Transaction => ({ ...food, id: 'in', type: 'income', envelopeId: 'income', amountMinor });

beforeEach(() => {
  resetStorage();
  vi.useFakeTimers({ now: new Date(2026, 10, 15), toFake: ['Date'] });
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function show(tab: string, transactions: Transaction[]) {
  window.history.replaceState({}, '', `/?tour=0&tab=${tab}`);
  await writeMain({ ...V1_RECORD, transactions });
  render(<App />);
  await screen.findAllByRole('button', { name: /Add entry/ });
  return document.body.textContent;
}

it('says by how much spending passed the money in', async () => {
  expect(await show('insights', [moneyIn(100000), out(900000)])).toContain('You spent ₱8,000.00 more than came in this month.');
  expect(document.body.textContent).toContain('There is nothing left to cover your needs.');
});

it('does not ask for money in as if nothing was spent', async () => {
  expect(await show('insights', [out(50000)])).toContain('You spent ₱500.00 this month, with no money in yet.');
});

it('says nothing about what is left on Home before money comes in', async () => {
  const text = await show('overview', [out(50000)]);
  expect(text).toContain('No money in this month yet');
  expect(text).not.toContain('0% left');
});

it('counts spending from a deleted bucket, and never shows its id', async () => {
  const text = await show('insights', [out(50000, 'custom-1766')]);
  expect(text).not.toContain('No money out this month yet');
  expect(text).toContain('No bucket100%');
  cleanup();
  const history = await show('ledger', [out(50000, 'custom-1766')]);
  expect(history).toContain('No bucket');
  expect(history).not.toContain('custom-1766');
});

it('tells an empty History from a search without results', async () => {
  expect(await show('ledger', [])).toContain('No entries yet');
});

it('does not alarm someone who has no entries yet', async () => {
  const text = await show('insights', []);
  expect(text).toContain('Add an entry to see how long your money would last.');
  expect(text).not.toContain('Nothing left');
});

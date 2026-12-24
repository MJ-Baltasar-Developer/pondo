// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import App from '../src/App';
import { resetStorage, V1_RECORD, writeMain } from './support/storageFakes';

const ENTRIES = { 'Noche Buena': '2026-12-24', 'New shoes': '2026-12-05', 'Bus fare': '2026-11-24', 'Old gift': '2025-12-24' };

beforeEach(() => {
  resetStorage();
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  window.history.replaceState({}, '', '/?tour=0&tab=ledger');
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it.each([
  ['Dec 24', ['Noche Buena', 'Old gift']],
  ['Dec 20', []],
  ['Dec 5', ['New shoes']],
  ['dec 24, 2026', ['Noche Buena']],
  ['December 2026', ['Noche Buena', 'New shoes']],
  ['December 24', ['Noche Buena', 'Old gift']],
  ['December 24, 2026', ['Noche Buena']],
  ['Dec 2026', ['Noche Buena', 'New shoes']],
  ['2026-12-24', ['Noche Buena']],
  ['2026-12', ['Noche Buena', 'New shoes']],
  ['shoes', ['New shoes']],
  ['Jan 1', []]
])('History search for "%s" finds the right entries', async (query, expected) => {
  const [first] = V1_RECORD.transactions;
  await writeMain({
    ...V1_RECORD,
    transactions: Object.entries(ENTRIES).map(([merchant, date]) => ({ ...first, id: merchant, merchant, date }))
  });
  render(<App />);
  await screen.findByText('Noche Buena');
  await userEvent.setup().type(screen.getByRole('searchbox'), query);
  expect(Object.keys(ENTRIES).filter((merchant) => screen.queryByText(merchant))).toEqual(expected);
});

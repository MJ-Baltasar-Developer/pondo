// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';
import { createStarterTransactions, DEFAULT_ENVELOPES, DEFAULT_SCHEDULED_ITEMS } from '../src/domain/defaults';
import type { CurrencyCode } from '../src/domain/types';
import { readMain, resetStorage, V1_RECORD, writeMain } from './support/storageFakes';

beforeEach(() => {
  resetStorage();
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function start(path: string) {
  window.history.replaceState({}, '', path);
  render(
    <StrictMode>
      <App />
    </StrictMode>
  );
  return userEvent.setup();
}

const menu = () => screen.getByLabelText<HTMLSelectElement>('Currency');
const REASON = 'Currency is locked because you have entries. Start Fresh to change it.';
const SAMPLES = {
  schemaVersion: 1 as const,
  currency: 'PHP' as const,
  envelopes: DEFAULT_ENVELOPES,
  transactions: createStarterTransactions('2026-12-24'),
  scheduledItems: DEFAULT_SCHEDULED_ITEMS
};

describe.each(['/?tour=0', '/app?tour=0'])('the currency menu on %s', (path) => {
  it('is locked with a visible reason when there is a real entry', async () => {
    await writeMain(V1_RECORD);
    start(path);
    await waitFor(() => expect(menu().disabled).toBe(true));
    const reason = document.getElementById(menu().getAttribute('aria-describedby')!);
    expect(reason?.textContent).toBe(REASON);
  });

  it('changes with only sample entries, keeping the same numbers', async () => {
    await writeMain(SAMPLES);
    const user = start(path);
    await screen.findByText(/^5 entries saved/);
    await waitFor(() => expect(menu().disabled).toBe(false));
    expect(screen.queryByText(REASON)).toBeNull();
    await user.selectOptions(menu(), 'JPY');
    await waitFor(async () =>
      expect(await readMain()).toMatchObject({
        currency: 'JPY',
        envelopes: [{ monthlyLimitMinor: 10000 }, {}, {}, {}, {}, {}],
        transactions: [{ amountMinor: 52000, currency: 'JPY' }, {}, {}, {}, {}]
      })
    );
  });
});

describe('editing a limit', () => {
  it.each<[CurrencyCode, number, string]>([
    ['PHP', 1050, '10.50'],
    ['USD', 1000000, '10000'],
    ['EUR', 5, '0.05'],
    ['JPY', 5000, '5000']
  ])('keeps a %s limit of %i when saved unchanged', async (currency, limit, shown) => {
    const record = { ...V1_RECORD, currency, envelopes: [{ ...V1_RECORD.envelopes[0], monthlyLimitMinor: limit }] };
    await writeMain(record);
    const user = start('/?tour=0&tab=envelopes');
    await user.click(await screen.findByTitle('Edit monthly limit'));
    const box = screen.getByDisplayValue(shown);
    await user.type(box, '{Enter}');
    await screen.findByTitle('Edit monthly limit');
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect((await readMain())?.envelopes).toEqual(record.envelopes);
  });
});

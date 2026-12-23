import { describe, expect, it } from 'vitest';
import { createStarterTransactions, DEFAULT_ENVELOPES, DEFAULT_SCHEDULED_ITEMS } from '../src/domain/defaults';
import { changeCurrency, countAddedSince, hasRealEntries, loadSample, startFresh } from '../src/domain/ledgerActions';
import { V1_RECORD } from './support/storageFakes';

const state = { ...V1_RECORD, currency: 'USD' as const, scheduledItems: DEFAULT_SCHEDULED_ITEMS };

describe('startFresh', () => {
  it('removes entries and bills and keeps buckets, limits and currency', () => {
    expect(startFresh(state)).toEqual({ ...state, transactions: [], scheduledItems: [] });
    expect(state.transactions).toHaveLength(1);
  });
});

describe('loadSample', () => {
  it('replaces entries, bills and buckets with the sample ones', () => {
    const next = loadSample(state, '2026-12-24');
    expect(next.currency).toBe('USD');
    expect(next.envelopes).toEqual(DEFAULT_ENVELOPES);
    expect(next.scheduledItems).toEqual(DEFAULT_SCHEDULED_ITEMS);
    expect(next.transactions.map((t) => t.id)).toEqual(createStarterTransactions('2026-12-24').map((t) => t.id));
  });
});

describe('countAddedSince', () => {
  it('counts entries that exist now but not before', () => {
    const added = { ...state.transactions[0], id: 'new' };
    expect(countAddedSince({ ...state, transactions: [added, ...state.transactions] }, state)).toBe(1);
    expect(countAddedSince(startFresh(state), state)).toBe(0);
  });

  it('does not count the built-in sample entries', () => {
    expect(countAddedSince(loadSample(state, '2026-12-24'), state)).toBe(0);
  });
});

const samples = () => loadSample({ ...state, currency: 'PHP' }, '2026-12-24');

describe('hasRealEntries', () => {
  it('counts everything but the built-in sample entries', () => {
    expect(hasRealEntries(samples())).toBe(false);
    expect(hasRealEntries(startFresh(state))).toBe(false);
    expect(hasRealEntries(state)).toBe(true);
  });
});

describe('changeCurrency', () => {
  it('refuses when there are real entries', () => {
    expect(() => changeCurrency(state, 'JPY')).toThrow(/locked/);
  });

  it('keeps the same numbers to yen and back', () => {
    const php = samples();
    const yen = changeCurrency(php, 'JPY');
    expect(yen.currency).toBe('JPY');
    expect(yen.envelopes[0].monthlyLimitMinor).toBe(10000);
    expect(yen.scheduledItems![1].amountMinor).toBe(3500);
    expect(yen.transactions[0]).toMatchObject({ amountMinor: 52000, currency: 'JPY' });
    const back = changeCurrency(yen, 'PHP');
    expect(back.envelopes).toEqual(php.envelopes);
    expect(back.scheduledItems).toEqual(php.scheduledItems);
  });

  it('rounds centavos half up when going to yen', () => {
    const limits = [1049, 1050].map((monthlyLimitMinor, i) => ({ ...state.envelopes[0], id: `${i}`, monthlyLimitMinor }));
    const yen = changeCurrency({ ...startFresh(state), envelopes: limits }, 'JPY');
    expect(yen.envelopes.map((e) => e.monthlyLimitMinor)).toEqual([10, 11]);
  });

  it('leaves amounts alone between two-decimal currencies', () => {
    expect(changeCurrency(samples(), 'EUR').envelopes).toEqual(samples().envelopes);
  });
});

describe('loadSample in yen', () => {
  it('shows the same numbers, not a hundred times more', () => {
    const yen = loadSample({ ...state, currency: 'JPY' }, '2026-12-24');
    expect(yen.envelopes[0].monthlyLimitMinor).toBe(10000);
    expect(yen.scheduledItems![0].amountMinor).toBe(26000);
    expect(yen.transactions[1]).toMatchObject({ amountMinor: 4851, currency: 'JPY' });
  });
});

import { describe, expect, it } from 'vitest';
import { createStarterTransactions, DEFAULT_ENVELOPES, DEFAULT_SCHEDULED_ITEMS } from '../src/domain/defaults';
import { countAddedSince, loadSample, startFresh } from '../src/domain/ledgerActions';
import { V1_RECORD } from './support/storageFakes';

const state = { ...V1_RECORD, scheduledItems: DEFAULT_SCHEDULED_ITEMS };

describe('startFresh', () => {
  it('also removes accounts and moved money', () => {
    const next = startFresh({ ...state, accounts: [], transfers: [] });
    expect('accounts' in next || 'transfers' in next).toBe(false);
    expect('accounts' in loadSample({ ...state, accounts: [] }, '2026-12-24')).toBe(false);
  });

  it('removes entries and bills and keeps buckets and limits', () => {
    expect(startFresh(state)).toEqual({ ...state, transactions: [], scheduledItems: [] });
    expect(state.transactions).toHaveLength(1);
  });
});

describe('loadSample', () => {
  it('replaces entries, bills and buckets with the sample ones', () => {
    const next = loadSample(state, '2026-12-24');
    expect(next.currency).toBe('PHP');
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

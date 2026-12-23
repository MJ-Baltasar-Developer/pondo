// @vitest-environment jsdom
// Findings of the second independent review (docs/roxas/05-evaluation.md, Sprint 1b).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { computeTransactionFingerprint, parseCsvForImport } from '../src/domain/csvImport';
import { parseReceiptOrText } from '../src/domain/localHelper';
import { toPesos } from '../src/domain/pesos';
import type { ScheduledItem, Transaction } from '../src/domain/types';
import { loadLedgerState, saveLedgerState } from '../src/storage/db';
import { breakIndexedDb, resetStorage, V1_RECORD, withMerchant, writeMain } from './support/storageFakes';

beforeEach(resetStorage);
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const [entry] = V1_RECORD.transactions;
const read = (csv: string, existing: Transaction[] = []) => parseCsvForImport(csv, 'auto', 'PHP', existing);
const seen = (csv: string, existing: Transaction[] = []) =>
  read(csv, existing).rows.map((r) => [r.transaction.merchant, r.isDuplicate]);
const saved = (csv: string) => read(csv).rows.map((r) => r.transaction);

describe('1. yen imports are recognised after the change to pesos', () => {
  it('matches the same file again', () => {
    // What v1.0 stored for this file while it was set to yen.
    const stored = (['Ramen', 'expense', 5000, '2026-12-01', 'Pay', 'income', 9000, '2026-12-02'] as const);
    const make = (merchant: string, type: 'expense' | 'income', amountMinor: number, date: string) => {
      const t = { ...entry, id: merchant, merchant, type, amountMinor, date, account: 'Cash', currency: 'JPY' } as unknown as Transaction;
      return { ...t, fingerprint: computeTransactionFingerprint(t) };
    };
    const old = [make(stored[0], stored[1], stored[2], stored[3]), make(stored[4], stored[5], stored[6], stored[7])];
    const { state } = toPesos({ ...V1_RECORD, transactions: old });
    const csv = 'Date,Description,Debit,Credit\n2026-12-01,Ramen,5000,\n2026-12-02,Pay,,9000';
    expect(seen(csv, state.transactions)).toEqual([['Ramen', true], ['Pay', true]]);
  });
});

describe('2. equal rows in one file are all real', () => {
  const twice = 'Date,Description,Amount\n2026-12-01,Jeep,-15\n2026-12-01,Jeep,-15';

  it('imports two identical purchases, and neither again', () => {
    expect(seen(twice)).toEqual([['Jeep', false], ['Jeep', false]]);
    expect(seen(twice, saved(twice))).toEqual([['Jeep', true], ['Jeep', true]]);
  });

  it('adds only the one that is missing', () => {
    expect(read(twice, saved(twice).slice(0, 1))).toMatchObject({ newCount: 1, duplicateCount: 1 });
  });

  it.each([
    'Date,Amount,Status,Remarks\n2026-12-01,-500,Completed,Jollibee\n2026-12-01,-500,Completed,Puregold',
    'Date,Fee,Amount,Remarks\n2026-12-01,0,-500,Jollibee\n2026-12-01,0,-500,Puregold',
    'Date,Status,Amount,Memo\n2026-12-01,Completed,-500,Jollibee\n2026-12-01,Completed,-500,Puregold',
    'Date,Branch,Debit,Credit,Remarks\n2026-12-01,Naga,500,,Jollibee\n2026-12-01,Naga,500,,Puregold'
  ])('finds the description in %j', (csv) => {
    expect(seen(csv)).toEqual([['Jollibee', false], ['Puregold', false]]);
  });

  it('loses no row even when the description column is unknown', () => {
    const csv = 'Date,Branch,Debit,Credit,Blah\n2026-12-01,Naga,500,,Jollibee\n2026-12-01,Naga,500,,Puregold';
    expect(read(csv).newCount).toBe(2);
  });
});

describe('3. words that contradict the sign stop the import', () => {
  it.each([
    ['Cash Out', 'Cash In'], ['Withdrawal', 'Deposit'], ['Expense', 'Income'], ['Debit', 'Reversal'], ['DR', 'Total, 2 items'], ['Outflow', 'Inflow']
  ])('%s / %s', (first, second) => {
    const preview = read(`Date,Description,Amount,Type\n2026-12-01,Fee,500,${first}\n2026-12-02,Fix,-10,"${second}"`);
    expect(preview.rows).toEqual([]);
    expect(preview.problem).toMatch(/"Type"/);
  });

  it('stops for an unknown column too', () => {
    expect(read('Date,Direction,Amount\n2026-12-01,Cash Out,500\n2026-12-02,Other,-10').problem).toMatch(/"Direction"/);
  });

  it('still imports signed files whose categories agree with the sign', () => {
    const csv = 'Date,Description,Category,Amount\n2026-12-01,Lunch,Food,-500\n2026-12-02,Pay,Income,900\n2026-12-03,ATM,Withdrawal,-100';
    expect(read(csv).newCount).toBe(3);
  });

  it('does not mistake single letters or a description for direction words', () => {
    const csv = 'Date,Description,Class,Amount\n2026-12-01,Deposit,C,-500\n2026-12-02,Lunch,A,-100';
    expect(read(csv).newCount).toBe(2);
  });
});

describe('4. bills logged while on yen', () => {
  const bill = { id: 'b', title: 'Internet', dueDay: 1, type: 'expense', amountMinor: 169900, envelopeId: 'bills', account: 'GCash', recurring: true } as ScheduledItem;
  const yen = (merchant: string, amountMinor: number) => ({ ...entry, id: merchant, merchant, amountMinor, currency: 'JPY' }) as unknown as Transaction;

  it('keeps the amount of an entry that matches its bill, and converts others', () => {
    const { state, relabelled } = toPesos({
      ...V1_RECORD,
      scheduledItems: [bill],
      transactions: [yen('Internet', 169900), yen('Internet ', 5000), yen('Ramen', 169900)]
    });
    expect(state.transactions.map((t) => t.amountMinor)).toEqual([169900, 500000, 16990000]);
    expect(state.transactions.every((t) => t.currency === 'PHP')).toBe(true);
    expect(relabelled).toBe(3);
  });
});

describe('5. v1.0 used after a save that went to the fallback', () => {
  it('asks instead of hiding the entry made in v1.0', async () => {
    const first = await saveLedgerState(V1_RECORD, { rev: 0, mainRev: 0 });
    if (first.status !== 'saved') throw new Error(first.status);
    const broken = breakIndexedDb();
    expect(await saveLedgerState(withMerchant('new version'), first.base)).toMatchObject({ place: 'backup' });
    broken.mockRestore();
    expect(await loadLedgerState()).toMatchObject({ status: 'data', state: withMerchant('new version') });
    await writeMain(withMerchant('typed in v1.0'));
    const result = await loadLedgerState();
    expect(result.status).toBe('conflict');
    if (result.status === 'conflict') expect(result.copies.map((c) => c.state)).toEqual([withMerchant('typed in v1.0'), withMerchant('new version')]);
  });
});

describe('6. other currencies', () => {
  it.each(['Lunch 12 USD', 'USD 10 taxi', 'Tea 10 €', 'Gift £10', 'Book 300 yen', 'S$ 5 bus'])('the helper refuses "%s"', (text) => {
    expect(() => parseReceiptOrText(text, '2026-12-24')).toThrow(/pesos/);
  });

  it.each(['Lunch 120', 'Paid Meralco 3,250.50 via GCash', 'PHP 90 jeep', '₱90 jeep', 'Eureka vacuum 500'])('the helper still reads "%s"', (text) => {
    expect(parseReceiptOrText(text, '2026-12-24')).toBeTruthy();
  });

  it('notices a column named "Curr"', () => {
    expect(read('Date,Description,Curr,Amount\n2026-12-01,Fee,USD,-5\n2026-12-02,Lunch,PHP,-7')).toMatchObject({ newCount: 1, skippedErrors: 1 });
  });

  it('does not read "-1.234" as 1.23, but allows extra zeros', () => {
    expect(read('Date,Description,Amount\n2026-12-01,Fee,-1.234\n2026-12-02,Lunch,-7.5000').rows.map((r) => r.transaction.amountMinor)).toEqual([750]);
  });
});

describe('7. a yen amount too large for pesos', () => {
  it('counts as damage, so a saved copy can be restored', async () => {
    await writeMain({ ...V1_RECORD, transactions: [{ ...entry, currency: 'JPY', amountMinor: Number.MAX_SAFE_INTEGER }] });
    expect(await loadLedgerState()).toMatchObject({ status: 'failed', damaged: true });
  });
});

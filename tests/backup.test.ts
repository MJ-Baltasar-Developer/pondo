import { describe, expect, it } from 'vitest';
import { parseBackup } from '../src/domain/backup';
import { DEFAULT_SCHEDULED_ITEMS } from '../src/domain/defaults';
import { buildSnapshot } from '../src/storage/db';
import { V1_RECORD } from './support/storageFakes';

const entry = V1_RECORD.transactions[0];
const bucket = V1_RECORD.envelopes[0];
const bill = DEFAULT_SCHEDULED_ITEMS[1];
const GOOD = { ...V1_RECORD, scheduledItems: [bill], exportedAt: '2026-11-30T08:00:00.000Z' };

const parse = (value: unknown) => parseBackup(typeof value === 'string' ? value : JSON.stringify(value));
const withEntry = (patch: object) => ({ ...GOOD, transactions: [entry, { ...entry, id: 'b', ...patch }] });

function message(value: unknown): string {
  const result = parse(value);
  if (result.ok) throw new Error('expected the file to be refused');
  return result.message;
}

function state(value: unknown) {
  const result = parse(value);
  if (!result.ok) throw new Error(result.message);
  return result.state;
}

describe('a good backup', () => {
  it('gives back exactly the records that were saved', () => {
    const records = { ...V1_RECORD, scheduledItems: [bill] };
    expect(state(buildSnapshot(records))).toEqual(records);
  });

  it('reports the counts and the export date', () => {
    expect(parse(GOOD)).toMatchObject({ ok: true, entries: 1, bills: 1, exportedAt: GOOD.exportedAt });
  });

  it('restores a file without bills with no bills', () => {
    const { scheduledItems: _, ...noBills } = GOOD;
    expect(state(noBills).scheduledItems).toEqual([]);
  });

  it('reads a missing currency as PHP', () => {
    const { currency: _, ...old } = GOOD;
    expect(state(old).currency).toBe('PHP');
  });

  it('ignores a byte order mark', () => {
    expect(parse('\uFEFF' + JSON.stringify(GOOD)).ok).toBe(true);
  });
});

describe('things v1.0 itself could save', () => {
  it.each([
    ['an entry whose bucket was deleted', { envelopeId: 'custom-gone' }],
    ['a month that does not exist', { date: '2026-25-12' }],
    ['a day that does not exist', { date: '2026-02-31' }],
    ['a cleared date', { date: '' }],
    ['a date from a cleared month box', { date: '-NaN' }],
    ['a date from a typed month box', { date: '2026-1-05' }],
    ['a zero amount from a CSV cell like 0.0', { amountMinor: 0 }],
    ['an empty note', { merchant: '' }]
  ])('restores %s', (_name, patch) => {
    expect(state(withEntry(patch)).transactions[1]).toMatchObject(patch);
  });

  it('restores an entry in another currency, as pesos', () => {
    expect(state(withEntry({ currency: 'USD' })).transactions[1].currency).toBe('PHP');
  });

  it('restores a bill saved without a due day', () => {
    expect(state({ ...GOOD, scheduledItems: [{ ...bill, dueDay: null }] }).scheduledItems).toHaveLength(1);
  });

  it('restores a file with no buckets', () => {
    expect(state({ ...GOOD, envelopes: [] }).envelopes).toEqual([]);
  });
});

describe('a bad backup', () => {
  it.each([
    ['not JSON', '{oops', /not a Pondo backup/],
    ['another kind of file', [1, 2], /not a Pondo backup/],
    ['another version', { ...GOOD, schemaVersion: 3 }, /not a Pondo backup/],
    ['an unknown currency', { ...GOOD, currency: 'BTC' }, /currency/],
    ['no entries list', { ...GOOD, transactions: undefined }, /entries is missing/],
    ['no buckets list', { ...GOOD, envelopes: undefined }, /buckets is missing/],
    ['bills that are not a list', { ...GOOD, scheduledItems: 5 }, /bills and paydays/]
  ])('refuses %s', (_name, value, expected) => {
    expect(message(value)).toMatch(expected);
  });

  it.each([
    ['a text amount', { amountMinor: '450' }, 'amount'],
    ['a fractional amount', { amountMinor: 4.5 }, 'amount'],
    ['a negative amount', { amountMinor: -1 }, 'amount'],
    ['a huge amount', { amountMinor: 1e20 }, 'amount'],
    ['another date layout', { date: '12/01/2026' }, 'date'],
    ['no date', { date: undefined }, 'date'],
    ['an unknown currency', { currency: 'BTC' }, 'currency'],
    ['no id', { id: '' }, 'id'],
    ['a repeated id', { id: entry.id }, 'id'],
    ['an unknown type', { type: 'transfer' }, 'type'],
    ['no name', { merchant: undefined }, 'name'],
    ['no account', { account: 3 }, 'account'],
    ['no bucket', { envelopeId: undefined }, 'bucket'],
    ['a bad created time', { createdAt: 12 }, 'time']
  ])('names the entry with %s', (_name, patch, part) => {
    expect(message(withEntry(patch))).toMatch(new RegExp(`^Entry 2 .*${part}`));
  });

  it.each([
    ['no id', { id: undefined }],
    ['no name', { name: undefined }],
    ['a negative limit', { monthlyLimitMinor: -5 }],
    ['a fractional limit', { monthlyLimitMinor: 0.5 }]
  ])('names the bucket with %s', (_name, patch) => {
    expect(message({ ...GOOD, envelopes: [{ ...bucket, ...patch }] })).toMatch(/^Bucket 1 /);
  });

  it('refuses two buckets with one id', () => {
    expect(message({ ...GOOD, envelopes: [bucket, bucket] })).toMatch(/^Bucket 2 /);
  });

  it.each([
    ['no id', { id: undefined }],
    ['day 0', { dueDay: 0 }],
    ['day 32', { dueDay: 32 }],
    ['an unknown type', { type: 'x' }],
    ['a text amount', { amountMinor: '5' }],
    ['no title', { title: undefined }]
  ])('names the bill with %s', (_name, patch) => {
    expect(message({ ...GOOD, scheduledItems: [{ ...bill, ...patch }] })).toMatch(/^Bill or payday 1 /);
  });
});

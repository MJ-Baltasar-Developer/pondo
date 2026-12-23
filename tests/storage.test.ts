// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createLedgerSaver,
  loadLedgerState,
  resolveConflict,
  restoreOverDamaged,
  saveLedgerState,
  useOtherCopy
} from '../src/storage/db';
import type { LoadResult, SaveResult } from '../src/storage/db';
import {
  breakIndexedDb,
  breakLocalStorageWrites,
  readFallback,
  readMain,
  resetStorage,
  V1_RECORD,
  withMerchant,
  writeFallback,
  writeMain
} from './support/storageFakes';

beforeEach(resetStorage);
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function loadData(): Promise<Extract<LoadResult, { status: 'data' | 'empty' }>> {
  const result = await loadLedgerState();
  if (result.status !== 'data' && result.status !== 'empty') throw new Error(`load was ${result.status}`);
  return result;
}

function merchantOf(record: unknown): string {
  return (record as typeof V1_RECORD).transactions[0].merchant;
}

describe('loading', () => {
  it('opens a saved v1.0 record with identical contents, as rev 0', async () => {
    await writeMain(V1_RECORD);
    const result = await loadLedgerState();
    expect(result).toEqual({ status: 'data', state: V1_RECORD, base: { rev: 0, mainRev: 0 } });
  });

  it('is empty only when both places were read and hold nothing', async () => {
    expect((await loadLedgerState()).status).toBe('empty');
  });

  it('fails, not empty, when the main copy cannot be read', async () => {
    breakIndexedDb();
    expect(await loadLedgerState()).toEqual({ status: 'failed' });
  });

  it('fails but offers the backup when only the main read fails', async () => {
    writeFallback(V1_RECORD);
    breakIndexedDb();
    const result = await loadLedgerState();
    expect(result).toMatchObject({ status: 'failed', backup: { state: V1_RECORD } });
  });

  it('fails when the fallback cannot be read', async () => {
    vi.spyOn(localStorage, 'getItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    expect((await loadLedgerState()).status).toBe('failed');
  });

  it.each([
    ['a string', 'hello'],
    ['another schema', { ...V1_RECORD, schemaVersion: 2 }],
    ['no transactions', { schemaVersion: 1, currency: 'PHP', envelopes: [] }],
    ['a bad entry', { ...V1_RECORD, transactions: [null] }],
    ['an unknown currency', { ...V1_RECORD, currency: 'XXX' }]
  ])('fails on a main record with %s and keeps it', async (_name, bad) => {
    await writeMain(bad);
    expect((await loadLedgerState()).status).toBe('failed');
    expect(await readMain()).toEqual(bad);
  });

  it('fails on an unparseable fallback and keeps it', async () => {
    writeFallback('{not json');
    expect((await loadLedgerState()).status).toBe('failed');
    expect(localStorage.getItem('localledger-fallback-v1')).toBe('{not json');
  });

  it('opens a newer fallback over an older main copy', async () => {
    await writeMain({ ...withMerchant('old'), rev: 2 });
    writeFallback({ ...withMerchant('new'), rev: 3 });
    const result = await loadData();
    expect(result.base).toEqual({ rev: 3, mainRev: 2 });
    expect(result.status === 'data' && merchantOf(result.state)).toBe('new');
  });

  it('opens a newer main copy over an older fallback', async () => {
    await writeMain({ ...withMerchant('new'), rev: 4 });
    writeFallback({ ...withMerchant('old'), rev: 3 });
    const result = await loadData();
    expect(result.status === 'data' && merchantOf(result.state)).toBe('new');
  });

  it('treats two identical unnumbered copies as data', async () => {
    await writeMain(V1_RECORD);
    writeFallback(V1_RECORD);
    expect((await loadLedgerState()).status).toBe('data');
  });

  it('reports a conflict for two different unnumbered copies', async () => {
    await writeMain(withMerchant('main'));
    writeFallback(withMerchant('fallback'));
    const result = await loadLedgerState();
    expect(result).toMatchObject({
      status: 'conflict',
      copies: [{ source: 'main' }, { source: 'backup' }]
    });
  });
});

const BAD_MAIN = { ...V1_RECORD, transactions: 'garbled', rev: 7 };
const BAD_FALLBACK = '{not json';
const DAMAGED_KEY = 'localledger-fallback-v1-damaged';

async function damagedLoad() {
  const result = await loadLedgerState();
  if (result.status !== 'failed' || !result.backup || !result.damagedValue) throw new Error('expected damage');
  return { damaged: result.damagedValue, good: result.backup };
}

describe('a damaged copy', () => {
  it('is marked damaged when every failed place was read', async () => {
    await writeMain(BAD_MAIN);
    writeFallback(withMerchant('good'));
    expect(await loadLedgerState()).toMatchObject({ status: 'failed', damaged: true, backup: { source: 'backup' } });
  });

  it('is marked damaged, with nothing to open, when both are damaged', async () => {
    await writeMain(BAD_MAIN);
    writeFallback(BAD_FALLBACK);
    expect(await loadLedgerState()).toEqual({ status: 'failed', damaged: true });
  });

  it('is not marked damaged when the other place could not be read', async () => {
    writeFallback(BAD_FALLBACK);
    breakIndexedDb();
    expect(await loadLedgerState()).toEqual({ status: 'failed' });
  });

  it('is not marked damaged when only reading failed', async () => {
    writeFallback(V1_RECORD);
    breakIndexedDb();
    expect(await loadLedgerState()).not.toHaveProperty('damaged');
  });

  it('in the main place is set aside, and the fallback takes over', async () => {
    await writeMain(BAD_MAIN);
    writeFallback({ ...withMerchant('good'), rev: 2 });
    const { damaged, good } = await damagedLoad();
    const base = await useOtherCopy(damaged, good);
    expect(base).toEqual({ rev: 8, mainRev: 8 });
    expect(await readMain('damaged')).toEqual(BAD_MAIN);
    expect(await loadLedgerState()).toEqual({ status: 'data', state: withMerchant('good'), base });
    expect(await saveLedgerState(withMerchant('next'), base)).toMatchObject({ status: 'saved', place: 'main' });
  });

  it('in the fallback is set aside, and the main copy is untouched', async () => {
    await writeMain(withMerchant('good'));
    writeFallback(BAD_FALLBACK);
    const { damaged, good } = await damagedLoad();
    const base = await useOtherCopy(damaged, good);
    expect(localStorage.getItem(DAMAGED_KEY)).toBe(BAD_FALLBACK);
    expect(readFallback()).toBeNull();
    expect(await readMain()).toEqual(withMerchant('good'));
    expect((await loadLedgerState()).status).toBe('data');
    expect(await saveLedgerState(withMerchant('next'), base)).toMatchObject({ status: 'saved', place: 'main' });
  });

  it('never overwrites an earlier set-aside main value', async () => {
    await writeMain('earlier', 'damaged');
    await writeMain(BAD_MAIN);
    writeFallback(V1_RECORD);
    const { damaged, good } = await damagedLoad();
    await useOtherCopy(damaged, good);
    expect(await readMain('damaged')).toBe('earlier');
    expect(await readMain('damaged-2')).toEqual(BAD_MAIN);
  });

  it('never overwrites an earlier set-aside fallback', async () => {
    localStorage.setItem(DAMAGED_KEY, 'earlier');
    await writeMain(V1_RECORD);
    writeFallback(BAD_FALLBACK);
    const { damaged, good } = await damagedLoad();
    await useOtherCopy(damaged, good);
    expect(localStorage.getItem(DAMAGED_KEY)).toBe('earlier');
    expect(localStorage.getItem(`${DAMAGED_KEY}-2`)).toBe(BAD_FALLBACK);
  });

  it('keeps the damaged fallback when it cannot be set aside', async () => {
    await writeMain(V1_RECORD);
    writeFallback(BAD_FALLBACK);
    const { damaged, good } = await damagedLoad();
    breakLocalStorageWrites();
    await expect(useOtherCopy(damaged, good)).rejects.toThrow();
    expect(localStorage.getItem('localledger-fallback-v1')).toBe(BAD_FALLBACK);
  });

  it('changes nothing if the damaged main value changed', async () => {
    await writeMain(BAD_MAIN);
    writeFallback(V1_RECORD);
    const { damaged, good } = await damagedLoad();
    await writeMain(withMerchant('repaired elsewhere'));
    await expect(useOtherCopy(damaged, good)).rejects.toThrow();
    expect(await readMain()).toEqual(withMerchant('repaired elsewhere'));
    expect(await readMain('damaged')).toBeUndefined();
  });

  it('changes nothing if the good copy changed', async () => {
    await writeMain(V1_RECORD);
    writeFallback(BAD_FALLBACK);
    const { damaged, good } = await damagedLoad();
    await writeMain({ ...withMerchant('other tab'), rev: 1 });
    await expect(useOtherCopy(damaged, good)).rejects.toThrow();
    expect(localStorage.getItem('localledger-fallback-v1')).toBe(BAD_FALLBACK);
  });
});

describe('the previous copy', () => {
  const previous = { reason: 'start-fresh', savedAt: '2026-12-01T00:00:00.000Z', state: V1_RECORD };

  it('is loaded with the records', async () => {
    await writeMain(V1_RECORD);
    await writeMain(previous, 'previous');
    expect(await loadLedgerState()).toMatchObject({ status: 'data', previous });
  });

  it.each([
    ['a string', 'junk'],
    ['damaged records', { ...previous, state: { schemaVersion: 1 } }],
    ['no time', { reason: 'x', state: V1_RECORD }]
  ])('is ignored when it is %s, without failing the load', async (_name, bad) => {
    await writeMain(V1_RECORD);
    await writeMain(bad, 'previous');
    const result = await loadLedgerState();
    expect(result.status).toBe('data');
    expect(result).not.toHaveProperty('previous');
  });

  it('is kept by the saver until a save reaches the main place', async () => {
    const kept: boolean[] = [];
    const saver = createLedgerSaver({ rev: 0, mainRev: 0 }, (_r, undoWaiting) => kept.push(undoWaiting));
    const broken = breakIndexedDb();
    await saver.save(withMerchant('one'), previous);
    broken.mockRestore();
    await saver.save(withMerchant('two'));
    expect(kept).toEqual([true, false]);
    expect(await readMain('previous')).toEqual(previous);
  });
});

describe('restoring over damaged records', () => {
  const restored = withMerchant('from file');

  it('sets both damaged values aside and writes the restored records', async () => {
    await writeMain(BAD_MAIN);
    writeFallback(BAD_FALLBACK);
    await restoreOverDamaged(restored);
    expect(await readMain('damaged')).toEqual(BAD_MAIN);
    expect(localStorage.getItem(DAMAGED_KEY)).toBe(BAD_FALLBACK);
    expect(await loadLedgerState()).toMatchObject({ status: 'data', state: restored, base: { rev: 8, mainRev: 8 } });
  });

  it('works when only the main place holds anything', async () => {
    await writeMain('junk');
    await restoreOverDamaged(restored);
    expect(await readMain('damaged')).toBe('junk');
    expect(await loadLedgerState()).toMatchObject({ status: 'data', state: restored });
  });

  it.each(['main', 'fallback'])('keeps a readable %s copy as the undo copy', async (good) => {
    if (good === 'main') {
      await writeMain(withMerchant('good'));
      writeFallback(BAD_FALLBACK);
    } else {
      await writeMain(BAD_MAIN);
      writeFallback(withMerchant('good'));
    }
    await restoreOverDamaged(restored);
    expect(await loadLedgerState()).toMatchObject({
      status: 'data',
      state: restored,
      previous: { reason: 'restore', state: withMerchant('good') }
    });
  });

  it('refuses when a place cannot be read', async () => {
    writeFallback(BAD_FALLBACK);
    const broken = breakIndexedDb();
    await expect(restoreOverDamaged(restored)).rejects.toThrow();
    broken.mockRestore();
    expect(localStorage.getItem('localledger-fallback-v1')).toBe(BAD_FALLBACK);
    expect(await readMain()).toBeUndefined();
  });

  it('refuses when nothing is damaged any more', async () => {
    await writeMain(V1_RECORD);
    await expect(restoreOverDamaged(restored)).rejects.toThrow();
    expect(await readMain()).toEqual(V1_RECORD);
  });

  it('keeps the damaged fallback when it cannot be set aside', async () => {
    writeFallback(BAD_FALLBACK);
    breakLocalStorageWrites();
    await expect(restoreOverDamaged(restored)).rejects.toThrow();
    expect(localStorage.getItem('localledger-fallback-v1')).toBe(BAD_FALLBACK);
    expect(await readMain()).toBeUndefined();
  });
});

describe('resolving a conflict', () => {
  it.each([0, 1])('opens copy %i and keeps the other as the previous copy', async (pick) => {
    await writeMain(withMerchant('main'));
    writeFallback(withMerchant('fallback'));
    const result = await loadLedgerState();
    if (result.status !== 'conflict') throw new Error('expected conflict');
    const chosen = result.copies[pick];
    const other = result.copies[1 - pick];

    const base = await resolveConflict(chosen, other);

    expect(base).toEqual({ rev: 1, mainRev: 1 });
    expect(merchantOf(await readMain())).toBe(merchantOf(chosen.state));
    const previous = await readMain<{ reason: string; savedAt: string; state: unknown }>('previous');
    expect(previous).toMatchObject({ reason: 'conflict', state: other.state });
    expect(previous?.savedAt).toEqual(expect.any(String));
    const again = await loadData();
    expect(again.status === 'data' && again.state).toEqual(chosen.state);
  });

  it('refuses if the main copy changed since it was shown', async () => {
    await writeMain(withMerchant('main'));
    writeFallback(withMerchant('fallback'));
    const result = await loadLedgerState();
    if (result.status !== 'conflict') throw new Error('expected conflict');
    await writeMain({ ...withMerchant('other tab'), rev: 1 });
    await expect(resolveConflict(result.copies[1], result.copies[0])).rejects.toThrow();
    expect(merchantOf(await readMain())).toBe('other tab');
  });
});

describe('saving', () => {
  it('writes rev + 1 and a time, keeping the state at the top level', async () => {
    await writeMain(V1_RECORD);
    const { base } = await loadData();
    const result = await saveLedgerState(withMerchant('changed'), base);
    expect(result).toEqual({ status: 'saved', place: 'main', base: { rev: 1, mainRev: 1 } });
    expect(await readMain()).toEqual({ ...withMerchant('changed'), rev: 1, savedAt: expect.any(String) });
  });

  it('asks for strict durability', async () => {
    const spy = vi.spyOn((await import('fake-indexeddb')).IDBDatabase.prototype, 'transaction');
    await saveLedgerState(V1_RECORD, { rev: 0, mainRev: 0 });
    expect(spy).toHaveBeenCalledWith('state', 'readwrite', { durability: 'strict' });
  });

  it('refuses a save from an outdated tab and writes nothing', async () => {
    await writeMain(V1_RECORD);
    const tabA = await loadData();
    const tabB = await loadData();
    await saveLedgerState(withMerchant('from B'), tabB.base);
    const result = await saveLedgerState(withMerchant('from A'), tabA.base);
    expect(result).toEqual({ status: 'stale' });
    expect(merchantOf(await readMain())).toBe('from B');
    expect(readFallback()).toBeNull();
  });

  it('refuses when another tab saved a newer fallback copy', async () => {
    await writeMain({ ...V1_RECORD, rev: 1 });
    const { base } = await loadData();
    writeFallback({ ...withMerchant('other tab'), rev: 2 });
    expect(await saveLedgerState(withMerchant('mine'), base)).toEqual({ status: 'stale' });
  });

  it('falls back with a rev above both copies, and the newest wins next start', async () => {
    await writeMain({ ...V1_RECORD, rev: 2 });
    writeFallback({ ...withMerchant('older'), rev: 1 });
    const { base } = await loadData();
    const broken = breakIndexedDb();
    const result = await saveLedgerState(withMerchant('in fallback'), base);
    expect(result).toEqual({ status: 'saved', place: 'backup', base: { rev: 3, mainRev: 2 } });
    expect(readFallback()).toMatchObject({ rev: 3 });
    broken.mockRestore();
    const next = await loadData();
    expect(next.status === 'data' && merchantOf(next.state)).toBe('in fallback');
  });

  it('keeps saving after a fallback save', async () => {
    await writeMain(V1_RECORD);
    const { base } = await loadData();
    const broken = breakIndexedDb();
    const first = await saveLedgerState(withMerchant('one'), base);
    broken.mockRestore();
    if (first.status !== 'saved') throw new Error(first.status);
    const second = await saveLedgerState(withMerchant('two'), first.base);
    expect(second).toEqual({ status: 'saved', place: 'main', base: { rev: 2, mainRev: 2 } });
    const next = await loadData();
    expect(next.status === 'data' && merchantOf(next.state)).toBe('two');
  });

  it('says so when both saves fail', async () => {
    breakIndexedDb();
    breakLocalStorageWrites();
    expect(await saveLedgerState(V1_RECORD, { rev: 0, mainRev: 0 })).toEqual({ status: 'failed' });
  });

  it('writes an undo copy in the same transaction when given one', async () => {
    await saveLedgerState(withMerchant('after'), { rev: 0, mainRev: 0 }, { reason: 'test', state: V1_RECORD });
    expect(await readMain('previous')).toMatchObject({ reason: 'test', state: V1_RECORD });
  });

  it('writes neither record when the transaction fails', async () => {
    await writeMain(V1_RECORD);
    const { IDBObjectStore } = await import('fake-indexeddb');
    const realPut = IDBObjectStore.prototype.put;
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: InstanceType<typeof IDBObjectStore>, value, key) {
      if (key === 'ledger-v1') throw new DOMException('no space', 'QuotaExceededError');
      return realPut.call(this, value, key);
    });
    await saveLedgerState(withMerchant('after'), { rev: 0, mainRev: 0 }, { reason: 'test', state: V1_RECORD });
    vi.restoreAllMocks();
    expect(await readMain('previous')).toBeUndefined();
    expect(await readMain()).toEqual(V1_RECORD);
  });
});

describe('the saver', () => {
  it('runs saves one after another and ends with the latest state', async () => {
    const results: SaveResult[] = [];
    const saver = createLedgerSaver({ rev: 0, mainRev: 0 }, (r) => results.push(r));
    void saver.save(withMerchant('one'));
    void saver.save(withMerchant('two'));
    await saver.save(withMerchant('three'));
    expect(results.every((r) => r.status === 'saved')).toBe(true);
    expect(merchantOf(await readMain())).toBe('three');
  });

  it('keeps an undo copy that was still waiting', async () => {
    const saver = createLedgerSaver({ rev: 0, mainRev: 0 }, () => {});
    void saver.save(withMerchant('one'));
    void saver.save(withMerchant('two'), { reason: 'test', state: withMerchant('one') });
    await saver.save(withMerchant('three'));
    expect(await readMain('previous')).toMatchObject({ reason: 'test' });
  });

  it('keeps the newest undo copy when two are waiting', async () => {
    const saver = createLedgerSaver({ rev: 0, mainRev: 0 }, () => {});
    void saver.save(withMerchant('one'));
    void saver.save(withMerchant('two'), { reason: 'older', state: withMerchant('one') });
    await saver.save(withMerchant('three'), { reason: 'newer', state: withMerchant('two') });
    expect(await readMain('previous')).toMatchObject({ reason: 'newer' });
  });

  it('stops saving after a stale result', async () => {
    await writeMain({ ...withMerchant('theirs'), rev: 5 });
    const results: SaveResult[] = [];
    const saver = createLedgerSaver({ rev: 0, mainRev: 0 }, (r) => results.push(r));
    await saver.save(withMerchant('mine'));
    await saver.save(withMerchant('mine again'));
    expect(results).toEqual([{ status: 'stale' }]);
    expect(merchantOf(await readMain())).toBe('theirs');
  });
});

describe('after the Sprint 1 review', () => {
  const [entry] = V1_RECORD.transactions;
  const bill = { id: 'b', title: 'Rent', dueDay: 1, type: 'expense', amountMinor: 1, envelopeId: 'bills', account: 'Cash', recurring: true };

  it.each([
    ['an entry amount', { ...V1_RECORD, transactions: [{ ...entry, amountMinor: 10.5 }] }],
    ['a missing entry amount', { ...V1_RECORD, transactions: [{ ...entry, amountMinor: undefined }] }],
    ['an entry date', { ...V1_RECORD, transactions: [{ ...entry, date: 5 }] }],
    ['a limit', { ...V1_RECORD, envelopes: [{ ...V1_RECORD.envelopes[0], monthlyLimitMinor: '1000' }] }],
    ['a bill amount', { ...V1_RECORD, scheduledItems: [{ ...bill, amountMinor: 0.1 }] }]
  ])('treats %s the screen cannot show as damage', async (_, record) => {
    await writeMain(record);
    expect(await loadLedgerState()).toMatchObject({ status: 'failed', damaged: true });
  });

  it('opens odd values that v1.0 itself could save', async () => {
    const { createdAt: _, ...undated } = entry;
    const record = {
      ...V1_RECORD,
      transactions: [undated, { ...undated, id: 'x', amountMinor: 0, date: '' }, { ...entry, id: 'y', date: '2026-25-12' }],
      scheduledItems: [{ ...bill, dueDay: null }]
    };
    await writeMain(record);
    const result = await loadLedgerState();
    expect(result.status).toBe('data');
    if (result.status === 'data') expect(result.state.transactions.map((t) => t.createdAt)).toEqual(['', '', entry.createdAt]);
  });

  it('removes an older numbered fallback once the main save worked, so v1.0 used later keeps its entries', async () => {
    writeFallback({ ...withMerchant('old'), rev: 3, savedAt: '2026-12-01T00:00:00.000Z' });
    const result = await saveLedgerState(withMerchant('new'), { rev: 3, mainRev: 0 });
    expect(result).toMatchObject({ status: 'saved', place: 'main' });
    expect(readFallback()).toBeNull();
    await writeMain(withMerchant('typed in v1.0'));
    const loaded = await loadLedgerState();
    expect(loaded.status === 'data' && loaded.state.transactions[0].merchant).toBe('typed in v1.0');
  });

  it('never removes a fallback it cannot compare', async () => {
    writeFallback(withMerchant('unnumbered'));
    await saveLedgerState(withMerchant('new'), { rev: 0, mainRev: 0 });
    expect(readFallback()).not.toBeNull();
  });
});

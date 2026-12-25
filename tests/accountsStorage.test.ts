// Accounts and moved money must survive every way records are copied.
import { beforeEach, describe, expect, it } from 'vitest';
import { parseBackup } from '../src/domain/backup';
import type { Account, Transfer } from '../src/domain/types';
import { buildSnapshot, loadLedgerState, resolveConflict, saveLedgerState } from '../src/storage/db';
import { breakIndexedDb, resetStorage, V1_RECORD, writeFallback, writeMain } from './support/storageFakes';

const at = '2026-12-25T04:00:00.000Z';
const accounts: Account[] = [
  { id: 'g', name: 'GCash', amountMinor: 325050, setOn: '2026-12-25', setAt: at },
  { id: 'c', name: 'Cash', amountMinor: 0, setOn: '2026-12-25', setAt: at }
];
const transfers: Transfer[] = [{ id: 'm', date: '2026-12-25', fromId: 'g', toId: 'c', amountMinor: 5000, createdAt: at }];
const RECORD = { ...V1_RECORD, accounts, transfers };

beforeEach(resetStorage);

async function loaded() {
  const result = await loadLedgerState();
  if (result.status !== 'data') throw new Error(result.status);
  return result;
}

describe('accounts are kept', () => {
  it('when saved, and in the undo copy', async () => {
    await saveLedgerState(V1_RECORD, { rev: 0, mainRev: 0 }, { reason: 'restore', state: RECORD });
    const { state, previous, base } = await loaded();
    expect('accounts' in state).toBe(false);
    expect(previous!.state).toEqual(RECORD);
    await saveLedgerState(RECORD, base);
    expect((await loaded()).state).toEqual(RECORD);
  });

  it('in the fallback copy', async () => {
    const broken = breakIndexedDb();
    expect(await saveLedgerState(RECORD, { rev: 0, mainRev: 0 })).toMatchObject({ place: 'backup' });
    broken.mockRestore();
    expect((await loaded()).state).toEqual(RECORD);
  });

  it('when one of two copies is chosen, also if only the accounts differ', async () => {
    await writeMain(V1_RECORD);
    writeFallback(RECORD);
    const result = await loadLedgerState();
    if (result.status !== 'conflict') throw new Error(result.status);
    await resolveConflict(result.copies[1], result.copies[0]);
    expect((await loaded()).state).toEqual(RECORD);
  });

  it('in a saved file that is restored', () => {
    expect(parseBackup(JSON.stringify(buildSnapshot(RECORD)))).toMatchObject({ ok: true, accounts: 2, state: RECORD });
  });
});

it('records from 1.0.3 stay without accounts in a saved file', () => {
  expect(Object.keys(buildSnapshot(V1_RECORD))).not.toContain('accounts');
});

it('damaged accounts are not opened as if they were fine', async () => {
  await writeMain({ ...RECORD, accounts: [{ ...accounts[0], amountMinor: 1.5 }] });
  expect(await loadLedgerState()).toMatchObject({ status: 'failed', damaged: true });
});

describe('a file with wrong accounts is refused', () => {
  const [gcash, cash] = accounts;
  it.each([
    ['no name', { accounts: [{ ...gcash, name: ' ' }], transfers: [] }, 'Account 1 has a name'],
    ['less than zero', { accounts: [{ ...gcash, amountMinor: -1 }], transfers: [] }, 'Account 1 has an amount'],
    ['too much', { accounts: [{ ...gcash, amountMinor: Number.MAX_SAFE_INTEGER }], transfers: [] }, 'Account 1 has an amount'],
    ['no day', { accounts: [{ ...gcash, setOn: '' }], transfers: [] }, 'Account 1 has a date'],
    ['the same account twice', { accounts: [gcash, { ...cash, name: 'gcash' }], transfers: [] }, 'twice'],
    ['a move to nowhere', { accounts, transfers: [{ ...transfers[0], toId: 'x' }] }, 'Moved money 1 has an account'],
    ['a move without accounts', { accounts: undefined, transfers }, 'Moved money 1 has an account'],
    ['accounts that are not a list', { accounts: {} }, 'accounts in this file'],
    ['moves that are not a list', { transfers: 'x' }, 'moved money in this file']
  ])('%s', (_name, change, message) => {
    const result = parseBackup(JSON.stringify({ ...RECORD, ...change }));
    expect(result.ok ? 'accepted' : result.message).toContain(message);
  });
});

import { describe, expect, it } from 'vitest';
import { accountChoices, accountMonth, accountName, accountTotals, amountToday } from '../src/domain/accounts';
import { computeLedgerSummary } from '../src/domain/ledger';
import type { Account, Transaction, Transfer } from '../src/domain/types';

const NOON = '2026-12-25T04:00:00.000Z';
const BEFORE = '2026-12-25T03:00:00.000Z';
const AFTER = '2026-12-25T05:00:00.000Z';
const account = (name: string, pesos: number): Account => ({ id: name, name, amountMinor: pesos * 100, setOn: '2026-12-25', setAt: NOON });
let n = 0;
const entry = (accountName: string, pesos: number, date = '2026-12-25', createdAt = AFTER): Transaction => ({
  id: `e${n++}`, date, createdAt, type: pesos < 0 ? 'expense' : 'income', amountMinor: Math.abs(pesos) * 100,
  currency: 'PHP', envelopeId: 'food', account: accountName, merchant: 'x'
});
const move = (fromId: string, toId: string, pesos: number, date = '2026-12-25', createdAt = AFTER): Transfer =>
  ({ id: `m${n++}`, date, createdAt, fromId, toId, amountMinor: pesos * 100 });
const pesos = (transactions: Transaction[], accounts: Account[], transfers: Transfer[] = []) => {
  const t = accountTotals(transactions, accounts, transfers);
  return { ...Object.fromEntries([...t.balances].map(([id, minor]) => [id, minor / 100])), outside: t.outsideMinor / 100, total: t.totalMinor / 100 };
};

describe('balances', () => {
  it('without accounts, are every entry added up, as before', () => {
    expect(pesos([entry('GCash', 1000), entry('BPI', -300)], [])).toEqual({ outside: 700, total: 700 });
  });

  it('start at the amount entered, whatever came before it', () => {
    const old = [entry('GCash', 9000, '2026-12-01', BEFORE), entry('GCash', -100, '2026-12-25', BEFORE)];
    expect(pesos(old, [account('GCash', 5000)])).toEqual({ GCash: 5000, outside: 0, total: 5000 });
  });

  it('move with entries made afterwards, on the same day or later', () => {
    const list = [entry('GCash', -100), entry('gcash ', 40, '2026-12-26'), entry('Cash', -7)];
    expect(pesos(list, [account('GCash', 5000)])).toEqual({ GCash: 4940, outside: -7, total: 4933 });
  });

  it('do not count an old statement twice when it is imported afterwards', () => {
    expect(pesos([entry('GCash', -800, '2026-12-24', AFTER)], [account('GCash', 5000)])).toMatchObject({ GCash: 5000 });
  });

  it('are not changed in total by moving money', () => {
    const accounts = [account('BDO', 5000), account('Cash', 100)];
    expect(pesos([], accounts, [move('BDO', 'Cash', 2000)])).toEqual({ BDO: 3000, Cash: 2100, outside: 0, total: 5100 });
  });

  it('forget a move that the entered amount already includes, for that account only', () => {
    const accounts = [{ ...account('BDO', 5000), setAt: '2026-12-25T06:00:00.000Z' }, account('Cash', 100)];
    expect(pesos([], accounts, [move('BDO', 'Cash', 2000)])).toMatchObject({ BDO: 5000, Cash: 2100 });
  });

  it('always add up to the total', () => {
    const names = ['GCash', 'BDO', 'Maya', 'Cash', 'Paluwagan'];
    const list = Array.from({ length: 400 }, (_, i) => entry(names[i % 5], (i % 7) * 13 - 40, `2026-12-${String(20 + (i % 11)).padStart(2, '0')}`, i % 2 ? AFTER : BEFORE));
    const accounts = [account('GCash', 10), account('BDO', 20), account('Cash', 0)];
    const t = accountTotals(list, accounts, [move('GCash', 'BDO', 5), move('BDO', 'Cash', 9, '2026-12-27')]);
    expect([...t.balances.values()].reduce((a, b) => a + b, t.outsideMinor)).toBe(t.totalMinor);
    expect(t.outsideNames).toEqual(['Maya', 'Paluwagan']);
    expect(computeLedgerSummary(list, [], '2026-12', accounts).netBalanceMinor).toBe(accountTotals(list, accounts).totalMinor);
  });
});

it('the amount today leaves out entries dated later, so saving it again changes nothing', () => {
  const list = [entry('GCash', -100), entry('GCash', 26000, '2026-12-30')];
  const gcash = account('GCash', 5000);
  const today = amountToday(gcash, list, [], '2026-12-25');
  expect(today).toBe(490000);
  const again = { ...gcash, amountMinor: today, setAt: '2026-12-25T09:00:00.000Z' };
  expect(pesos(list, [again])).toEqual(pesos(list, [gcash]));
});

it('the month of an account keeps moved money apart', () => {
  const list = [entry('BDO', 1000), entry('BDO', -200, '2026-12-02', BEFORE), entry('BDO', -9, '2026-11-30'), entry('Cash', -5)];
  expect(accountMonth(account('BDO', 0), list, [move('BDO', 'Cash', 50), move('Cash', 'BDO', 7), move('BDO', 'Cash', 1, '2026-11-01')], '2026-12'))
    .toEqual({ inMinor: 100000, outMinor: 20000, movedInMinor: 700, movedOutMinor: 5000 });
});

describe('names', () => {
  it.each([[' gcash', 'GCash'], ['MARIBANK', 'MariBank'], ['cash on hand', 'Cash'], ['Lola  savings ', 'Lola savings']])('%j is %j', (typed, name) => {
    expect(accountName(typed)).toBe(name);
  });

  it('to choose from start with added accounts and appear once', () => {
    expect(accountChoices([account('Metrobank', 0)], [entry('Paluwagan', 1), entry('gcash', 1), entry('', 1)]))
      .toEqual(['Metrobank', 'Paluwagan', 'gcash', 'Maya', 'MariBank', 'BPI', 'BDO', 'Cash']);
  });
});

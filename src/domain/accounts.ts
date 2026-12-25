import { DEFAULT_ACCOUNTS } from './defaults';
import { sumMinorUnits } from './money';
import type { Account, Transaction, Transfer } from './types';

/** The most one account can hold, so that adding accounts up can never pass what a number can hold exactly. */
export const MAX_ACCOUNT_MINOR = 100_000_000_000_00;

const key = (name: string) => name.trim().toLowerCase();

export const isSameAccount = (a: string, b: string) => key(a) === key(b);

/** Cash is stored as "Cash", as v1.0 did, so that old entries still match. */
export const accountLabel = (name: string) => (key(name) === 'cash' ? 'Cash on hand' : name);

/** A typed name in the spelling Pondo already uses, so "gcash" and "Cash on hand" are not new accounts. */
export function accountName(typed: string): string {
  const name = typed.trim().replace(/\s+/g, ' ');
  return DEFAULT_ACCOUNTS.find((known) => isSameAccount(known, name) || isSameAccount(accountLabel(known), name)) ?? name;
}

/** The names to choose from: added accounts, then names already used, then the other choices. */
export function accountChoices(accounts: readonly Account[], transactions: readonly Transaction[]): string[] {
  return distinct([...accounts.map((a) => a.name), ...transactions.map((t) => t.account), ...DEFAULT_ACCOUNTS]);
}

function distinct(names: readonly string[]): string[] {
  const byKey = new Map<string, string>();
  for (const name of names) if (key(name) && !byKey.has(key(name))) byKey.set(key(name), name);
  return [...byKey.values()];
}

/**
 * Whether something happened after the amount was entered, so the amount cannot include it yet.
 * An older entry added later, such as an imported statement, was already part of the amount.
 */
function isAfter(account: Account, item: { date: string; createdAt: string }): boolean {
  return item.date > account.setOn || (item.date === account.setOn && item.createdAt > account.setAt);
}

const signed = (t: Transaction) => (t.type === 'income' ? t.amountMinor : -t.amountMinor);

export interface AccountTotals {
  /** By account id. */
  balances: Map<string, number>;
  /** Entries whose account was not added. */
  outsideMinor: number;
  outsideNames: string[];
  /** Always the balances and `outsideMinor` together. Without accounts: every entry added up. */
  totalMinor: number;
}

export function accountTotals(
  transactions: readonly Transaction[],
  accounts: readonly Account[] = [],
  transfers: readonly Transfer[] = []
): AccountTotals {
  const byName = new Map(accounts.map((a) => [key(a.name), a]));
  const byId = new Map(accounts.map((a) => [a.id, a]));
  const balances = new Map(accounts.map((a) => [a.id, a.amountMinor]));
  const add = (account: Account, amount: number) =>
    balances.set(account.id, sumMinorUnits([balances.get(account.id)!, amount]));

  const outside: Transaction[] = [];
  for (const t of transactions) {
    const account = byName.get(key(t.account));
    if (!account) outside.push(t);
    else if (isAfter(account, t)) add(account, signed(t));
  }
  for (const move of transfers) {
    const from = byId.get(move.fromId);
    const to = byId.get(move.toId);
    if (from && isAfter(from, move)) add(from, -move.amountMinor);
    if (to && isAfter(to, move)) add(to, move.amountMinor);
  }

  const outsideMinor = sumMinorUnits(outside.map(signed));
  return {
    balances,
    outsideMinor,
    outsideNames: distinct(outside.map((t) => t.account)),
    totalMinor: sumMinorUnits([...balances.values(), outsideMinor])
  };
}

/** What is in the account today. Entries dated later are left out, because they come on top of an entered amount. */
export function amountToday(
  account: Account,
  transactions: readonly Transaction[],
  transfers: readonly Transfer[],
  today: string
): number {
  const soFar = <T extends { date: string }>(items: readonly T[]) => items.filter((item) => item.date <= today);
  return accountTotals(soFar(transactions), [account], soFar(transfers)).balances.get(account.id)!;
}

export interface AccountMonth {
  inMinor: number;
  outMinor: number;
  movedInMinor: number;
  movedOutMinor: number;
}

export function accountMonth(
  account: Account,
  transactions: readonly Transaction[],
  transfers: readonly Transfer[],
  month: string
): AccountMonth {
  const entries = transactions.filter((t) => t.date.startsWith(month) && isSameAccount(t.account, account.name));
  const moves = transfers.filter((m) => m.date.startsWith(month));
  const sum = (items: readonly { amountMinor: number }[]) => sumMinorUnits(items.map((item) => item.amountMinor));
  return {
    inMinor: sum(entries.filter((t) => t.type === 'income')),
    outMinor: sum(entries.filter((t) => t.type === 'expense')),
    movedInMinor: sum(moves.filter((m) => m.toId === account.id)),
    movedOutMinor: sum(moves.filter((m) => m.fromId === account.id))
  };
}

import type { StoredLedgerState } from '../storage/db';
import { isSameAccount, MAX_ACCOUNT_MINOR } from './accounts';
import { isCurrency } from './money';
import { isKnownCurrency, toPesos, type PesoResult } from './pesos';

export type BackupResult =
  | { ok: true; state: StoredLedgerState; relabelled: number; entries: number; bills: number; accounts: number; exportedAt?: string }
  | { ok: false; message: string };

type Item = Record<string, unknown>;
/** A field's name in words, and whether its value is acceptable. */
type Rule = [string, (item: Item) => boolean];

const NOT_A_BACKUP = 'This file is not a Pondo backup.';

// v1.0 could save all of these, so they must restore: a day or month that does not exist (CSV import),
// an empty date (cleared date box), and "-NaN" or a one-digit month (calendar with a cleared or typed month).
const DATE = /^$|^\d{4,6}-\d{2}-\d{2}$|^\d{4}-\d-\d{2}$|-NaN$/;

const isObject = (value: unknown): value is Item => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown) => typeof value === 'string';
const isId = (value: unknown) => typeof value === 'string' && value !== '';
const isWhole = (value: unknown) => Number.isSafeInteger(value) && (value as number) >= 0;
const isOriginal = (value: unknown) =>
  value === undefined ||
  (isObject(value) && isWhole(value.amountMinor) && isWhole(value.shownAs) && isCurrency(value.currency));
const isType = (value: unknown) => value === 'income' || value === 'expense';

const ORIGINAL: Rule = ['an earlier amount', (item) => isOriginal(item.original)];

const entryRules = (isLedgerCurrency: (value: unknown) => boolean): Rule[] => [
  ['an id', (t) => isId(t.id)],
  ['a type', (t) => isType(t.type)],
  // Zero is allowed: v1.0's CSV import made zero entries from cells such as "0.0".
  ['an amount', (t) => isWhole(t.amountMinor)],
  ['a date', (t) => typeof t.date === 'string' && DATE.test(t.date)],
  ['a currency', (t) => isLedgerCurrency(t.currency)],
  ['a name', (t) => isText(t.merchant)],
  ['an account', (t) => isText(t.account)],
  ['a bucket', (t) => isText(t.envelopeId)],
  ['a created time', (t) => t.createdAt === undefined || isText(t.createdAt)],
  ORIGINAL
];

const BUCKET_RULES: Rule[] = [
  ['an id', (e) => isId(e.id)],
  ['a name', (e) => isText(e.name)],
  ['a limit', (e) => isWhole(e.monthlyLimitMinor)],
  ORIGINAL
];

const BILL_RULES: Rule[] = [
  ['an id', (s) => isId(s.id)],
  ['a name', (s) => isText(s.title)],
  // `null` is what v1.0 saved for a bill scheduled while the month box was empty.
  ['a due day', (s) => s.dueDay === null || (isWhole(s.dueDay) && (s.dueDay as number) >= 1 && (s.dueDay as number) <= 31)],
  ['a type', (s) => isType(s.type)],
  ['an amount', (s) => isWhole(s.amountMinor)],
  ORIGINAL
];

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const isMoment = (value: unknown) => typeof value === 'string' && !Number.isNaN(Date.parse(value));

const ACCOUNT_RULES: Rule[] = [
  ['an id', (a) => isId(a.id)],
  ['a name', (a) => typeof a.name === 'string' && a.name.trim() !== ''],
  ['an amount', (a) => isWhole(a.amountMinor) && (a.amountMinor as number) <= MAX_ACCOUNT_MINOR],
  ['a date', (a) => typeof a.setOn === 'string' && DAY.test(a.setOn) && isMoment(a.setAt)],
  ORIGINAL
];

const transferRules = (accountIds: ReadonlySet<unknown>): Rule[] => [
  ['an id', (m) => isId(m.id)],
  ['an amount', (m) => isWhole(m.amountMinor)],
  ['a date', (m) => typeof m.date === 'string' && DAY.test(m.date) && isMoment(m.createdAt)],
  ['an account', (m) => accountIds.has(m.fromId) && accountIds.has(m.toId) && m.fromId !== m.toId],
  ORIGINAL
];

/** The first thing wrong with a list, as a message, or `null`. */
function findFault(list: unknown[], label: string, rules: Rule[]): string | null {
  const ids = new Set<unknown>();
  for (const [index, item] of list.entries()) {
    const where = `${label} ${index + 1}`;
    if (!isObject(item)) return `${where} can't be read.`;
    const broken = rules.find(([, accepts]) => !accepts(item));
    if (broken) return `${where} has ${broken[0]} we can't read.`;
    if (ids.has(item.id)) return `${where} has the same id as an earlier one.`;
    ids.add(item.id);
  }
  return null;
}

/** Checks the whole file before anything is used. */
export function parseBackup(text: string): BackupResult {
  const refuse = (message: string): BackupResult => ({ ok: false, message });
  let file: unknown;
  try {
    file = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    return refuse(NOT_A_BACKUP);
  }
  if (!isObject(file) || (file.schemaVersion !== 1 && file.schemaVersion !== 2)) return refuse(NOT_A_BACKUP);
  const converted = file.schemaVersion === 2;

  const { currency = 'PHP', envelopes, transactions, scheduledItems = [], accounts, transfers, exportedAt } = file;
  if (converted ? !isCurrency(currency) || currency === 'PHP' : !isKnownCurrency(currency)) return refuse("This backup uses a currency we don't know.");
  if (!Array.isArray(transactions)) return refuse('The list of entries is missing from this file.');
  if (!Array.isArray(envelopes)) return refuse('The list of buckets is missing from this file.');
  if (!Array.isArray(scheduledItems)) return refuse("The bills and paydays in this file can't be read.");
  if (accounts !== undefined && !Array.isArray(accounts)) return refuse("The accounts in this file can't be read.");
  if (transfers !== undefined && !Array.isArray(transfers)) return refuse("The moved money in this file can't be read.");

  const fault =
    findFault(transactions, 'Entry', entryRules(converted ? (value) => value === currency : isKnownCurrency)) ??
    findFault(envelopes, 'Bucket', BUCKET_RULES) ??
    findFault(scheduledItems, 'Bill or payday', BILL_RULES) ??
    findFault(accounts ?? [], 'Account', ACCOUNT_RULES) ??
    findFault(transfers ?? [], 'Moved money', transferRules(new Set(accounts?.map((a: Item) => a.id))));
  if (fault) return refuse(fault);
  const names = (accounts ?? []).map((a: Item) => a.name as string);
  const twice = names.find((name: string, i: number) => names.findIndex((other: string) => isSameAccount(other, name)) !== i);
  if (twice) return refuse(`The account "${twice}" is in this file twice.`);

  const state = {
    schemaVersion: file.schemaVersion,
    currency,
    envelopes,
    // Entries are sorted by created time, so one without it gets an empty one.
    transactions: transactions.map((t: Item) => (t.createdAt === undefined ? { ...t, createdAt: '' } : t)),
    scheduledItems,
    ...(accounts && { accounts }),
    ...(transfers && { transfers })
  } as unknown as StoredLedgerState;

  let pesos: PesoResult;
  try {
    pesos = toPesos(state);
  } catch (err) {
    return refuse((err as Error).message);
  }

  return {
    ok: true,
    state: pesos.state,
    relabelled: pesos.relabelled,
    entries: transactions.length,
    bills: scheduledItems.length,
    accounts: names.length,
    ...(typeof exportedAt === 'string' && !Number.isNaN(Date.parse(exportedAt)) && { exportedAt })
  };
}

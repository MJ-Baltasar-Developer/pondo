import { OTHER_CURRENCIES, OTHER_CURRENCY_SIGN, parseToMinorUnits } from './money';
import type { CurrencyCode, Transaction, TransactionType } from './types';

export type CsvPreset = 'auto' | 'gcash' | 'maya' | 'bpi' | 'bdo' | 'generic';

export interface ParsedImportRow {
  transaction: Transaction;
  isDuplicate: boolean;
}

export interface CsvImportPreview {
  detectedPreset: Exclude<CsvPreset, 'auto'>;
  rows: ParsedImportRow[];
  newCount: number;
  duplicateCount: number;
  skippedErrors: number;
  /** Why nothing can be imported from this file, in words for the user. */
  problem?: string;
}

/** Deterministic FNV-1a 32-bit hex fingerprint for duplicate detection. */
export function computeTransactionFingerprint(tx: {
  date: string;
  type: TransactionType;
  amountMinor: number;
  merchant: string;
  account: string;
}): string {
  const normalizedMerchant = tx.merchant.toLowerCase().replace(/\s+/g, ' ').trim();
  const payload = `${tx.date}|${tx.type}|${tx.amountMinor}|${normalizedMerchant}|${tx.account.toLowerCase()}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < payload.length; i++) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `fp-${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

/** RFC-4180 compliant CSV line parser supporting quoted fields with commas. */
export function parseCsvMatrix(raw: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  const text = raw.replace(/^\uFEFF/, ''); // strip UTF-8 BOM

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((c) => c.length > 0)) rows.push(row);
  }
  return rows;
}

const MONTHS: Record<string, string> = {
  jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
  jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12'
};

/** Normalizes common PH bank/e-wallet date strings into ISO YYYY-MM-DD. */
export function normalizeDate(raw: string): string | null {
  const iso = readDate(raw);
  return iso && dateExists(iso) ? iso : null;
}

/** False for month 13, 31 February and the like. */
function dateExists(iso: string): boolean {
  const date = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(iso);
}

function readDate(raw: string): string | null {
  const s = raw.trim().split(/\s+/)[0]; // drop trailing time component if present
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;

  // YYYY/MM/DD
  const ymd = s.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
  if (ymd) return `${ymd[1]}-${ymd[2].padStart(2, '0')}-${ymd[3].padStart(2, '0')}`;

  // MM/DD/YYYY (common in BPI/BDO/GCash)
  const mdy = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (mdy) return `${mdy[3]}-${mdy[1].padStart(2, '0')}-${mdy[2].padStart(2, '0')}`;

  // DD-MMM-YYYY (e.g., 15-Dec-2026)
  const dmy = s.match(/^(\d{1,2})[- ]?([A-Za-z]{3})[- ]?(\d{4})$/);
  if (dmy) {
    const m = MONTHS[dmy[2].toLowerCase()];
    if (m) return `${dmy[3]}-${m}-${dmy[1].padStart(2, '0')}`;
  }

  return null;
}

/** Auto-detects preset from CSV header names. */
export function detectCsvPreset(headers: string[]): Exclude<CsvPreset, 'auto'> {
  const joined = headers.map((h) => h.toLowerCase()).join(' | ');
  if (joined.includes('gcash') || (joined.includes('date and time') && joined.includes('debit') && joined.includes('credit'))) {
    return 'gcash';
  }
  if (joined.includes('maya') || (joined.includes('transaction date') && joined.includes('merchant'))) {
    return 'maya';
  }
  if (joined.includes('posting date') || (joined.includes('withdrawal') && joined.includes('deposit'))) {
    return 'bpi';
  }
  if (joined.includes('check no') || (joined.includes('debit') && joined.includes('credit') && joined.includes('branch'))) {
    return 'bdo';
  }
  return 'generic';
}

interface Header {
  label: string;
  words: string[];
}

/** One test per rank, best first. A column matching an earlier test beats one matching a later test. */
type Ranks = ((header: Header) => boolean)[];

function readHeader(label: string): Header {
  const spaced = label.replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2'); // "TransactionDate" is two words
  return { label, words: spaced.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean) };
}

function hasPhrase({ words }: Header, phrases: string[]): boolean {
  const text = ` ${words.join(' ')} `;
  return phrases.some((p) => text.includes(` ${p} `));
}

/** Whether the header is just the phrase, ignoring a currency code or the word "amount". */
function isPhrase({ words }: Header, phrases: string[]): boolean {
  return phrases.includes(words.filter((w) => !/^(php|usd|eur|jpy|amount)$/.test(w)).join(' '));
}

const MONEY_OUT = ['debit', 'debits', 'withdrawal', 'withdrawals', 'expense', 'expenses', 'money out', 'cash out', 'paid out'];
const MONEY_IN = ['credit', 'credits', 'deposit', 'deposits', 'income', 'money in', 'cash in', 'paid in'];

const isDate = (h: Header) => hasPhrase(h, ['date']);
const isBalance = (h: Header) => hasPhrase(h, ['balance']);
// "Debit Account" or "Credit Reference No" holds a number that names something, not money.
const isLabel = (h: Header) =>
  hasPhrase(h, ['account', 'accounts', 'acct', 'number', 'no', 'ref', 'reference', 'id', 'code', 'type', 'indicator']);
const canHoldMoney = (h: Header) => !isDate(h) && !isBalance(h) && !isLabel(h);
// "in" and "out" are too common to count unless they are the whole header.
const saysOut = (h: Header) => hasPhrase(h, MONEY_OUT) || h.words.join(' ') === 'out';
const saysIn = (h: Header) => hasPhrase(h, MONEY_IN) || h.words.join(' ') === 'in';
// A header naming both directions, such as "Debit/Credit", is neither.
const isMoneyOut = (h: Header) => canHoldMoney(h) && saysOut(h) && !saysIn(h);
const isMoneyIn = (h: Header) => canHoldMoney(h) && saysIn(h) && !saysOut(h);
/** Not a date, a balance or one side of a money pair. */
const isOther = (h: Header) => canHoldMoney(h) && !isMoneyOut(h) && !isMoneyIn(h);

const DATE_RANKS: Ranks = [
  (h) => hasPhrase(h, ['transaction date', 'date and time']),
  (h) => h.words.join(' ') === 'date',
  (h) => hasPhrase(h, ['posting date']),
  isDate
];

const directionRanks = (fits: (h: Header) => boolean, phrases: string[]): Ranks => [
  (h) => fits(h) && (isPhrase(h, phrases) || h.words.length === 1),
  fits
];

const AMOUNT_RANKS: Ranks = [
  (h) => isOther(h) && hasPhrase(h, ['amount']) && isPhrase(h, ['', 'transaction']),
  (h) => isOther(h) && hasPhrase(h, ['amount']),
  (h) => isOther(h) && hasPhrase(h, ['value', 'total']),
  (h) => isOther(h) && hasPhrase(h, ['php'])
];

/**
 * Description and account columns are chosen exactly as v1.0 chose them, substrings and all, so that
 * rows imported then still have the same fingerprint. Do not tighten this.
 */
function findTextCol(labels: string[], candidates: string[]): number {
  const lower = labels.map((l) => l.toLowerCase().trim());
  for (const c of candidates) {
    const i = lower.findIndex((l) => l.includes(c));
    if (i !== -1) return i;
  }
  return -1;
}

/**
 * Returns the column index, or -1 when none fits. When two fit equally well it throws, because a
 * date or money column must not be guessed.
 */
function findCol(headers: Header[], ranks: Ranks, job: string): number {
  for (const fits of ranks) {
    const hits = headers.flatMap((h, i) => (fits(h) ? [i] : []));
    if (hits.length === 1) return hits[0];
    if (hits.length > 1) {
      const names = hits.map((i) => `"${headers[i].label}"`).join(' and ');
      throw new ColumnProblem(
        `The columns ${names} could both be the ${job}. Rename or remove one, then try again.`
      );
    }
  }
  return -1;
}

class ColumnProblem extends Error {}

// Signs are looked for in the label as written; codes and names among its words.

const CURRENCY_COLUMN = ['currency', 'ccy', 'curr', 'cur'];

// Common names v1.0 did not know. It took the second column for these files.
const MORE_DESCRIPTIONS = ['remarks', 'remark', 'memo', 'payee', 'purpose', 'reason', 'narration', 'comment', 'comments'];

/** Throws when a column that will be read as money is in another currency. */
function requirePesos(header: Header) {
  if (OTHER_CURRENCY_SIGN.test(header.label) || hasPhrase(header, OTHER_CURRENCIES)) {
    throw new ColumnProblem(
      `The column "${header.label}" is in another currency. Pondo reads pesos only, so convert the amounts to pesos first.`
    );
  }
}

/** Decides which column does which job, or throws a ColumnProblem. */
function mapColumns(labels: string[]) {
  const headers = labels.map(readHeader);
  const date = findCol(headers, DATE_RANKS, 'date');
  if (date < 0) {
    throw new ColumnProblem('There is no date column. The first line needs a column named "Date".');
  }

  const hasOut = headers.some(isMoneyOut);
  const hasIn = headers.some(isMoneyIn);
  let debit = -1;
  let credit = -1;
  let amount = -1;
  if (hasOut && hasIn) {
    debit = findCol(headers, directionRanks(isMoneyOut, MONEY_OUT), 'money-out column');
    credit = findCol(headers, directionRanks(isMoneyIn, MONEY_IN), 'money-in column');
  } else {
    amount = findCol(headers, AMOUNT_RANKS, 'amount');
    if (amount < 0) {
      const missing = hasOut
        ? 'The money-in column is missing (for example "Credit" or "Deposit").'
        : hasIn
          ? 'The money-out column is missing (for example "Debit" or "Withdrawal").'
          : 'Add an "Amount" column, or both a "Debit" and a "Credit" column.';
      throw new ColumnProblem(`There is no amount column to read. ${missing}`);
    }
  }

  for (const i of [debit, credit, amount]) {
    if (i >= 0) requirePesos(headers[i]);
  }

  const account = findTextCol(labels, ['account', 'wallet', 'bank']);
  // v1.0 fell back to the second column when no header named a description.
  const named = findTextCol(labels, ['description', 'merchant', 'details', 'particulars', 'narrative', 'note', 'name']);
  const v1Description = named < 0 ? 1 : named;
  // That can be an amount, a date or an account, which makes different purchases look the same.
  // Then the first column with no other job is used, if there is one.
  const isFree = (i: number) =>
    ![date, debit, credit, amount, account].includes(i) && isOther(headers[i]) && !hasPhrase(headers[i], CURRENCY_COLUMN);
  const better = named < 0 ? headers.findIndex((h, i) => isFree(i) && hasPhrase(h, MORE_DESCRIPTIONS)) : -1;
  const free = headers.findIndex((_, i) => isFree(i));
  const description =
    better >= 0 ? better : free < 0 || (headers[v1Description] && isFree(v1Description)) ? v1Description : free;

  return {
    date,
    debit,
    credit,
    amount,
    description,
    hasDescription: named >= 0 || better >= 0,
    v1Description,
    account,
    currency: headers.findIndex((h) => hasPhrase(h, CURRENCY_COLUMN))
  };
}

/** Reads a signed amount cell. An empty cell or a lone dash is zero. */
function parseCell(raw: string, currency: CurrencyCode): number {
  const s = raw.replace(/PHP|[₱\s]/gi, '');
  if (s === '' || s === '-') return 0;
  // Accounting negatives: (1,234.50) and 1,234.50-
  const negative = s.match(/^\(([\d.,]+)\)$/) ?? s.match(/^([\d.,]+)-$/);
  const number = negative ? negative[1] : s;
  // Commas may only separate thousands: "12,50" and "1.234,50" must not become 1250 and 1.23.
  // More than two decimals are fine only as zeros: "1.234" may well mean 1,234.
  if (!/^[+-]?([1-9]\d{0,2}(,\d{3})+|\d+)(\.\d{0,2}0*)?$/.test(number)) {
    throw new Error(`Unreadable amount: "${raw}"`);
  }
  const minor = parseToMinorUnits(number, currency);
  return negative ? -minor : minor;
}

/** Like parseCell, but an unreadable cell counts as zero. */
function readableCell(raw: string, currency: CurrencyCode): number {
  try {
    return parseCell(raw, currency);
  } catch {
    return 0;
  }
}

const words = (list: string) => new Set(list.split(', '));
const OUT_WORDS = words('dr, debit, debits, debited, out, money out, cash out, paid out, withdrawal, withdrawals, withdraw, expense, expenses, outflow');
const IN_WORDS = words('cr, credit, credits, credited, in, money in, cash in, paid in, deposit, deposits, income, inflow');
const saysDirection = (v: string) => OUT_WORDS.has(v) || IN_WORDS.has(v) || v === 'd' || v === 'c';

/**
 * The column, other than the amount, that says in words which way the money went; or -1. That is one
 * with nothing but such words, or one where a word contradicts the sign of the amount beside it.
 * A category such as "Income" beside a positive amount is no problem.
 */
function findDirectionWordCol([headers, ...rows]: string[][], amount: number, described: number, currency: CurrencyCode): number {
  return headers.findIndex((_, i) => {
    if (i === amount) return false;
    const cells = rows
      .map((cols) => ({
        word: (cols[i] ?? '').toLowerCase().replace(/\./g, '').replace(/\s+/g, ' ').trim(),
        value: readableCell(cols[amount] ?? '', currency)
      }))
      .filter((c) => c.word);
    if (cells.length > 0 && cells.every((c) => saysDirection(c.word))) return true;
    // A purchase can be described as "Deposit", so a real description column is not held to this.
    return i !== described && cells.some((c) => (OUT_WORDS.has(c.word) && c.value > 0) || (IN_WORDS.has(c.word) && c.value < 0));
  });
}

function presetToAccount(preset: Exclude<CsvPreset, 'auto'>): string {
  switch (preset) {
    case 'gcash': return 'GCash';
    case 'maya': return 'Maya';
    case 'bpi': return 'BPI';
    case 'bdo': return 'BDO';
    default: return 'Cash';
  }
}

/** Light keyword mapping so imported rows land in a sensible starting bucket. */
function guessEnvelopeId(merchant: string): string {
  const m = merchant.toLowerCase();
  if (/meralco|maynilad|pldt|converge|globe|smart|electric|water|internet|rent|wifi/.test(m)) return 'bills';
  if (/grab|angkas|joyride|beep|lrt|mrt|petron|shell|caltex|fuel|gas|toll/.test(m)) return 'transport';
  if (/jollibee|mcdo|starbucks|grocery|supermarket|sm hyper|puregold|robinsons|food|cafe|coffee|restaurant/.test(m)) return 'food';
  if (/udemy|book|github|cursor|coursera|figma|notion|dev/.test(m)) return 'learning';
  if (/save|mp2|deposit|transfer to savings/.test(m)) return 'savings';
  return 'wants';
}

/**
 * Parses a CSV string using a chosen or auto-detected PH preset and checks duplicates
 * against existing ledger transactions.
 */
export function parseCsvForImport(
  csvText: string,
  preset: CsvPreset,
  currency: CurrencyCode,
  existingTransactions: readonly Transaction[]
): CsvImportPreview {
  const matrix = parseCsvMatrix(csvText);
  const detectedPreset = preset === 'auto' ? detectCsvPreset(matrix[0] ?? []) : preset;
  const stopped = (problem?: string): CsvImportPreview => ({
    detectedPreset,
    rows: [],
    newCount: 0,
    duplicateCount: 0,
    skippedErrors: 0,
    problem
  });
  if (matrix.length === 0) return stopped();

  const defaultAccount = presetToAccount(detectedPreset);
  let columns: ReturnType<typeof mapColumns>;
  try {
    columns = mapColumns(matrix[0]);
  } catch (error) {
    if (error instanceof ColumnProblem) return stopped(error.message);
    throw error;
  }

  // With one amount column, a minus sign is the only thing that marks money out.
  if (columns.amount >= 0) {
    const described = columns.hasDescription ? columns.description : -1;
    const wordCol = findDirectionWordCol(matrix, columns.amount, described, currency);
    if (wordCol >= 0) {
      return stopped(
        `This file marks money in and out with words in "${matrix[0][wordCol]}", which Pondo cannot read yet. Put a minus sign on money out, or use separate "Debit" and "Credit" columns.`
      );
    }

    const values = matrix.slice(1).map((cols) => readableCell(cols[columns.amount] ?? '', currency));
    if (values.some((v) => v > 0) && !values.some((v) => v < 0)) {
      return stopped(
        `No amount in "${matrix[0][columns.amount]}" is negative, so money in and money out cannot be told apart. Put a minus sign on money out, or use separate "Debit" and "Credit" columns.`
      );
    }
  }

  // How many entries we already have of each kind. Every match uses one up, so a file with two equal
  // purchases, which can both be real, is never cut down to one.
  const unmatched = new Map<string, number>();
  for (const t of existingTransactions) {
    const key = t.fingerprint ?? computeTransactionFingerprint(t);
    unmatched.set(key, (unmatched.get(key) ?? 0) + 1);
  }
  const useUp = (key: string): boolean => {
    const left = unmatched.get(key) ?? 0;
    if (left > 0) unmatched.set(key, left - 1);
    return left > 0;
  };

  const rows: ParsedImportRow[] = [];
  let newCount = 0;
  let duplicateCount = 0;
  let skippedErrors = 0;

  for (let r = 1; r < matrix.length; r++) {
    const cols = matrix[r];
    try {
      const isoDate = normalizeDate(cols[columns.date] ?? '');
      if (!isoDate) {
        skippedErrors++;
        continue;
      }

      const rowCurrency = (cols[columns.currency] ?? '').trim();
      if (rowCurrency && !/^(php|₱|pesos?|philippine pesos?)$/i.test(rowCurrency)) {
        skippedErrors++;
        continue;
      }

      const rawDesc = cols[columns.description] || 'Imported Entry';
      const account = cols[columns.account] || defaultAccount;

      let signed: number;
      if (columns.amount >= 0) {
        signed = parseCell(cols[columns.amount] ?? '', currency);
      } else {
        const moneyOut = Math.abs(parseCell(cols[columns.debit] ?? '', currency));
        const moneyIn = Math.abs(parseCell(cols[columns.credit] ?? '', currency));
        // Both filled in: there is no telling which one is meant.
        signed = moneyOut && moneyIn ? 0 : moneyIn - moneyOut;
      }
      if (signed === 0) {
        skippedErrors++;
        continue;
      }
      const type: TransactionType = signed > 0 ? 'income' : 'expense';
      const amountMinor = Math.abs(signed);

      const fingerprint = computeTransactionFingerprint({
        date: isoDate,
        type,
        amountMinor,
        merchant: rawDesc,
        account
      });

      // The same row as v1.0 would have saved it, so that importing an old file again adds nothing.
      const v1Fingerprint = computeTransactionFingerprint({
        date: isoDate,
        type,
        amountMinor,
        merchant: cols[columns.v1Description] || 'Imported Entry',
        account
      });

      const isDuplicate = useUp(fingerprint) || useUp(v1Fingerprint);

      const transaction: Transaction = {
        id: crypto.randomUUID(),
        date: isoDate,
        type,
        amountMinor,
        currency,
        envelopeId: type === 'income' ? 'income' : guessEnvelopeId(rawDesc),
        account,
        merchant: rawDesc,
        fingerprint,
        createdAt: new Date().toISOString()
      };

      rows.push({ transaction, isDuplicate });
      if (isDuplicate) duplicateCount++;
      else newCount++;
    } catch {
      skippedErrors++;
    }
  }

  return { detectedPreset, rows, newCount, duplicateCount, skippedErrors };
}

export const SAMPLE_GCASH_CSV = `Date and Time,Description,Debit,Credit
2026-12-11 09:15,MERALCO ELECTRIC BILL,"3,450.50",
2026-12-12 12:30,JOLLIBEE LUNCH,245.00,
2026-12-13 18:10,GRAB CAR RIDE,310.00,
2026-12-15 10:00,FREELANCE CLIENT PAYOUT,,"15,000.00"`;

import { parseToMinorUnits } from './money';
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
const canHoldMoney = (h: Header) => !isDate(h) && !isBalance(h);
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

/** Description and account: an exact name wins, then the order of the words listed. */
const textRanks = (names: string[]): Ranks => [
  (h) => isOther(h) && names.includes(h.words.join(' ')),
  ...names.map((name) => (h: Header) => isOther(h) && hasPhrase(h, [name]))
];

const DESCRIPTION_RANKS = textRanks(['description', 'merchant', 'details', 'particulars', 'narrative', 'note', 'notes', 'name']);
const ACCOUNT_RANKS = textRanks(['account', 'wallet', 'bank']);

/**
 * Returns the column index, or -1 when none fits. When two fit equally well it throws if the column
 * has a `job` that must not be guessed (date or money), and otherwise takes the first.
 */
function findCol(headers: Header[], ranks: Ranks, job?: string): number {
  for (const fits of ranks) {
    const hits = headers.flatMap((h, i) => (fits(h) ? [i] : []));
    if (hits.length === 1 || (hits.length > 1 && !job)) return hits[0];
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

  return {
    date,
    debit,
    credit,
    amount,
    description: findCol(headers, DESCRIPTION_RANKS),
    account: findCol(headers, ACCOUNT_RANKS)
  };
}

/** Reads a signed amount cell. An empty cell or a lone dash is zero. */
function parseCell(raw: string, currency: CurrencyCode): number {
  const s = raw.replace(/PHP|[₱$€¥\s]/gi, '');
  if (s === '' || s === '-') return 0;
  // Accounting negatives: (1,234.50) and 1,234.50-
  const negative = s.match(/^\(([\d.,]+)\)$/) ?? s.match(/^([\d.,]+)-$/);
  return negative ? -parseToMinorUnits(negative[1], currency) : parseToMinorUnits(s, currency);
}

/** Like parseCell, but an unreadable cell counts as zero. */
function readableCell(raw: string, currency: CurrencyCode): number {
  try {
    return parseCell(raw, currency);
  } catch {
    return 0;
  }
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
    const values = matrix.slice(1).map((cols) => readableCell(cols[columns.amount] ?? '', currency));
    if (values.some((v) => v > 0) && !values.some((v) => v < 0)) {
      return stopped(
        `No amount in "${matrix[0][columns.amount]}" is negative, so money in and money out cannot be told apart. Put a minus sign on money out, or use separate "Debit" and "Credit" columns.`
      );
    }
  }

  const existingFingerprints = new Set<string>(
    existingTransactions.map((t) => t.fingerprint ?? computeTransactionFingerprint(t))
  );
  const seenInBatch = new Set<string>();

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

      const isDuplicate = existingFingerprints.has(fingerprint) || seenInBatch.has(fingerprint);
      seenInBatch.add(fingerprint);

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

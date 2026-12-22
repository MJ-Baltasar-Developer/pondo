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

function findCol(headers: string[], candidates: string[]): number {
  const lower = headers.map((h) => h.toLowerCase().trim());
  for (const c of candidates) {
    const idx = lower.findIndex((h) => h === c || h.includes(c));
    if (idx !== -1) return idx;
  }
  return -1;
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
  if (matrix.length < 2) {
    return {
      detectedPreset: preset === 'auto' ? 'generic' : preset,
      rows: [],
      newCount: 0,
      duplicateCount: 0,
      skippedErrors: 0
    };
  }

  const headers = matrix[0];
  const detectedPreset = preset === 'auto' ? detectCsvPreset(headers) : preset;
  const defaultAccount = presetToAccount(detectedPreset);

  const dateIdx = findCol(headers, ['date and time', 'transaction date', 'posting date', 'date']);
  const descIdx = findCol(headers, ['description', 'merchant', 'details', 'particulars', 'narrative', 'note', 'name']);
  const debitIdx = findCol(headers, ['debit', 'withdrawal', 'out', 'expense']);
  const creditIdx = findCol(headers, ['credit', 'deposit', 'in', 'income']);
  const amountIdx = findCol(headers, ['amount', 'value', 'php', 'total']);
  const accountIdx = findCol(headers, ['account', 'wallet', 'bank']);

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
      const rawDate = dateIdx >= 0 ? cols[dateIdx] : cols[0];
      const isoDate = normalizeDate(rawDate ?? '');
      if (!isoDate) {
        skippedErrors++;
        continue;
      }

      const rawDesc = (descIdx >= 0 ? cols[descIdx] : cols[1]) || 'Imported Entry';
      const account = (accountIdx >= 0 && cols[accountIdx]) ? cols[accountIdx] : defaultAccount;

      let type: TransactionType = 'expense';
      let amountMinor = 0;

      if (debitIdx >= 0 || creditIdx >= 0) {
        const debitRaw = debitIdx >= 0 ? (cols[debitIdx] ?? '').replace(/PHP/gi, '').trim() : '';
        const creditRaw = creditIdx >= 0 ? (cols[creditIdx] ?? '').replace(/PHP/gi, '').trim() : '';
        if (creditRaw && creditRaw !== '0' && creditRaw !== '0.00' && creditRaw !== '-') {
          type = 'income';
          amountMinor = Math.abs(parseToMinorUnits(creditRaw, currency));
        } else if (debitRaw && debitRaw !== '0' && debitRaw !== '0.00' && debitRaw !== '-') {
          type = 'expense';
          amountMinor = Math.abs(parseToMinorUnits(debitRaw, currency));
        } else {
          skippedErrors++;
          continue;
        }
      } else {
        const rawAmt = (amountIdx >= 0 ? cols[amountIdx] : cols[2] ?? '').replace(/PHP/gi, '').trim();
        if (!rawAmt) {
          skippedErrors++;
          continue;
        }
        const signed = parseToMinorUnits(rawAmt, currency);
        if (signed === 0) {
          skippedErrors++;
          continue;
        }
        type = signed > 0 ? 'income' : 'expense';
        amountMinor = Math.abs(signed);
      }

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

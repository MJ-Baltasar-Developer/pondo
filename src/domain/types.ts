export type TransactionType = 'income' | 'expense';
export type CurrencyCode =
  | 'PHP' | 'USD' | 'EUR' | 'JPY' | 'GBP' | 'SGD' | 'HKD' | 'AUD' | 'CAD' | 'AED' | 'SAR' | 'KRW';

/** What an amount was before the currency was changed, so that changing back gives exactly that. */
export interface Original {
  amountMinor: number;
  currency: CurrencyCode;
  /** The converted amount. When the amount is no longer this, it was edited and the original is out of date. */
  shownAs: number;
}

export interface Transaction {
  id: string;
  date: string; // ISO YYYY-MM-DD
  type: TransactionType;
  amountMinor: number; // Positive integer in minor units (centavos/cents)
  currency: CurrencyCode;
  envelopeId: string; // Envelope.id or 'income'
  account: string; // 'GCash', 'Maya', 'BPI', 'BDO', 'Cash', etc.
  merchant: string;
  notes?: string;
  fingerprint?: string;
  createdAt: string;
  original?: Original;
}

export interface Envelope {
  id: string;
  name: string;
  monthlyLimitMinor: number;
  color: string;
  isEssential: boolean;
  original?: Original;
}

export interface EnvelopeRollup {
  envelope: Envelope;
  spentMinor: number;
  remainingMinor: number;
  percentUsed: number;
  isOverBudget: boolean;
}

export interface LedgerSummary {
  month: string; // YYYY-MM
  netBalanceMinor: number;
  allTimeIncomeMinor: number;
  allTimeExpenseMinor: number;
  monthIncomeMinor: number;
  monthExpenseMinor: number;
  monthNetMinor: number;
  monthlyEssentialBurnMinor: number;
  runwayMonths: number | null; // null if essential burn is 0
  envelopeRollups: EnvelopeRollup[];
}

export interface ScheduledItem {
  id: string;
  title: string;
  dueDay: number; // 1..31 day of month
  type: TransactionType;
  amountMinor: number;
  envelopeId: string;
  account: string;
  recurring: boolean;
  original?: Original;
}

/** Where money is held. Entries belong to it by name. */
export interface Account {
  id: string;
  name: string;
  /** What was in it when the person last entered an amount. */
  amountMinor: number;
  setOn: string; // the device's date then, YYYY-MM-DD
  setAt: string; // the same moment as a timestamp
  original?: Original;
}

/** Money moved between two accounts. It is neither money in nor money out. */
export interface Transfer {
  id: string;
  date: string; // YYYY-MM-DD
  fromId: string;
  toId: string;
  amountMinor: number;
  createdAt: string;
  original?: Original;
}

export interface LedgerSnapshot {
  /** 2 when the currency is not pesos, so that an older Pondo refuses the file instead of misreading it. */
  schemaVersion: 1 | 2;
  exportedAt: string;
  currency: CurrencyCode;
  envelopes: Envelope[];
  transactions: Transaction[];
  scheduledItems?: ScheduledItem[];
  accounts?: Account[];
  transfers?: Transfer[];
}

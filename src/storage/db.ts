import type { CurrencyCode, Envelope, LedgerSnapshot, ScheduledItem, Transaction } from '../domain/types';

const DB_NAME = 'localledger-db';
const DB_VERSION = 1;
const STORE_NAME = 'state';
const STATE_KEY = 'ledger-v1';
const LS_FALLBACK_KEY = 'localledger-fallback-v1';

export interface StoredLedgerState {
  schemaVersion: 1;
  currency: CurrencyCode;
  envelopes: Envelope[];
  transactions: Transaction[];
  scheduledItems?: ScheduledItem[];
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadLedgerState(): Promise<StoredLedgerState | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(STATE_KEY);
      req.onsuccess = () => resolve((req.result as StoredLedgerState | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    try {
      const raw = localStorage.getItem(LS_FALLBACK_KEY);
      return raw ? (JSON.parse(raw) as StoredLedgerState) : null;
    } catch {
      return null;
    }
  }
}

export async function saveLedgerState(state: StoredLedgerState): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(state, STATE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(state));
  }
}

export function buildSnapshot(state: StoredLedgerState): LedgerSnapshot {
  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    currency: state.currency,
    envelopes: state.envelopes,
    transactions: state.transactions,
    scheduledItems: state.scheduledItems ?? []
  };
}

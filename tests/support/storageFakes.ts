import { IDBFactory } from 'fake-indexeddb';
import { vi } from 'vitest';
import type { StoredLedgerState } from '../../src/storage/db';

const DB_NAME = 'localledger-db';
const STORE_NAME = 'state';
export const STATE_KEY = 'ledger-v1';
export const FALLBACK_KEY = 'localledger-fallback-v1';

/** A record exactly as Pondo v1.0 wrote it: no `rev`, no `savedAt`. */
export const V1_RECORD: StoredLedgerState = {
  schemaVersion: 1,
  currency: 'PHP',
  envelopes: [{ id: 'food', name: 'Food & Groceries', monthlyLimitMinor: 1000000, color: '#10b981', isEssential: true }],
  transactions: [
    {
      id: '3f0c2a52-8d4e-4a57-9a59-1d9b0f0d7c11',
      date: '2026-11-02',
      type: 'expense',
      amountMinor: 45050,
      currency: 'PHP',
      envelopeId: 'food',
      account: 'GCash',
      merchant: 'Palengke run',
      createdAt: '2026-11-02T03:00:00.000Z'
    }
  ],
  scheduledItems: []
};

export function withMerchant(merchant: string): StoredLedgerState {
  return { ...V1_RECORD, transactions: [{ ...V1_RECORD.transactions[0], merchant }] };
}

class MemoryStorage {
  private items = new Map<string, string>();
  getItem(key: string): string | null {
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.items.set(key, String(value));
  }
  removeItem(key: string): void {
    this.items.delete(key);
  }
  clear(): void {
    this.items.clear();
  }
}

/** Fresh, empty database and localStorage for one test. */
export function resetStorage(): void {
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.stubGlobal('localStorage', new MemoryStorage());
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE_NAME);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function writeMain(value: unknown, key = STATE_KEY): Promise<void> {
  const db = await open();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function readMain<T = Record<string, unknown>>(key = STATE_KEY): Promise<T | undefined> {
  const db = await open();
  const value = await new Promise<T | undefined>((resolve, reject) => {
    const req = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return value;
}

export function writeFallback(value: unknown): void {
  localStorage.setItem(FALLBACK_KEY, typeof value === 'string' ? value : JSON.stringify(value));
}

export function readFallback(): Record<string, unknown> | null {
  const raw = localStorage.getItem(FALLBACK_KEY);
  return raw ? JSON.parse(raw) : null;
}

/** IndexedDB cannot be opened until the returned spy is restored. */
export function breakIndexedDb() {
  return vi.spyOn(indexedDB, 'open').mockImplementation(() => {
    throw new DOMException('broken', 'UnknownError');
  });
}

export function breakLocalStorageWrites() {
  return vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
    throw new DOMException('full', 'QuotaExceededError');
  });
}

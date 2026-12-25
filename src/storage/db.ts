import { isCurrency } from '../domain/money';
import { isKnownCurrency } from '../domain/pesos';
import type { Account, CurrencyCode, Envelope, LedgerSnapshot, ScheduledItem, Transaction, Transfer } from '../domain/types';

const DB_NAME = 'localledger-db';
const DB_VERSION = 1;
const STORE_NAME = 'state';
const STATE_KEY = 'ledger-v1';
const LS_FALLBACK_KEY = 'localledger-fallback-v1';
const PREVIOUS_KEY = 'previous';
const DAMAGED_KEY = 'damaged';
const LS_DAMAGED_KEY = 'localledger-fallback-v1-damaged';

export interface StoredLedgerState {
  /** 2 when the currency is not pesos. In version 1, another currency is only a label from v1.0. */
  schemaVersion: 1 | 2;
  currency: CurrencyCode;
  envelopes: Envelope[];
  transactions: Transaction[];
  scheduledItems?: ScheduledItem[];
  /** Missing until the first account is added, so older records stay as they are. */
  accounts?: Account[];
  transfers?: Transfer[];
}

/** What sits on disk. v1.0 records have neither extra field and count as rev 0. */
export interface StoredRecord extends StoredLedgerState {
  rev?: number;
  savedAt?: string;
  /** Only on a fallback: the `rev` the main copy had when this was written. */
  basedOn?: number;
}

export interface UndoCopy {
  reason: string;
  state: StoredLedgerState;
  savedAt?: string;
}

/** The undo copy as stored under `previous`. */
export type UndoRecord = Required<UndoCopy>;

export interface LedgerCopy {
  source: 'main' | 'backup';
  state: StoredLedgerState;
  rev: number;
  savedAt?: string;
  basedOn?: number;
}

/** `rev` is the newest number we have seen or written; `mainRev` is what IndexedDB should still hold. */
export interface SaveBase {
  rev: number;
  mainRev: number;
}

/** A copy that was read but is not understandable, exactly as it was found. */
export type DamagedValue = { source: 'main'; raw: unknown } | { source: 'backup'; raw: string };

export type LoadResult =
  | { status: 'data'; state: StoredLedgerState; base: SaveBase; previous?: UndoRecord }
  | { status: 'empty'; base: SaveBase; previous?: UndoRecord }
  // `damaged`: every place that failed was read, so no newer copy can be hiding behind an error.
  | { status: 'failed'; backup?: LedgerCopy; damaged?: true; damagedValue?: DamagedValue }
  | { status: 'conflict'; copies: [LedgerCopy, LedgerCopy] };

export type SaveResult =
  | { status: 'saved'; place: 'main' | 'backup'; base: SaveBase }
  | { status: 'stale' }
  | { status: 'failed' };

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    let gaveUp = false;
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onblocked = () => {
      gaveUp = true;
      reject(new Error('The database is blocked by another tab.'));
    };
    req.onsuccess = () => {
      const db = req.result;
      if (gaveUp) {
        db.close();
        return;
      }
      db.onversionchange = () => db.close();
      resolve(db);
    };
    req.onerror = () => reject(req.error);
  });
}

/** Runs one transaction and resolves only once it has completed. */
async function runTransaction(mode: IDBTransactionMode, work: (store: IDBObjectStore) => void): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx =
        mode === 'readwrite'
          ? db.transaction(STORE_NAME, mode, { durability: 'strict' })
          : db.transaction(STORE_NAME, mode);
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? new Error('The transaction was aborted.'));
      tx.onerror = () => reject(tx.error);
      try {
        work(tx.objectStore(STORE_NAME));
      } catch (err) {
        tx.abort();
        reject(err);
      }
    });
  } finally {
    db.close();
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const isAmount = (value: unknown) => Number.isSafeInteger(value);

/** Only what the screens cannot work without. */
function isShowableEntry(t: unknown, oldYen: boolean): boolean {
  return (
    isObject(t) &&
    // Yen amounts from v1.0 are multiplied by 100 after loading.
    isAmount(oldYen && t.currency === 'JPY' ? (t.amountMinor as number) * 100 : t.amountMinor) &&
    typeof t.date === 'string' &&
    typeof t.merchant === 'string' &&
    typeof t.account === 'string' &&
    (t.createdAt === undefined || typeof t.createdAt === 'string')
  );
}

const isShowableAccount = (a: unknown) =>
  isObject(a) &&
  typeof a.id === 'string' &&
  typeof a.name === 'string' &&
  isAmount(a.amountMinor) &&
  typeof a.setOn === 'string' &&
  typeof a.setAt === 'string';

const isShowableTransfer = (m: unknown) =>
  isObject(m) &&
  isAmount(m.amountMinor) &&
  typeof m.date === 'string' &&
  typeof m.createdAt === 'string';

const isListOf = (value: unknown, accepts: (item: unknown) => boolean) =>
  value === undefined || (Array.isArray(value) && value.every(accepts));

// Checks no more than that: v1.0 could restore loosely checked backups, and those must still open.
function isStoredRecord(value: unknown): value is StoredRecord {
  return (
    isObject(value) &&
    // Old records may name another currency; `toPesos` deals with that after loading.
    (value.schemaVersion === 1
      ? isKnownCurrency(value.currency)
      : value.schemaVersion === 2 && isCurrency(value.currency) && value.currency !== 'PHP') &&
    Array.isArray(value.envelopes) &&
    value.envelopes.every((e) => isObject(e) && isAmount(e.monthlyLimitMinor)) &&
    Array.isArray(value.transactions) &&
    value.transactions.every((t) => isShowableEntry(t, value.schemaVersion === 1)) &&
    (value.scheduledItems === undefined ||
      (Array.isArray(value.scheduledItems) && value.scheduledItems.every((s) => isObject(s) && isAmount(s.amountMinor)))) &&
    isListOf(value.accounts, isShowableAccount) &&
    isListOf(value.transfers, isShowableTransfer) &&
    (value.rev === undefined || Number.isSafeInteger(value.rev))
  );
}

class DamagedCopy extends Error {
  constructor(readonly value: DamagedValue) {
    super(`The ${value.source} copy is damaged.`);
  }
}

/** Entries are sorted by created time, so one without it gets an empty one. */
function withCreatedTimes(state: StoredLedgerState): StoredLedgerState {
  if (state.transactions.every((t) => typeof t.createdAt === 'string')) return state;
  return { ...state, transactions: state.transactions.map((t) => ({ ...t, createdAt: t.createdAt ?? '' })) };
}

function toCopy(source: LedgerCopy['source'], value: unknown): LedgerCopy {
  if (!isStoredRecord(value)) throw new Error(`The ${source} copy has an unexpected shape.`);
  const { rev = 0, savedAt, basedOn, ...state } = value;
  return { source, state: withCreatedTimes(state), rev, savedAt, ...(basedOn !== undefined && { basedOn }) };
}

async function readRaw(key: string): Promise<unknown> {
  let value: unknown;
  await runTransaction('readonly', (store) => {
    const req = store.get(key);
    req.onsuccess = () => {
      value = req.result;
    };
  });
  return value;
}

/** `null` means the place was read and is empty. Throws when it could not be read or understood. */
async function readMainCopy(): Promise<LedgerCopy | null> {
  const value = await readRaw(STATE_KEY);
  if (value === undefined) return null;
  if (!isStoredRecord(value)) throw new DamagedCopy({ source: 'main', raw: value });
  return toCopy('main', value);
}

function readBackupCopy(): LedgerCopy | null {
  const raw = localStorage.getItem(LS_FALLBACK_KEY);
  if (raw === null) return null;
  try {
    return toCopy('backup', JSON.parse(raw));
  } catch {
    throw new DamagedCopy({ source: 'backup', raw });
  }
}

/** A missing, damaged or unreadable undo copy only means there is no Undo. */
async function readPrevious(): Promise<{ previous?: UndoRecord }> {
  try {
    const value = await readRaw(PREVIOUS_KEY);
    if (
      isObject(value) &&
      typeof value.reason === 'string' &&
      typeof value.savedAt === 'string' &&
      isStoredRecord(value.state)
    ) {
      return { previous: { reason: value.reason, savedAt: value.savedAt, state: withCreatedTimes(value.state) } };
    }
  } catch {
    // no Undo
  }
  return {};
}

function stableJson(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) =>
    isObject(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b))) : v
  );
}

function sameContents(a: StoredLedgerState, b: StoredLedgerState): boolean {
  return stableJson(a) === stableJson(b);
}

export async function loadLedgerState(): Promise<LoadResult> {
  const [main, backup] = await Promise.allSettled([readMainCopy(), (async () => readBackupCopy())()]);

  if (main.status === 'rejected' || backup.status === 'rejected') {
    const readable =
      (backup.status === 'fulfilled' && backup.value) || (main.status === 'fulfilled' && main.value);
    const failures = [main, backup].flatMap((r) => (r.status === 'rejected' ? [r.reason as unknown] : []));
    const damaged = failures.filter((reason) => reason instanceof DamagedCopy);
    return {
      status: 'failed',
      ...(readable && { backup: readable }),
      ...(damaged.length === failures.length && {
        damaged: true,
        ...(readable && { damagedValue: damaged[0].value })
      })
    };
  }

  const a = main.value;
  const b = backup.value;
  if (!a && !b) return { status: 'empty', base: { rev: 0, mainRev: 0 }, ...(await readPrevious()) };

  // Equal numbers with different contents cannot be ordered, so the user decides.
  if (a && b && a.rev === b.rev && !sameContents(a.state, b.state)) {
    return { status: 'conflict', copies: [a, b] };
  }

  // The main copy changed after this fallback was written, as v1.0 does without raising the number.
  if (a && b && b.rev > a.rev && b.basedOn !== undefined && b.basedOn !== a.rev && !sameContents(a.state, b.state)) {
    return { status: 'conflict', copies: [a, b] };
  }

  const newest = !a || (b && b.rev > a.rev) ? b! : a;
  const base = { rev: newest.rev, mainRev: a?.rev ?? 0 };
  return { status: 'data', state: newest.state, base, ...(await readPrevious()) };
}

function toRecord(state: StoredLedgerState, rev: number): StoredRecord {
  return { ...state, rev, savedAt: new Date().toISOString() };
}

function putPrevious(store: IDBObjectStore, undo: UndoCopy): void {
  const savedAt = undo.savedAt ?? new Date().toISOString();
  store.put({ reason: undo.reason, savedAt, state: undo.state }, PREVIOUS_KEY);
}

/** Saves the chosen copy and keeps the other one as the undo copy, both or neither. */
export async function resolveConflict(chosen: LedgerCopy, other: LedgerCopy): Promise<SaveBase> {
  const shownMain = chosen.source === 'main' ? chosen : other;
  const rev = Math.max(chosen.rev, other.rev) + 1;
  let changed = false;
  await runTransaction('readwrite', (store) => {
    const req = store.get(STATE_KEY);
    req.onsuccess = () => {
      const current: unknown = req.result;
      if (
        !isStoredRecord(current) ||
        (current.rev ?? 0) !== shownMain.rev ||
        !sameContents(toCopy('main', current).state, shownMain.state)
      ) {
        changed = true;
        return;
      }
      putPrevious(store, { reason: 'conflict', state: other.state });
      store.put(toRecord(chosen.state, rev), STATE_KEY);
    };
  });
  if (changed) throw new Error('The records changed while you were choosing.');
  return { rev, mainRev: rev };
}

function freeKey(base: string, taken: (key: string) => boolean): string {
  let key = base;
  for (let n = 2; taken(key); n++) key = `${base}-${n}`;
  return key;
}

function sameCopy(a: LedgerCopy | null, b: LedgerCopy): boolean {
  return a !== null && a.rev === b.rev && sameContents(a.state, b.state);
}

function revOf(raw: unknown): number {
  return isObject(raw) && Number.isSafeInteger(raw.rev) ? (raw.rev as number) : 0;
}

async function setAsideMain(raw: unknown, good: LedgerCopy): Promise<SaveBase> {
  const rev = Math.max(good.rev, revOf(raw)) + 1;
  let changed = true;
  await runTransaction('readwrite', (store) => {
    const req = store.get(STATE_KEY);
    req.onsuccess = () => {
      const current: unknown = req.result;
      const keys = store.getAllKeys();
      keys.onsuccess = () => {
        try {
          if (
            current === undefined ||
            stableJson(current) !== stableJson(raw) ||
            !sameCopy(readBackupCopy(), good)
          ) {
            return;
          }
          store.add(current, freeKey(DAMAGED_KEY, (key) => keys.result.includes(key)));
          store.put(toRecord(good.state, rev), STATE_KEY);
          changed = false;
        } catch {
          store.transaction.abort();
        }
      };
    };
  });
  if (changed) throw new Error('The records changed before the copy could be used.');
  return { rev, mainRev: rev };
}

async function setAsideBackup(raw: string, good: LedgerCopy): Promise<SaveBase> {
  if (!sameCopy(await readMainCopy(), good) || localStorage.getItem(LS_FALLBACK_KEY) !== raw) {
    throw new Error('The records changed before the copy could be used.');
  }
  localStorage.setItem(
    freeKey(LS_DAMAGED_KEY, (key) => localStorage.getItem(key) !== null),
    raw
  );
  // Reached only when the set-aside copy was written.
  localStorage.removeItem(LS_FALLBACK_KEY);
  return { rev: good.rev, mainRev: good.rev };
}

/** Sets the damaged copy aside (never deleting it) so that `good` is used from now on. */
export function useOtherCopy(damaged: DamagedValue, good: LedgerCopy): Promise<SaveBase> {
  return damaged.source === 'main' ? setAsideMain(damaged.raw, good) : setAsideBackup(damaged.raw, good);
}

/**
 * Writes restored records when a stored copy is damaged. Damaged values are set aside, and a copy
 * that can still be read becomes the undo copy. Refuses if any place cannot be read.
 */
export async function restoreOverDamaged(restored: StoredLedgerState): Promise<void> {
  const [main, backup] = await Promise.allSettled([readMainCopy(), (async () => readBackupCopy())()]);
  const failures = [main, backup].flatMap((r) => (r.status === 'rejected' ? [r.reason as unknown] : []));
  if (!failures.length || !failures.every((reason) => reason instanceof DamagedCopy)) {
    throw new Error('There is nothing damaged that can safely be replaced.');
  }
  const damaged = failures.map((reason) => (reason as DamagedCopy).value);
  const damagedMain = damaged.find((d) => d.source === 'main');
  const damagedBackup = damaged.find((d) => d.source === 'backup');
  const goodMain = main.status === 'fulfilled' ? main.value : null;
  const goodBackup = backup.status === 'fulfilled' ? backup.value : null;
  const good = goodMain ?? goodBackup;
  const rev = Math.max(goodMain?.rev ?? revOf(damagedMain?.raw), goodBackup?.rev ?? 0) + 1;

  if (damagedBackup) {
    localStorage.setItem(
      freeKey(LS_DAMAGED_KEY, (key) => localStorage.getItem(key) !== null),
      damagedBackup.raw as string
    );
  }

  let changed = true;
  await runTransaction('readwrite', (store) => {
    const req = store.get(STATE_KEY);
    req.onsuccess = () => {
      const current: unknown = req.result;
      const keys = store.getAllKeys();
      keys.onsuccess = () => {
        try {
          const unchanged = damagedMain
            ? current !== undefined && stableJson(current) === stableJson(damagedMain.raw)
            : goodMain
              ? isStoredRecord(current) && sameCopy(toCopy('main', current), goodMain)
              : current === undefined;
          if (!unchanged) return;
          if (damagedMain) store.add(current, freeKey(DAMAGED_KEY, (key) => keys.result.includes(key)));
          if (good) putPrevious(store, { reason: 'restore', state: good.state });
          store.put(toRecord(restored, rev), STATE_KEY);
          changed = false;
        } catch {
          store.transaction.abort();
        }
      };
    };
  });
  if (changed) throw new Error('The records changed before the copy could be restored.');

  if (damagedBackup) {
    if (localStorage.getItem(LS_FALLBACK_KEY) !== damagedBackup.raw) throw new Error('The fallback changed.');
    localStorage.removeItem(LS_FALLBACK_KEY);
  }
}

function backupRevOr(fallback: number): number {
  try {
    return readBackupCopy()?.rev ?? fallback;
  } catch {
    return fallback;
  }
}

/**
 * After a good main save, removes a numbered fallback that is older. Otherwise v1.0, which writes no
 * numbers, could save new entries that would later lose to it. Anything it cannot compare stays.
 */
function dropOlderBackup(savedRev: number): void {
  try {
    const rev = readBackupCopy()?.rev;
    if (rev && rev < savedRev) localStorage.removeItem(LS_FALLBACK_KEY);
  } catch {
    // damaged or unreadable: leave it alone
  }
}

/**
 * Saves only if nobody else has saved since `base`. `undo` is written in the same transaction,
 * and is not kept when the save has to go to the fallback (`place: 'backup'`). Never throws.
 */
export async function saveLedgerState(
  state: StoredLedgerState,
  base: SaveBase,
  undo?: UndoCopy
): Promise<SaveResult> {
  const rev = base.rev + 1;
  let stale = false;
  try {
    await runTransaction('readwrite', (store) => {
      const req = store.get(STATE_KEY);
      req.onsuccess = () => {
        const current: unknown = req.result;
        const unreadable = current !== undefined && !isStoredRecord(current);
        const storedRev = isStoredRecord(current) ? (current.rev ?? 0) : 0;
        if (unreadable || storedRev !== base.mainRev || backupRevOr(0) > base.rev) {
          stale = true;
          return;
        }
        try {
          if (undo) putPrevious(store, undo);
          store.put(toRecord(state, rev), STATE_KEY);
        } catch {
          store.transaction.abort();
        }
      };
    });
    if (stale) return { status: 'stale' };
    dropOlderBackup(rev);
    return { status: 'saved', place: 'main', base: { rev, mainRev: rev } };
  } catch {
    try {
      // Reading first also stops us from writing over a fallback we cannot understand.
      if ((readBackupCopy()?.rev ?? 0) > base.rev) return { status: 'stale' };
      localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify({ ...toRecord(state, rev), basedOn: base.mainRev }));
      return { status: 'saved', place: 'backup', base: { rev, mainRev: base.mainRev } };
    } catch {
      return { status: 'failed' };
    }
  }
}

/**
 * Runs saves one at a time. While one is running, only the latest waiting state is kept.
 * `undoWaiting` means an undo copy exists only in memory until a save reaches the main place.
 */
export function createLedgerSaver(start: SaveBase, onResult: (result: SaveResult, undoWaiting: boolean) => void) {
  let base = start;
  let pending: { state: StoredLedgerState; undo?: UndoCopy } | null = null;
  let running: Promise<void> | null = null;
  let stale = false;
  let unstored: UndoCopy | undefined;

  async function drain(): Promise<void> {
    while (pending && !stale) {
      const job = pending;
      pending = null;
      const undo = job.undo ?? unstored;
      const result = await saveLedgerState(job.state, base, undo);
      unstored = result.status === 'saved' && result.place === 'main' ? undefined : undo;
      if (result.status === 'saved') base = result.base;
      if (result.status === 'stale') stale = true;
      onResult(result, unstored !== undefined);
    }
    running = null;
  }

  return {
    save(state: StoredLedgerState, undo?: UndoCopy): Promise<void> {
      if (stale) return Promise.resolve();
      // The newest undo copy wins; a waiting one survives a later save that brings none.
      pending = { state, undo: undo ?? pending?.undo };
      running ??= drain();
      return running;
    }
  };
}

export function buildSnapshot(state: StoredLedgerState): LedgerSnapshot {
  return {
    schemaVersion: state.schemaVersion,
    exportedAt: new Date().toISOString(),
    currency: state.currency,
    envelopes: state.envelopes,
    transactions: state.transactions,
    scheduledItems: state.scheduledItems ?? [],
    ...(state.accounts && { accounts: state.accounts }),
    ...(state.transfers && { transfers: state.transfers })
  };
}

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import pondoLogo from './assets/pondo-logo.svg';
import { ActivityPulseChart } from './components/ActivityPulseChart';
import { BackupPicker } from './components/BackupPicker';
import { CashflowCalendar } from './components/CashflowCalendar';
import { HomeView } from './components/HomeView';
import { MonthStepper } from './components/MonthStepper';
import { AccountForms, type AccountForm } from './components/AccountForms';
import { AccountsView } from './components/AccountsView';
import { ConfirmDialog } from './components/ConfirmDialog';
import { CsvImportModal } from './components/CsvImportModal';
import { DownloadPage } from './components/DownloadPage';
import { CurrencyForm } from './components/CurrencyForm';
import { moneyIn, MoneyProvider } from './components/money';
import { Sheet } from './components/Sheet';
import { TutorialOverlay } from './components/TutorialOverlay';
import { UndoToast } from './components/UndoToast';
import { useToday } from './components/useToday';
import {
  EnvelopeIcon,
  IconBuckets,
  IconCalendar,
  IconCash,
  IconCharts,
  IconCheck,
  IconDownload,
  IconEdit,
  IconHistory,
  IconHome,
  IconMonitor,
  IconMoon,
  IconPhone,
  IconPlus,
  IconSparkles,
  IconSun,
  IconTrash,
  IconUpload
} from './components/Icons';
import { HelperComingSoon } from './components/HelperComingSoon';
import { MoneyFlowDiagram } from './components/MoneyFlowDiagram';
import { RunwayGauge } from './components/RunwayGauge';
import { SpendingDonutChart } from './components/SpendingDonutChart';
import { StorageProblem, type StorageTrouble } from './components/StorageProblem';
import { WalletSplitBar } from './components/WalletSplitBar';
import {
  createStarterTransactions,
  DEFAULT_ACCOUNTS,
  DEFAULT_ENVELOPES,
  DEFAULT_SCHEDULED_ITEMS
} from './domain/defaults';
import { accountChoices, accountLabel, accountTotals, isSameAccount } from './domain/accounts';
import { computeLedgerSummary } from './domain/ledger';
import { formatDay, formatSavedAt, matchesDay, todayIso } from './domain/dates';
import { parseBackup, type BackupResult } from './domain/backup';
import { countAddedSince, loadSample, startFresh } from './domain/ledgerActions';
import { CURRENCIES } from './domain/money';
import { toPesos } from './domain/pesos';
import { inPhoneApp, saveFile } from './saveFile';
import type { Account, CurrencyCode, Envelope, ScheduledItem, Transaction, TransactionType, Transfer } from './domain/types';
import {
  buildSnapshot,
  createLedgerSaver,
  loadLedgerState,
  resolveConflict,
  restoreOverDamaged,
  useOtherCopy
} from './storage/db';
import type { DamagedValue, LedgerCopy, SaveBase, StoredLedgerState, UndoRecord } from './storage/db';

type ThemeMode = 'light' | 'dark';
type StorageStatus = { kind: 'loading' } | { kind: 'ready' } | { kind: 'viewing-backup' } | StorageTrouble;
type NavTab = 'overview' | 'accounts' | 'calendar' | 'insights' | 'envelopes' | 'ledger' | 'helper';

const UNDO_LABELS: Record<string, string> = {
  'start-fresh': 'Undo start fresh',
  'sample-data': 'Undo try sample data',
  conflict: 'Switch to the other copy',
  restore: 'Undo restore',
  currency: 'Undo the currency change',
  undo: 'Undo the last undo'
};

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** "2 entries, plus 2 bills or paydays", so that the two numbers do not run together. */
function countRecords(entries: number, bills: number, accounts: number): string {
  const counted = plural(entries, 'entry', 'entries');
  const billsText = bills ? `${counted}, plus ${plural(bills, 'bill or payday', 'bills or paydays')}` : `${counted} and no bills or paydays`;
  return accounts ? `${billsText}, and ${plural(accounts, 'account', 'accounts')}` : billsText;
}

/** Added to a question when the records it brings in have entries typed in another currency. */
function relabelledNote(count: number): string {
  if (!count) return '';
  const entries = count === 1 ? '1 entry in it was' : `${count} entries in it were`;
  return ` ${entries} typed in another currency. The number stays the same, in pesos. Please check, and check your bucket limits and bills.`;
}

function describePesoChange(relabelled: number): string {
  if (!relabelled) return 'Pondo now shows these records in pesos. These records were set to yen, so please check your bucket limits and bills.';
  const [entries, their, them] = relabelled === 1 ? ['1 entry', 'its', 'it'] : [`${relabelled} entries`, 'their', 'them'];
  return `Pondo now shows these records in pesos. ${entries} typed in another currency kept ${their} number. Please check ${them}, and your bucket limits and bills.`;
}

const BUCKET_COLORS = [
  ['#10b981', 'Green'],
  ['#4285f4', 'Blue'],
  ['#f59e0b', 'Amber'],
  ['#f43f5e', 'Red'],
  ['#a142f4', 'Purple'],
  ['#06b6d4', 'Teal']
] as const;

const NAV_ITEMS: { id: NavTab; label: string; Icon: (p: { size?: number }) => React.JSX.Element }[] = [
  { id: 'overview', label: 'Home', Icon: IconHome },
  { id: 'accounts', label: 'Accounts', Icon: IconCash },
  { id: 'calendar', label: 'Calendar', Icon: IconCalendar },
  { id: 'insights', label: 'Charts', Icon: IconCharts },
  { id: 'envelopes', label: 'Buckets', Icon: IconBuckets },
  { id: 'ledger', label: 'History', Icon: IconHistory },
  { id: 'helper', label: 'Helper', Icon: IconSparkles }
];
// The bottom menu has no room for all. Accounts opens from Home, and Calendar from the header.
const DOCK_ITEMS = NAV_ITEMS.filter(({ id }) => id !== 'accounts' && id !== 'calendar');

function getInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem('localledger-theme');
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignore
  }
  return 'light';
}

function isStandaloneInstalledApp(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  const isElectron = /Electron/i.test(navigator.userAgent);
  const isCapacitor = inPhoneApp();
  return (
    isElectron ||
    isCapacitor ||
    window.matchMedia('(display-mode: standalone)').matches ||
    nav.standalone === true
  );
}

function getRouteMode(): 'desktop' | 'mobile' | 'landing' {
  const p = window.location.pathname;
  // An installed app should NEVER open the marketing/download page
  if (isStandaloneInstalledApp()) {
    return p.startsWith('/app') || window.innerWidth <= 900 ? 'mobile' : 'desktop';
  }
  if (p.startsWith('/app')) return 'mobile';
  if (p.startsWith('/download') || p.startsWith('/landing')) return 'landing';
  return 'desktop';
}

function getInitialTab(): NavTab {
  const t = new URLSearchParams(window.location.search).get('tab');
  if (t === 'accounts' || t === 'calendar' || t === 'insights' || t === 'envelopes' || t === 'ledger' || t === 'helper') {
    return t;
  }
  return 'overview';
}

function hasCompletedTutorial(): boolean {
  if (new URLSearchParams(window.location.search).get('tour') === '0') return true;
  try {
    return localStorage.getItem('pondo-tutorial-done-v1') === 'true';
  } catch {
    return false;
  }
}

/** `onProblem` is called when the records do not open, so that nothing covers that message. */
export default function App({ onProblem }: { onProblem?: () => void }) {
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [routeMode, setRouteMode] = useState<'desktop' | 'mobile' | 'landing'>(getRouteMode);
  const mobileAppRoute = routeMode === 'mobile';
  const [activeTab, setActiveTab] = useState<NavTab>(getInitialTab);
  const [quickSheetOpen, setQuickSheetOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [statusToast, setStatusToast] = useState<string | null>(null);

  const [storage, setStorage] = useState<StorageStatus>({ kind: 'loading' });
  const [storageBusy, setStorageBusy] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [saveProblem, setSaveProblem] = useState<'stale' | 'failed' | null>(null);
  // Exists only after a load has worked, so nothing can be saved before that.
  const saverRef = useRef<ReturnType<typeof createLedgerSaver> | null>(null);
  // The values last handed to the saver (or loaded), to tell real changes from a fresh load.
  const savedValuesRef = useRef<unknown[] | null>(null);
  const askedToPersistRef = useRef(false);
  const [question, setQuestion] = useState<'start-fresh' | 'sample-data' | 'restore' | 'undo' | null>(null);
  const [currency, setCurrency] = useState<CurrencyCode>('PHP');
  const money = useMemo(() => moneyIn(currency), [currency]);
  const [currencyFormOpen, setCurrencyFormOpen] = useState(false);
  const [accountForm, setAccountForm] = useState<AccountForm | null>(null);
  const [removing, setRemoving] = useState<Account | null>(null);
  const [restoreFile, setRestoreFile] = useState<Extract<BackupResult, { ok: true }> | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const restorePickerRef = useRef<HTMLInputElement>(null);
  const [undoCopy, setUndoCopy] = useState<UndoRecord | null>(null);
  const [undoInMemory, setUndoInMemory] = useState(false);
  // Handed to the saver by the save effect, so it travels in the same save as the new records.
  const pendingUndoRef = useRef<UndoRecord | null>(null);
  const [deleted, setDeleted] = useState<
    { tx: Transaction; index: number } | { move: Transfer; index: number } | { account: Account; index: number } | null
  >(null);
  const [pesoNotice, setPesoNotice] = useState<string | null>(null);
  const [copyNotice, setCopyNotice] = useState<{ saved: boolean; text: string } | null>(null);
  const [envelopes, setEnvelopes] = useState<Envelope[]>(DEFAULT_ENVELOPES);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [scheduledItems, setScheduledItems] = useState<ScheduledItem[]>(DEFAULT_SCHEDULED_ITEMS);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const today = useToday();
  const thisMonth = today.slice(0, 7);
  // Of Calendar, Charts and Buckets. `null` follows the date, also when Pondo stays open into a new month.
  const [chosenMonth, setChosenMonth] = useState<string | null>(null);
  const selectedMonth = chosenMonth ?? thisMonth;
  // The account whose card is in the middle on Home, for the entry form.
  const shownAccountRef = useRef('');

  // Quick-add form state
  const [txType, setTxType] = useState<TransactionType>('expense');
  const [amountInput, setAmountInput] = useState('');
  const [merchant, setMerchant] = useState('');
  const [envelopeId, setEnvelopeId] = useState(DEFAULT_ENVELOPES[0].id);
  const [pickedAccount, setAccount] = useState<string>(DEFAULT_ACCOUNTS[0]);
  const [date, setDate] = useState(todayIso());
  const [formError, setFormError] = useState<string | null>(null);

  // Filter state
  const [search, setSearch] = useState('');
  const [pickedFilter, setFilterAccount] = useState('ALL');

  // Inline envelope limit editing + custom bucket creator
  const [editingEnvId, setEditingEnvId] = useState<string | null>(null);
  const [limitDraft, setLimitDraft] = useState('');
  const [showNewBucket, setShowNewBucket] = useState(false);
  const [newBucketName, setNewBucketName] = useState('');
  const [typedBucketLimit, setNewBucketLimit] = useState<string | null>(null);
  // The suggestion is in pesos, so another currency starts empty.
  const newBucketLimit = typedBucketLimit ?? (currency === 'PHP' ? '3000' : '');
  const [newBucketColor, setNewBucketColor] = useState<string>(BUCKET_COLORS[1][0]);
  const [newBucketEssential, setNewBucketEssential] = useState(false);

  // PWA Install prompt + Guided Tutorial state
  const [showTutorial, setShowTutorial] = useState<boolean>(() => !hasCompletedTutorial() && getRouteMode() !== 'landing');
  const isInstalledApp = isStandaloneInstalledApp();

  /** What a step of the tour needs on the screen. Its forms open empty and are closed again, so nothing is saved. */
  function showForTour(tab: NavTab, form?: 'account' | 'entry') {
    setActiveTab(tab);
    if (tab === 'overview') {
      document.querySelector('.phone-scroll')?.scrollTo?.({ top: 0, behavior: 'instant' });
      document.documentElement.scrollTop = 0;
    }
    setAccountForm(form === 'account' ? { kind: 'add' } : null);
    if (form === 'entry') openQuickAdd();
    else setQuickSheetOpen(false);
  }

  function finishTutorial() {
    setShowTutorial(false);
    showForTour('overview');
    try {
      localStorage.setItem('pondo-tutorial-done-v1', 'true');
    } catch {
      // ignore
    }
  }


  // Sync browser back/forward for / vs /app vs /download
  useEffect(() => {
    const onPop = () => setRouteMode(getRouteMode());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  function navigateTo(mode: 'desktop' | 'mobile') {
    const nextPath = mode === 'mobile' ? '/app' : '/';
    window.history.pushState({}, '', nextPath);
    setRouteMode(mode);
    setQuickSheetOpen(false);
  }

  function toggleMobileAppRoute() {
    navigateTo(mobileAppRoute ? 'desktop' : 'mobile');
  }

  function handleCreateBucket(e: React.FormEvent) {
    e.preventDefault();
    const name = newBucketName.trim();
    if (!name) return;
    try {
      const limitMinor = money.read(newBucketLimit || '0');
      if (limitMinor < 0) return;
      const id = `custom-${Date.now()}`;
      setEnvelopes((prev) => [
        ...prev,
        { id, name, monthlyLimitMinor: limitMinor, color: newBucketColor, isEssential: newBucketEssential }
      ]);
      setNewBucketName('');
      setNewBucketLimit(null);
      setShowNewBucket(false);
      showToast(`Added "${name}" bucket!`);
    } catch (err) {
      showToast((err as Error).message);
    }
  }

  function handleDeleteBucket(id: string) {
    setEnvelopes((prev) => prev.filter((env) => env.id !== id));
    showToast('Bucket removed.');
  }

  // Apply light/dark theme attribute to root
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('localledger-theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  function showRecords(saved: StoredLedgerState) {
    setDeleted(null);
    const items = saved.scheduledItems ?? DEFAULT_SCHEDULED_ITEMS;
    const heldIn = saved.accounts ?? [];
    const moves = saved.transfers ?? [];
    savedValuesRef.current = [saved.envelopes, saved.transactions, items, heldIn, moves, saved.currency];
    setCurrency(saved.currency);
    setAccounts(heldIn);
    setTransfers(moves);
    setEnvelopes(saved.envelopes);
    setTransactions(saved.transactions);
    setScheduledItems(items);
  }

  function startSaving(base: SaveBase) {
    saverRef.current = createLedgerSaver(base, (result, undoWaiting) => {
      setUndoInMemory(undoWaiting);
      if (result.status === 'saved') setSaveProblem(null);
      else setSaveProblem(result.status);
    });
    setStorage({ kind: 'ready' });
  }

  // Load saved records on mount, and again on Retry
  useEffect(() => {
    let active = true;
    loadLedgerState().then((result) => {
      if (!active) return;
      setStorageBusy(false);
      if (result.status === 'failed') {
        const { backup, damaged, damagedValue } = result;
        setStorage({ kind: 'failed', backup, damaged, damagedValue });
      } else if (result.status === 'conflict') {
        setStorage({ kind: 'conflict', copies: result.copies });
      } else {
        let pesos;
        try {
          pesos = result.status === 'data' ? toPesos(result.state) : null;
        } catch {
          setStorage({ kind: 'failed' });
          return;
        }
        if (pesos) {
          showRecords(pesos.state);
        } else {
          savedValuesRef.current = null;
          setCurrency('PHP');
          setTransactions(createStarterTransactions(todayIso()));
        }
        pendingUndoRef.current = null;
        setUndoCopy(result.previous ?? null);
        setUndoInMemory(false);
        startSaving(result.base);
        // Yen limits were typed without centavos, so a ledger left on yen needs a look even if no entry changed.
        const wasYen = result.status === 'data' && (result.state.currency as string) === 'JPY';
        // Any other changed label is not worth a message, and is saved with the next change.
        if (result.status === 'data' && pesos && (pesos.relabelled || wasYen)) {
          // An undo copy that is already there is worth more than the old labels, so it stays.
          const undo = result.previous
            ? undefined
            : { reason: 'pesos', savedAt: new Date().toISOString(), state: result.state };
          if (undo) setUndoCopy(undo);
          setPesoNotice(describePesoChange(pesos.relabelled));
          void saverRef.current!.save(pesos.state, undo);
        }
      }
    });
    return () => {
      active = false;
    };
  }, [loadAttempt]);

  // Save whenever the records change
  useEffect(() => {
    if (storage.kind !== 'ready' || !saverRef.current) return;
    const values = [envelopes, transactions, scheduledItems, accounts, transfers, currency];
    const previous = savedValuesRef.current;
    if (previous?.every((value, i) => value === values[i])) return;
    savedValuesRef.current = values;
    // `previous` is null only for the first save of the sample data, which the user did not make.
    if (previous && !askedToPersistRef.current) {
      askedToPersistRef.current = true;
      navigator.storage?.persist?.().catch(() => {});
    }
    const undo = pendingUndoRef.current ?? undefined;
    pendingUndoRef.current = null;
    void saverRef.current.save(currentState(), undo);
  }, [storage.kind, envelopes, transactions, scheduledItems, accounts, transfers, currency]);

  // Before the message is painted, so the opening never covers it.
  useLayoutEffect(() => {
    if (storage.kind === 'failed' || storage.kind === 'conflict') onProblem?.();
  }, [storage.kind]);

  function handleRetryLoad() {
    setStorageBusy(true);
    if (storage.kind === 'viewing-backup') setStorage({ kind: 'failed' });
    setLoadAttempt((n) => n + 1);
  }

  function handleOpenBackup(copy: LedgerCopy) {
    showRecords(toPesos(copy.state).state);
    setStorage({ kind: 'viewing-backup' });
  }

  // Saves the user's pick of copy, then loads again; on failure the same screen says so.
  function commitCopy(write: Promise<unknown>) {
    setStorageBusy(true);
    write.then(
      () => setLoadAttempt((n) => n + 1),
      () => {
        setStorageBusy(false);
        setStorage((prev) =>
          prev.kind === 'conflict' || prev.kind === 'failed' ? { ...prev, choiceFailed: true } : prev
        );
      }
    );
  }

  function handleChooseCopy(chosen: LedgerCopy, other: LedgerCopy) {
    commitCopy(resolveConflict(chosen, other));
  }

  function handleUseOtherCopy(damaged: DamagedValue, good: LedgerCopy) {
    commitCopy(useOtherCopy(damaged, good));
  }

  // Global keyboard shortcut: press "N" to open quick entry, Escape to close
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setQuickSheetOpen(false);
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        if (!quickSheetOpen) openQuickAdd();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [quickSheetOpen, accounts]);

  const summary = useMemo(
    () => computeLedgerSummary(transactions, envelopes, selectedMonth, accounts, transfers),
    [transactions, envelopes, selectedMonth, accounts, transfers]
  );
  // Home always speaks about now.
  const summaryNow = useMemo(
    () => computeLedgerSummary(transactions, envelopes, thisMonth, accounts, transfers),
    [transactions, envelopes, thisMonth, accounts, transfers]
  );
  const totals = useMemo(() => accountTotals(transactions, accounts, transfers), [transactions, accounts, transfers]);
  const accountNames = useMemo(() => accountChoices(accounts, transactions), [accounts, transactions]);
  // A picked name can leave the list, such as when its account is removed. What a box shows is always what is used.
  const account = accountNames.find((name) => isSameAccount(name, pickedAccount)) ?? accountNames[0];
  const filterAccount = accountNames.find((name) => isSameAccount(name, pickedFilter)) ?? 'ALL';

  const latestFirst = useMemo(
    () => [...transactions].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.createdAt.localeCompare(a.createdAt))),
    [transactions]
  );

  const filteredTransactions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return latestFirst.filter((t) => {
      if (filterAccount !== 'ALL' && !isSameAccount(t.account, filterAccount)) return false;
      if (!q) return true;
      return (
        t.merchant.toLowerCase().includes(q) ||
        t.account.toLowerCase().includes(q) ||
        matchesDay(t.date, q)
      );
    });
  }, [latestFirst, search, filterAccount]);

  const envelopeMap = useMemo(() => new Map(envelopes.map((e) => [e.id, e])), [envelopes]);

  function handleAddTransaction(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    try {
      const minor = money.read(amountInput);
      if (minor <= 0) {
        setFormError('Enter an amount greater than zero.');
        return;
      }
      if (!merchant.trim()) {
        setFormError('Enter a short merchant or note.');
        return;
      }
      if (!date) {
        setFormError('Choose a date.');
        return;
      }
      const nextTx: Transaction = {
        id: crypto.randomUUID(),
        date,
        type: txType,
        amountMinor: minor,
        currency,
        envelopeId: txType === 'income' ? 'income' : envelopeId,
        account,
        merchant: merchant.trim(),
        createdAt: new Date().toISOString()
      };
      setTransactions((prev) => [nextTx, ...prev]);
      setAmountInput('');
      setMerchant('');
      setQuickSheetOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Invalid entry');
    }
  }

  function handleDelete(id: string) {
    const index = transactions.findIndex((t) => t.id === id);
    if (index < 0) return;
    setDeleted({ tx: transactions[index], index });
    setTransactions((prev) => prev.filter((t) => t.id !== id));
  }

  function handleUndoDelete() {
    if (!deleted) return;
    const putBack = <T extends { id: string }>(item: T) => (prev: T[]) =>
      prev.some((other) => other.id === item.id) ? prev : [...prev.slice(0, deleted.index), item, ...prev.slice(deleted.index)];
    if ('tx' in deleted) setTransactions(putBack(deleted.tx));
    else if ('move' in deleted) setTransfers(putBack(deleted.move));
    else if (!accounts.some((a) => isSameAccount(a.name, deleted.account.name))) setAccounts(putBack(deleted.account));
    setDeleted(null);
  }

  function handleAddAccount(account: Account) {
    setAccounts((prev) => [...prev, account]);
    setAccountForm(null);
    showToast(`${accountLabel(account.name)} added.`);
  }

  function handleUpdateAccount(account: Account) {
    setAccounts((prev) => prev.map((a) => (a.id === account.id ? account : a)));
    setAccountForm(null);
    showToast('Amount updated.');
  }

  function handleMove(move: Transfer) {
    setTransfers((prev) => [move, ...prev]);
    setAccountForm(null);
    showToast('Money moved.');
  }

  function handleRemoveMove(id: string) {
    const index = transfers.findIndex((m) => m.id === id);
    if (index < 0) return;
    setDeleted({ move: transfers[index], index });
    setTransfers((prev) => prev.filter((m) => m.id !== id));
  }

  function handleRemoveAccount(account: Account) {
    setDeleted({ account, index: accounts.findIndex((a) => a.id === account.id) });
    setAccounts((prev) => prev.filter((a) => a.id !== account.id));
    setRemoving(null);
  }

  function handleSaveEnvelopeLimit(envId: string) {
    try {
      const minor = money.read(limitDraft);
      if (minor < 0) return;
      setEnvelopes((prev) =>
        prev.map((env) => (env.id === envId ? { ...env, monthlyLimitMinor: minor } : env))
      );
      setEditingEnvId(null);
    } catch (err) {
      showToast((err as Error).message);
    }
  }

  function showToast(msg: string) {
    setStatusToast(msg);
    setTimeout(() => setStatusToast(null), 3200);
  }

  function handleImportCsvRows(newRows: Transaction[]) {
    setTransactions((prev) => [...newRows, ...prev]);
    showToast(`Imported ${newRows.length} new ${newRows.length === 1 ? 'entry' : 'entries'}!`);
  }

  // The whole file is checked first; nothing changes until the question is confirmed.
  function handleRestoreFile(file: File) {
    setRestoreError(null);
    file.text().then(
      (text) => {
        const result = parseBackup(text);
        if (result.ok) {
          setRestoreFile(result);
          setQuestion('restore');
        } else {
          setRestoreError(result.message);
        }
      },
      () => setRestoreError('We could not read that file.')
    );
  }

  function saveSnapshot(state: StoredLedgerState, name: string) {
    setCopyNotice(null);
    saveFile(name, todayIso(), JSON.stringify(buildSnapshot(state), null, 2)).then(
      (path) => {
        if (path) setCopyNotice({ saved: true, text: `Saved in your phone's Documents folder as ${path}. To be safe, also send it to another device.` });
      },
      () => setCopyNotice({ saved: false, text: 'The copy was not saved. Do not uninstall Pondo. Check that Pondo may save files and that there is space on the phone, then try again.' })
    );
  }

  function handleExportJson() {
    saveSnapshot(currentState(), 'pondo-backup');
  }

  function currentState(): StoredLedgerState {
    return {
      schemaVersion: currency === 'PHP' ? 1 : 2,
      currency,
      envelopes,
      transactions,
      scheduledItems,
      ...(accounts.length && { accounts }),
      ...(transfers.length && { transfers })
    };
  }

  // Start Fresh, sample data and Undo: the state from before becomes the undo copy.
  function replaceRecords(reason: string, next: StoredLedgerState) {
    const before = { reason, savedAt: new Date().toISOString(), state: currentState() };
    pendingUndoRef.current = before;
    setUndoCopy(before);
    setDeleted(null);
    setEnvelopes(next.envelopes);
    // A new array, so the save effect always runs and takes the undo copy with it.
    setTransactions([...next.transactions]);
    setScheduledItems(next.scheduledItems ?? DEFAULT_SCHEDULED_ITEMS);
    setAccounts(next.accounts ?? []);
    setTransfers(next.transfers ?? []);
    if (next.currency !== currency) {
      setCurrency(next.currency);
      // Half-typed amounts were meant in the other currency.
      setAmountInput('');
      setEditingEnvId(null);
      setNewBucketLimit(null);
    }
  }

  function handleChangeCurrency(next: StoredLedgerState) {
    replaceRecords('currency', next);
    setCurrencyFormOpen(false);
    showToast(`Pondo now uses ${CURRENCIES[next.currency].name}. You can undo this in History.`);
  }

  function handleClearAll() {
    // Asking anyway would swap a useful undo copy for an empty one.
    if (transactions.length === 0 && scheduledItems.length === 0 && accounts.length === 0) {
      showToast('There is nothing to remove.');
      return;
    }
    setQuestion('start-fresh');
  }

  function handleConfirm() {
    setQuestion(null);
    if (question === 'start-fresh') {
      replaceRecords('start-fresh', startFresh(currentState()));
      showToast('Started fresh. You can undo this.');
    } else if (question === 'sample-data') {
      replaceRecords('sample-data', loadSample(currentState(), todayIso()));
      showToast('Sample data loaded. You can undo this.');
    } else if (question === 'restore') {
      if (!restoreFile) return;
      if (storage.kind === 'failed') {
        commitCopy(restoreOverDamaged(restoreFile.state));
      } else {
        replaceRecords('restore', restoreFile.state);
        showToast('Restored from your saved copy. You can undo this.');
      }
    } else if (undoCopy) {
      replaceRecords('undo', toPesos(undoCopy.state).state);
      showToast('Your records are back.');
    }
  }

  // Always sets the day, so the form never keeps yesterday or a day used earlier in Calendar.
  function openQuickAdd(day = todayIso()) {
    setDate(day);
    const shown = accounts.find((a) => a.id === shownAccountRef.current);
    if (shown) setAccount(shown.name);
    setQuickSheetOpen(true);
  }

  function handleAddScheduled(item: ScheduledItem) {
    setScheduledItems((prev) => [...prev, item].sort((a, b) => a.dueDay - b.dueDay));
  }

  function handleDeleteScheduled(id: string) {
    setScheduledItems((prev) => prev.filter((s) => s.id !== id));
  }

  function handleLogScheduledNow(item: ScheduledItem, isoDate: string) {
    const logged: Transaction = {
      id: crypto.randomUUID(),
      date: isoDate,
      type: item.type,
      amountMinor: item.amountMinor,
      currency,
      envelopeId: item.envelopeId,
      account: item.account,
      merchant: item.title,
      createdAt: new Date().toISOString()
    };
    setTransactions((prev) => [logged, ...prev]);
    const held = accounts.find((a) => isSameAccount(a.name, item.account));
    if (held && isoDate < held.setOn) {
      showToast(`Added to history. ${accountLabel(held.name)} stays the same, because you entered its amount later, on ${formatDay(held.setOn)}.`);
    }
  }

  // No Undo while looking at a backup copy, or when nothing here is being saved.
  const undoOffer = storage.kind === 'ready' && saveProblem !== 'stale' ? undoCopy : null;

  // Bringing the old records back would only turn them into the same pesos again, so there is no
  // Undo for the peso change. They can be saved to a file instead, exactly as they were.
  const saveOldRecords = undoOffer?.reason === 'pesos' && (
    <button type="button" className="pill-btn" onClick={() => saveSnapshot(undoOffer.state, 'pondo-before-pesos')}>
      Save the old records to a file
    </button>
  );

  const monthPicker = (
    <MonthStepper month={selectedMonth} thisMonth={thisMonth} onChange={(month) => setChosenMonth(month === thisMonth ? null : month)} />
  );
  const olderThanAmount = date ? accounts.find((a) => isSameAccount(a.name, account) && date < a.setOn) : undefined;

  const pageContent = (
    <MoneyProvider value={money}>
      {/* PAGE 1: HOME */}
      {activeTab === 'overview' && (
        <HomeView
          today={today}
          summary={summaryNow}
          accounts={accounts}
          transfers={transfers}
          totals={totals}
          onOpenForm={setAccountForm}
          onShowAccount={(id) => { shownAccountRef.current = id; }}
          latestFirst={latestFirst}
          scheduledItems={scheduledItems}
          onAdd={() => openQuickAdd()}
          onOpen={setActiveTab}
        />
      )}

      {activeTab === 'accounts' && (
        <AccountsView
          accounts={accounts}
          transfers={transfers}
          totals={totals}
          onOpenForm={setAccountForm}
          onRemoveMove={handleRemoveMove}
          onBack={() => setActiveTab('overview')}
        />
      )}

      {/* PAGE 2: INTERACTIVE CASH-FLOW CALENDAR */}
      {activeTab === 'calendar' && (
        <div className="view-stack">
          <CashflowCalendar
            selectedMonth={selectedMonth}
            monthPicker={monthPicker}
            accountNames={accountNames}
            envelopes={envelopes}
            transactions={transactions}
            scheduledItems={scheduledItems}
            onQuickAddForDate={(isoDate) => openQuickAdd(isoDate)}
            onAddScheduled={handleAddScheduled}
            onDeleteScheduled={handleDeleteScheduled}
            onLogScheduledNow={handleLogScheduledNow}
          />
        </div>
      )}

      {/* PAGE 3: VISUAL CHARTS & DIAGRAMS */}
      {activeTab === 'insights' && (
        <div className="view-stack">
          <section className="surface-card">{monthPicker}</section>
          <section className="insights-grid" data-tour="charts">
            <MoneyFlowDiagram summary={summary} />
            <SpendingDonutChart
              rollups={summary.envelopeRollups}
              totalExpenseMinor={summary.monthExpenseMinor}
            />
          </section>
          <section className="insights-grid">
            <ActivityPulseChart
              selectedMonth={selectedMonth}
              transactions={transactions}
              scheduledItems={scheduledItems}
              onOpenCalendar={() => setActiveTab('calendar')}
            />
            <RunwayGauge
              hasEntries={transactions.length > 0}
              runwayMonths={summary.runwayMonths}
              netBalanceMinor={summary.netBalanceMinor}
              essentialBurnMinor={summary.monthlyEssentialBurnMinor}
            />
          </section>
          <WalletSplitBar transactions={transactions} />
        </div>
      )}

      {activeTab === 'helper' && (
        <div className="view-stack">
          <HelperComingSoon />
        </div>
      )}

      {/* PAGE 3: BUDGET ENVELOPES */}
      {activeTab === 'envelopes' && (
        <div className="view-stack">
          <section className="surface-card">
            <div className="card-head">
              <div>
                <h2 className="inline-icon-text"><IconBuckets size={18} /> Monthly buckets</h2>
                <p className="card-sub">Tap any limit to adjust how much you want to spend</p>
              </div>
              <div className="cal-day-actions">
                <button type="button" className="pill-btn inline-icon-btn" onClick={() => setShowNewBucket((v) => !v)}>
                  <IconPlus size={14} /> {showNewBucket ? 'Cancel' : 'New bucket'}
                </button>
                <button type="button" className="btn-cta sm inline-icon-btn" onClick={() => openQuickAdd()}>
                  <IconPlus size={14} /> Add entry
                </button>
              </div>
            </div>

            {monthPicker}

            {showNewBucket && (
              <form className="new-bucket-form" onSubmit={handleCreateBucket}>
                <label className="field">
                  <span>Bucket name</span>
                  <input
                    type="text"
                    placeholder="e.g., Pets, Travel"
                    value={newBucketName}
                    onChange={(e) => setNewBucketName(e.target.value)}
                    className="input-pill"
                  />
                </label>
                <label className="field">
                  <span>Monthly limit</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder={money.zero}
                    value={newBucketLimit}
                    onChange={(e) => setNewBucketLimit(e.target.value)}
                    className="input-pill amt-input"
                  />
                </label>
                <div className="bucket-color-row">
                  {BUCKET_COLORS.map(([col, colorName]) => (
                    <button
                      key={col}
                      type="button"
                      className={`color-dot-btn ${newBucketColor === col ? 'active' : ''}`}
                      style={{ background: col }}
                      onClick={() => setNewBucketColor(col)}
                      aria-label={colorName}
                      aria-pressed={newBucketColor === col}
                    />
                  ))}
                  <label className="essential-check">
                    <input
                      type="checkbox"
                      checked={newBucketEssential}
                      onChange={(e) => setNewBucketEssential(e.target.checked)}
                    />
                    <span>Needs</span>
                  </label>
                </div>
                <button type="submit" className="btn-cta sm">Create bucket</button>
              </form>
            )}

            <div className="env-grid" data-tour="buckets">
              {summary.envelopeRollups.map(
                ({ envelope, spentMinor, remainingMinor, percentUsed, isOverBudget }) => {
                  const mood = isOverBudget
                    ? 'Over limit'
                    : percentUsed >= 80
                      ? 'Almost full'
                      : percentUsed === 0
                        ? 'Untouched'
                        : 'Healthy';

                  const isEditing = editingEnvId === envelope.id;

                  return (
                    <div className={`env-tile ${isOverBudget ? 'over' : ''}`} key={envelope.id}>
                      <div className="env-row-top">
                        <div className="env-identity">
                          <span className="env-icon-bubble" style={{ background: `${envelope.color}22`, color: envelope.color }}>
                            <EnvelopeIcon id={envelope.id} size={18} />
                          </span>
                          <div>
                            <div className="env-name-line">
                              <strong>{envelope.name}</strong>
                              {envelope.isEssential && <span className="mini-badge">Needs</span>}
                            </div>
                            <span className="env-mood">{mood}</span>
                          </div>
                        </div>

                        <div className="env-right-amt">
                          <strong>{money.show(spentMinor)}</strong>
                          {isEditing ? (
                            <div className="inline-limit-edit">
                              <input
                                type="text"
                                inputMode="decimal"
                                aria-label={`Monthly limit for ${envelope.name}`}
                                value={limitDraft}
                                onChange={(e) => setLimitDraft(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') handleSaveEnvelopeLimit(envelope.id);
                                  if (e.key === 'Escape') setEditingEnvId(null);
                                }}
                                autoFocus
                              />
                              <button type="button" aria-label="Save limit" onClick={() => handleSaveEnvelopeLimit(envelope.id)}>
                                <IconCheck size={12} />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              className="limit-edit-btn inline-icon-btn"
                              onClick={() => {
                                setEditingEnvId(envelope.id);
                                setLimitDraft(money.forBox(envelope.monthlyLimitMinor));
                              }}
                              title="Edit monthly limit"
                            >
                              of {money.show(envelope.monthlyLimitMinor)} <IconEdit size={11} />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="meter-track">
                        <div
                          className="meter-fill"
                          style={{
                            width: `${Math.min(100, Math.max(percentUsed > 0 ? 4 : 0, percentUsed))}%`,
                            background: isOverBudget ? 'var(--coral)' : envelope.color
                          }}
                        />
                      </div>

                      <div className="env-row-foot">
                        <span>{percentUsed}% filled</span>
                        <div className="inline-icon-text">
                          <span className={isOverBudget ? 'txt-coral' : 'txt-muted'}>
                            {isOverBudget
                              ? `Over by ${money.show(Math.abs(remainingMinor))}`
                              : `${money.show(remainingMinor)} left`}
                          </span>
                          {envelope.id.startsWith('custom-') && (
                            <button
                              type="button"
                              className="btn-remove"
                              onClick={() => handleDeleteBucket(envelope.id)}
                              title="Delete bucket"
                              aria-label={`Delete ${envelope.name}`}
                            >
                              &times;
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                }
              )}
            </div>
          </section>
        </div>
      )}

      {/* PAGE 4: FULL ACTIVITY LEDGER & DATA */}
      {activeTab === 'ledger' && (
        <div className="view-stack">
          <section className="surface-card">
            <div className="card-head">
              <div>
                <h2 className="inline-icon-text"><IconHistory size={18} /> History ({filteredTransactions.length})</h2>
                <p className="card-sub">Search your past entries or save a copy</p>
              </div>
              <div className="filter-bar">
                <label className="field">
                  <span>Search</span>
                  <input
                    type="search"
                    placeholder="Merchant or note"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="input-pill sm"
                  />
                </label>
                <label className="field">
                  <span>Account</span>
                  <select
                    value={filterAccount}
                    onChange={(e) => setFilterAccount(e.target.value)}
                    className="input-pill sm"
                  >
                    <option value="ALL">All accounts</option>
                    {accountNames.map((acc) => (
                      <option key={acc} value={acc}>
                        {accountLabel(acc)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>

            {filteredTransactions.length === 0 ? (
              <div className="empty-box">
                <IconHistory size={28} />
                <p>{transactions.length === 0 ? 'No entries yet. Use "Add entry" to start.' : 'No entries match your search.'}</p>
              </div>
            ) : (
              <div className="tx-feed">
                {filteredTransactions.map((tx) => {
                  const env = envelopeMap.get(tx.envelopeId);
                  return (
                    <div className="tx-row" key={tx.id}>
                      <div className="tx-left">
                        <span
                          className="tx-avatar"
                          style={{
                            background:
                              tx.type === 'income'
                                ? 'var(--tone-green-bg)'
                                : `${env?.color ?? '#4285F4'}22`,
                            color: tx.type === 'income' ? 'var(--tone-green-ink)' : (env?.color ?? '#4285F4')
                          }}
                        >
                          <EnvelopeIcon id={tx.type === 'income' ? 'income' : tx.envelopeId} size={17} />
                        </span>
                        <div className="tx-meta">
                          <strong>{tx.merchant}</strong>
                          <div className="tx-tags">
                            <span className="day">{formatDay(tx.date)}</span>
                            <span>&bull;</span>
                            <span className="wallet-chip">{tx.account}</span>
                            <span>&bull;</span>
                            <span>{tx.type === 'income' ? 'Money in' : (env?.name ?? 'No bucket')}</span>
                          </div>
                        </div>
                      </div>

                      <div className="tx-right">
                        <span className={`tx-amount mono ${tx.type === 'income' ? 'txt-green' : 'txt-coral'}`}>
                          {tx.type === 'income' ? '+' : '−'}
                          {money.show(tx.amountMinor)}
                        </span>
                        <button
                          type="button"
                          className="btn-remove"
                          onClick={() => handleDelete(tx.id)}
                          title="Delete entry"
                          aria-label={`Delete ${tx.merchant}`}
                        >
                          &times;
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="data-actions-bar" data-tour="records">
              <button type="button" className="btn-cta sm inline-icon-btn" onClick={() => setImportModalOpen(true)}>
                <IconDownload size={14} /> Import a bank or e-wallet statement
              </button>
              <button type="button" className="pill-btn inline-icon-btn" onClick={handleExportJson}>
                <IconDownload size={14} /> Save a copy
              </button>
              <button type="button" className="pill-btn inline-icon-btn" onClick={() => restorePickerRef.current?.click()}>
                <IconUpload size={14} /> Restore a copy
              </button>
              <BackupPicker inputRef={restorePickerRef} onPick={handleRestoreFile} />
              <button type="button" className="pill-btn inline-icon-btn" onClick={() => setQuestion('sample-data')}>
                <IconSparkles size={14} /> Try sample data
              </button>
              <button type="button" className="pill-btn danger-ghost inline-icon-btn" onClick={handleClearAll}>
                <IconTrash size={14} /> Start fresh
              </button>
              {undoOffer && (
                <>
                  {undoOffer.reason === 'pesos' ? (
                    saveOldRecords
                  ) : (
                    <button type="button" className="pill-btn" onClick={() => setQuestion('undo')}>
                      {UNDO_LABELS[undoOffer.reason] ?? 'Undo'}
                    </button>
                  )}
                  {undoInMemory && <span className="card-sub">
                    {undoOffer.reason === 'pesos'
                      ? 'The old records are kept only until Pondo is closed.'
                      : 'This undo works only until Pondo is closed.'}
                  </span>}
                </>
              )}
              {restoreError && (
                <p className="error-banner" role="alert">
                  {restoreError}
                </p>
              )}
            </div>
          </section>
        </div>
      )}
    </MoneyProvider>
  );

  // Reusable Quick-Add Bottom Sheet / Modal
  const quickEntryModal = quickSheetOpen && (
    <div className="sheet-backdrop" onClick={() => setQuickSheetOpen(false)}>
      <div className="sheet-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Add entry">
        <div className="sheet-head">
          <div>
            <h3>Add entry</h3>
            <p className="card-sub">Stays private on your device</p>
          </div>
          <button type="button" className="btn-remove" aria-label="Close" onClick={() => setQuickSheetOpen(false)}>
            &times;
          </button>
        </div>

        <form className="sheet-form" onSubmit={handleAddTransaction}>
          <div className="segmented full" role="group" aria-label="Money in or out">
            <button
              type="button"
              className={txType === 'expense' ? 'active expense' : ''}
              onClick={() => setTxType('expense')}
            >
              − Money out
            </button>
            <button
              type="button"
              className={txType === 'income' ? 'active income' : ''}
              onClick={() => setTxType('income')}
            >
              + Money in
            </button>
          </div>

          <label className="field">
            <span>Amount</span>
            <input
              autoFocus
              type="text"
              inputMode="decimal"
              placeholder={money.zero}
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              className="input-pill amt-input lg"
            />
          </label>

          <label className="field">
            <span>Merchant or note</span>
            <input
              type="text"
              placeholder="e.g., Meralco, Grab, groceries"
              value={merchant}
              onChange={(e) => setMerchant(e.target.value)}
              className="input-pill"
            />
          </label>

          <div className="sheet-row-2">
            {txType === 'expense' && (
              <label className="field">
                <span>Bucket</span>
                <select
                  value={envelopeId}
                  onChange={(e) => setEnvelopeId(e.target.value)}
                  className="input-pill"
                >
                  {envelopes.map((env) => (
                    <option key={env.id} value={env.id}>
                      {env.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="field">
              <span>Account</span>
              <select
                value={account}
                onChange={(e) => setAccount(e.target.value)}
                className="input-pill"
              >
                {accountNames.map((acc) => (
                  <option key={acc} value={acc}>
                    {accountLabel(acc)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="field">
            <span>Date</span>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="input-pill"
            />
          </label>

          {olderThanAmount && (
            <p className="card-sub">
              You entered the amount in {accountLabel(olderThanAmount.name)} on {formatDay(olderThanAmount.setOn)}, so this older entry does not change it.
            </p>
          )}

          {formError && <p className="error-banner">{formError}</p>}

          <button type="submit" className="btn-cta full">
            Save entry
          </button>
        </form>
      </div>
    </div>
  );

  /** What happens to the accounts here when other records take their place. */
  function accountsNote(next: StoredLedgerState): string {
    if (!accounts.length) return '';
    const kept = next.accounts ?? [];
    const lost = accounts.filter((a) => !kept.some((other) => isSameAccount(other.name, a.name)));
    const lostText = lost.length
      ? ` ${lost.length === 1 ? 'This account' : 'These accounts'} will be removed: ${lost.map((a) => accountLabel(a.name)).join(', ')}.`
      : '';
    const changed =
      lost.length < accounts.length &&
      JSON.stringify([accounts, transfers]) !== JSON.stringify([kept, next.transfers ?? []]);
    return `${lostText}${changed ? ' Account amounts and moved money will be replaced too.' : ''}`;
  }

  /** Records that take the place of these can be in another currency. */
  function currencyNote(next: StoredLedgerState): string {
    return next.currency === currency || storage.kind === 'failed' ? '' : ` Pondo will use ${CURRENCIES[next.currency].name}, as these records do.`;
  }

  function describeQuestion() {
    if (question === 'start-fresh') {
      return {
        title: 'Start fresh?',
        body: `This removes ${countRecords(transactions.length, scheduledItems.length, accounts.length)}. Your buckets and limits stay.`,
        confirmLabel: 'Start fresh'
      };
    }
    if (question === 'sample-data') {
      return {
        title: 'Try sample data?',
        body: `This replaces your entries, bills and buckets with sample ones.${accounts.length ? ' Your accounts are removed.' : ''}${currency === 'PHP' ? '' : ' The sample is in pesos, so Pondo goes back to pesos.'}`,
        confirmLabel: 'Try sample data'
      };
    }
    if (question === 'restore') {
      if (!restoreFile) return null;
      const saved = restoreFile.exportedAt
        ? `, saved ${formatSavedAt(restoreFile.exportedAt)}.`
        : '. It does not say when it was saved.';
      let replaces = `It replaces the ${plural(transactions.length, 'entry', 'entries')} here now.`;
      if (storage.kind === 'failed') {
        const other = storage.backup
          ? ` It replaces the other copy (${plural(storage.backup.state.transactions.length, 'entry', 'entries')}), which Undo brings back.`
          : '';
        replaces = `Damaged records are set aside, not deleted.${other}`;
      }
      const noBills = restoreFile.bills ? '' : ' The file has no bills or paydays, so none will be kept.';
      const noAccounts = storage.kind === 'failed' ? '' : accountsNote(restoreFile.state);
      const relabelled = relabelledNote(restoreFile.relabelled);
      return {
        title: 'Restore this copy?',
        body: `This file holds ${countRecords(restoreFile.entries, restoreFile.bills, restoreFile.accounts)}${saved} ${replaces}${noBills}${noAccounts}${currencyNote(restoreFile.state)}${relabelled}`,
        confirmLabel: 'Restore'
      };
    }
    if (question !== 'undo' || !undoOffer) return null;
    const added = countAddedSince(currentState(), undoOffer.state);
    const replaced = added ? ` ${plural(added, 'entry', 'entries')} added since then will be replaced.` : '';
    const held = accountsNote(undoOffer.state);
    return {
      title: `${UNDO_LABELS[undoOffer.reason] ?? 'Undo'}?`,
      body: `This brings back your records from ${formatSavedAt(undoOffer.savedAt)}.${replaced}${held}${currencyNote(toPesos(undoOffer.state).state)}${relabelledNote(toPesos(undoOffer.state).relabelled)}`,
      confirmLabel: undoOffer.reason === 'conflict' ? 'Switch copy' : 'Bring them back'
    };
  }

  function describeRemoving(account: Account) {
    const before = totals.totalMinor;
    const after = accountTotals(transactions, accounts.filter((a) => a.id !== account.id), transfers).totalMinor;
    return {
      title: `Remove ${accountLabel(account.name)}?`,
      body: `Its entries stay in History. "What you have" ${
        before === after ? `stays ${money.show(after)}` : `changes from ${money.show(before)} to ${money.show(after)}`
      }.`,
      confirmLabel: 'Remove account'
    };
  }

  const accountForms = accountForm && (
    <MoneyProvider value={money}>
    <AccountForms
      form={accountForm}
      today={todayIso()}
      accounts={accounts}
      transactions={transactions}
      transfers={transfers}
      onAdd={handleAddAccount}
      onUpdate={handleUpdateAccount}
      onMove={handleMove}
      onRemove={(account) => {
        setAccountForm(null);
        setRemoving(account);
      }}
      onClose={() => setAccountForm(null)}
    />
    </MoneyProvider>
  );

  const currencyForm = currencyFormOpen && (
    <CurrencyForm state={currentState()} onChange={handleChangeCurrency} onClose={() => setCurrencyFormOpen(false)} />
  );

  const importModal = importModalOpen && (currency === 'PHP' ? (
    <CsvImportModal
      currency="PHP"
      existingTransactions={transactions} accounts={accounts} accountNames={accountNames}
      onImport={handleImportCsvRows}
      onClose={() => setImportModalOpen(false)}
    />
  ) : (
    <Sheet title="Statements are read in pesos" submitLabel="OK" error={null} onSubmit={() => setImportModalOpen(false)} onClose={() => setImportModalOpen(false)}>
      <p>
        Pondo is set to {CURRENCIES[currency].name}, so it cannot import a statement now. Nothing was imported. To import one, change the currency to pesos first, with the {CURRENCIES[currency].symbol.trim()} button at the top.
      </p>
    </Sheet>
  ));

  const asked = describeQuestion();
  const confirmDialog = asked ? (
    <ConfirmDialog {...asked} onConfirm={handleConfirm} onCancel={() => setQuestion(null)} />
  ) : removing ? (
    <ConfirmDialog {...describeRemoving(removing)} onConfirm={() => handleRemoveAccount(removing)} onCancel={() => setRemoving(null)} />
  ) : null;

  const undoToast = (
    <UndoToast
      entryId={!deleted ? null : 'tx' in deleted ? deleted.tx.id : 'move' in deleted ? deleted.move.id : deleted.account.id}
      message={!deleted || 'tx' in deleted ? 'Entry deleted' : 'move' in deleted ? 'Move removed' : 'Account removed'}
      onUndo={handleUndoDelete} onClose={() => setDeleted(null)}
    />
  );

  if (routeMode === 'landing') return <DownloadPage />;

  // Nothing can be saved, added or removed before the records are here.
  if (storage.kind === 'loading') {
    return (
      <main className="storage-problem">
        <p className="opening-records" role="status">Opening your records…</p>
      </main>
    );
  }

  if (storage.kind === 'failed' || storage.kind === 'conflict') {
    return (
      <>
        <StorageProblem
          trouble={storage}
          busy={storageBusy}
          onRetry={handleRetryLoad}
          onOpenBackup={handleOpenBackup}
          onChoose={handleChooseCopy}
          onUseOther={handleUseOtherCopy}
          onRestoreFile={handleRestoreFile}
          restoreError={restoreError}
        />
        {confirmDialog}
      </>
    );
  }

  const recordsNotice =
    storage.kind === 'viewing-backup' ? (
      <div className="storage-notice" role="alert">
        <span>You are looking at the other copy. Changes here are not being saved.</span>
        <button type="button" className="pill-btn" onClick={handleRetryLoad}>
          Retry
        </button>
      </div>
    ) : saveProblem === 'stale' ? (
      <div className="storage-notice" role="alert">
        <span>Your records were changed somewhere else, such as another tab. Reload to see them. Changes here are not being saved.</span>
        <button type="button" className="pill-btn" onClick={() => window.location.reload()}>
          Reload
        </button>
      </div>
    ) : saveProblem === 'failed' ? (
      <div className="storage-notice" role="alert">
        <span>Your last change was not saved. Use "Save a copy" on the History page to keep it.</span>
      </div>
    ) : pesoNotice && !copyNotice ? (
      <div className="storage-notice" role="alert">
        <span>
          {pesoNotice}
        </span>
        {saveOldRecords}
        <button type="button" className="pill-btn" onClick={() => setPesoNotice(null)}>
          OK
        </button>
      </div>
    ) : null;

  // The answer to what the person just tapped comes first, but it never hides that changes are not being saved.
  const storageNotice = (copyNotice || recordsNotice) && (
    <div className="storage-notices">
      {copyNotice && (
        <div className={`storage-notice ${copyNotice.saved ? 'good' : ''}`} role={copyNotice.saved ? 'status' : 'alert'}>
          <span>{copyNotice.text}</span>
          <button type="button" className="pill-btn" onClick={() => setCopyNotice(null)}>
            OK
          </button>
        </div>
      )}
      {recordsNotice}
    </div>
  );

  const themeSwitch = (
    <button
      type="button"
      role="switch"
      aria-checked={theme === 'dark'}
      aria-label="Dark mode"
      title="Dark mode"
      className="theme-switch"
      onClick={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
    >
      <i />
      <IconSun size={16} />
      <IconMoon size={16} />
    </button>
  );
  const currencyButton = (
    <button
      type="button"
      className={`header-btn header-currency ${CURRENCIES[currency].symbol.trim().length > 1 ? 'long' : ''}`}
      aria-label={`Currency: ${CURRENCIES[currency].name}`}
      title={`Currency: ${CURRENCIES[currency].name}`}
      onClick={() => setCurrencyFormOpen(true)}
    >
      {CURRENCIES[currency].symbol.trim()}
    </button>
  );
  const calendarButton = (
    <button
      type="button"
      data-tour="open-calendar"
      className={`header-btn header-cal ${activeTab === 'calendar' ? 'active' : ''}`}
      aria-label="Calendar"
      aria-current={activeTab === 'calendar' ? 'page' : undefined}
      title="Calendar"
      onClick={() => setActiveTab('calendar')}
    >
      <IconCalendar size={20} />
    </button>
  );

  const dock = (
    <>
      <nav className="ios-floating-dock" aria-label="Mobile navigation">
        {DOCK_ITEMS.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            data-tour={`open-${id}`}
            className={`ios-dock-btn ${activeTab === id || (id === 'overview' && activeTab === 'accounts') ? 'active' : ''}`}
            onClick={() => setActiveTab(id)}
          >
            <Icon size={20} />
            <span>{label}</span>
          </button>
        ))}
      </nav>
      <button type="button" className="dock-add" data-tour="add-entry" onClick={() => openQuickAdd()} title="Add entry" aria-label="Add entry">
        <IconPlus size={24} />
      </button>
    </>
  );

  // MOBILE APP VIEW (/app route)
  if (mobileAppRoute) {
    return (
      <div className={`mobile-route-stage ${isInstalledApp ? 'standalone' : ''}`}>
        {!isInstalledApp && (
          <div className="mobile-route-bar">
            <span className="offline-chip inline-icon-text"><IconPhone size={13} /> Phone view</span>
            <div className="mobile-route-actions">
              <button type="button" className="pill-btn inline-icon-btn" onClick={toggleMobileAppRoute}>
                <IconMonitor size={14} /> Computer view
              </button>
            </div>
          </div>
        )}

        <div className={`phone-frame ${isInstalledApp ? 'standalone' : ''}`}>
          <header className="phone-header">
            <div className="brand-title-row">
              <img src={pondoLogo} alt="Pondo" className="app-logo-img sm" />
              <strong>Pondo</strong>
              <span className="offline-chip">● Offline</span>
            </div>
            <div className="phone-header-ctrls">
              <button
                type="button"
                className="mini-select"
                onClick={() => setShowTutorial(true)}
                title="Open guided tour"
              >
                Guided tour
              </button>
              {themeSwitch}
              {currencyButton}
              {calendarButton}
            </div>
          </header>

          <main className="phone-scroll">
            {pageContent}
          </main>

          {/* Floating menu with the add button beside it */}
          <div className="ios-dock-wrap">{dock}</div>

          {quickEntryModal}
      {accountForms}
          {confirmDialog}
          {undoToast}
          {showTutorial && (
            <TutorialOverlay onClose={finishTutorial} onShow={showForTour} />
          )}
          {importModal}
          {currencyForm}
          {statusToast && <div className="toast-pill">{statusToast}</div>}
          {storageNotice}
        </div>
      </div>
    );
  }

  // DESKTOP MULTI-PAGE DASHBOARD (/ route)
  return (
    <div className="page-canvas">
      <div className="ambient-blobs" aria-hidden="true">
        <span className="blob b1" />
        <span className="blob b2" />
        <span className="blob b3" />
      </div>

      <div className="desktop-layout">
        {/* Material 3 Navigation Rail / Sidebar */}
        <aside className="nav-rail" aria-label="Dashboard navigation">
          <div className="rail-brand">
            <img src={pondoLogo} alt="Pondo logo" className="app-logo-img" />
            <div>
              <strong>Pondo</strong>
              <span className="rail-sub">Private &amp; offline</span>
            </div>
          </div>

          <button type="button" className="btn-cta rail-fab inline-icon-btn" data-tour="add-entry" onClick={() => openQuickAdd()}>
            <IconPlus size={16} /> Add entry
          </button>

          <nav className="rail-links">
            {NAV_ITEMS.map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                data-tour={`open-${id}`}
                className={`rail-btn ${activeTab === id ? 'active' : ''}`}
                onClick={() => setActiveTab(id)}
              >
                <span className="rail-icon"><Icon size={18} /></span>
                <span>{label}</span>
              </button>
            ))}
          </nav>

          <div className="rail-footer">
            <button type="button" className="pill-btn full inline-icon-btn" style={{ justifyContent: 'center' }} onClick={() => setShowTutorial(true)}>
              <IconSparkles size={15} /> Guided tour
            </button>
            {!isInstalledApp && (
              <button type="button" className="pill-btn full inline-icon-btn" style={{ justifyContent: 'center' }} onClick={toggleMobileAppRoute}>
                <IconPhone size={15} /> Phone view
              </button>
            )}
          </div>
        </aside>

        {/* Main Workspace */}
        <div className="workspace">
          <header className="workspace-bar">
            <div>
              <div className="brand-title-row">
                <h1>{NAV_ITEMS.find((n) => n.id === activeTab)?.label}</h1>
                <span className="offline-chip">● Private &amp; offline</span>
              </div>
              <p className="brand-sub">Simple, visual money tracking — stays right on your device</p>
            </div>

            <div className="topbar-controls">
              {themeSwitch}
              {currencyButton}
              {calendarButton}
            </div>
          </header>

          <main className="workspace-main">{pageContent}</main>
        </div>
      </div>

      {/* Responsive iOS-Style Floating Bottom Dock on small screens */}
      <div className="mobile-responsive-dock">{dock}</div>

      {quickEntryModal}
      {accountForms}
      {confirmDialog}
      {undoToast}
      {showTutorial && (
        <TutorialOverlay onClose={finishTutorial} onShow={showForTour} />
      )}
      {importModal}
          {currencyForm}
      {statusToast && <div className="toast-pill">{statusToast}</div>}
      {storageNotice}
    </div>
  );
}

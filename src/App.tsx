import { useEffect, useMemo, useRef, useState } from 'react';
import pondoLogo from './assets/pondo-logo.png';
import { ActivityPulseChart } from './components/ActivityPulseChart';
import { BackupPicker } from './components/BackupPicker';
import { CashflowCalendar } from './components/CashflowCalendar';
import { ConfirmDialog } from './components/ConfirmDialog';
import { CsvImportModal } from './components/CsvImportModal';
import { LandingPage } from './components/LandingPage';
import { TutorialOverlay } from './components/TutorialOverlay';
import { UndoToast } from './components/UndoToast';
import {
  EnvelopeIcon,
  IconArrowRight,
  IconBuckets,
  IconCalendar,
  IconCharts,
  IconCheck,
  IconClock,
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
import { LocalHelperView } from './components/LocalHelperView';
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
import { computeLedgerSummary } from './domain/ledger';
import { parseBackup, type BackupResult } from './domain/backup';
import { countAddedSince, loadSample, startFresh } from './domain/ledgerActions';
import { formatForInput, formatMinorUnits, parseToMinorUnits } from './domain/money';
import { toPesos } from './domain/pesos';
import { inPhoneApp, saveFile } from './saveFile';
import type { Envelope, ScheduledItem, Transaction, TransactionType } from './domain/types';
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
type NavTab = 'overview' | 'calendar' | 'insights' | 'envelopes' | 'ledger' | 'helper';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const UNDO_LABELS: Record<string, string> = {
  'start-fresh': 'Undo Start Fresh',
  'sample-data': 'Undo Try Sample Data',
  conflict: 'Switch to the other copy',
  restore: 'Undo Restore',
  undo: 'Undo the last Undo'
};

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** Added to a question when the records it brings in have entries typed in another currency. */
function relabelledNote(count: number): string {
  if (!count) return '';
  const entries = count === 1 ? '1 entry in it was' : `${count} entries in it were`;
  return ` ${entries} typed in another currency. The number stays the same, in pesos. Please check, and check your bucket limits and bills.`;
}

function describePesoChange(relabelled: number): string {
  if (!relabelled) return 'Pondo now uses pesos only. These records were set to yen, so please check your bucket limits and bills.';
  const [entries, their, them] = relabelled === 1 ? ['1 entry', 'its', 'it'] : [`${relabelled} entries`, 'their', 'them'];
  return `Pondo now uses pesos only. ${entries} typed in another currency kept ${their} number. Please check ${them}, and your bucket limits and bills.`;
}

const BUCKET_COLORS = ['#10b981', '#4285f4', '#f59e0b', '#f43f5e', '#a142f4', '#06b6d4'];

const NAV_ITEMS: { id: NavTab; label: string; Icon: (p: { size?: number }) => React.JSX.Element }[] = [
  { id: 'overview', label: 'Home', Icon: IconHome },
  { id: 'calendar', label: 'Calendar', Icon: IconCalendar },
  { id: 'insights', label: 'Charts', Icon: IconCharts },
  { id: 'envelopes', label: 'Buckets', Icon: IconBuckets },
  { id: 'ledger', label: 'History', Icon: IconHistory },
  { id: 'helper', label: 'Helper', Icon: IconSparkles }
];

function getFriendlyGreeting(): { title: string; subtitle: string } {
  const hr = new Date().getHours();
  if (hr < 12) return { title: 'Good morning', subtitle: 'A quick check-in keeps your day light and stress-free.' };
  if (hr < 18) return { title: 'Good afternoon', subtitle: 'Hope your day is going smoothly — here is your money at a glance.' };
  return { title: 'Good evening', subtitle: 'Nice work today. Tap any card below whenever you want to check in.' };
}

function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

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
  if (t === 'calendar' || t === 'insights' || t === 'envelopes' || t === 'ledger' || t === 'helper') {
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

export default function App() {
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
  const [restoreFile, setRestoreFile] = useState<Extract<BackupResult, { ok: true }> | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const restorePickerRef = useRef<HTMLInputElement>(null);
  const [undoCopy, setUndoCopy] = useState<UndoRecord | null>(null);
  const [undoInMemory, setUndoInMemory] = useState(false);
  // Handed to the saver by the save effect, so it travels in the same save as the new records.
  const pendingUndoRef = useRef<UndoRecord | null>(null);
  const [deleted, setDeleted] = useState<{ tx: Transaction; index: number } | null>(null);
  const [pesoNotice, setPesoNotice] = useState<string | null>(null);
  const [copyNotice, setCopyNotice] = useState<{ saved: boolean; text: string } | null>(null);
  const [envelopes, setEnvelopes] = useState<Envelope[]>(DEFAULT_ENVELOPES);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [scheduledItems, setScheduledItems] = useState<ScheduledItem[]>(DEFAULT_SCHEDULED_ITEMS);
  const [selectedMonth, setSelectedMonth] = useState<string>(todayIso().slice(0, 7));

  // Quick-add form state
  const [txType, setTxType] = useState<TransactionType>('expense');
  const [amountInput, setAmountInput] = useState('');
  const [merchant, setMerchant] = useState('');
  const [envelopeId, setEnvelopeId] = useState(DEFAULT_ENVELOPES[0].id);
  const [account, setAccount] = useState<string>(DEFAULT_ACCOUNTS[0]);
  const [date, setDate] = useState(todayIso());
  const [formError, setFormError] = useState<string | null>(null);

  // Filter state
  const [search, setSearch] = useState('');
  const [filterAccount, setFilterAccount] = useState('ALL');

  // Inline envelope limit editing + custom bucket creator
  const [editingEnvId, setEditingEnvId] = useState<string | null>(null);
  const [limitDraft, setLimitDraft] = useState('');
  const [showNewBucket, setShowNewBucket] = useState(false);
  const [newBucketName, setNewBucketName] = useState('');
  const [newBucketLimit, setNewBucketLimit] = useState('3000');
  const [newBucketColor, setNewBucketColor] = useState(BUCKET_COLORS[1]);
  const [newBucketEssential, setNewBucketEssential] = useState(false);

  // PWA Install prompt + Guided Tutorial state
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [installHelpPlatform, setInstallHelpPlatform] = useState<'phone' | 'desktop' | null>(null);
  const [showTutorial, setShowTutorial] = useState<boolean>(() => !hasCompletedTutorial() && getRouteMode() !== 'landing');
  const isInstalledApp = isStandaloneInstalledApp();

  function finishTutorial() {
    setShowTutorial(false);
    try {
      localStorage.setItem('pondo-tutorial-done-v1', 'true');
    } catch {
      // ignore
    }
  }

  const amountRef = useRef<HTMLInputElement>(null);

  // Sync browser back/forward for / vs /app vs /download + capture PWA install prompt
  useEffect(() => {
    const onPop = () => setRouteMode(getRouteMode());
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('popstate', onPop);
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => {
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
    };
  }, []);

  function navigateTo(mode: 'desktop' | 'mobile' | 'landing') {
    const nextPath = mode === 'mobile' ? '/app' : mode === 'landing' ? '/download' : '/';
    window.history.pushState({}, '', nextPath);
    setRouteMode(mode);
    setQuickSheetOpen(false);
  }

  function toggleMobileAppRoute() {
    navigateTo(mobileAppRoute ? 'desktop' : 'mobile');
  }

  async function handleInstallPlatform(platform: 'phone' | 'desktop') {
    if (installEvent) {
      await installEvent.prompt();
      const choice = await installEvent.userChoice;
      if (choice.outcome === 'accepted') {
        setInstallEvent(null);
        showToast('Pondo installed on your device!');
      }
      return;
    }
    setInstallHelpPlatform(platform);
  }

  function handleCreateBucket(e: React.FormEvent) {
    e.preventDefault();
    const name = newBucketName.trim();
    if (!name) return;
    try {
      const limitMinor = parseToMinorUnits(newBucketLimit || '0');
      if (limitMinor < 0) return;
      const id = `custom-${Date.now()}`;
      setEnvelopes((prev) => [
        ...prev,
        { id, name, monthlyLimitMinor: limitMinor, color: newBucketColor, isEssential: newBucketEssential }
      ]);
      setNewBucketName('');
      setNewBucketLimit('3000');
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
    savedValuesRef.current = [saved.envelopes, saved.transactions, items];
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
    const values = [envelopes, transactions, scheduledItems];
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
  }, [storage.kind, envelopes, transactions, scheduledItems]);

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
        setQuickSheetOpen(true);
        setTimeout(() => amountRef.current?.focus(), 60);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const summary = useMemo(
    () => computeLedgerSummary(transactions, envelopes, selectedMonth),
    [transactions, envelopes, selectedMonth]
  );

  const filteredTransactions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...transactions]
      .filter((t) => {
        if (filterAccount !== 'ALL' && t.account !== filterAccount) return false;
        if (!q) return true;
        return (
          t.merchant.toLowerCase().includes(q) ||
          t.account.toLowerCase().includes(q) ||
          t.date.includes(q)
        );
      })
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.createdAt.localeCompare(a.createdAt)));
  }, [transactions, search, filterAccount]);

  const envelopeMap = useMemo(() => new Map(envelopes.map((e) => [e.id, e])), [envelopes]);

  function handleAddTransaction(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    try {
      const minor = parseToMinorUnits(amountInput);
      if (minor <= 0) {
        setFormError('Enter an amount greater than zero.');
        return;
      }
      if (!merchant.trim()) {
        setFormError('Enter a short merchant or note.');
        return;
      }
      const nextTx: Transaction = {
        id: crypto.randomUUID(),
        date,
        type: txType,
        amountMinor: minor,
        currency: 'PHP',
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
    const { tx, index } = deleted;
    setTransactions((prev) =>
      prev.some((t) => t.id === tx.id) ? prev : [...prev.slice(0, index), tx, ...prev.slice(index)]
    );
    setDeleted(null);
  }

  function handleSaveEnvelopeLimit(envId: string) {
    try {
      const minor = parseToMinorUnits(limitDraft);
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
    return { schemaVersion: 1, currency: 'PHP', envelopes, transactions, scheduledItems };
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
  }

  function handleClearAll() {
    // Asking anyway would swap a useful undo copy for an empty one.
    if (transactions.length === 0 && scheduledItems.length === 0) {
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

  function openQuickAdd(prefillDate?: string) {
    if (prefillDate) setDate(prefillDate);
    setQuickSheetOpen(true);
    setTimeout(() => amountRef.current?.focus(), 60);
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
      currency: 'PHP',
      envelopeId: item.envelopeId,
      account: item.account,
      merchant: item.title,
      createdAt: new Date().toISOString()
    };
    setTransactions((prev) => [logged, ...prev]);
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

  const pageContent = (
    <>
      {/* PAGE 1: SIMPLE WELCOMING HOME WITH TAB PREVIEW CARDS */}
      {activeTab === 'overview' && (() => {
        const greeting = getFriendlyGreeting();
        const savedPct =
          summary.monthIncomeMinor > 0
            ? Math.max(0, Math.round(((summary.monthIncomeMinor - summary.monthExpenseMinor) / summary.monthIncomeMinor) * 100))
            : 0;
        const healthyBuckets = summary.envelopeRollups.filter((r) => !r.isOverBudget).length;
        const nextBill = scheduledItems.find((s) => s.type === 'expense');

        return (
          <div className="view-stack">
            {/* Warm Friendly Greeting Card */}
            <section className="greeting-banner">
              <div>
                <h2 className="greeting-title">{greeting.title}</h2>
                <p className="greeting-sub">{greeting.subtitle}</p>
              </div>
              <div className="greeting-balance-box">
                <span className="hero-eyebrow">WHAT YOU HAVE</span>
                <div className="hero-big-num">{formatMinorUnits(summary.netBalanceMinor)}</div>
                <button type="button" className="btn-cta sm inline-icon-btn" onClick={() => openQuickAdd()}>
                  <IconPlus size={14} /> Add Money or Expense
                </button>
              </div>
            </section>

            {/* Simple Visual Tab Preview Cards */}
            <section className="home-hub-grid" aria-label="Explore Pondo">
              <button type="button" className="hub-card tone-blue" onClick={() => setActiveTab('insights')}>
                <div className="hub-top">
                  <span className="hub-icon"><IconCharts size={22} /></span>
                  <span className="hub-arrow"><IconArrowRight size={17} /></span>
                </div>
                <h3>Charts &amp; Money Flow</h3>
                <p>See your Money River, spending donut, daily pulse, and rainy-day battery.</p>
                <div className="hub-visual-pill">
                  <span>{savedPct}% saved this month</span>
                  <div className="hub-mini-bar">
                    <div style={{ width: `${Math.min(100, savedPct)}%` }} />
                  </div>
                </div>
              </button>

              <button type="button" className="hub-card tone-amber" onClick={() => setActiveTab('calendar')}>
                <div className="hub-top">
                  <span className="hub-icon"><IconCalendar size={22} /></span>
                  <span className="hub-arrow"><IconArrowRight size={17} /></span>
                </div>
                <h3>Bills &amp; Payday Calendar</h3>
                <p>See when bills are due, when paydays arrive, or log entries on any day.</p>
                <div className="hub-visual-pill">
                  <span className="inline-icon-text">
                    <IconClock size={13} />
                    {nextBill
                      ? `${nextBill.title} · Day ${nextBill.dueDay}`
                      : `${scheduledItems.length} reminders set`}
                  </span>
                </div>
              </button>

              <button type="button" className="hub-card tone-green" onClick={() => setActiveTab('envelopes')}>
                <div className="hub-top">
                  <span className="hub-icon"><IconBuckets size={22} /></span>
                  <span className="hub-arrow"><IconArrowRight size={17} /></span>
                </div>
                <h3>Spending Buckets</h3>
                <p>Check how much room is left for food, bills, commute, and treats.</p>
                <div className="hub-visual-pill">
                  <span>
                    {healthyBuckets} of {summary.envelopeRollups.length} buckets on track
                  </span>
                </div>
              </button>

              <button type="button" className="hub-card tone-coral" onClick={() => setActiveTab('ledger')}>
                <div className="hub-top">
                  <span className="hub-icon"><IconHistory size={22} /></span>
                  <span className="hub-arrow"><IconArrowRight size={17} /></span>
                </div>
                <h3>History &amp; CSV Import</h3>
                <p>Search past spending, import GCash/Maya/BPI statements, or save a copy.</p>
                <div className="hub-visual-pill">
                  <span>{transactions.length} entries saved on this device</span>
                </div>
              </button>

              <button type="button" className="hub-card tone-purple" onClick={() => setActiveTab('helper')}>
                <div className="hub-top">
                  <span className="hub-icon"><IconSparkles size={22} /></span>
                  <span className="hub-arrow"><IconArrowRight size={17} /></span>
                </div>
                <h3>Offline Money Helper</h3>
                <p>Type a receipt like a text or ask simple questions about your money privately.</p>
                <div className="hub-visual-pill">
                  <span>Powered by BrannyGoose local-first DNA</span>
                </div>
              </button>
            </section>
          </div>
        );
      })()}

      {/* PAGE 2: INTERACTIVE CASH-FLOW CALENDAR */}
      {activeTab === 'calendar' && (
        <div className="view-stack">
          <CashflowCalendar
            selectedMonth={selectedMonth}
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
          <section className="insights-grid">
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
              runwayMonths={summary.runwayMonths}
              netBalanceMinor={summary.netBalanceMinor}
              essentialBurnMinor={summary.monthlyEssentialBurnMinor}
            />
          </section>
          <WalletSplitBar transactions={transactions} />
        </div>
      )}

      {/* PAGE 6: BRANNYGOOSE LOCAL HELPER */}
      {activeTab === 'helper' && (
        <div className="view-stack">
          <LocalHelperView
            todayIso={todayIso()}
            summary={summary}
            scheduledItems={scheduledItems}
            transactions={transactions}
            onAddParsedTransaction={(tx) => {
              setTransactions((prev) => [tx, ...prev]);
              showToast(`Added "${tx.merchant}"!`);
            }}
          />
        </div>
      )}

      {/* PAGE 3: BUDGET ENVELOPES */}
      {activeTab === 'envelopes' && (
        <div className="view-stack">
          <section className="surface-card">
            <div className="card-head">
              <div>
                <h2 className="inline-icon-text"><IconBuckets size={18} /> Monthly Spending Buckets ({selectedMonth})</h2>
                <p className="card-sub">Tap any limit to adjust how much you want to spend</p>
              </div>
              <div className="cal-day-actions">
                <button type="button" className="pill-btn inline-icon-btn" onClick={() => setShowNewBucket((v) => !v)}>
                  <IconPlus size={14} /> {showNewBucket ? 'Cancel' : 'New Bucket'}
                </button>
                <button type="button" className="btn-cta sm inline-icon-btn" onClick={() => openQuickAdd()}>
                  <IconPlus size={14} /> Add Expense
                </button>
              </div>
            </div>

            {showNewBucket && (
              <form className="new-bucket-form" onSubmit={handleCreateBucket}>
                <input
                  type="text"
                  placeholder="Bucket name (e.g., Pet Care, Travel Fund)"
                  value={newBucketName}
                  onChange={(e) => setNewBucketName(e.target.value)}
                  className="input-pill"
                />
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="Monthly limit"
                  value={newBucketLimit}
                  onChange={(e) => setNewBucketLimit(e.target.value)}
                  className="input-pill amt-input"
                />
                <div className="bucket-color-row">
                  {BUCKET_COLORS.map((col) => (
                    <button
                      key={col}
                      type="button"
                      className={`color-dot-btn ${newBucketColor === col ? 'active' : ''}`}
                      style={{ background: col }}
                      onClick={() => setNewBucketColor(col)}
                      aria-label={`Color ${col}`}
                    />
                  ))}
                  <label className="essential-check">
                    <input
                      type="checkbox"
                      checked={newBucketEssential}
                      onChange={(e) => setNewBucketEssential(e.target.checked)}
                    />
                    <span>Daily Need</span>
                  </label>
                </div>
                <button type="submit" className="btn-cta sm">Create Bucket</button>
              </form>
            )}

            <div className="env-grid">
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
                              {envelope.isEssential && <span className="mini-badge">Essential</span>}
                            </div>
                            <span className="env-mood">{mood}</span>
                          </div>
                        </div>

                        <div className="env-right-amt">
                          <strong>{formatMinorUnits(spentMinor)}</strong>
                          {isEditing ? (
                            <div className="inline-limit-edit">
                              <input
                                type="text"
                                inputMode="decimal"
                                value={limitDraft}
                                onChange={(e) => setLimitDraft(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') handleSaveEnvelopeLimit(envelope.id);
                                  if (e.key === 'Escape') setEditingEnvId(null);
                                }}
                                autoFocus
                              />
                              <button type="button" onClick={() => handleSaveEnvelopeLimit(envelope.id)}>
                                <IconCheck size={12} />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              className="limit-edit-btn inline-icon-btn"
                              onClick={() => {
                                setEditingEnvId(envelope.id);
                                setLimitDraft(formatForInput(envelope.monthlyLimitMinor));
                              }}
                              title="Edit monthly limit"
                            >
                              of {formatMinorUnits(envelope.monthlyLimitMinor)} <IconEdit size={11} />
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
                              ? `Over by ${formatMinorUnits(Math.abs(remainingMinor))}`
                              : `${formatMinorUnits(remainingMinor)} left`}
                          </span>
                          {envelope.id.startsWith('custom-') && (
                            <button
                              type="button"
                              className="btn-remove"
                              onClick={() => handleDeleteBucket(envelope.id)}
                              title="Delete custom bucket"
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
                <h2 className="inline-icon-text"><IconHistory size={18} /> Money History ({filteredTransactions.length})</h2>
                <p className="card-sub">Search your past spending or save a personal copy</p>
              </div>
              <div className="filter-bar">
                <input
                  type="search"
                  placeholder="Search merchant..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="input-pill sm"
                />
                <select
                  value={filterAccount}
                  onChange={(e) => setFilterAccount(e.target.value)}
                  className="input-pill sm"
                >
                  <option value="ALL">All Wallets</option>
                  {DEFAULT_ACCOUNTS.map((acc) => (
                    <option key={acc} value={acc}>
                      {acc}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {filteredTransactions.length === 0 ? (
              <div className="empty-box">
                <IconHistory size={28} />
                <p>No transactions match your filter.</p>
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
                            <span className="mono">{tx.date}</span>
                            <span>&bull;</span>
                            <span className="wallet-chip">{tx.account}</span>
                            <span>&bull;</span>
                            <span>{tx.type === 'income' ? 'Income' : (env?.name ?? tx.envelopeId)}</span>
                          </div>
                        </div>
                      </div>

                      <div className="tx-right">
                        <span className={`tx-amount mono ${tx.type === 'income' ? 'txt-green' : 'txt-coral'}`}>
                          {tx.type === 'income' ? '+' : '−'}
                          {formatMinorUnits(tx.amountMinor)}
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

            <div className="data-actions-bar">
              <button type="button" className="btn-cta sm inline-icon-btn" onClick={() => setImportModalOpen(true)}>
                <IconDownload size={14} /> Import Bank / GCash CSV
              </button>
              <button type="button" className="pill-btn inline-icon-btn" onClick={handleExportJson}>
                <IconDownload size={14} /> Save a Copy
              </button>
              <button type="button" className="pill-btn inline-icon-btn" onClick={() => restorePickerRef.current?.click()}>
                <IconUpload size={14} /> Restore a Copy
              </button>
              <BackupPicker inputRef={restorePickerRef} onPick={handleRestoreFile} />
              <button type="button" className="pill-btn inline-icon-btn" onClick={() => setQuestion('sample-data')}>
                <IconSparkles size={14} /> Try Sample Data
              </button>
              <button type="button" className="pill-btn danger-ghost inline-icon-btn" onClick={handleClearAll}>
                <IconTrash size={14} /> Start Fresh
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
                      : 'This Undo works only until Pondo is closed.'}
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
    </>
  );

  // Reusable Quick-Add Bottom Sheet / Modal
  const quickEntryModal = quickSheetOpen && (
    <div className="sheet-backdrop" onClick={() => setQuickSheetOpen(false)}>
      <div className="sheet-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Quick Entry">
        <div className="sheet-head">
          <div>
            <h3>Add Money or Expense</h3>
            <p className="card-sub">Stays private on your device</p>
          </div>
          <button type="button" className="btn-remove" onClick={() => setQuickSheetOpen(false)}>
            &times;
          </button>
        </div>

        <form className="sheet-form" onSubmit={handleAddTransaction}>
          <div className="segmented full" role="group" aria-label="Transaction type">
            <button
              type="button"
              className={txType === 'expense' ? 'active expense' : ''}
              onClick={() => setTxType('expense')}
            >
              − Expense
            </button>
            <button
              type="button"
              className={txType === 'income' ? 'active income' : ''}
              onClick={() => setTxType('income')}
            >
              + Income
            </button>
          </div>

          <input
            ref={amountRef}
            type="text"
            inputMode="decimal"
            placeholder="₱0.00"
            value={amountInput}
            onChange={(e) => setAmountInput(e.target.value)}
            className="input-pill amt-input lg"
            aria-label="Amount"
          />

          <input
            type="text"
            placeholder="Merchant or note (e.g., Meralco, Grab, Groceries)"
            value={merchant}
            onChange={(e) => setMerchant(e.target.value)}
            className="input-pill"
            aria-label="Merchant or note"
          />

          <div className="sheet-row-2">
            {txType === 'expense' && (
              <select
                value={envelopeId}
                onChange={(e) => setEnvelopeId(e.target.value)}
                className="input-pill"
                aria-label="Envelope"
              >
                {envelopes.map((env) => (
                  <option key={env.id} value={env.id}>
                    {env.name}
                  </option>
                ))}
              </select>
            )}

            <select
              value={account}
              onChange={(e) => setAccount(e.target.value)}
              className="input-pill"
              aria-label="Account"
            >
              {DEFAULT_ACCOUNTS.map((acc) => (
                <option key={acc} value={acc}>
                  {acc}
                </option>
              ))}
            </select>
          </div>

          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="input-pill"
            aria-label="Date"
          />

          {formError && <p className="error-banner">{formError}</p>}

          <button type="submit" className="btn-cta full">
            Save Entry
          </button>
        </form>
      </div>
    </div>
  );

  function describeQuestion() {
    if (question === 'start-fresh') {
      const entries = plural(transactions.length, 'entry', 'entries');
      const bills = plural(scheduledItems.length, 'scheduled bill', 'scheduled bills');
      return {
        title: 'Start Fresh?',
        body: `This removes ${entries} and ${bills}. Your buckets and limits stay.`,
        confirmLabel: 'Start Fresh'
      };
    }
    if (question === 'sample-data') {
      return {
        title: 'Try Sample Data?',
        body: 'This replaces your entries, bills and buckets with sample ones.',
        confirmLabel: 'Try Sample Data'
      };
    }
    if (question === 'restore') {
      if (!restoreFile) return null;
      const entries = plural(restoreFile.entries, 'entry', 'entries');
      const bills = restoreFile.bills ? plural(restoreFile.bills, 'scheduled bill', 'scheduled bills') : 'no scheduled bills';
      const saved = restoreFile.exportedAt
        ? `, saved ${new Date(restoreFile.exportedAt).toLocaleString()}.`
        : '. It does not say when it was saved.';
      let replaces = `It replaces the ${plural(transactions.length, 'entry', 'entries')} here now.`;
      if (storage.kind === 'failed') {
        const other = storage.backup
          ? ` It replaces the other copy (${plural(storage.backup.state.transactions.length, 'entry', 'entries')}), which Undo brings back.`
          : '';
        replaces = `Damaged records are set aside, not deleted.${other}`;
      }
      const noBills = restoreFile.bills ? '' : ' The file has no scheduled bills, so none will be kept.';
      const relabelled = relabelledNote(restoreFile.relabelled);
      return {
        title: 'Restore this copy?',
        body: `This file holds ${entries} and ${bills}${saved} ${replaces}${noBills}${relabelled}`,
        confirmLabel: 'Restore'
      };
    }
    if (question !== 'undo' || !undoOffer) return null;
    const added = countAddedSince(currentState(), undoOffer.state);
    const replaced = added ? ` ${plural(added, 'entry', 'entries')} added since then will be replaced.` : '';
    return {
      title: `${UNDO_LABELS[undoOffer.reason] ?? 'Undo'}?`,
      body: `This brings back your records from ${new Date(undoOffer.savedAt).toLocaleString()}.${replaced}${relabelledNote(toPesos(undoOffer.state).relabelled)}`,
      confirmLabel: undoOffer.reason === 'conflict' ? 'Switch copy' : 'Bring them back'
    };
  }

  const asked = describeQuestion();
  const confirmDialog = asked && (
    <ConfirmDialog {...asked} onConfirm={handleConfirm} onCancel={() => setQuestion(null)} />
  );

  const undoToast = (
    <UndoToast entryId={deleted?.tx.id ?? null} onUndo={handleUndoDelete} onClose={() => setDeleted(null)} />
  );

  // LANDING / DOWNLOAD PAGE (/download or /landing)
  if (routeMode === 'landing') {
    return (
      <>
        <LandingPage
          theme={theme}
          onToggleTheme={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
          onLaunchDesktop={() => navigateTo('desktop')}
          onLaunchMobile={() => navigateTo('mobile')}
          onInstallDesktop={() => void handleInstallPlatform('desktop')}
          onInstallPhone={() => void handleInstallPlatform('phone')}
        />
        {installHelpPlatform && (
          <div className="sheet-backdrop" onClick={() => setInstallHelpPlatform(null)}>
            <div className="sheet-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Install Pondo">
              <div className="sheet-head">
                <div>
                  <h3>
                    {installHelpPlatform === 'phone'
                      ? 'Download Pondo for Phone'
                      : 'Download Pondo for Desktop'}
                  </h3>
                  <p className="card-sub">Works 100% offline — installs straight to your device</p>
                </div>
                <button type="button" className="btn-remove" onClick={() => setInstallHelpPlatform(null)}>&times;</button>
              </div>
              {installHelpPlatform === 'phone' ? (
                <div className="install-steps">
                  <p><strong>iPhone / iPad (Safari):</strong> Open <code>/app</code> in Safari, tap <strong>Share</strong> at the bottom, then tap <strong>Add to Home Screen</strong>.</p>
                  <p><strong>Android (Chrome):</strong> Open <code>/app</code> in Chrome, tap the menu (&#8942;), then tap <strong>Install App</strong>.</p>
                  <button
                    type="button"
                    className="btn-cta full"
                    onClick={() => {
                      setInstallHelpPlatform(null);
                      navigateTo('mobile');
                    }}
                  >
                    Open /app to Install on Phone
                  </button>
                </div>
              ) : (
                <div className="install-steps">
                  <p><strong>Windows / Mac (Chrome or Edge):</strong> Open the Desktop app below, then click the <strong>Install icon</strong> in the right side of the browser address bar.</p>
                  <button
                    type="button"
                    className="btn-cta full"
                    onClick={() => {
                      setInstallHelpPlatform(null);
                      navigateTo('desktop');
                    }}
                  >
                    Open Desktop App to Install
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
        {statusToast && <div className="toast-pill">{statusToast}</div>}
      </>
    );
  }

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

  // First, because it answers what the person just tapped.
  const storageNotice =
    copyNotice ? (
      <div className={`storage-notice ${copyNotice.saved ? 'good' : ''}`} role={copyNotice.saved ? 'status' : 'alert'}>
        <span>{copyNotice.text}</span>
        <button type="button" className="pill-btn" onClick={() => setCopyNotice(null)}>
          OK
        </button>
      </div>
    ) : storage.kind === 'viewing-backup' ? (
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
        <span>Your last change was not saved. Use Save a Copy on the History page to keep it.</span>
      </div>
    ) : pesoNotice ? (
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

  // MOBILE APP VIEW (/app route)
  if (mobileAppRoute) {
    return (
      <div className={`mobile-route-stage ${isInstalledApp ? 'standalone' : ''}`}>
        {!isInstalledApp && (
          <div className="mobile-route-bar">
            <span className="offline-chip inline-icon-text"><IconPhone size={13} /> /app Mobile Preview</span>
            <div className="mobile-route-actions">
              <button
                type="button"
                className="pill-btn theme-btn inline-icon-btn"
                onClick={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
              >
                {theme === 'light' ? <><IconMoon size={14} /> Dark</> : <><IconSun size={14} /> Light</>}
              </button>
              <button type="button" className="pill-btn inline-icon-btn" onClick={toggleMobileAppRoute}>
                <IconMonitor size={14} /> Desktop (/)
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
                Guide
              </button>
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="mini-select"
                aria-label="Selected month"
              />
            </div>
          </header>

          <main className="phone-scroll">
            {pageContent}
          </main>

          <button
            type="button"
            className="phone-fab"
            onClick={() => openQuickAdd()}
            title="Add Entry"
            aria-label="Add Entry"
          >
            <IconPlus size={22} />
          </button>

          {/* iOS-Style Floating Frosted-Glass Mini-Window Tab Dock */}
          <div className="ios-dock-wrap">
            <nav className="ios-floating-dock" aria-label="Mobile Navigation">
              {NAV_ITEMS.map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  className={`ios-dock-btn ${activeTab === id ? 'active' : ''}`}
                  onClick={() => setActiveTab(id)}
                >
                  <Icon size={18} />
                  <span>{label}</span>
                </button>
              ))}
            </nav>
          </div>

          {quickEntryModal}
          {confirmDialog}
          {undoToast}
          {showTutorial && (
            <TutorialOverlay onClose={finishTutorial} onJumpTab={(tab) => setActiveTab(tab)} />
          )}
          {importModalOpen && (
            <CsvImportModal
              currency="PHP"
              existingTransactions={transactions}
              onImport={handleImportCsvRows}
              onClose={() => setImportModalOpen(false)}
            />
          )}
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
        <aside className="nav-rail" aria-label="Dashboard Navigation">
          <div className="rail-brand">
            <img src={pondoLogo} alt="Pondo logo" className="app-logo-img" />
            <div>
              <strong>Pondo</strong>
              <span className="rail-sub">Private &amp; Offline</span>
            </div>
          </div>

          <button type="button" className="btn-cta rail-fab inline-icon-btn" onClick={() => openQuickAdd()}>
            <IconPlus size={16} /> Add Entry
          </button>

          <nav className="rail-links">
            {NAV_ITEMS.map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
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
              <IconSparkles size={15} /> Guided Tour
            </button>
            {!isInstalledApp && (
              <button type="button" className="pill-btn full inline-icon-btn" style={{ justifyContent: 'center' }} onClick={toggleMobileAppRoute}>
                <IconPhone size={15} /> Preview Phone View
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
                <span className="offline-chip">● Private &amp; Offline</span>
              </div>
              <p className="brand-sub">Simple, visual money tracking — stays right on your device</p>
            </div>

            <div className="topbar-controls">
              <label className="pill-control">
                <IconCalendar size={14} />
                <input
                  type="month"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  aria-label="Selected month"
                />
              </label>

              <button
                type="button"
                className="pill-btn theme-btn inline-icon-btn"
                onClick={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
              >
                {theme === 'light' ? <><IconMoon size={14} /> Dark</> : <><IconSun size={14} /> Light</>}
              </button>
            </div>
          </header>

          <main className="workspace-main">{pageContent}</main>
        </div>
      </div>

      {/* Responsive iOS-Style Floating Bottom Dock on small screens */}
      <div className="mobile-responsive-dock">
        <nav className="ios-floating-dock" aria-label="Mobile Navigation">
          {NAV_ITEMS.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              className={`ios-dock-btn ${activeTab === id ? 'active' : ''}`}
              onClick={() => setActiveTab(id)}
            >
              <Icon size={18} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
      </div>

      {quickEntryModal}
      {confirmDialog}
      {undoToast}
      {showTutorial && (
        <TutorialOverlay onClose={finishTutorial} onJumpTab={(tab) => setActiveTab(tab)} />
      )}
      {importModalOpen && (
        <CsvImportModal
          currency="PHP"
          existingTransactions={transactions}
          onImport={handleImportCsvRows}
          onClose={() => setImportModalOpen(false)}
        />
      )}
      {statusToast && <div className="toast-pill">{statusToast}</div>}
      {storageNotice}
    </div>
  );
}

import { useEffect, useId, useRef, useState } from 'react';
import { accountLabel, accountName, accountTotals, amountToday, isSameAccount, MAX_ACCOUNT_MINOR } from '../domain/accounts';
import { DEFAULT_ACCOUNTS } from '../domain/defaults';
import { formatForInput, formatMinorUnits, parseToMinorUnits } from '../domain/money';
import type { Account, Transaction, Transfer } from '../domain/types';

export type AccountForm = { kind: 'add' } | { kind: 'update'; id: string } | { kind: 'move'; fromId?: string };

interface Props {
  form: AccountForm;
  today: string;
  accounts: readonly Account[];
  transactions: readonly Transaction[];
  transfers: readonly Transfer[];
  onAdd: (account: Account) => void;
  onUpdate: (account: Account) => void;
  onMove: (transfer: Transfer) => void;
  onRemove: (account: Account) => void;
  onClose: () => void;
}

const OTHER = 'Other name';

/** An amount from a box, or the reason it cannot be used. */
function readAmount(text: string): number | string {
  if (!text.trim()) return 'Enter an amount.';
  try {
    const minor = parseToMinorUnits(text);
    if (minor < 0) return 'The amount cannot be below zero.';
    return minor > MAX_ACCOUNT_MINOR ? 'That amount is too large.' : minor;
  } catch (err) {
    return (err as Error).message;
  }
}

export function AccountForms(props: Props) {
  const { form, accounts, onClose } = props;
  if (form.kind === 'add') return <AddForm {...props} />;
  if (form.kind === 'move') return <MoveForm {...props} fromId={form.fromId} />;
  const account = accounts.find((a) => a.id === form.id);
  return account ? <UpdateForm {...props} account={account} onClose={onClose} /> : null;
}

function AddForm(props: Props) {
  const { accounts, transactions, today, onAdd, onClose } = props;
  const [picked, setPicked] = useState('');
  const [typed, setTyped] = useState('');
  const [amount, setAmount] = useState('');
  const [error, setError] = useState<string | null>(null);
  const isAdded = (name: string) => accounts.some((a) => isSameAccount(a.name, name));
  const name = picked === OTHER ? accountName(typed) : picked;
  const minor = readAmount(amount);

  function handleSubmit() {
    if (!name) return setError(picked === OTHER ? 'Enter a name.' : 'Choose an account.');
    if (isAdded(name)) return setError('You already added this account.');
    if (typeof minor === 'string') return setError(minor);
    onAdd(newAmount({ id: crypto.randomUUID(), name }, minor, today));
  }

  return (
    <Sheet title="Add account" submitLabel="Add account" error={error} onSubmit={handleSubmit} onClose={onClose}>
      <div className="acct-options" role="group" aria-label="Account">
        {[...DEFAULT_ACCOUNTS.filter((n) => !isAdded(n)), OTHER].map((n) => (
          <button key={n} type="button" aria-pressed={picked === n} onClick={() => setPicked(n)}>
            {accountLabel(n)}
          </button>
        ))}
      </div>
      {picked === OTHER && (
        <label className="field">
          <span>Name</span>
          <input type="text" maxLength={30} value={typed} onChange={(e) => setTyped(e.target.value)} className="input-pill" />
        </label>
      )}
      <AmountBox label="How much is in it now?" value={amount} onChange={setAmount} />
      {name && !isAdded(name) && typeof minor === 'number' && (
        <TotalNote {...props} next={[...accounts, newAmount({ id: 'new', name }, minor, today)]} account={name} transactions={transactions} />
      )}
    </Sheet>
  );
}

function UpdateForm(props: Props & { account: Account }) {
  const { account, accounts, transactions, transfers, today, onUpdate, onRemove, onClose } = props;
  const now = amountToday(account, transactions, transfers, today);
  const [amount, setAmount] = useState(now < 0 ? '' : formatForInput(now));
  const [error, setError] = useState<string | null>(null);
  const minor = readAmount(amount);

  function handleSubmit() {
    if (typeof minor === 'string') return setError(minor);
    onUpdate(newAmount(account, minor, today));
  }

  function handleRemove() {
    if (transfers.some((m) => m.fromId === account.id || m.toId === account.id)) {
      setError('Money was moved to or from this account. Remove those moves first, under "Moved between accounts" on the Accounts page.');
    } else {
      onRemove(account);
    }
  }

  return (
    <Sheet title={accountLabel(account.name)} submitLabel="Update amount" error={error} onSubmit={handleSubmit} onClose={onClose}>
      <AmountBox label="How much is in it now?" value={amount} onChange={setAmount} />
      {typeof minor === 'number' && (
        <TotalNote
          {...props}
          next={accounts.map((a) => (a.id === account.id ? newAmount(a, minor, today) : a))}
          account={account.name}
        />
      )}
      <button type="button" className="pill-btn danger-ghost" onClick={handleRemove}>
        Remove this account
      </button>
    </Sheet>
  );
}

function MoveForm({ accounts, today, fromId, onMove, onClose }: Props & { fromId?: string }) {
  const [from, setFrom] = useState(fromId ?? accounts[0]?.id ?? '');
  const [to, setTo] = useState(accounts.find((a) => a.id !== from)?.id ?? '');
  const [amount, setAmount] = useState('');
  const [error, setError] = useState<string | null>(null);

  function handleSubmit() {
    const minor = readAmount(amount);
    if (from === to) return setError('Choose two different accounts.');
    if (typeof minor === 'string') return setError(minor);
    if (minor === 0) return setError('Enter an amount greater than zero.');
    onMove({ id: crypto.randomUUID(), date: today, fromId: from, toId: to, amountMinor: minor, createdAt: new Date().toISOString() });
  }

  const pick = (label: string, value: string, onChange: (id: string) => void) => (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="input-pill">
        {accounts.map((a) => <option key={a.id} value={a.id}>{accountLabel(a.name)}</option>)}
      </select>
    </label>
  );

  return (
    <Sheet title="Move money" submitLabel="Move money" error={error} onSubmit={handleSubmit} onClose={onClose}>
      <div className="sheet-row-2">
        {pick('From', from, setFrom)}
        {pick('To', to, setTo)}
      </div>
      <AmountBox label="Amount" value={amount} onChange={setAmount} />
      <p className="card-sub">This does not count as money in or money out.</p>
    </Sheet>
  );
}

function newAmount(account: Pick<Account, 'id' | 'name'>, amountMinor: number, today: string): Account {
  return { id: account.id, name: account.name, amountMinor, setOn: today, setAt: new Date().toISOString() };
}

function AmountBox({ label, value, onChange }: { label: string; value: string; onChange: (text: string) => void }) {
  return (
    <label className="field">
      <span>{label}</span>
      <input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        placeholder="₱0.00"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="input-pill amt-input lg"
      />
    </label>
  );
}

/** What saving would do to the total, before it is saved. */
function TotalNote({ accounts, next, account, transactions, transfers, today }: Pick<Props, 'accounts' | 'transactions' | 'transfers' | 'today'> & {
  next: readonly Account[];
  account: string;
}) {
  const before = accountTotals(transactions, accounts, transfers).totalMinor;
  const after = accountTotals(transactions, next, transfers).totalMinor;
  const later = accountTotals(transactions.filter((t) => t.date > today && isSameAccount(t.account, account))).totalMinor;
  return (
    <p className="acct-note">
      {before === after
        ? `"What you have" stays ${formatMinorUnits(after)}.`
        : `"What you have" changes from ${formatMinorUnits(before)} to ${formatMinorUnits(after)}.`}
      {later !== 0 && ` That counts ${formatMinorUnits(later, 'PHP', { showSign: true })} from entries dated after today.`}
    </p>
  );
}

function Sheet({ title, submitLabel, error, onSubmit, onClose, children }: {
  title: string;
  submitLabel: string;
  error: string | null;
  onSubmit: () => void;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const titleId = useId();
  const cardRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    cardRef.current?.querySelector<HTMLElement>('.acct-options button, input, select')?.focus();
    // Capture phase, so that no app shortcut (such as "N") acts behind the form.
    const onKeyDown = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === 'Escape') {
        onCloseRef.current();
      } else if (e.key === 'Tab') {
        const stops = [...cardRef.current!.querySelectorAll<HTMLElement>('button, input, select')];
        const edge = e.shiftKey ? stops[0] : stops[stops.length - 1];
        if (document.activeElement !== edge && cardRef.current!.contains(document.activeElement)) return;
        e.preventDefault();
        (e.shiftKey ? stops[stops.length - 1] : stops[0]).focus();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div ref={cardRef} className="sheet-card" role="dialog" aria-modal="true" aria-labelledby={titleId} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h3 id={titleId}>{title}</h3>
          <button type="button" className="btn-remove" aria-label="Close" onClick={onClose}>&times;</button>
        </div>
        <form
          className="sheet-form"
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit();
          }}
        >
          {children}
          {error && <p className="error-banner" role="alert">{error}</p>}
          <button type="submit" className="btn-cta full">{submitLabel}</button>
        </form>
      </div>
    </div>
  );
}

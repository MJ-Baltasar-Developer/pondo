import { useMemo, useState } from 'react';
import { accountLabel, isSameAccount } from '../domain/accounts';
import { formatDay } from '../domain/dates';
import { formatMinorUnits, parseToMinorUnits } from '../domain/money';
import type { Envelope, ScheduledItem, Transaction, TransactionType } from '../domain/types';
import { EnvelopeIcon, IconCalendar, IconCheck, IconClock, IconPlus, IconWallet } from './Icons';

interface Props {
  selectedMonth: string; // YYYY-MM
  monthPicker: React.ReactNode;
  accountNames: readonly string[];
  envelopes: readonly Envelope[];
  transactions: readonly Transaction[];
  scheduledItems: readonly ScheduledItem[];
  onQuickAddForDate: (isoDate: string) => void;
  onAddScheduled: (item: ScheduledItem) => void;
  onDeleteScheduled: (id: string) => void;
  onLogScheduledNow: (item: ScheduledItem, isoDate: string) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function CashflowCalendar({
  selectedMonth,
  monthPicker,
  accountNames,
  envelopes,
  transactions,
  scheduledItems,
  onQuickAddForDate,
  onAddScheduled,
  onDeleteScheduled,
  onLogScheduledNow
}: Props) {
  const [yearStr, monthStr] = selectedMonth.split('-');
  const year = Number(yearStr);
  const monthIdx = Number(monthStr) - 1; // 0-based
  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
  const firstWeekday = new Date(year, monthIdx, 1).getDay();

  const today = new Date();
  const isCurrentMonth = today.getFullYear() === year && today.getMonth() === monthIdx;
  const defaultDay = isCurrentMonth ? today.getDate() : 1;

  const [selectedDay, setSelectedDay] = useState<number>(defaultDay);
  const safeSelectedDay = Math.min(selectedDay, daysInMonth);
  const selectedIso = `${selectedMonth}-${String(safeSelectedDay).padStart(2, '0')}`;

  // Mini form to schedule a new bill or payday
  const [showSchedForm, setShowSchedForm] = useState(false);
  const [schedType, setSchedType] = useState<TransactionType>('expense');
  const [schedTitle, setSchedTitle] = useState('');
  const [schedAmount, setSchedAmount] = useState('');
  const [schedEnv, setSchedEnv] = useState(envelopes[1]?.id ?? envelopes[0]?.id ?? 'bills');
  const [pickedAccount, setSchedAccount] = useState<string>(accountNames[0]);
  // The picked name can leave the list; what the box shows is what is saved.
  const schedAccount = accountNames.find((name) => isSameAccount(name, pickedAccount)) ?? accountNames[0];
  const [schedError, setSchedError] = useState<string | null>(null);

  const monthTxsByDay = useMemo(() => {
    const map = new Map<number, Transaction[]>();
    for (const tx of transactions) {
      if (!tx.date.startsWith(selectedMonth)) continue;
      const d = Number(tx.date.slice(8, 10));
      const arr = map.get(d) ?? [];
      arr.push(tx);
      map.set(d, arr);
    }
    return map;
  }, [transactions, selectedMonth]);

  const scheduledByDay = useMemo(() => {
    const map = new Map<number, ScheduledItem[]>();
    for (const item of scheduledItems) {
      const clampedDay = Math.min(item.dueDay, daysInMonth);
      const arr = map.get(clampedDay) ?? [];
      arr.push(item);
      map.set(clampedDay, arr);
    }
    return map;
  }, [scheduledItems, daysInMonth]);

  const dayTxs = monthTxsByDay.get(safeSelectedDay) ?? [];
  const dayScheduled = scheduledByDay.get(safeSelectedDay) ?? [];

  function handleCreateScheduled(e: React.FormEvent) {
    e.preventDefault();
    setSchedError(null);
    try {
      const minor = parseToMinorUnits(schedAmount);
      if (minor <= 0) {
        setSchedError('Enter an amount greater than zero.');
        return;
      }
      if (!schedTitle.trim()) {
        setSchedError('Give this bill or payday a name.');
        return;
      }
      onAddScheduled({
        id: crypto.randomUUID(),
        title: schedTitle.trim(),
        dueDay: safeSelectedDay,
        type: schedType,
        amountMinor: minor,
        envelopeId: schedType === 'income' ? 'income' : schedEnv,
        account: schedAccount,
        recurring: true
      });
      setSchedTitle('');
      setSchedAmount('');
      setShowSchedForm(false);
    } catch (err) {
      setSchedError(err instanceof Error ? err.message : 'Invalid amount');
    }
  }

  const cells: (number | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1)
  ];

  return (
    <div className="cal-layout">
      {/* Monthly Calendar Grid */}
      <section className="surface-card">
        <div className="card-head">
          <div>
            <h2 className="inline-icon-text"><IconCalendar size={18} /> Calendar</h2>
            <p className="card-sub">Tap any day to see its bills and paydays, or to add an entry</p>
          </div>
          <div className="cal-legend">
            <span><i className="cal-dot green" /> Money in</span>
            <span><i className="cal-dot coral" /> Money out</span>
            <span><i className="cal-dot amber" /> Bill</span>
          </div>
        </div>

        {monthPicker}

        <div className="cal-weekdays">
          {WEEKDAYS.map((w) => (
            <span key={w}>{w}</span>
          ))}
        </div>

        <div className="cal-grid">
          {cells.map((day, idx) => {
            if (day === null) return <div key={`empty-${idx}`} className="cal-cell empty" />;
            const txs = monthTxsByDay.get(day) ?? [];
            const scheds = scheduledByDay.get(day) ?? [];
            const hasIncome = txs.some((t) => t.type === 'income') || scheds.some((s) => s.type === 'income');
            const hasExpense = txs.some((t) => t.type === 'expense');
            const hasBillDue = scheds.some((s) => s.type === 'expense');
            const isToday = isCurrentMonth && day === today.getDate();
            const isSelected = day === safeSelectedDay;

            return (
              <button
                type="button"
                key={day}
                className={`cal-cell ${isSelected ? 'selected' : ''} ${isToday ? 'today' : ''}`}
                onClick={() => setSelectedDay(day)}
              >
                <span className="cal-day-num">{day}</span>
                <div className="cal-markers">
                  {hasIncome && <span className="cal-dot green" title="Money in or payday" />}
                  {hasExpense && <span className="cal-dot coral" title="Money out" />}
                  {hasBillDue && <span className="cal-dot amber" title="Bill" />}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Selected Day Detail Panel */}
      <section className="surface-card cal-detail">
        <div className="card-head">
          <div>
            <span className="viz-kicker">Selected day</span>
            <h2>{formatDay(selectedIso)}</h2>
          </div>
          <div className="cal-day-actions">
            <button type="button" className="btn-cta sm inline-icon-btn" onClick={() => onQuickAddForDate(selectedIso)}>
              <IconPlus size={14} /> Add entry
            </button>
            <button
              type="button"
              className="pill-btn inline-icon-btn"
              onClick={() => setShowSchedForm((prev) => !prev)}
            >
              {showSchedForm ? 'Cancel' : <><IconClock size={14} /> Schedule a bill or payday</>}
            </button>
          </div>
        </div>

        {showSchedForm && (
          <form className="sched-form" onSubmit={handleCreateScheduled}>
            <div className="segmented full">
              <button
                type="button"
                className={schedType === 'expense' ? 'active expense' : ''}
                onClick={() => setSchedType('expense')}
              >
                Bill
              </button>
              <button
                type="button"
                className={schedType === 'income' ? 'active income' : ''}
                onClick={() => setSchedType('income')}
              >
                Payday
              </button>
            </div>
            <label className="field">
              <span>Name</span>
              <input
                type="text"
                placeholder={schedType === 'expense' ? 'e.g., Meralco, rent' : 'e.g., Salary'}
                value={schedTitle}
                onChange={(e) => setSchedTitle(e.target.value)}
                className="input-pill"
              />
            </label>
            <div className="sheet-row-2">
              <label className="field">
                <span>Amount</span>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="₱0.00"
                  value={schedAmount}
                  onChange={(e) => setSchedAmount(e.target.value)}
                  className="input-pill amt-input"
                />
              </label>
              <label className="field">
                <span>Account</span>
                <select
                  value={schedAccount}
                  onChange={(e) => setSchedAccount(e.target.value)}
                  className="input-pill"
                >
                  {accountNames.map((acc) => (
                    <option key={acc} value={acc}>{accountLabel(acc)}</option>
                  ))}
                </select>
              </label>
            </div>
            {schedType === 'expense' && (
              <label className="field">
                <span>Bucket</span>
                <select
                  value={schedEnv}
                  onChange={(e) => setSchedEnv(e.target.value)}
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
            {schedError && <p className="error-banner">{schedError}</p>}
            <button type="submit" className="btn-cta sm full">
              Save for day {safeSelectedDay} of every month
            </button>
          </form>
        )}

        {/* Bills and paydays for this day */}
        {dayScheduled.length > 0 && (
          <div className="cal-section">
            <span className="viz-kicker">Bills and paydays</span>
            <div className="tx-feed">
              {dayScheduled.map((item) => (
                <div className="tx-row sched-row" key={item.id}>
                  <div className="tx-left">
                    <span className="tx-avatar" style={{ background: item.type === 'income' ? 'var(--tone-green-bg)' : 'var(--tone-amber-bg)', color: item.type === 'income' ? 'var(--tone-green-ink)' : 'var(--tone-amber-ink)' }}>
                      {item.type === 'income' ? <IconWallet size={17} /> : <IconClock size={17} />}
                    </span>
                    <div className="tx-meta">
                      <strong>{item.title}</strong>
                      <div className="tx-tags">
                        <span>{item.account}</span>
                        <span>&bull;</span>
                        <span>Monthly on day {item.dueDay}</span>
                      </div>
                    </div>
                  </div>
                  <div className="tx-right">
                    <span className={`tx-amount mono ${item.type === 'income' ? 'txt-green' : 'txt-amber'}`}>
                      {formatMinorUnits(item.amountMinor)}
                    </span>
                    <button
                      type="button"
                      className="pill-btn mark-paid-btn inline-icon-btn"
                      onClick={() => onLogScheduledNow(item, selectedIso)}
                      title="Add this to history"
                    >
                      <IconCheck size={13} /> Add to history
                    </button>
                    <button
                      type="button"
                      className="btn-remove"
                      onClick={() => onDeleteScheduled(item.id)}
                      title="Remove"
                      aria-label={`Remove ${item.title}`}
                    >
                      &times;
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Entries for this day */}
        <div className="cal-section">
          <span className="viz-kicker">Entries on this day ({dayTxs.length})</span>
          {dayTxs.length === 0 ? (
            <p className="viz-story">No entries on {formatDay(selectedIso)} yet.</p>
          ) : (
            <div className="tx-feed">
              {dayTxs.map((tx) => (
                <div className="tx-row" key={tx.id}>
                  <div className="tx-left">
                    <span className="tx-avatar" style={{ background: 'var(--surface)' }}>
                      <EnvelopeIcon id={tx.type === 'income' ? 'income' : tx.envelopeId} size={17} />
                    </span>
                    <div className="tx-meta">
                      <strong>{tx.merchant}</strong>
                      <div className="tx-tags">
                        <span className="wallet-chip">{tx.account}</span>
                      </div>
                    </div>
                  </div>
                  <span className={`tx-amount mono ${tx.type === 'income' ? 'txt-green' : 'txt-coral'}`}>
                    {tx.type === 'income' ? '+' : '−'}
                    {formatMinorUnits(tx.amountMinor)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

import { useMemo, useState } from 'react';
import { DEFAULT_ACCOUNTS } from '../domain/defaults';
import { formatDay, formatMonth } from '../domain/dates';
import { formatMinorUnits, parseToMinorUnits } from '../domain/money';
import type { Envelope, ScheduledItem, Transaction, TransactionType } from '../domain/types';
import { EnvelopeIcon, IconCalendar, IconCheck, IconClock, IconPlus, IconWallet } from './Icons';

interface Props {
  selectedMonth: string; // YYYY-MM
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

  // Mini form to schedule a new bill or expected income
  const [showSchedForm, setShowSchedForm] = useState(false);
  const [schedType, setSchedType] = useState<TransactionType>('expense');
  const [schedTitle, setSchedTitle] = useState('');
  const [schedAmount, setSchedAmount] = useState('');
  const [schedEnv, setSchedEnv] = useState(envelopes[1]?.id ?? envelopes[0]?.id ?? 'bills');
  const [schedAccount, setSchedAccount] = useState<string>(DEFAULT_ACCOUNTS[0]);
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
            <h2 className="inline-icon-text"><IconCalendar size={18} /> Cash-Flow Calendar ({formatMonth(selectedMonth)})</h2>
            <p className="card-sub">Tap any day to see bills due, expected paydays, or add an entry</p>
          </div>
          <div className="cal-legend">
            <span><i className="cal-dot green" /> Income</span>
            <span><i className="cal-dot coral" /> Expense</span>
            <span><i className="cal-dot amber" /> Bill Due</span>
          </div>
        </div>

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
                  {hasIncome && <span className="cal-dot green" title="Income / Payday" />}
                  {hasExpense && <span className="cal-dot coral" title="Logged Expense" />}
                  {hasBillDue && <span className="cal-dot amber" title="Scheduled Bill Due" />}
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
            <span className="viz-kicker">SELECTED DAY</span>
            <h2>{formatDay(selectedIso)}</h2>
          </div>
          <div className="cal-day-actions">
            <button type="button" className="btn-cta sm inline-icon-btn" onClick={() => onQuickAddForDate(selectedIso)}>
              <IconPlus size={14} /> Add Entry
            </button>
            <button
              type="button"
              className="pill-btn inline-icon-btn"
              onClick={() => setShowSchedForm((prev) => !prev)}
            >
              {showSchedForm ? 'Cancel' : <><IconClock size={14} /> Schedule Bill / Payday</>}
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
                Bill Due
              </button>
              <button
                type="button"
                className={schedType === 'income' ? 'active income' : ''}
                onClick={() => setSchedType('income')}
              >
                Expected Income
              </button>
            </div>
            <input
              type="text"
              placeholder={schedType === 'expense' ? 'Bill name (e.g., Meralco, Rent)' : 'Income source (e.g., Payday)'}
              value={schedTitle}
              onChange={(e) => setSchedTitle(e.target.value)}
              className="input-pill"
            />
            <div className="sheet-row-2">
              <input
                type="text"
                inputMode="decimal"
                placeholder="Amount"
                value={schedAmount}
                onChange={(e) => setSchedAmount(e.target.value)}
                className="input-pill amt-input"
              />
              <select
                value={schedAccount}
                onChange={(e) => setSchedAccount(e.target.value)}
                className="input-pill"
              >
                {DEFAULT_ACCOUNTS.map((acc) => (
                  <option key={acc} value={acc}>{acc}</option>
                ))}
              </select>
            </div>
            {schedType === 'expense' && (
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
            )}
            {schedError && <p className="error-banner">{schedError}</p>}
            <button type="submit" className="btn-cta sm full">
              Save Monthly Reminder on Day {safeSelectedDay}
            </button>
          </form>
        )}

        {/* Scheduled Bills / Paydays for this Day */}
        {dayScheduled.length > 0 && (
          <div className="cal-section">
            <span className="viz-kicker">SCHEDULED REMINDERS</span>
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
                      title="Log this reminder into your ledger"
                    >
                      <IconCheck size={13} /> Log
                    </button>
                    <button
                      type="button"
                      className="btn-remove"
                      onClick={() => onDeleteScheduled(item.id)}
                      title="Remove reminder"
                    >
                      &times;
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Logged Transactions for this Day */}
        <div className="cal-section">
          <span className="viz-kicker">LOGGED ON THIS DAY ({dayTxs.length})</span>
          {dayTxs.length === 0 ? (
            <p className="viz-story">Nothing logged on {formatDay(selectedIso)} yet.</p>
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

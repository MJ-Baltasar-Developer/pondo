import { useMemo, useState } from 'react';
import { formatMinorUnits } from '../domain/money';
import type { CurrencyCode, ScheduledItem, Transaction } from '../domain/types';
import { IconCalendar } from './Icons';

interface Props {
  selectedMonth: string;
  currency: CurrencyCode;
  transactions: readonly Transaction[];
  scheduledItems: readonly ScheduledItem[];
  onOpenCalendar: () => void;
}

/**
 * Playful visual timeline showing money coming IN (green bars going up),
 * money going OUT (coral bars going down), and upcoming bills (amber dots) across the month.
 */
export function ActivityPulseChart({
  selectedMonth,
  currency,
  transactions,
  scheduledItems,
  onOpenCalendar
}: Props) {
  const [hoveredDay, setHoveredDay] = useState<number | null>(null);

  const [yStr, mStr] = selectedMonth.split('-');
  const daysInMonth = new Date(Number(yStr), Number(mStr), 0).getDate();

  const daily = useMemo(() => {
    const arr = Array.from({ length: daysInMonth }, (_, i) => ({
      day: i + 1,
      income: 0,
      expense: 0,
      billDue: false,
      paydayDue: false,
      labels: [] as string[]
    }));

    for (const tx of transactions) {
      if (!tx.date.startsWith(selectedMonth)) continue;
      const d = Number(tx.date.slice(8, 10));
      const slot = arr[d - 1];
      if (!slot) continue;
      if (tx.type === 'income') slot.income += tx.amountMinor;
      else slot.expense += tx.amountMinor;
      slot.labels.push(tx.merchant);
    }

    for (const item of scheduledItems) {
      const idx = Math.min(item.dueDay, daysInMonth) - 1;
      const slot = arr[idx];
      if (!slot) continue;
      if (item.type === 'income') slot.paydayDue = true;
      else slot.billDue = true;
      if (!slot.labels.includes(item.title)) slot.labels.push(item.title);
    }

    return arr;
  }, [daysInMonth, transactions, scheduledItems, selectedMonth]);

  const maxVal = Math.max(
    1,
    ...daily.map((d) => Math.max(d.income, d.expense))
  );

  const focused = hoveredDay !== null ? daily[hoveredDay - 1] : null;

  return (
    <div className="viz-card">
      <div className="viz-header">
        <div>
          <span className="viz-kicker">THIS MONTH'S MONEY ACTIVITY</span>
          <h3>Daily Money Pulse</h3>
        </div>
        <button type="button" className="pill-btn inline-icon-btn" onClick={onOpenCalendar}>
          <IconCalendar size={14} /> See Calendar
        </button>
      </div>

      {/* Hover readout pill */}
      <div className="pulse-readout">
        {focused ? (
          <>
            <strong>Day {focused.day}:</strong>{' '}
            {focused.income > 0 && (
              <span className="txt-green">+{formatMinorUnits(focused.income, currency)} in </span>
            )}
            {focused.expense > 0 && (
              <span className="txt-coral">−{formatMinorUnits(focused.expense, currency)} spent </span>
            )}
            {focused.labels.length > 0 ? (
              <span className="txt-muted">&bull; {focused.labels.slice(0, 2).join(', ')}</span>
            ) : (
              <span className="txt-muted">Quiet day — no spending!</span>
            )}
          </>
        ) : (
          <span className="txt-muted">
            Hover or tap any day bar to see money in (green), money spent (coral), and bill reminders (yellow).
          </span>
        )}
      </div>

      {/* Visual Dual-Direction Activity Bars */}
      <div className="pulse-chart" role="img" aria-label="Daily money activity chart">
        {daily.map((d) => {
          const inH = d.income > 0 ? Math.max(12, Math.round((d.income / maxVal) * 58)) : 0;
          const outH = d.expense > 0 ? Math.max(12, Math.round((d.expense / maxVal) * 58)) : 0;
          const isHover = hoveredDay === d.day;

          return (
            <button
              key={d.day}
              type="button"
              className={`pulse-col ${isHover ? 'active' : ''}`}
              onMouseEnter={() => setHoveredDay(d.day)}
              onMouseLeave={() => setHoveredDay(null)}
              onClick={() => setHoveredDay(d.day)}
              aria-label={`Day ${d.day}`}
            >
              <div className="pulse-up">
                {inH > 0 && <span className="pulse-bar in" style={{ height: `${inH}px` }} />}
              </div>
              <div className="pulse-mid-line">
                {d.billDue && <span className="pulse-pin amber" title="Bill due" />}
                {!d.billDue && d.paydayDue && <span className="pulse-pin green" title="Expected payday" />}
              </div>
              <div className="pulse-down">
                {outH > 0 && <span className="pulse-bar out" style={{ height: `${outH}px` }} />}
              </div>
              <span className="pulse-day-lbl">{d.day === 1 || d.day % 5 === 0 ? d.day : ''}</span>
            </button>
          );
        })}
      </div>

      <div className="pulse-legend">
        <span><i className="cal-dot green" /> Money In</span>
        <span><i className="cal-dot coral" /> Money Spent</span>
        <span><i className="cal-dot amber" /> Upcoming Bill</span>
      </div>
    </div>
  );
}

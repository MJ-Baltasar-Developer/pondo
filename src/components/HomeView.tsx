import { useEffect, useMemo, useState } from 'react';
import { addDays, formatDay, formatMonth, formatShortDay, todayIso } from '../domain/dates';
import { formatMinorUnits } from '../domain/money';
import type { LedgerSummary, ScheduledItem, Transaction, TransactionType } from '../domain/types';
import { comingUp } from '../domain/upcoming';
import { EnvelopeIcon, IconArrowRight, IconClock, IconPlus, IconWallet } from './Icons';

interface Props {
  summary: LedgerSummary;
  latestFirst: readonly Transaction[];
  scheduledItems: readonly ScheduledItem[];
  onAdd: () => void;
  onOpen: (tab: 'calendar' | 'envelopes' | 'ledger') => void;
}

function greeting(): string {
  const hour = new Date().getHours();
  return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
}

/** Today's date. Pondo can stay open overnight, so it is read again when someone comes back to it. */
function useToday(): string {
  const [today, setToday] = useState(todayIso);
  useEffect(() => {
    const refresh = () => setToday(todayIso());
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, []);
  return today;
}

function Row({ icon, tone, name, detail, type, amountMinor }: {
  icon: React.ReactNode;
  tone: 'green' | 'amber' | 'coral';
  name: string;
  detail: string;
  type: TransactionType;
  amountMinor: number;
}) {
  return (
    <li className="tx-row">
      <div className="tx-left">
        <span className="tx-avatar" style={{ background: `var(--tone-${tone}-bg)`, color: `var(--tone-${tone}-ink)` }}>
          {icon}
        </span>
        <div className="tx-meta">
          <strong>{name}</strong>
          <div className="tx-tags"><span className="day">{detail}</span></div>
        </div>
      </div>
      <span className={`tx-amount mono txt-${tone}`}>
        {type === 'income' ? '+' : '−'}
        {formatMinorUnits(amountMinor)}
      </span>
    </li>
  );
}

export function HomeView({ summary, latestFirst, scheduledItems, onAdd, onOpen }: Props) {
  const today = useToday();
  const next = useMemo(() => comingUp(scheduledItems, latestFirst, today), [scheduledItems, latestFirst, today]);
  const { month, monthIncomeMinor, monthExpenseMinor, monthNetMinor } = summary;
  const overLimit = summary.envelopeRollups.filter((r) => r.isOverBudget).length;
  const hasEntries = latestFirst.length > 0;
  const balance = formatMinorUnits(summary.netBalanceMinor);

  const whenDue = (date: string) =>
    date === today ? 'Today' : date === addDays(today, 1) ? 'Tomorrow' : formatShortDay(date);

  return (
    <div className="view-stack">
      <section className="surface-card" aria-labelledby="home-balance">
        <p className="home-greeting">{greeting()}</p>
        <div>
          <h2 className="hero-eyebrow" id="home-balance">What you have</h2>
          <div className={`hero-big-num ${balance.length > 14 ? 'long' : ''}`}>{balance}</div>
        </div>
        {!hasEntries ? (
          <div className="home-first">
            <p>No entries yet. Add the money you have now, or the last thing you paid.</p>
            <button type="button" className="btn-cta sm inline-icon-btn" onClick={onAdd}>
              <IconPlus size={14} /> Add entry
            </button>
          </div>
        ) : (
          <p className="home-month">
            <strong>{formatMonth(month)}</strong>{' '}
            {monthIncomeMinor === 0 && monthExpenseMinor === 0 ? (
              <span>Nothing in or out yet</span>
            ) : (
              <>
                <span>In <b className="mono">{formatMinorUnits(monthIncomeMinor)}</b></span>{' '}
                <span>Out <b className="mono">{formatMinorUnits(monthExpenseMinor)}</b></span>{' '}
                {monthNetMinor < 0 ? (
                  <span><b className="mono">{formatMinorUnits(-monthNetMinor)}</b> more went out than came in</span>
                ) : (
                  <span>Left <b className="mono">{formatMinorUnits(monthNetMinor)}</b></span>
                )}
              </>
            )}
          </p>
        )}
      </section>

      {overLimit > 0 && (
        <button type="button" className="home-warning" onClick={() => onOpen('envelopes')}>
          <span>
            {overLimit === 1 ? '1 bucket is over its limit' : `${overLimit} buckets are over their limits`}
            {month !== today.slice(0, 7) && ` in ${formatMonth(month)}`}
          </span>
          <IconArrowRight size={17} />
        </button>
      )}

      <div className="home-lists">
        {next.length > 0 && (
          <section className="surface-card" aria-labelledby="home-coming-up">
            <div className="home-list-head">
              <h2 id="home-coming-up">Coming up</h2>
              <button type="button" className="home-link" onClick={() => onOpen('calendar')}>Open calendar</button>
            </div>
            <ul className="tx-feed">
              {next.map(({ item, date }) => (
                <Row
                  key={item.id}
                  icon={item.type === 'income' ? <IconWallet size={17} /> : <IconClock size={17} />}
                  tone={item.type === 'income' ? 'green' : 'amber'}
                  name={item.title}
                  detail={whenDue(date)}
                  type={item.type}
                  amountMinor={item.amountMinor}
                />
              ))}
            </ul>
          </section>
        )}

        {hasEntries && (
          <section className="surface-card" aria-labelledby="home-latest">
            <div className="home-list-head">
              <h2 id="home-latest">Latest entries</h2>
              <button type="button" className="home-link" onClick={() => onOpen('ledger')}>See all</button>
            </div>
            <ul className="tx-feed">
              {latestFirst.slice(0, 3).map((tx) => (
                <Row
                  key={tx.id}
                  icon={<EnvelopeIcon id={tx.type === 'income' ? 'income' : tx.envelopeId} size={17} />}
                  tone={tx.type === 'income' ? 'green' : 'coral'}
                  name={tx.merchant}
                  detail={tx.date.slice(0, 4) === today.slice(0, 4) ? formatShortDay(tx.date) : formatDay(tx.date)}
                  type={tx.type}
                  amountMinor={tx.amountMinor}
                />
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}

import { useMemo } from 'react';
import pondoLogo from '../assets/pondo-logo.svg';
import { accountLabel, accountMonth, type AccountTotals } from '../domain/accounts';
import { addDays, formatDay, formatMonth, formatShortDay } from '../domain/dates';
import type { Account, LedgerSummary, ScheduledItem, Transaction, TransactionType, Transfer } from '../domain/types';
import { comingUp } from '../domain/upcoming';
import { AccountCards, type AccountCard } from './AccountCards';
import type { AccountForm } from './AccountForms';
import { AccountTile, accountColor } from './AccountTile';
import { EnvelopeIcon, IconArrowRight, IconClock, IconPlus, IconWallet } from './Icons';
import { useMoney } from './money';

interface Props {
  today: string;
  /** Of this month. */
  summary: LedgerSummary;
  latestFirst: readonly Transaction[];
  scheduledItems: readonly ScheduledItem[];
  accounts: readonly Account[];
  transfers: readonly Transfer[];
  totals: AccountTotals;
  onAdd: () => void;
  onOpen: (tab: 'accounts' | 'calendar' | 'envelopes' | 'ledger') => void;
  onOpenForm: (form: AccountForm) => void;
  /** The id of the account whose card is in the middle, or '' for the total. */
  onShowAccount: (id: string) => void;
}

function greeting(): string {
  const hour = new Date().getHours();
  return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
}

function Row({ icon, tone, name, detail, type, amountMinor }: {
  icon: React.ReactNode;
  tone: 'green' | 'amber' | 'coral';
  name: string;
  detail: string;
  type: TransactionType;
  amountMinor: number;
}) {
  const money = useMoney();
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
        {money.show(amountMinor)}
      </span>
    </li>
  );
}

/** Money in and out of the month on a card. */
function MonthLine({ month, children }: { month: string; children: React.ReactNode }) {
  return (
    <p className="home-month">
      <strong>{formatMonth(month)}</strong>{' '}
      {children}
    </p>
  );
}

function Sum({ label, minor }: { label: string; minor: number }) {
  return <span>{label} <b className="mono">{useMoney().show(minor)}</b></span>;
}

function CardTop({ title, balanceMinor, picture }: { title: string; balanceMinor: number; picture: React.ReactNode }) {
  const money = useMoney();
  const balance = money.show(balanceMinor);
  return (
    <div>
      <div className="acct-head">
        <h2 className="hero-eyebrow">{title}</h2>
        {picture}
      </div>
      <div className={`hero-big-num ${balance.length > 14 ? 'long' : ''}`}>{balance}</div>
    </div>
  );
}

export function HomeView({ today, summary, latestFirst, scheduledItems, accounts, transfers, totals, onAdd, onOpen, onOpenForm, onShowAccount }: Props) {
  const money = useMoney();
  const next = useMemo(() => comingUp(scheduledItems, latestFirst, today), [scheduledItems, latestFirst, today]);
  const { month, monthIncomeMinor, monthExpenseMinor, monthNetMinor } = summary;
  const overLimit = summary.envelopeRollups.filter((r) => r.isOverBudget).length;
  const hasEntries = latestFirst.length > 0;

  const whenDue = (date: string) =>
    date === today ? 'Today' : date === addDays(today, 1) ? 'Tomorrow' : formatShortDay(date);

  const totalCard: AccountCard = {
    id: '',
    label: 'Total',
    tour: 'total',
    color: '#0a8f50',
    content: (
      <>
        <CardTop title="What you have" balanceMinor={summary.netBalanceMinor} picture={<img src={pondoLogo} alt="" className="acct-pondo" />} />
        {!hasEntries ? (
          <div className="home-first">
            <p>
              {accounts.length
                ? 'No entries yet. Add the last thing you paid.'
                : 'No entries yet. Add your accounts, or the last thing you paid.'}
            </p>
            <button type="button" className="btn-cta sm inline-icon-btn" onClick={onAdd}>
              <IconPlus size={14} /> Add entry
            </button>
          </div>
        ) : (
          <MonthLine month={month}>
            {monthIncomeMinor === 0 && monthExpenseMinor === 0 ? (
              <span>Nothing in or out yet</span>
            ) : (
              <>
                <Sum label="In" minor={monthIncomeMinor} />{' '}
                <Sum label="Out" minor={monthExpenseMinor} />{' '}
                {monthNetMinor < 0 ? (
                  <span><b className="mono">{money.show(-monthNetMinor)}</b> more went out than came in</span>
                ) : (
                  <Sum label="Left" minor={monthNetMinor} />
                )}
              </>
            )}
          </MonthLine>
        )}
        <div className="acct-buttons">
          {accounts.length === 0 ? (
            <button type="button" className="pill-btn" data-tour="add-account" onClick={() => onOpenForm({ kind: 'add' })}>Add your GCash, bank or cash</button>
          ) : (
            <>
              <button type="button" className="pill-btn" onClick={() => onOpen('accounts')}>All accounts</button>
              <button type="button" className="pill-btn" data-tour="add-account" onClick={() => onOpenForm({ kind: 'add' })}>Add account</button>
            </>
          )}
        </div>
      </>
    )
  };

  const accountCards = accounts.map((account): AccountCard => {
    const { inMinor, outMinor, movedInMinor, movedOutMinor } = accountMonth(account, latestFirst, transfers, month);
    return {
      id: account.id,
      label: accountLabel(account.name),
      color: accountColor(account.name),
      content: (
        <>
          <CardTop
            title={`What you have in ${account.name === 'Cash' ? 'cash' : account.name}`}
            balanceMinor={totals.balances.get(account.id) ?? 0}
            picture={<AccountTile name={account.name} />}
          />
          <MonthLine month={month}>
            <Sum label="In" minor={inMinor} />{' '}
            <Sum label="Out" minor={outMinor} />{' '}
            {movedInMinor > 0 && <><Sum label="Moved in" minor={movedInMinor} />{' '}</>}
            {movedOutMinor > 0 && <Sum label="Moved out" minor={movedOutMinor} />}
          </MonthLine>
          <div className="acct-buttons">
            <button type="button" className="pill-btn" onClick={() => onOpenForm({ kind: 'update', id: account.id })}>Update amount</button>
            {accounts.length > 1 && (
              <button type="button" className="pill-btn" onClick={() => onOpenForm({ kind: 'move', fromId: account.id })}>Move money</button>
            )}
          </div>
        </>
      )
    };
  });

  return (
    <div className="view-stack">
      <p className="home-greeting">{greeting()}</p>
      <AccountCards cards={[totalCard, ...accountCards]} onShow={onShowAccount} />

      {overLimit > 0 && (
        <button type="button" className="home-warning" onClick={() => onOpen('envelopes')}>
          <span>
            {overLimit === 1 ? '1 bucket is over its limit' : `${overLimit} buckets are over their limits`}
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

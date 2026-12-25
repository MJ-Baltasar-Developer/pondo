import { useState } from 'react';
import { accountLabel, type AccountTotals } from '../domain/accounts';
import { formatDay } from '../domain/dates';
import { formatMinorUnits } from '../domain/money';
import type { Account, Transfer } from '../domain/types';
import { AccountTile } from './AccountTile';
import type { AccountForm } from './AccountForms';
import { IconLeft, IconMove, IconPlus } from './Icons';

interface Props {
  accounts: readonly Account[];
  transfers: readonly Transfer[];
  totals: AccountTotals;
  onOpenForm: (form: AccountForm) => void;
  onRemoveMove: (id: string) => void;
  onBack: () => void;
}

const FIRST_MOVES = 10;

export function AccountsView({ accounts, transfers, totals, onOpenForm, onRemoveMove, onBack }: Props) {
  const [showAll, setShowAll] = useState(false);
  const labelOf = (id: string) => accountLabel(accounts.find((a) => a.id === id)?.name ?? '');
  const total = formatMinorUnits(totals.totalMinor);

  return (
    <div className="view-stack">
      <section className="surface-card" aria-labelledby="accounts-total">
        <button type="button" className="home-link acct-back inline-icon-btn" onClick={onBack}>
          <IconLeft size={16} /> Back to Home
        </button>
        <div>
          <h2 className="hero-eyebrow" id="accounts-total">All accounts together</h2>
          <div className={`hero-big-num ${total.length > 14 ? 'long' : ''}`}>{total}</div>
        </div>
        <p className="card-sub">You type the amounts. Pondo never connects to GCash or a bank, and is not part of any of them.</p>
      </section>

      <section className="surface-card" aria-labelledby="accounts-list">
        <h2 id="accounts-list">Your accounts</h2>
        {accounts.length === 0 && <p className="viz-story">None yet. Add one with the amount that is in it now.</p>}
        <ul className="tx-feed acct-list">
          {accounts.map((a) => (
            <li key={a.id}>
              <button type="button" className="tx-row" onClick={() => onOpenForm({ kind: 'update', id: a.id })}>
                <span className="tx-left">
                  <AccountTile name={a.name} />
                  <span className="tx-meta">
                    <strong>{accountLabel(a.name)}</strong>
                    <span className="tx-tags">Update or remove</span>
                  </span>
                </span>
                <span className="tx-amount mono">{formatMinorUnits(totals.balances.get(a.id) ?? 0)}</span>
              </button>
            </li>
          ))}
          {totals.outsideNames.length > 0 && (
            <li className="tx-row">
              <span className="tx-meta">
                <strong>Not in an account</strong>
                <span className="tx-tags">Entries using {totals.outsideNames.map(accountLabel).join(', ')}</span>
              </span>
              <span className="tx-amount mono">{formatMinorUnits(totals.outsideMinor)}</span>
            </li>
          )}
        </ul>
        <div className="acct-actions">
          <button type="button" className="btn-cta inline-icon-btn" onClick={() => onOpenForm({ kind: 'add' })}>
            <IconPlus size={15} /> Add account
          </button>
          {accounts.length > 1 && (
            <button type="button" className="pill-btn inline-icon-btn" onClick={() => onOpenForm({ kind: 'move' })}>
              <IconMove size={15} /> Move money
            </button>
          )}
        </div>
      </section>

      {transfers.length > 0 && (
        <section className="surface-card" aria-labelledby="accounts-moves">
          <h2 id="accounts-moves">Moved between accounts</h2>
          <ul className="tx-feed acct-list">
            {(showAll ? transfers : transfers.slice(0, FIRST_MOVES)).map((m) => {
              const names = `${labelOf(m.fromId)} to ${labelOf(m.toId)}`;
              return (
                <li className="tx-row" key={m.id}>
                  <span className="tx-meta">
                    <strong>{names}</strong>
                    <span className="tx-tags">{formatDay(m.date)}</span>
                  </span>
                  <span className="tx-right">
                    <span className="tx-amount mono">{formatMinorUnits(m.amountMinor)}</span>
                    <button type="button" className="btn-remove" aria-label={`Remove the move from ${names}`} title="Remove" onClick={() => onRemoveMove(m.id)}>
                      &times;
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
          {!showAll && transfers.length > FIRST_MOVES && (
            <button type="button" className="pill-btn" onClick={() => setShowAll(true)}>Show all {transfers.length}</button>
          )}
        </section>
      )}
    </div>
  );
}

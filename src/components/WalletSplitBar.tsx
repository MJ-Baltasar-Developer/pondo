import { formatMinorUnits } from '../domain/money';
import type { CurrencyCode, Transaction } from '../domain/types';

const WALLET_COLORS: Record<string, string> = {
  GCash: '#007DFE',
  Maya: '#10B981',
  BPI: '#C8102E',
  BDO: '#0033A0',
  Cash: '#F59E0B'
};

interface Props {
  transactions: readonly Transaction[];
  currency: CurrencyCode;
}

/**
 * Playful horizontal stacked capsule bar showing spending volume by wallet/bank.
 */
export function WalletSplitBar({ transactions, currency }: Props) {
  const expenses = transactions.filter((t) => t.type === 'expense');
  const totals = new Map<string, number>();

  for (const tx of expenses) {
    totals.set(tx.account, (totals.get(tx.account) ?? 0) + tx.amountMinor);
  }

  const grandTotal = Array.from(totals.values()).reduce((a, b) => a + b, 0);
  const rows = Array.from(totals.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([account, amount]) => ({
      account,
      amount,
      pct: grandTotal > 0 ? Math.round((amount / grandTotal) * 100) : 0,
      color: WALLET_COLORS[account] ?? '#64748b'
    }));

  return (
    <div className="viz-card">
      <div className="viz-header">
        <div>
          <span className="viz-kicker">WALLET ACTIVITY</span>
          <h3>Where You Pay From</h3>
        </div>
        <span className="story-pill neutral">{rows.length} wallets</span>
      </div>

      {rows.length === 0 ? (
        <p className="viz-story">Log an expense to see your GCash, Maya, BPI, BDO, and Cash split.</p>
      ) : (
        <>
          <div className="wallet-bar-track" role="img" aria-label="Spending split by wallet">
            {rows.map((r) => (
              <div
                key={r.account}
                className="wallet-bar-seg"
                style={{ width: `${Math.max(4, r.pct)}%`, background: r.color }}
                title={`${r.account}: ${formatMinorUnits(r.amount, currency)} (${r.pct}%)`}
              />
            ))}
          </div>

          <div className="wallet-legend">
            {rows.map((r) => (
              <div className="wallet-pill" key={r.account}>
                <span className="legend-dot" style={{ background: r.color }} />
                <strong>{r.account}</strong>
                <span className="txt-muted">{r.pct}%</span>
                <span className="mono wallet-amt">{formatMinorUnits(r.amount, currency)}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

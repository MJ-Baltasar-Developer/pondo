import { formatMinorUnits } from '../domain/money';
import type { LedgerSummary } from '../domain/types';

interface Props {
  summary: LedgerSummary;
}

/**
 * Money in, split into needs, other spending and what is left.
 */
export function MoneyFlowDiagram({ summary }: Props) {
  const income = summary.monthIncomeMinor;
  const needsSpent = summary.envelopeRollups
    .filter((r) => r.envelope.isEssential)
    .reduce((acc, r) => acc + r.spentMinor, 0);
  const funSpent = Math.max(0, summary.monthExpenseMinor - needsSpent);
  const keptSafe = Math.max(0, income - summary.monthExpenseMinor);

  const totalFlow = Math.max(income, summary.monthExpenseMinor, 1);

  const flows = [
    { id: 'needs', label: 'Needs', amount: needsSpent, color: '#4285F4', y: 44 },
    { id: 'fun', label: 'Other spending', amount: funSpent, color: '#A142F4', y: 112 },
    { id: 'kept', label: 'Left', amount: keptSafe, color: '#34A853', y: 180 }
  ];

  const keptPct = income > 0 ? Math.max(0, Math.round((keptSafe / income) * 100)) : 0;

  let story = summary.monthExpenseMinor > 0
    ? `You spent ${formatMinorUnits(summary.monthExpenseMinor)} this month, with no money in yet.`
    : 'Add an entry to see this chart.';
  if (income > 0) {
    if (keptSafe === 0 && summary.monthExpenseMinor > income) {
      story = `You spent ${formatMinorUnits(summary.monthExpenseMinor - income)} more than came in this month.`;
    } else if (keptPct >= 50) {
      story = `You still have ${keptPct}% of this month's money left.`;
    } else if (keptPct >= 20) {
      story = `You have ${keptPct}% of this month's money left.`;
    } else {
      story = `Only ${keptPct}% of this month's money is left.`;
    }
  }

  return (
    <div className="viz-card">
      <div className="viz-header">
        <div>
          <h3>Money in and out</h3>
        </div>
        <span className={`story-pill ${keptPct >= 20 ? 'good' : 'warn'}`}>
          {income > 0 ? `${keptPct}% left` : 'No money in yet'}
        </span>
      </div>

      <div className="sankey-wrap">
        <svg viewBox="0 0 560 224" className="sankey-svg" role="img" aria-label="Money in and out chart">
          <defs>
            {flows.map((f) => (
              <linearGradient key={f.id} id={`grad-${f.id}`} x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#34A853" stopOpacity="0.65" />
                <stop offset="100%" stopColor={f.color} stopOpacity="0.9" />
              </linearGradient>
            ))}
          </defs>

          {flows.map((f) => {
            const share = f.amount / totalFlow;
            const strokeWidth = Math.max(5, Math.min(44, share * 72));
            return (
              <path
                key={f.id}
                d={`M 148 112 C 248 112, 268 ${f.y}, 372 ${f.y}`}
                fill="none"
                stroke={`url(#grad-${f.id})`}
                strokeWidth={strokeWidth}
                strokeLinecap="round"
                opacity={f.amount > 0 ? 0.92 : 0.16}
              />
            );
          })}

          <g transform="translate(8, 76)">
            <rect width="142" height="72" rx="20" className="sankey-node source" />
            <circle cx="18" cy="24" r="4.5" fill="#34A853" />
            <text x="29" y="28" className="sankey-node-title">Money in</text>
            <text x="16" y="52" className="sankey-node-amt">
              {formatMinorUnits(income)}
            </text>
          </g>

          {flows.map((f) => (
            <g key={f.id} transform={`translate(370, ${f.y - 26})`}>
              <rect width="182" height="52" rx="16" className="sankey-node" />
              <circle cx="18" cy="26" r="5" fill={f.color} />
              <text x="30" y="22" className="sankey-node-title">{f.label}</text>
              <text x="30" y="40" className="sankey-node-amt">
                {formatMinorUnits(f.amount)}
              </text>
            </g>
          ))}
        </svg>
      </div>

      <p className="viz-story">{story}</p>
    </div>
  );
}

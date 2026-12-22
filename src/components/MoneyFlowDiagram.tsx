import { formatMinorUnits } from '../domain/money';
import type { CurrencyCode, LedgerSummary } from '../domain/types';

interface Props {
  summary: LedgerSummary;
  currency: CurrencyCode;
}

/**
 * Playful, everyday-friendly SVG Money River diagram (no emojis).
 */
export function MoneyFlowDiagram({ summary, currency }: Props) {
  const income = summary.monthIncomeMinor;
  const needsSpent = summary.envelopeRollups
    .filter((r) => r.envelope.isEssential)
    .reduce((acc, r) => acc + r.spentMinor, 0);
  const funSpent = Math.max(0, summary.monthExpenseMinor - needsSpent);
  const keptSafe = Math.max(0, income - summary.monthExpenseMinor);

  const totalFlow = Math.max(income, summary.monthExpenseMinor, 1);

  const flows = [
    { id: 'needs', label: 'Daily Needs', amount: needsSpent, color: '#4285F4', y: 44 },
    { id: 'fun', label: 'Fun & Extras', amount: funSpent, color: '#A142F4', y: 112 },
    { id: 'kept', label: 'Saved & Safe', amount: keptSafe, color: '#34A853', y: 180 }
  ];

  const keptPct = income > 0 ? Math.max(0, Math.round((keptSafe / income) * 100)) : 0;

  let story = 'Add your income to see your money river flow.';
  if (income > 0) {
    if (keptSafe === 0 && summary.monthExpenseMinor > income) {
      story = 'You spent a little more than what came in this month.';
    } else if (keptPct >= 50) {
      story = `You still have ${keptPct}% of this month's money safely kept.`;
    } else if (keptPct >= 20) {
      story = `Nice balance — ${keptPct}% of your money is staying in savings.`;
    } else {
      story = `Getting close — ${keptPct}% of this month's money is left.`;
    }
  }

  return (
    <div className="viz-card">
      <div className="viz-header">
        <div>
          <span className="viz-kicker">MONEY RIVER</span>
          <h3>How Your Money Moves</h3>
        </div>
        <span className={`story-pill ${keptPct >= 20 ? 'good' : 'warn'}`}>
          {income > 0 ? `${keptPct}% Saved` : 'Ready'}
        </span>
      </div>

      <div className="sankey-wrap">
        <svg viewBox="0 0 560 224" className="sankey-svg" role="img" aria-label="How your money moves diagram">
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
            <text x="29" y="28" className="sankey-node-title">Money In</text>
            <text x="16" y="52" className="sankey-node-amt">
              {formatMinorUnits(income, currency)}
            </text>
          </g>

          {flows.map((f) => (
            <g key={f.id} transform={`translate(370, ${f.y - 26})`}>
              <rect width="182" height="52" rx="16" className="sankey-node" />
              <circle cx="18" cy="26" r="5" fill={f.color} />
              <text x="30" y="22" className="sankey-node-title">{f.label}</text>
              <text x="30" y="40" className="sankey-node-amt">
                {formatMinorUnits(f.amount, currency)}
              </text>
            </g>
          ))}
        </svg>
      </div>

      <p className="viz-story">{story}</p>
    </div>
  );
}

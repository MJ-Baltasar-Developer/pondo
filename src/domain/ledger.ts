import { sumMinorUnits } from './money';
import type { Envelope, EnvelopeRollup, LedgerSummary, Transaction } from './types';

/** Returns YYYY-MM for a given ISO date string YYYY-MM-DD. */
export function getMonthKey(isoDate: string): string {
  return isoDate.slice(0, 7);
}

/** Computes all-time balance, monthly cashflow, envelope rollups, and liquid runway. */
export function computeLedgerSummary(
  transactions: readonly Transaction[],
  envelopes: readonly Envelope[],
  month: string
): LedgerSummary {
  const allTimeIncomeMinor = sumMinorUnits(
    transactions.filter((t) => t.type === 'income').map((t) => t.amountMinor)
  );
  const allTimeExpenseMinor = sumMinorUnits(
    transactions.filter((t) => t.type === 'expense').map((t) => t.amountMinor)
  );
  const netBalanceMinor = allTimeIncomeMinor - allTimeExpenseMinor;

  const monthTxs = transactions.filter((t) => getMonthKey(t.date) === month);
  const monthIncomeMinor = sumMinorUnits(
    monthTxs.filter((t) => t.type === 'income').map((t) => t.amountMinor)
  );
  const monthExpenseMinor = sumMinorUnits(
    monthTxs.filter((t) => t.type === 'expense').map((t) => t.amountMinor)
  );
  const monthNetMinor = monthIncomeMinor - monthExpenseMinor;

  const envelopeRollups: EnvelopeRollup[] = envelopes.map((envelope) => {
    const spentMinor = sumMinorUnits(
      monthTxs
        .filter((t) => t.type === 'expense' && t.envelopeId === envelope.id)
        .map((t) => t.amountMinor)
    );
    const remainingMinor = envelope.monthlyLimitMinor - spentMinor;
    const percentUsed =
      envelope.monthlyLimitMinor > 0
        ? Math.round((spentMinor / envelope.monthlyLimitMinor) * 100)
        : spentMinor > 0
          ? 100
          : 0;
    return {
      envelope,
      spentMinor,
      remainingMinor,
      percentUsed,
      isOverBudget: remainingMinor < 0
    };
  });

  // Essential monthly burn: sum of actual essential spending this month (fallback to essential limits if 0 spent)
  const actualEssentialSpent = sumMinorUnits(
    envelopeRollups.filter((r) => r.envelope.isEssential).map((r) => r.spentMinor)
  );
  const plannedEssentialBurn = sumMinorUnits(
    envelopes.filter((e) => e.isEssential).map((e) => e.monthlyLimitMinor)
  );
  const monthlyEssentialBurnMinor =
    actualEssentialSpent > 0 ? actualEssentialSpent : plannedEssentialBurn;

  const runwayMonths =
    monthlyEssentialBurnMinor > 0 && netBalanceMinor > 0
      ? Math.round((netBalanceMinor / monthlyEssentialBurnMinor) * 10) / 10
      : monthlyEssentialBurnMinor > 0
        ? 0
        : null;

  return {
    month,
    netBalanceMinor,
    allTimeIncomeMinor,
    allTimeExpenseMinor,
    monthIncomeMinor,
    monthExpenseMinor,
    monthNetMinor,
    monthlyEssentialBurnMinor,
    runwayMonths,
    envelopeRollups
  };
}

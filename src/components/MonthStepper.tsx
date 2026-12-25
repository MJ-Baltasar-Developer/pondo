import { addMonths, formatMonth } from '../domain/dates';
import { IconLeft, IconRight } from './Icons';

interface Props {
  month: string; // YYYY-MM
  thisMonth: string;
  onChange: (month: string) => void;
}

/** The month of Calendar, Charts and Buckets, with an arrow on both sides. */
export function MonthStepper({ month, thisMonth, onChange }: Props) {
  return (
    <div className="month-step">
      <button type="button" aria-label="Previous month" onClick={() => onChange(addMonths(month, -1))}>
        <IconLeft size={18} />
      </button>
      <div>
        <strong aria-live="polite">{formatMonth(month)}</strong>
        {month !== thisMonth && (
          <button type="button" className="home-link" onClick={() => onChange(thisMonth)}>Back to this month</button>
        )}
      </div>
      <button type="button" aria-label="Next month" onClick={() => onChange(addMonths(month, 1))}>
        <IconRight size={18} />
      </button>
    </div>
  );
}

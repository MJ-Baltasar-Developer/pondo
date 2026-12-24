import { useState } from 'react';
import { todayIso } from '../domain/dates';

interface Props {
  value: string; // YYYY-MM
  onChange: (month: string) => void;
  className?: string;
}

/**
 * The month box. It only ever hands over a real month, because an empty one would give entries and
 * bills no day. Clearing it goes back to this month. Some browsers show a plain text box here, so
 * half-typed text stays in the box and is not used.
 */
export function MonthInput({ value, onChange, className }: Props) {
  const [typing, setTyping] = useState<string | null>(null);

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const text = e.target.value;
    const isPicker = e.target.type === 'month';
    setTyping(isPicker ? null : text);
    if (/^\d{4}-(0[1-9]|1[0-2])$/.test(text)) onChange(text);
    else if (text === '') onChange(todayIso().slice(0, 7));
  }

  return (
    <input
      type="month"
      value={typing ?? value}
      onChange={handleChange}
      onBlur={() => setTyping(null)}
      className={className}
      aria-label="Selected month"
    />
  );
}

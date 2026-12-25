import { useEffect, useMemo, useState } from 'react';
import { convertRecords, ratePair, readRate } from '../domain/convert';
import { formatDay } from '../domain/dates';
import { computeLedgerSummary } from '../domain/ledger';
import { CURRENCIES, CURRENCY_CODES, formatMinorUnits } from '../domain/money';
import { fetchRate } from '../domain/rates';
import type { CurrencyCode } from '../domain/types';
import type { StoredLedgerState } from '../storage/db';
import { Sheet } from './Sheet';

interface Props {
  state: StoredLedgerState;
  onChange: (next: StoredLedgerState) => void;
  onClose: () => void;
}

/** `asking`, the day of the rate, or `failed`. */
type Answer = 'asking' | 'failed' | { date: string; value: string };

const haveNow = (state: StoredLedgerState) =>
  computeLedgerSummary(state.transactions, state.envelopes, '2000-01', state.accounts, state.transfers).netBalanceMinor;

export function CurrencyForm({ state, onChange, onClose }: Props) {
  const from = state.currency;
  const [to, setTo] = useState<CurrencyCode | ''>('');
  const [rateText, setRateText] = useState('');
  const [answer, setAnswer] = useState<Answer>('asking');
  const [error, setError] = useState<string | null>(null);
  const pair = to ? ratePair(from, to) : null;

  useEffect(() => {
    if (!to) return;
    const stop = new AbortController();
    setAnswer('asking');
    fetchRate(from, to, stop.signal).then(
      (rate) => {
        if (stop.signal.aborted) return;
        setAnswer({ date: rate.date, value: rate.value });
        // A rate that was typed while waiting stays.
        setRateText((typed) => typed || rate.value);
      },
      () => {
        if (!stop.signal.aborted) setAnswer('failed');
      }
    );
    return () => stop.abort();
  }, [from, to]);

  const value = readRate(rateText);
  const result = useMemo(() => {
    if (!to || !value) return null;
    try {
      const next = convertRecords(state, to, { ...ratePair(from, to), value });
      return { next, after: haveNow(next) };
    } catch {
      return { problem: 'At this rate, an amount would be too large to show. Please check the rate.' };
    }
  }, [state, from, to, value]);

  function handleSubmit() {
    if (!to) return setError('Choose a currency.');
    if (!result) {
      return setError(rateText.trim() ? 'We can’t read this rate. Use a period and no commas, like 64.15.' : 'Enter the rate.');
    }
    if (!result.next) return setError(result.problem);
    onChange(result.next);
  }

  return (
    <Sheet
      title="Change currency"
      submitLabel={to ? `Change to ${CURRENCIES[to].name}` : 'Change currency'}
      error={error}
      onSubmit={handleSubmit}
      onClose={onClose}
    >
      <p className="card-sub">Pondo now uses {CURRENCIES[from].name} ({from}).</p>
      <label className="field">
        <span>New currency</span>
        <select
          value={to}
          onChange={(e) => {
            setTo(e.target.value as CurrencyCode);
            setRateText('');
            setError(null);
          }}
          className="input-pill"
        >
          <option value="" disabled>Choose one</option>
          {CURRENCY_CODES.filter((code) => code !== from).map((code) => (
            <option key={code} value={code}>{CURRENCIES[code].name} ({code})</option>
          ))}
        </select>
      </label>
      {pair && (
        <>
          <label className="field">
            <span>1 {pair.base} is how many {pair.quote}?</span>
            <input
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={rateText}
              onChange={(e) => {
                setRateText(e.target.value);
                setError(null);
              }}
              className="input-pill amt-input lg"
            />
          </label>
          <p className="card-sub" role="status">
            {answer === 'asking'
              ? 'Getting today’s rate…'
              : answer === 'failed'
                ? 'We could not get today’s rate. You can type it here.'
                : `Frankfurter’s rate of ${formatDay(answer.date)} is ${answer.value}. You can type another one, such as the rate your bank gave you.`}
          </p>
          {result?.next && (
            <p className="acct-note">
              "What you have" changes from {formatMinorUnits(haveNow(state), from)} to {formatMinorUnits(result.after, result.next.currency)}.
            </p>
          )}
          <p className="card-sub">
            Every amount changes by this one rate: entries, limits, bills, accounts and moved money. If you change back later, amounts you have not edited return exactly. You can undo this.
          </p>
        </>
      )}
      <p className="card-sub">To get the rate, Pondo sends only the two currency codes, never your records.</p>
    </Sheet>
  );
}

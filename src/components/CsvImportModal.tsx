import { useId, useMemo, useState } from 'react';
import { accountLabel, isSameAccount } from '../domain/accounts';
import { type CsvPreset, parseCsvForImport, SAMPLE_GCASH_CSV } from '../domain/csvImport';
import { formatDay } from '../domain/dates';
import { formatMinorUnits } from '../domain/money';
import type { Account, CurrencyCode, Transaction } from '../domain/types';
import { inPhoneApp } from '../saveFile';
import { IconDownload, IconSparkles, IconUpload } from './Icons';

interface Props {
  currency: CurrencyCode;
  existingTransactions: readonly Transaction[];
  accounts: readonly Account[];
  /** Every name to choose from. */
  accountNames: readonly string[];
  onImport: (newTransactions: Transaction[]) => void;
  onClose: () => void;
}

const PRESETS: { id: CsvPreset; label: string }[] = [
  { id: 'auto', label: 'Auto-detect' },
  { id: 'gcash', label: 'GCash' },
  { id: 'maya', label: 'Maya' },
  { id: 'bpi', label: 'BPI' },
  { id: 'bdo', label: 'BDO' },
  { id: 'generic', label: 'Any CSV' }
];

/** Statements are read in pesos. In another currency, App explains that instead of opening this. */
export function CsvImportModal({ currency, existingTransactions, accounts, accountNames, onImport, onClose }: Props) {
  const [preset, setPreset] = useState<CsvPreset>('auto');
  const [csvText, setCsvText] = useState('');
  const [swapChoice, setSwapChoice] = useState<boolean | null>(null);
  const [pickedAccount, setPickedAccount] = useState('');
  const questionId = useId();

  const [asWritten, swapped] = useMemo(
    () => [false, true].map((swap) => parseCsvForImport(csvText, preset, currency, existingTransactions, swap)),
    [csvText, preset, currency, existingTransactions]
  );
  // Start swapped only for a file without mixed signs that was imported that way before, in full.
  // Fewer matches can be chance, such as a refund, and must not turn a correct file around.
  const importedSwapped =
    swapped.rows.length > 1 && swapped.newCount === 0 && asWritten.newCount > 0 &&
    new Set(swapped.rows.map((r) => r.transaction.type)).size === 1;
  const isSwapped = swapChoice ?? importedSwapped;
  const preview = isSwapped ? swapped : asWritten;
  const otherWay = isSwapped ? asWritten : swapped;

  const asksDirection = preview.confirmDirection && preview.rows.length > 0;
  // A purchase and its refund match both ways, so only a better match the other way counts.
  const savedOtherWay = asksDirection && otherWay.duplicateCount > preview.duplicateCount ? otherWay.duplicateCount : 0;
  const startedSwapped = asksDirection && isSwapped && swapChoice === null;
  const firstType = preview.rows[0]?.transaction.type;
  const oneDirection = asksDirection && preview.rows.every((r) => r.transaction.type === firstType);

  // A known bank's file belongs to that bank. For any other file, guessing could change the wrong balance.
  const nameInList = (name: string) => accountNames.find((n) => isSameAccount(n, name)) ?? name;
  const asksAccount = preview.defaultAccount !== null && preview.rows.length > 0;
  const mustPick = asksAccount && accounts.length > 0 && preview.detectedPreset === 'generic' && !pickedAccount;
  const target = pickedAccount || (mustPick || !preview.defaultAccount ? '' : nameInList(preview.defaultAccount));
  const blocked = preview.newCount === 0 || mustPick;

  function changeText(text: string) {
    setPickedAccount('');
    setCsvText(text);
    setSwapChoice(null);
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    file.text().then(changeText);
  }

  function handleCommit() {
    const fresh = preview.rows.filter((r) => !r.isDuplicate).map((r) => r.transaction);
    if (fresh.length === 0 || mustPick) return;
    // The fingerprint keeps the account the file was read with, so importing it again is still noticed.
    onImport(asksAccount ? fresh.map((t) => ({ ...t, account: target })) : fresh);
    onClose();
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet-card import-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Import a bank or e-wallet statement">
        <div className="sheet-head">
          <div>
            <h3 className="inline-icon-text"><IconDownload size={18} /> Import a bank or e-wallet statement</h3>
            <p className="card-sub">Works offline — duplicates are automatically skipped</p>
          </div>
          <button type="button" className="btn-remove" aria-label="Close" onClick={onClose}>
            &times;
          </button>
        </div>

        <div className="preset-pills" role="group" aria-label="Bank preset">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`pill-btn ${preset === p.id ? 'theme-btn' : ''}`}
              onClick={() => setPreset(p.id)}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="import-upload-row">
          <label className="pill-btn upload-label inline-icon-btn">
            <IconUpload size={14} /> Choose CSV file
            <input type="file" accept={inPhoneApp() ? undefined : '.csv,text/csv'} onChange={handleFileChange} className="visually-hidden" />
          </label>
          <button type="button" className="pill-btn inline-icon-btn" onClick={() => changeText(SAMPLE_GCASH_CSV)}>
            <IconSparkles size={14} /> Try a sample GCash CSV
          </button>
        </div>

        <label className="field">
          <span>CSV text</span>
          <textarea
            className="csv-textarea"
            rows={4}
            placeholder="Or paste rows here: Date, Description, Debit, Credit or Amount"
            value={csvText}
            onChange={(e) => changeText(e.target.value)}
          />
        </label>

        {preview.problem && (
          <p className="story-pill amber" role="alert" style={{ whiteSpace: 'normal' }}>{preview.problem}</p>
        )}
        {preview.skippedErrors > 0 && (
          <p className="story-pill amber" role="status" style={{ whiteSpace: 'normal' }}>
            {preview.skippedErrors} {preview.skippedErrors === 1 ? 'row' : 'rows'} could not be read and will not be imported
          </p>
        )}

        {preview.rows.length > 0 && (
          <div className="import-preview">
            <div className="import-stats">
              <span className="story-pill green">{preview.newCount} new ready</span>
              {preview.duplicateCount > 0 && (
                <span className="story-pill amber">{preview.duplicateCount} duplicates skipped</span>
              )}
              <span className="story-pill neutral">Format: {PRESETS.find((p) => p.id === preview.detectedPreset)?.label}</span>
            </div>

            <div className="import-list" role="group" aria-label="Rows, with money in and money out">
              {(asksDirection ? preview.rows : preview.rows.slice(0, 8)).map((row) => (
                <div className={`import-row ${row.isDuplicate ? 'dup' : ''}`} key={row.transaction.id}>
                  <div className="import-row-left">
                    <span className="day">{formatDay(row.transaction.date)}</span>
                    <strong>{row.transaction.merchant}</strong>
                  </div>
                  <div className="import-row-right">
                    {asksDirection && <span>{row.transaction.type === 'income' ? 'Money in' : 'Money out'}</span>}
                    <span className={`mono ${row.transaction.type === 'income' ? 'txt-green' : 'txt-coral'}`}>
                      {row.transaction.type === 'income' ? '+' : '−'}
                      {formatMinorUnits(row.transaction.amountMinor, currency)}
                    </span>
                    {row.isDuplicate && <span className="dup-tag">Duplicate</span>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {asksAccount && (
          <label className="field">
            <span>Which account is this statement from?</span>
            <select value={target} onChange={(e) => setPickedAccount(e.target.value)} className="input-pill">
              {!target && <option value="">Choose an account</option>}
              {accountNames.map((name) => <option key={name} value={name}>{accountLabel(name)}</option>)}
            </select>
          </label>
        )}

        {asksDirection ? (
          <div className="import-confirm" role="group" aria-labelledby={questionId}>
            <p id={questionId}><strong>Are money in and money out right?</strong></p>
            <p className="card-sub">If all rows are the wrong way around, press "Swap in and out". If only some rows are wrong, press "Cancel" and put a minus sign on money out in the file.</p>
            {startedSwapped && (
              <p className="story-pill amber" role="status" style={{ whiteSpace: 'normal' }}>
                In and out are swapped here, to match entries you already have.
              </p>
            )}
            {savedOtherWay > 0 ? (
              <p className="story-pill amber" role="alert" style={{ whiteSpace: 'normal' }}>
                {savedOtherWay === 1 ? '1 row matches an entry' : `${savedOtherWay} rows match entries`} you already have, but the other way around. Check that {savedOtherWay === 1 ? 'it is not the same one' : 'they are not the same ones'} before importing.
              </p>
            ) : oneDirection && (
              <p className="story-pill amber" role="alert" style={{ whiteSpace: 'normal' }}>
                Every row is shown as {firstType === 'income' ? 'money in' : 'money out'}.
              </p>
            )}
            <button type="button" className="btn-cta full" disabled={blocked} onClick={handleCommit}>
              {mustPick ? 'Choose the account first' : preview.newCount > 0 ? `Yes, import ${preview.newCount}` : 'Nothing new to import'}
            </button>
            <div className="sheet-row-2">
              <button type="button" className="pill-btn" onClick={() => setSwapChoice(!isSwapped)}>Swap in and out</button>
              <button type="button" className="pill-btn" onClick={onClose}>Cancel</button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            className="btn-cta full"
            disabled={blocked}
            onClick={handleCommit}
          >
            {mustPick ? 'Choose the account first' : preview.newCount > 0
              ? `Import ${preview.newCount} new ${preview.newCount === 1 ? 'entry' : 'entries'}`
              : 'Add a CSV to see a preview'}
          </button>
        )}
      </div>
    </div>
  );
}

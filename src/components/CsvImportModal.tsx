import { useMemo, useState } from 'react';
import { type CsvPreset, parseCsvForImport, SAMPLE_GCASH_CSV } from '../domain/csvImport';
import { formatMinorUnits } from '../domain/money';
import type { CurrencyCode, Transaction } from '../domain/types';
import { IconDownload, IconSparkles, IconUpload } from './Icons';

interface Props {
  currency: CurrencyCode;
  existingTransactions: readonly Transaction[];
  onImport: (newTransactions: Transaction[]) => void;
  onClose: () => void;
}

const PRESETS: { id: CsvPreset; label: string }[] = [
  { id: 'auto', label: 'Auto-Detect' },
  { id: 'gcash', label: 'GCash' },
  { id: 'maya', label: 'Maya' },
  { id: 'bpi', label: 'BPI' },
  { id: 'bdo', label: 'BDO' },
  { id: 'generic', label: 'Any CSV' }
];

export function CsvImportModal({ currency, existingTransactions, onImport, onClose }: Props) {
  const [preset, setPreset] = useState<CsvPreset>('auto');
  const [csvText, setCsvText] = useState('');

  const preview = useMemo(
    () => parseCsvForImport(csvText, preset, currency, existingTransactions),
    [csvText, preset, currency, existingTransactions]
  );

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    file.text().then((txt) => setCsvText(txt));
  }

  function handleCommit() {
    const fresh = preview.rows.filter((r) => !r.isDuplicate).map((r) => r.transaction);
    if (fresh.length === 0) return;
    onImport(fresh);
    onClose();
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet-card import-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Import Statement">
        <div className="sheet-head">
          <div>
            <h3 className="inline-icon-text"><IconDownload size={18} /> Import Bank or Wallet Statement</h3>
            <p className="card-sub">Works offline — duplicates are automatically skipped</p>
          </div>
          <button type="button" className="btn-remove" onClick={onClose}>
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
            <IconUpload size={14} /> Choose CSV File
            <input type="file" accept=".csv,text/csv" onChange={handleFileChange} hidden />
          </label>
          <button type="button" className="pill-btn inline-icon-btn" onClick={() => setCsvText(SAMPLE_GCASH_CSV)}>
            <IconSparkles size={14} /> Try Sample GCash CSV
          </button>
        </div>

        <textarea
          className="csv-textarea"
          rows={4}
          placeholder="Or paste your CSV rows here (Date, Description, Debit, Credit or Amount)..."
          value={csvText}
          onChange={(e) => setCsvText(e.target.value)}
        />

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
              <span className="story-pill neutral">Format: {preview.detectedPreset.toUpperCase()}</span>
            </div>

            <div className="import-list">
              {preview.rows.slice(0, 8).map((row) => (
                <div className={`import-row ${row.isDuplicate ? 'dup' : ''}`} key={row.transaction.id}>
                  <div className="import-row-left">
                    <span className="mono">{row.transaction.date}</span>
                    <strong>{row.transaction.merchant}</strong>
                  </div>
                  <div className="import-row-right">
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

        <button
          type="button"
          className="btn-cta full"
          disabled={preview.newCount === 0}
          onClick={handleCommit}
        >
          {preview.newCount > 0
            ? `Import ${preview.newCount} New ${preview.newCount === 1 ? 'Entry' : 'Entries'}`
            : 'Load a CSV to Preview'}
        </button>
      </div>
    </div>
  );
}

import { useRef } from 'react';
import { formatDay, formatSavedAt } from '../domain/dates';
import { CURRENCIES } from '../domain/money';
import type { DamagedValue, LedgerCopy } from '../storage/db';
import { BackupPicker } from './BackupPicker';

export type StorageTrouble =
  | { kind: 'failed'; backup?: LedgerCopy; damaged?: true; damagedValue?: DamagedValue; choiceFailed?: boolean }
  | { kind: 'conflict'; copies: [LedgerCopy, LedgerCopy]; choiceFailed?: boolean };

interface Props {
  trouble: StorageTrouble;
  busy: boolean;
  onRetry: () => void;
  onOpenBackup: (copy: LedgerCopy) => void;
  onChoose: (chosen: LedgerCopy, other: LedgerCopy) => void;
  onUseOther: (damaged: DamagedValue, good: LedgerCopy) => void;
  onRestoreFile: (file: File) => void;
  restoreError: string | null;
}

function describeCopy(copy: LedgerCopy): string {
  const count = copy.state.transactions.length;
  const inCurrency = copy.state.schemaVersion === 2 ? ` in ${CURRENCIES[copy.state.currency].name}` : '';
  const entries = `${count} ${count === 1 ? 'entry' : 'entries'}${inCurrency}`;
  if (copy.savedAt) return `${entries}, saved ${formatSavedAt(copy.savedAt)}`;
  const latest = copy.state.transactions.map((t) => String(t.date ?? '')).sort().pop();
  return latest ? `${entries}, latest dated ${formatDay(latest)}` : entries;
}

export function StorageProblem({ trouble, busy, onRetry, onOpenBackup, onChoose, onUseOther, onRestoreFile, restoreError }: Props) {
  const pickerRef = useRef<HTMLInputElement>(null);
  const choiceFailed = trouble.choiceFailed && (
    <p className="error-banner" role="alert">
      We couldn't save your choice. Nothing was changed. Please try again.
    </p>
  );

  return (
    <main className="storage-problem">
      <section className="surface-card storage-problem-card">
        {trouble.kind === 'failed' ? (
          <>
            <h1>We couldn't open your records</h1>
            <p>Nothing has been changed or deleted. Please try again. Closing other Pondo tabs can help.</p>
            <button type="button" className="btn-cta full" onClick={onRetry} disabled={busy}>
              Retry
            </button>
            {trouble.backup && (
              <>
                <p className="card-sub">
                  You can also look at the other copy. Changes you make while looking will not be saved.
                </p>
                <button type="button" className="pill-btn full" onClick={() => onOpenBackup(trouble.backup!)}>
                  Look at the other copy ({describeCopy(trouble.backup)})
                </button>
                {trouble.damagedValue && (
                  <>
                    <p className="card-sub">
                      One copy is damaged. If you use the other copy, the damaged one is set aside, not deleted.
                    </p>
                    <button
                      type="button"
                      className="pill-btn full"
                      onClick={() => onUseOther(trouble.damagedValue!, trouble.backup!)}
                      disabled={busy}
                    >
                      Use this copy from now on
                    </button>
                  </>
                )}
              </>
            )}
            {trouble.damaged && (
              <>
                <p className="card-sub">
                  If you saved a copy to a file, you can restore it. The damaged records are kept.
                </p>
                <button type="button" className="pill-btn full" onClick={() => pickerRef.current?.click()} disabled={busy}>
                  Restore a copy
                </button>
                <BackupPicker inputRef={pickerRef} onPick={onRestoreFile} />
                {restoreError && (
                  <p className="error-banner" role="alert">
                    {restoreError}
                  </p>
                )}
              </>
            )}
            {choiceFailed}
          </>
        ) : (
          <>
            <h1>Which copy should we open?</h1>
            <p>We found two different copies of your records. The one you don't pick is kept too.</p>
            {trouble.copies.map((copy, i) => (
              <div key={copy.source} className="storage-problem-copy">
                <p className="card-sub">
                  Copy {i + 1}: {describeCopy(copy)}
                </p>
                <button
                  type="button"
                  className="btn-cta full"
                  onClick={() => onChoose(copy, trouble.copies[1 - i])}
                  disabled={busy}
                >
                  Open copy {i + 1}
                </button>
              </div>
            ))}
            {choiceFailed}
            <button type="button" className="pill-btn full" onClick={onRetry} disabled={busy}>
              Check again
            </button>
          </>
        )}
      </section>
    </main>
  );
}

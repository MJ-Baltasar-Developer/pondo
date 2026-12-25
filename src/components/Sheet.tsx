import { useEffect, useId, useRef } from 'react';

/** A form over the page. */
export function Sheet({ title, submitLabel, error, onSubmit, onClose, children }: {
  title: string;
  submitLabel: string;
  error: string | null;
  onSubmit: () => void;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const titleId = useId();
  const cardRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    cardRef.current?.querySelector<HTMLElement>('.acct-options button, input, select')?.focus();
    // Capture phase, so that no app shortcut (such as "N") acts behind the form.
    const onKeyDown = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === 'Escape') {
        onCloseRef.current();
      } else if (e.key === 'Tab') {
        const stops = [...cardRef.current!.querySelectorAll<HTMLElement>('button, input, select')];
        const edge = e.shiftKey ? stops[0] : stops[stops.length - 1];
        if (document.activeElement !== edge && cardRef.current!.contains(document.activeElement)) return;
        e.preventDefault();
        (e.shiftKey ? stops[stops.length - 1] : stops[0]).focus();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div ref={cardRef} className="sheet-card" role="dialog" aria-modal="true" aria-labelledby={titleId} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h3 id={titleId}>{title}</h3>
          <button type="button" className="btn-remove" aria-label="Close" onClick={onClose}>&times;</button>
        </div>
        <form
          className="sheet-form"
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit();
          }}
        >
          {children}
          {error && <p className="error-banner" role="alert">{error}</p>}
          <button type="submit" className="btn-cta full">{submitLabel}</button>
        </form>
      </div>
    </div>
  );
}

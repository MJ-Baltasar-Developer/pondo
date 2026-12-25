import { useEffect, useRef, useState } from 'react';

const DURATION_MS = 10_000;

interface Props {
  /** Changes with every deletion; `null` shows nothing. */
  entryId: string | null;
  message: string;
  onUndo: () => void;
  onClose: () => void;
}

export function UndoToast({ entryId, message, onUndo, onClose }: Props) {
  // The live region stays on the page, so that screen readers announce what appears in it.
  return (
    <div role="status">
      {entryId !== null && <Message key={entryId} message={message} onUndo={onUndo} onClose={onClose} />}
    </div>
  );
}

function Message({ message, onUndo, onClose }: Omit<Props, 'entryId'>) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const remaining = useRef(DURATION_MS);
  const paused = hovered || focused;

  useEffect(() => {
    if (paused) return;
    const started = Date.now();
    const timer = setTimeout(onClose, remaining.current);
    return () => {
      clearTimeout(timer);
      remaining.current -= Date.now() - started;
    };
  }, [paused]);

  return (
    <div
      className="undo-toast"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
    >
      <span>{message}</span>
      <button type="button" className="pill-btn" onClick={onUndo}>
        Undo
      </button>
    </div>
  );
}

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import pondoLogo from '../assets/pondo-logo.svg';

type Tab = 'overview' | 'calendar' | 'insights' | 'envelopes' | 'ledger';

interface Props {
  onClose: () => void;
  /** Opens the page, and the form, that a step talks about. */
  onShow: (tab: Tab, form?: 'account' | 'entry') => void;
}

interface Step {
  /** Of the seven parts people see counted. */
  part: number;
  tab: Tab;
  form?: 'account' | 'entry';
  /** The `data-tour` name of what to point at. Without one, the note stands in the middle. */
  target?: string;
  /** The person taps the real button to go on. Otherwise the note has "Next". */
  tap?: boolean;
  title: string;
  body: string;
}

const PARTS = 7;

const STEPS: Step[] = [
  { part: 1, tab: 'overview', target: 'total', title: 'This is what you have', body: 'All your money added up. When you add accounts, each one gets its own card here, and you can swipe between them.' },
  { part: 2, tab: 'overview', target: 'add-account', tap: true, title: 'Tell Pondo where your money is', body: 'Tap here to add GCash, a bank or your cash.' },
  { part: 2, tab: 'overview', form: 'account', target: 'form', title: 'Add an account', body: 'Choose one and type how much is in it now. Pondo never connects to GCash or a bank.' },
  { part: 3, tab: 'overview', target: 'add-entry', tap: true, title: 'Write down money in or out', body: 'You will use this button the most. Tap it.' },
  { part: 3, tab: 'overview', form: 'entry', target: 'form', title: 'Add an entry', body: 'Choose money out or money in, type the amount, then pick a bucket and the account you used. "Save entry" keeps it.' },
  { part: 4, tab: 'overview', target: 'open-calendar', tap: true, title: 'Bills and paydays', body: 'Tap Calendar.' },
  { part: 4, tab: 'calendar', target: 'calendar', title: 'Calendar', body: 'Tap a day to see its bills, or to schedule one for every month. When you pay it, use "Add to history".' },
  { part: 5, tab: 'calendar', target: 'open-insights', tap: true, title: 'Where did the money go?', body: 'Tap Charts.' },
  { part: 5, tab: 'insights', target: 'charts', title: 'Charts', body: 'See what came in, what went out, and which buckets took the most this month.' },
  { part: 6, tab: 'insights', target: 'open-envelopes', tap: true, title: 'Set limits', body: 'Tap Buckets.' },
  { part: 6, tab: 'envelopes', target: 'buckets', title: 'Buckets', body: 'A bucket is a limit for one thing, such as food or bills. Tap a limit to change it. The bar shows how much is used.' },
  { part: 7, tab: 'envelopes', target: 'open-ledger', tap: true, title: 'Everything you added', body: 'Tap History.' },
  { part: 7, tab: 'ledger', target: 'records', title: 'History', body: 'Every entry is on this page. Down here you can import a statement, change the currency, and save a copy. Save one now and then, so you do not lose your records.' },
  { part: 7, tab: 'overview', title: 'You are ready', body: 'Start with one account, or the last thing you paid. You can open this tour again with "Guided tour".' }
];

interface Box { top: number; left: number; width: number; height: number }

const GAP = 12;
const EDGE = 12;
/** How long a page may take to show what a step points at. */
const WAIT_MS = 700;

/** The one people can see: both menus are in the page, and the card row has copies. */
function findTarget(name: string | undefined): HTMLElement | null {
  if (!name) return null;
  const query = name === 'form' ? '.sheet-card' : `[data-tour="${name}"]`;
  return [...document.querySelectorAll<HTMLElement>(query)].find((el) => {
    const { width, height } = el.getBoundingClientRect();
    return width > 0 && height > 0 && !el.closest('[inert]');
  }) ?? null;
}

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Points at the real buttons, one at a time. Only the button that is asked for can be used. */
export function TutorialOverlay({ onClose, onShow }: Props) {
  const [index, setIndex] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const [missing, setMissing] = useState(false);
  const [noteSize, setNoteSize] = useState({ width: 0, height: 0 });
  const noteRef = useRef<HTMLDivElement>(null);
  const targetRef = useRef<HTMLElement | null>(null);
  const step = STEPS[index];
  const isLast = index === STEPS.length - 1;
  const waitsForTap = !!step.tap && !missing;

  function go(to: number) {
    if (to >= STEPS.length) return onClose();
    onShow(STEPS[to].tab, STEPS[to].form);
    setMissing(false);
    setBox(null);
    targetRef.current = null;
    setIndex(to);
  }

  const latest = useRef({ go, onClose, index, waitsForTap });
  latest.current = { go, onClose, index, waitsForTap };

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    onShow(STEPS[0].tab);
    return () => {
      if (opener?.isConnected && opener !== document.body) opener.focus({ preventScroll: true });
    };
  }, []);

  // Follows the target while pages open, scroll and change size.
  useEffect(() => {
    const since = performance.now();
    let frame = 0;
    let shown = '';
    const follow = () => {
      const target = findTarget(step.target);
      if (target && target !== targetRef.current) {
        const { height } = target.getBoundingClientRect();
        // Something tall is shown from its top, so that its start is always in view.
        target.scrollIntoView?.({ block: height > window.innerHeight * 0.5 ? 'start' : 'center', inline: 'nearest', behavior: 'instant' });
      }
      targetRef.current = target;
      if (target) {
        const { top, left, width, height } = target.getBoundingClientRect();
        const now = [top, left, width, height].join();
        if (now !== shown) setBox({ top, left, width, height });
        shown = now;
        setMissing(false);
      } else if (!step.target || performance.now() - since > WAIT_MS) {
        shown = '';
        setBox(null);
        setMissing(true);
      }
      measureNote();
      frame = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(frame);
  }, [index]);

  // Its size also changes when the typeface arrives.
  function measureNote() {
    const { offsetWidth: width = 0, offsetHeight: height = 0 } = noteRef.current ?? {};
    setNoteSize((was) => (was.width === width && was.height === height ? was : { width, height }));
  }
  useLayoutEffect(measureNote, [index, missing]);

  // A form takes the focus when it opens. The tour takes it back, so that nothing is typed there.
  useEffect(() => {
    noteRef.current?.focus({ preventScroll: true });
  }, [index]);

  useEffect(() => {
    const isOurs = (el: EventTarget | null) =>
      el instanceof Node &&
      (!!noteRef.current?.contains(el) || (latest.current.waitsForTap && !!targetRef.current?.contains(el)));

    const onClick = (e: MouseEvent) => {
      if (!isOurs(e.target)) {
        e.preventDefault();
        e.stopPropagation();
      } else if (!noteRef.current?.contains(e.target as Node)) {
        // After the button did its own work.
        setTimeout(() => latest.current.go(latest.current.index + 1));
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      // Before the forms and the shortcuts of the app, which would act behind the tour.
      e.stopImmediatePropagation();
      if (e.key === 'Escape') {
        latest.current.onClose();
      } else if (e.key === 'Tab') {
        e.preventDefault();
        const stops = [...(noteRef.current?.querySelectorAll<HTMLElement>('button') ?? [])];
        if (latest.current.waitsForTap && targetRef.current) stops.unshift(targetRef.current);
        const at = stops.indexOf(document.activeElement as HTMLElement);
        const next = at < 0 ? (e.shiftKey ? stops.length - 1 : 0) : (at + (e.shiftKey ? -1 : 1) + stops.length) % stops.length;
        stops[next]?.focus();
      } else if (!isOurs(document.activeElement)) {
        e.preventDefault();
      }
    };
    const onFocus = (e: FocusEvent) => {
      if (!isOurs(e.target)) noteRef.current?.focus({ preventScroll: true });
    };
    window.addEventListener('click', onClick, true);
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('focusin', onFocus, true);
    return () => {
      window.removeEventListener('click', onClick, true);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('focusin', onFocus, true);
    };
  }, []);

  const place = notePlace(box, noteSize);
  const ring = box && { top: box.top - 6, left: box.left - 6, width: box.width + 12, height: box.height + 12 };

  return createPortal(
    <div className={`tour ${calm() ? 'still' : ''}`}>
      {ring ? (
        <>
          {/* Four sides, so that the button in the middle can really be tapped. */}
          <div className="tour-shade" style={{ top: 0, left: 0, right: 0, height: Math.max(0, ring.top) }} />
          <div className="tour-shade" style={{ top: ring.top + ring.height, left: 0, right: 0, bottom: 0 }} />
          <div className="tour-shade" style={{ top: ring.top, left: 0, width: Math.max(0, ring.left), height: ring.height }} />
          <div className="tour-shade" style={{ top: ring.top, left: ring.left + ring.width, right: 0, height: ring.height }} />
          <div className={`tour-ring ${waitsForTap ? 'tap' : ''}`} style={ring} />
        </>
      ) : (
        <div className="tour-shade" style={{ inset: 0 }} />
      )}
      <div
        ref={noteRef}
        className="tour-note"
        role="dialog"
        aria-label="Guided tour"
        aria-describedby="tour-text"
        tabIndex={-1}
        style={place ?? { top: '50%', left: '50%', transform: 'translate(-50%, -50%)' }}
      >
        <div className="tour-head">
          {(index === 0 || isLast) && <img src={pondoLogo} alt="" />}
          <div>
            <span className="viz-kicker">Part {step.part} of {PARTS}</span>
            <h3>{step.title}</h3>
          </div>
        </div>
        <p id="tour-text">{step.body}</p>
        <div className="tour-actions">
          {!isLast && <button type="button" className="tour-skip" onClick={onClose}>Skip</button>}
          {index > 0 && <button type="button" className="pill-btn" onClick={() => go(index - 1)}>Back</button>}
          {!waitsForTap && (
            <button type="button" className="btn-cta sm" onClick={() => go(index + 1)}>
              {isLast ? 'Start using Pondo' : 'Next'}
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

/** Below what it points at, or above, or else over the end with the most room. */
function notePlace(box: Box | null, note: { width: number; height: number }): React.CSSProperties | null {
  if (!box) return null;
  const { innerWidth, innerHeight } = window;
  const left = Math.max(EDGE, Math.min(box.left + box.width / 2 - note.width / 2, innerWidth - note.width - EDGE));
  const below = box.top + box.height + 6 + GAP;
  const above = box.top - 6 - GAP - note.height;
  if (below + note.height <= innerHeight - EDGE) return { top: below, left };
  if (above >= EDGE) return { top: above, left };
  const right = box.left + box.width + 6 + GAP;
  if (right + note.width <= innerWidth - EDGE) return { top: Math.max(EDGE, Math.min(box.top, innerHeight - note.height - EDGE)), left: right };
  // Taller than the screen: its start, with the heading, stays in view.
  const bottom = box.top + box.height;
  const atTop = bottom <= innerHeight && box.top > innerHeight - bottom;
  return { top: atTop ? EDGE : innerHeight - note.height - EDGE, left };
}

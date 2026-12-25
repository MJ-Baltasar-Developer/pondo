import { useEffect, useLayoutEffect, useRef } from 'react';
import { IconLeft, IconRight } from './Icons';

export interface AccountCard {
  /** An account id, or '' for the total. */
  id: string;
  label: string;
  color: string;
  content: React.ReactNode;
  /** The name the guided tour finds this card by. */
  tour?: string;
}

interface Props {
  /** The total first. */
  cards: readonly AccountCard[];
  /** Called with the id of the card in the middle. */
  onShow: (id: string) => void;
}

/** How many copies stand at each end, so that the row goes around without a visible seam. */
const COPIES = 3;
const DOTS = 7;

/**
 * "What you have" as a row of cards. The one in the middle is full size and its neighbours are smaller,
 * following the finger. The row scrolls natively; sizes and dots are set directly on the elements,
 * because a React render for every frame would stutter.
 */
export function AccountCards({ cards, onShow }: Props) {
  const rowRef = useRef<HTMLDivElement>(null);
  const dotsRef = useRef<HTMLDivElement>(null);
  const shownRef = useRef('');
  const onShowRef = useRef(onShow);
  onShowRef.current = onShow;

  const count = cards.length;
  const loops = count > 1;
  const slides = loops
    ? Array.from({ length: count + COPIES * 2 }, (_, i) => ({
        card: cards[(((i - COPIES) % count) + count) % count],
        copy: i < COPIES || i >= count + COPIES
      }))
    : cards.map((card) => ({ card, copy: false }));

  const slideAt = (i: number) => rowRef.current!.children[i] as HTMLElement;
  /** Nothing to turn: one card, or a wide window where two cards fit side by side. */
  const isStill = () => {
    const row = rowRef.current;
    // The copies come first. When styles hide them, there is nothing to turn, whatever the widths say.
    return !row || row.scrollWidth <= row.clientWidth + 1 || slideAt(0).offsetWidth === 0;
  };
  const leftOf = (i: number) => {
    const row = rowRef.current!;
    const slide = slideAt(i);
    return slide.offsetLeft - row.offsetLeft - (row.clientWidth - slide.offsetWidth) / 2;
  };
  /** Where the row stands, in cards: 4.5 is halfway between the fifth and the sixth. */
  const position = () => (rowRef.current!.scrollLeft - leftOf(0)) / (leftOf(1) - leftOf(0));
  const nearest = () => Math.min(slides.length - 1, Math.max(0, Math.round(position())));
  const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function goTo(i: number, smooth = false) {
    rowRef.current!.scrollTo({ left: leftOf(i), behavior: smooth && !calm() ? 'smooth' : 'instant' });
  }

  function show(id: string) {
    if (shownRef.current === id) return;
    shownRef.current = id;
    onShowRef.current(id);
  }

  function paint() {
    const row = rowRef.current;
    if (!row) return;
    if (isStill()) {
      for (const slide of row.children) {
        slide.setAttribute('data-middle', '');
        (slide.firstElementChild as HTMLElement).style.cssText = '';
      }
      return show('');
    }
    const at = position();
    const middle = nearest();
    const still = calm();
    [...row.children].forEach((slide, i) => {
      const away = i - at;
      const near = Math.min(1, Math.abs(away));
      const t = near * near * (3 - 2 * near);
      const size = 1 - 0.12 * t;
      // Pulled inwards by what it lost in width, so the gap between cards stays the same.
      const pull = (-Math.sign(away) * (slide as HTMLElement).offsetWidth * (1 - size)) / 2;
      const face = slide.firstElementChild as HTMLElement;
      face.style.transform = still ? '' : `translateX(${pull}px) scale(${size})`;
      face.style.opacity = String(1 - 0.3 * t);
      slide.toggleAttribute('data-middle', i === middle);
    });
    const reach = Math.min(2, Math.max(1, Math.floor((count - 1) / 2)));
    [...(dotsRef.current?.children ?? [])].forEach((dot, i) => {
      const away = i - (DOTS - 1) / 2 - (at - middle);
      const near = Math.min(1, Math.abs(away));
      const width = 22 - 14 * near;
      Object.assign((dot as HTMLElement).style, {
        width: `${width}px`,
        transform: `translateX(${away * 15 + Math.sign(away) * 7 * near - width / 2}px)`,
        opacity: String(Math.max(0, Math.min(1, reach + 1 - Math.abs(away))) * (1 - 0.65 * near))
      });
    });
    show(slides[middle].card.id);
  }

  /** Once the row rests on a copy, it jumps to the same real card. */
  function settle() {
    if (!rowRef.current || isStill()) return paint();
    const middle = nearest();
    if (slides[middle].copy) goTo(slides.findIndex((s) => !s.copy && s.card.id === slides[middle].card.id));
    paint();
  }

  function turn(by: number) {
    if (isStill()) return;
    settle();
    goTo(nearest() + by, true);
  }

  // The newest functions, for listeners that are attached once.
  const latest = useRef({ paint, settle });
  latest.current = { paint, settle };

  const ids = cards.map((c) => c.id).join('|');
  useLayoutEffect(() => {
    // Stays on the same card when accounts are added or removed, or goes back to the total.
    if (!isStill()) {
      const wanted = (id: string) => slides.findIndex((s) => !s.copy && s.card.id === id);
      const same = wanted(shownRef.current);
      goTo(same >= 0 ? same : wanted(''));
    }
    paint();
  }, [ids]);

  useEffect(() => {
    const row = rowRef.current!;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const hasScrollEnd = 'onscrollend' in window;
    const onScroll = () => {
      latest.current.paint();
      if (hasScrollEnd) return;
      clearTimeout(timer);
      timer = setTimeout(() => latest.current.settle(), 160);
    };
    const onSettle = () => latest.current.settle();
    row.addEventListener('scroll', onScroll, { passive: true });
    row.addEventListener('scrollend', onSettle);
    return () => {
      clearTimeout(timer);
      row.removeEventListener('scroll', onScroll);
      row.removeEventListener('scrollend', onSettle);
    };
  }, []);

  // A new width keeps the same card in the middle.
  useEffect(() => {
    const onResize = () => {
      const i = slides.findIndex((s) => !s.copy && s.card.id === shownRef.current);
      if (!isStill() && i >= 0) goTo(i);
      paint();
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [ids]);

  // Leaving Home forgets the card.
  useEffect(() => () => onShowRef.current(''), []);

  /** A mouse cannot swipe, so a click on a side card brings it to the middle. */
  function handleClick(e: React.MouseEvent) {
    if (e.detail === 0 || isStill()) return; // 0: a key press on a button
    const i = [...rowRef.current!.children].findIndex((slide) => {
      const box = slide.firstElementChild!.getBoundingClientRect();
      return e.clientX >= box.left && e.clientX <= box.right;
    });
    if (i >= 0 && i !== nearest()) goTo(i, true);
  }

  return (
    <section className={`acct ${count === 1 ? 'one' : count === 2 ? 'two' : ''}`} aria-label="What you have">
      <div className="acct-row" ref={rowRef} onClick={handleClick}>
        {slides.map(({ card, copy }, i) => (
          <div
            key={copy ? `copy-${i}` : card.id}
            className={`acct-slide ${copy ? 'copy' : ''}`}
            style={{ '--acct': card.color } as React.CSSProperties}
            {...(copy ? { inert: true, 'aria-hidden': true } : { role: 'group', 'aria-label': card.label })}
          >
            <div className="surface-card acct-face" data-tour={copy ? undefined : card.tour}>{card.content}</div>
          </div>
        ))}
      </div>
      {loops && (
        <div className="acct-turn">
          <button type="button" aria-label="Previous account" onClick={() => turn(-1)}>
            <IconLeft size={20} />
          </button>
          <div className="acct-dots" ref={dotsRef} aria-hidden="true">
            {Array.from({ length: DOTS }, (_, i) => <i key={i} />)}
          </div>
          <button type="button" aria-label="Next account" onClick={() => turn(1)}>
            <IconRight size={20} />
          </button>
        </div>
      )}
    </section>
  );
}

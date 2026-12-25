import { useEffect } from 'react';

/** Longer than the animation, for a browser that never says it ended. */
const LIMIT_MS = 1600;

/** The coin drops into the capybara while the records load behind it. A tap or a key skips it. */
export function OpeningAnimation({ onDone }: { onDone: () => void }) {
  useEffect(() => {
    const timer = setTimeout(onDone, LIMIT_MS);
    window.addEventListener('keydown', onDone);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', onDone);
    };
  }, []);

  return (
    <div
      className="opening"
      aria-hidden="true"
      onClick={onDone}
      onAnimationEnd={(e) => e.target === e.currentTarget && onDone()}
    >
      {/* The logo's own shapes. The coin is cut off at the slot, so it goes into the back. */}
      <svg viewBox="0 0 200 200">
        <clipPath id="opening-slot"><rect x="-200" y="-600" width="600" height="674" /></clipPath>
        <g className="opening-capybara">
          <path d="M66 150v16a5 5 0 0 0 5 5h15a5 5 0 0 0 5-5v-12h48v12a5 5 0 0 0 5 5h15a5 5 0 0 0 5-5v-22c8-7 12-17 12-29 0-24-17-41-42-41h-32c-3-9-10-12-17-10-4 1-6 5-6 9H48c-15 0-25 10-25 25v13c0 13 9 21 22 21h12c1 5 4 9 9 13z" fill="#D08A54" />
          <path d="M112 74h42" stroke="#0A5C36" strokeWidth="7" strokeLinecap="round" />
          <path d="M58 91c4 4 10 4 14 0" fill="none" stroke="#0A2E1D" strokeWidth="5" strokeLinecap="round" />
          <path d="M34 88v7" stroke="#0A2E1D" strokeWidth="6" strokeLinecap="round" />
        </g>
        <g clipPath="url(#opening-slot)">
          <g className="opening-coin">
            <circle cx="133" cy="60" r="23" fill="#FFC52E" />
            <path d="M127 73V48h8a7.5 7.5 0 0 1 0 15h-8M122 53h24M122 58h24" fill="none" stroke="#0A5C36" strokeWidth="4" />
          </g>
        </g>
      </svg>
    </div>
  );
}

import { useState } from 'react';
import App from './App';
import { OpeningAnimation } from './components/OpeningAnimation';

function shouldPlay(): boolean {
  if (/^\/(download|landing)/.test(window.location.pathname)) return false;
  return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** The app, with the opening on top once each time Pondo is opened. */
export function Root() {
  const [opening, setOpening] = useState(shouldPlay);
  return (
    <>
      <App onProblem={() => setOpening(false)} />
      {opening && <OpeningAnimation onDone={() => setOpening(false)} />}
    </>
  );
}

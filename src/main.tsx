import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { Root } from './Root';
import { setUpOfflineCache } from './offlineCache';

if (import.meta.env.PROD) {
  // Without it, Pondo still works. It only does not open offline in a browser.
  window.addEventListener('load', () => void setUpOfflineCache().catch(() => {}));
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>
);

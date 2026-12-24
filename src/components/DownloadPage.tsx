import { useEffect } from 'react';

/** The one download page, published from landing/index.html. */
export const DOWNLOAD_PAGE = 'https://mj-baltasar-developer.github.io/pondo/';

export function DownloadPage({ go = (url: string) => window.location.replace(url) }) {
  useEffect(() => go(DOWNLOAD_PAGE), [go]);
  return (
    <main className="storage-problem">
      <p>
        <a href={DOWNLOAD_PAGE}>Open the Pondo download page</a>
      </p>
    </main>
  );
}

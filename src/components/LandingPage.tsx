import pondoLogo from '../assets/pondo-logo.png';
import {
  IconArrowRight,
  IconBuckets,
  IconCalendar,
  IconCharts,
  IconCheck,
  IconDownload,
  IconMonitor,
  IconMoon,
  IconPhone,
  IconShield,
  IconSparkles,
  IconSun
} from './Icons';
import { Pondo3DShowcase } from './Pondo3DShowcase';

interface Props {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onLaunchDesktop: () => void;
  onLaunchMobile: () => void;
  onInstallDesktop: () => void;
  onInstallPhone: () => void;
}

export function LandingPage({
  theme,
  onToggleTheme,
  onLaunchDesktop,
  onLaunchMobile,
  onInstallDesktop,
  onInstallPhone
}: Props) {
  return (
    <div className="page-canvas landing-page">
      <div className="ambient-blobs" aria-hidden="true">
        <span className="blob b1" />
        <span className="blob b2" />
        <span className="blob b3" />
      </div>

      <div className="landing-shell">
        {/* Top Nav */}
        <header className="landing-nav">
          <div className="rail-brand">
            <img src={pondoLogo} alt="Pondo logo" className="app-logo-img" />
            <div>
              <strong>Pondo</strong>
              <span className="rail-sub">by MJ-Baltasar-Developer</span>
            </div>
          </div>

          <div className="topbar-controls">
            <button type="button" className="pill-btn theme-btn inline-icon-btn" onClick={onToggleTheme}>
              {theme === 'light' ? <><IconMoon size={14} /> Dark</> : <><IconSun size={14} /> Light</>}
            </button>
            <button type="button" className="btn-cta sm inline-icon-btn" onClick={onLaunchDesktop}>
              Open Pondo <IconArrowRight size={14} />
            </button>
          </div>
        </header>

        {/* Split 3D Hero Section (BrannyGoose-inspired product showcase) */}
        <section className="landing-hero-split">
          <div className="landing-hero-copy">
            <span className="offline-chip inline-icon-text">
              <IconShield size={13} /> 100% Offline &bull; Zero Subscriptions &bull; Zero Cloud
            </span>
            <h1 className="landing-title">
              Your money, calm and clear — right on your phone and PC.
            </h1>
            <p className="landing-lead">
              <strong>Pondo</strong> is a private, offline-first personal &amp; family money app inspired by{' '}
              <em>BrannyGoose</em>. Track GCash, Maya, BPI, BDO, and Cash with visual diagrams, bill reminders,
              and an offline money helper — without ever uploading your financial life to a server.
            </p>

            <div className="landing-ctas">
              <button type="button" className="btn-cta inline-icon-btn" onClick={onInstallPhone}>
                <IconPhone size={16} /> Download for Phone (iOS &amp; Android)
              </button>
              <button type="button" className="btn-cta desktop-cta inline-icon-btn" onClick={onInstallDesktop}>
                <IconMonitor size={16} /> Download for Desktop (PC / Mac)
              </button>
            </div>
            <div className="landing-preview-links">
              <button type="button" className="pill-btn sm-pill inline-icon-btn" onClick={onLaunchDesktop}>
                <IconMonitor size={14} /> Preview Desktop
              </button>
              <button type="button" className="pill-btn sm-pill inline-icon-btn" onClick={onLaunchMobile}>
                <IconPhone size={14} /> Preview Phone
              </button>
            </div>
          </div>

          <Pondo3DShowcase theme={theme} />
        </section>

        {/* Feature Bento Grid */}
        <section className="landing-bento">
          <article className="hub-card tone-blue">
            <IconCharts size={22} />
            <h3>Visual-First Diagrams</h3>
            <p>
              Money River flow, interactive Spending Donut, 30-day Daily Money Pulse, and an interactive
              Rainy-Day Battery designed for everyday clarity.
            </p>
          </article>

          <article className="hub-card tone-amber">
            <IconCalendar size={22} />
            <h3>Bills &amp; Payday Calendar</h3>
            <p>
              See exactly when Meralco, internet, or paydays arrive — and log any due bill into your
              ledger with a single tap.
            </p>
          </article>

          <article className="hub-card tone-green">
            <IconBuckets size={22} />
            <h3>PH Wallets &amp; CSV Import</h3>
            <p>
              Built for PHP (₱) with GCash, Maya, BPI, and BDO presets plus automatic duplicate skipping
              when importing monthly statements.
            </p>
          </article>

          <article className="hub-card tone-purple">
            <IconSparkles size={22} />
            <h3>BrannyGoose Offline Helper</h3>
            <p>
              Type expenses like a text (&ldquo;Paid Meralco 3,250 via GCash&rdquo;) or ask questions
              privately — works 100% offline with optional local Ollama support.
            </p>
          </article>
        </section>

        {/* Download & Install Matrix */}
        <section className="surface-card landing-install-box">
          <div className="card-head">
            <div>
              <span className="viz-kicker">GET PONDO ON EVERY DEVICE</span>
              <h2>Install in 10 Seconds — No App Store Needed</h2>
            </div>
            <div className="cal-day-actions">
              <button type="button" className="btn-cta sm inline-icon-btn" onClick={onInstallPhone}>
                <IconDownload size={14} /> Phone App
              </button>
              <button type="button" className="pill-btn inline-icon-btn" onClick={onInstallDesktop}>
                <IconDownload size={14} /> Desktop App
              </button>
            </div>
          </div>

          <div className="install-cards-3">
            <div className="install-tile">
              <strong className="inline-icon-text"><IconPhone size={16} /> Android / Chrome</strong>
              <p>Open <code>/app</code>, tap the browser menu, and pick <strong>Install App</strong>.</p>
            </div>
            <div className="install-tile">
              <strong className="inline-icon-text"><IconPhone size={16} /> iPhone / iPad (Safari)</strong>
              <p>Open <code>/app</code>, tap <strong>Share</strong>, then tap <strong>Add to Home Screen</strong>.</p>
            </div>
            <div className="install-tile">
              <strong className="inline-icon-text"><IconMonitor size={16} /> Windows / Mac / Linux</strong>
              <p>Click the <strong>Install icon</strong> in Chrome or Edge to pin Pondo as a standalone desktop app.</p>
            </div>
          </div>

          <div className="trust-strip">
            <span className="inline-icon-text"><IconCheck size={14} /> Exact integer centavo math</span>
            <span className="inline-icon-text"><IconCheck size={14} /> 100% local IndexedDB storage</span>
            <span className="inline-icon-text"><IconCheck size={14} /> One-click JSON backup &amp; restore</span>
          </div>
        </section>

        <footer className="landing-footer">
          <span>Pondo — Built with BrannyGoose offline-first DNA by MJ-Baltasar-Developer</span>
        </footer>
      </div>
    </div>
  );
}

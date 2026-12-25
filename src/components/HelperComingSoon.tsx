import pondoLogo from '../assets/pondo-logo.svg';

/** Shown instead of LocalHelperView until Helper is good enough. To open it again, App shows that view here. */
export function HelperComingSoon() {
  return (
    <section className="surface-card coming-soon">
      <img src={pondoLogo} alt="" className="tutorial-mascot" />
      <h2>Helper is coming soon</h2>
      <p className="viz-story">We are still working on it, so it is closed for now. To add something, use "Add entry".</p>
    </section>
  );
}

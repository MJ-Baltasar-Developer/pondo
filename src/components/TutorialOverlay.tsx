import { useState } from 'react';
import pondoLogo from '../assets/pondo-logo.png';
import { IconArrowRight, IconBuckets, IconCalendar, IconCharts, IconCheck, IconSparkles } from './Icons';

interface Props {
  onClose: () => void;
  onJumpTab: (tab: 'overview' | 'calendar' | 'insights' | 'envelopes' | 'ledger' | 'helper') => void;
}

const STEPS = [
  {
    kicker: 'STEP 1 OF 4 // WELCOME',
    title: 'Meet Pondo, your calm offline money helper',
    body: 'Everything you log stays 100% private on your phone or PC — no accounts, no cloud tracking, and zero subscriptions.',
    tip: 'Use Save a Copy in History anytime to move your data between your phone and laptop.',
    tab: 'overview' as const
  },
  {
    kicker: 'STEP 2 OF 4 // VISUAL CLARITY',
    title: 'See where your money goes at a glance',
    body: 'Open Charts to watch your Money River, Spending Donut, 30-day Daily Money Pulse, and Rainy-Day Battery update live.',
    tip: 'Try the "What if I trim monthly needs?" slider on the Rainy-Day Battery to see how saving grows your cushion.',
    tab: 'insights' as const
  },
  {
    kicker: 'STEP 3 OF 4 // BILLS & BUCKETS',
    title: 'Never miss a bill or overspend a bucket',
    body: 'Use Calendar to schedule recurring bills and paydays (and tap Log when paid), and Buckets to set custom monthly spending limits.',
    tip: 'You can tap any bucket limit to edit it inline, or create your own custom buckets.',
    tab: 'calendar' as const
  },
  {
    kicker: 'STEP 4 OF 4 // QUICK ENTRY & HELPER',
    title: 'Log in 5 seconds — or type it like a text',
    body: 'Tap + Add Entry anywhere, import GCash/Maya/BPI/BDO CSV statements in History, or visit Helper to type "Paid Meralco 3,250 via GCash".',
    tip: 'You can replay this guide anytime from the Guide button.',
    tab: 'helper' as const
  }
];

export function TutorialOverlay({ onClose, onJumpTab }: Props) {
  const [stepIdx, setStepIdx] = useState(0);
  const step = STEPS[stepIdx];
  const isLast = stepIdx === STEPS.length - 1;

  function handleNext() {
    if (isLast) {
      onClose();
      return;
    }
    const next = stepIdx + 1;
    setStepIdx(next);
    onJumpTab(STEPS[next].tab);
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div
        className="sheet-card tutorial-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Pondo Guided Tutorial"
      >
        <div className="tutorial-top">
          <img src={pondoLogo} alt="Pondo mascot helper" className="tutorial-mascot" />
          <div>
            <span className="viz-kicker">{step.kicker}</span>
            <h3>{step.title}</h3>
          </div>
          <button type="button" className="btn-remove" onClick={onClose} aria-label="Skip tutorial">
            &times;
          </button>
        </div>

        <p className="tutorial-body">{step.body}</p>

        <div className="tutorial-tip">
          <span className="tutorial-tip-icon">
            {stepIdx === 0 && <IconSparkles size={16} />}
            {stepIdx === 1 && <IconCharts size={16} />}
            {stepIdx === 2 && <IconCalendar size={16} />}
            {stepIdx === 3 && <IconBuckets size={16} />}
          </span>
          <span>{step.tip}</span>
        </div>

        <div className="tutorial-dots" aria-hidden="true">
          {STEPS.map((_, idx) => (
            <button
              key={idx}
              type="button"
              className={`tut-dot ${idx === stepIdx ? 'active' : ''}`}
              onClick={() => {
                setStepIdx(idx);
                onJumpTab(STEPS[idx].tab);
              }}
            />
          ))}
        </div>

        <div className="tutorial-actions">
          <button type="button" className="pill-btn" onClick={onClose}>
            Skip
          </button>
          <button type="button" className="btn-cta sm inline-icon-btn" onClick={handleNext}>
            {isLast ? (
              <>
                <IconCheck size={14} /> Start Using Pondo
              </>
            ) : (
              <>
                Next Tip <IconArrowRight size={14} />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

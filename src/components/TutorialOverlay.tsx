import { useState } from 'react';
import pondoLogo from '../assets/pondo-logo.svg';
import { IconArrowRight, IconBuckets, IconCalendar, IconCharts, IconCheck, IconSparkles } from './Icons';

interface Props {
  onClose: () => void;
  onJumpTab: (tab: 'overview' | 'accounts' | 'calendar' | 'insights' | 'envelopes' | 'ledger' | 'helper') => void;
}

const STEPS = [
  {
    kicker: 'Step 1 of 4',
    title: 'Meet Pondo, your calm offline money helper',
    body: 'What you add stays on your phone or computer. There is no sign-up, no cloud and no subscription.',
    tip: 'Use "Save a copy" in History anytime to move your data between your phone and laptop.',
    tab: 'overview' as const
  },
  {
    kicker: 'Step 2 of 4',
    title: 'See what you have, and where it goes',
    body: 'On Home, add your GCash, bank and cash with the amount in each, then turn the cards to see one at a time. Charts shows where the money goes.',
    tip: 'Moved money between two accounts? Use "Move money", so it does not count as spending.',
    tab: 'overview' as const
  },
  {
    kicker: 'Step 3 of 4',
    title: 'Never miss a bill or overspend a bucket',
    body: 'Use Calendar, the icon at the top or in the side menu, to schedule monthly bills and paydays (tap "Add to history" when one happens), and Buckets to set monthly limits.',
    tip: 'You can tap any bucket limit to change it, or create your own buckets.',
    tab: 'calendar' as const
  },
  {
    kicker: 'Step 4 of 4',
    title: 'Add an entry, or type it like a text',
    body: 'Tap + or "Add entry" on any page, import GCash, Maya, BPI or BDO CSV statements in History, or open Helper and type "Paid Meralco 3,250 via GCash".',
    tip: 'You can replay this guide anytime with "Guided tour".',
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
        aria-label="Guided tour"
      >
        <div className="tutorial-top">
          <img src={pondoLogo} alt="Pondo mascot helper" className="tutorial-mascot" />
          <div>
            <span className="viz-kicker">{step.kicker}</span>
            <h3>{step.title}</h3>
          </div>
          <button type="button" className="btn-remove" onClick={onClose} aria-label="Skip the tour">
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

        <div className="tutorial-dots">
          {STEPS.map((_, idx) => (
            <button
              key={idx}
              type="button"
              aria-label={`Step ${idx + 1}`}
              aria-current={idx === stepIdx ? 'step' : undefined}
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
                <IconCheck size={14} /> Start using Pondo
              </>
            ) : (
              <>
                Next <IconArrowRight size={14} />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

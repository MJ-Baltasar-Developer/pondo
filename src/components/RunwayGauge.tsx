import { useState } from 'react';
import { IconSliders } from './Icons';
import { useMoney } from './money';

interface Props {
  hasEntries: boolean;
  runwayMonths: number | null;
  netBalanceMinor: number;
  essentialBurnMinor: number;
}

/**
 * Shows how many months of needs the money left would cover, up to 12, with a slider to
 * try spending less.
 */
export function RunwayGauge({ hasEntries, runwayMonths, netBalanceMinor, essentialBurnMinor }: Props) {
  const money = useMoney();
  const [cutPct, setCutPct] = useState(0);

  const adjustedBurn =
    essentialBurnMinor > 0 ? Math.max(1, Math.round(essentialBurnMinor * (1 - cutPct / 100))) : 0;

  const effectiveRunway = !hasEntries
    ? null
    : cutPct === 0
      ? runwayMonths
      : adjustedBurn > 0 && netBalanceMinor > 0
        ? Math.round((netBalanceMinor / adjustedBurn) * 10) / 10
        : adjustedBurn > 0
          ? 0
          : null;

  const capped = effectiveRunway === null ? 0 : Math.min(12, Math.max(0, effectiveRunway));
  const filledCapsules = Math.round(capped);

  let statusLabel = 'Nothing to compare yet';
  let tone = 'blue';
  let helper = 'Create a bucket with "Needs" ticked, or give one a limit, to see this.';

  if (!hasEntries) {
    statusLabel = 'No entries yet';
    helper = 'Add an entry to see how long your money would last.';
  } else if (netBalanceMinor <= 0) {
    statusLabel = 'Nothing left';
    tone = 'red';
    helper = 'There is nothing left to cover your needs.';
  } else if (effectiveRunway !== null) {
    if (effectiveRunway >= 6) {
      statusLabel = '6 months or more';
      tone = 'blue';
      helper = `Your money would cover about ${effectiveRunway.toFixed(1)} months of needs.`;
    } else if (effectiveRunway >= 3) {
      statusLabel = '3 months or more';
      tone = 'green';
      helper = `Your money would cover about ${effectiveRunway.toFixed(1)} months of needs.`;
    } else if (effectiveRunway >= 1) {
      statusLabel = '1 month or more';
      tone = 'amber';
      helper = `Your money would cover about ${effectiveRunway.toFixed(1)} months of needs. Move the slider to see what spending less does.`;
    } else {
      statusLabel = 'Under 1 month';
      tone = 'red';
      helper = 'Your money would cover less than 1 month of needs.';
    }
  }

  return (
    <div className="viz-card runway-card">
      <div className="viz-header">
        <div>
          <h3>How long your money would last</h3>
          <p className="card-sub">Uses this month's needs or your Needs limits, whichever is larger</p>
        </div>
        <span className={`story-pill ${tone}`}>{statusLabel}</span>
      </div>

      <div className="runway-hero">
        <div className="runway-big">
          {effectiveRunway !== null && <>{effectiveRunway.toFixed(1)}<span>months</span></>}
        </div>
        <div className="runway-burn">
          Needs per month: <strong>{money.show(adjustedBurn || essentialBurnMinor)}</strong>
        </div>
      </div>

      <div className="capsule-meter" role="img" aria-label={effectiveRunway === null ? 'Nothing to compare yet' : `Covers ${filledCapsules} of 12 months`}>
        {Array.from({ length: 12 }, (_, idx) => {
          const active = idx < filledCapsules;
          return <span key={idx} className={`capsule ${active ? `on ${tone}` : ''}`} />;
        })}
      </div>
      <div className="capsule-scale">
        <span>0 mo</span>
        <span>3 mo goal</span>
        <span>6 mo</span>
        <span>12+ mo</span>
      </div>

      {essentialBurnMinor > 0 && (
        <label className="whatif-slider">
          <div className="whatif-head">
            <span className="inline-icon-text">
              <IconSliders size={14} /> What if I spend less on needs by <strong>{cutPct}%</strong>?
            </span>
            {cutPct > 0 && (
              <button type="button" className="reset-link" onClick={() => setCutPct(0)}>
                Reset
              </button>
            )}
          </div>
          <input
            type="range"
            min={0}
            max={40}
            step={5}
            value={cutPct}
            onChange={(e) => setCutPct(Number(e.target.value))}
          />
        </label>
      )}

      <p className="viz-story">{helper}</p>
    </div>
  );
}

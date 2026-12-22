import { useState } from 'react';
import { formatMinorUnits } from '../domain/money';
import type { CurrencyCode } from '../domain/types';
import { IconSliders } from './Icons';

interface Props {
  runwayMonths: number | null;
  netBalanceMinor: number;
  essentialBurnMinor: number;
  currency: CurrencyCode;
}

/**
 * Playful 12-capsule visual "Safety Cushion" battery meter with an interactive
 * "What-If" savings slider so everyday users can see how cutting expenses grows their safety net.
 */
export function RunwayGauge({ runwayMonths, netBalanceMinor, essentialBurnMinor, currency }: Props) {
  const [cutPct, setCutPct] = useState(0);

  const adjustedBurn =
    essentialBurnMinor > 0 ? Math.max(100, Math.round(essentialBurnMinor * (1 - cutPct / 100))) : 0;

  const effectiveRunway =
    cutPct === 0
      ? runwayMonths
      : adjustedBurn > 0 && netBalanceMinor > 0
        ? Math.round((netBalanceMinor / adjustedBurn) * 10) / 10
        : adjustedBurn > 0
          ? 0
          : null;

  const capped = effectiveRunway === null ? 12 : Math.min(12, Math.max(0, effectiveRunway));
  const filledCapsules = Math.round(capped);

  let statusLabel = 'Peace of Mind';
  let tone = 'blue';
  let helper = 'No monthly bills logged yet — your cushion is wide open!';

  if (effectiveRunway !== null) {
    if (effectiveRunway >= 6) {
      statusLabel = 'Super Safe';
      tone = 'blue';
      helper = `Your savings can cover about ${effectiveRunway.toFixed(1)} months of daily needs.`;
    } else if (effectiveRunway >= 3) {
      statusLabel = 'Feeling Good';
      tone = 'green';
      helper = `You have a comfy ${effectiveRunway.toFixed(1)}-month safety cushion!`;
    } else if (effectiveRunway >= 1) {
      statusLabel = 'Growing';
      tone = 'amber';
      helper = `Covers ${effectiveRunway.toFixed(1)} months of needs — try sliding below to see how saving helps.`;
    } else {
      statusLabel = 'Low Cushion';
      tone = 'red';
      helper = 'Less than 1 month of daily needs covered right now.';
    }
  }

  return (
    <div className="viz-card runway-card">
      <div className="viz-header">
        <div>
          <span className="viz-kicker">SAFETY CUSHION</span>
          <h3>Rainy-Day Battery</h3>
        </div>
        <span className={`story-pill ${tone}`}>{statusLabel}</span>
      </div>

      <div className="runway-hero">
        <div className="runway-big">
          {effectiveRunway === null ? '∞' : effectiveRunway.toFixed(1)}
          <span>months</span>
        </div>
        <div className="runway-burn">
          Monthly needs: <strong>{formatMinorUnits(adjustedBurn || essentialBurnMinor, currency)}</strong>
        </div>
      </div>

      <div className="capsule-meter" role="img" aria-label={`Safety cushion: ${filledCapsules} of 12 months`}>
        {Array.from({ length: 12 }, (_, idx) => {
          const active = idx < filledCapsules;
          return <span key={idx} className={`capsule ${active ? `on ${tone}` : ''}`} />;
        })}
      </div>
      <div className="capsule-scale">
        <span>0 mo</span>
        <span>3 mo goal</span>
        <span>6 mo comfy</span>
        <span>12+ mo</span>
      </div>

      {essentialBurnMinor > 0 && (
        <label className="whatif-slider">
          <div className="whatif-head">
            <span className="inline-icon-text">
              <IconSliders size={14} /> What if I trim monthly needs by <strong>{cutPct}%</strong>?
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

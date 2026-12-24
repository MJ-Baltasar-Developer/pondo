import { useState } from 'react';
import { formatMinorUnits } from '../domain/money';
import type { EnvelopeRollup } from '../domain/types';
import { EnvelopeIcon, IconWallet } from './Icons';

const NO_BUCKET = { id: 'no-bucket', name: 'No bucket', color: '#94a3b8' };

interface Props {
  rollups: readonly EnvelopeRollup[];
  totalExpenseMinor: number;
}

/**
 * Interactive Material 3 Expressive Donut Chart with clean SVG icons.
 */
export function SpendingDonutChart({ rollups, totalExpenseMinor }: Props) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const usedBuckets = rollups.filter((r) => r.spentMinor > 0);
  // Entries keep their bucket's id after the bucket is deleted, so their spending is in no bucket here.
  const unassigned = totalExpenseMinor - usedBuckets.reduce((sum, r) => sum + r.spentMinor, 0);
  const activeSlices = [
    ...usedBuckets.map((r) => ({ envelope: r.envelope, spentMinor: r.spentMinor })),
    ...(unassigned > 0 ? [{ envelope: NO_BUCKET, spentMinor: unassigned }] : [])
  ];
  const radius = 66;
  const circumference = 2 * Math.PI * radius;

  let cumulativeOffset = 0;
  const segments = activeSlices.map((item) => {
    const share = totalExpenseMinor > 0 ? item.spentMinor / totalExpenseMinor : 0;
    const length = share * circumference;
    const seg = {
      item,
      share,
      pct: Math.round(share * 100),
      length,
      offset: cumulativeOffset
    };
    cumulativeOffset += length;
    return seg;
  });

  const focused = segments.find((s) => s.item.envelope.id === hoveredId) ?? null;

  return (
    <div className="viz-card">
      <div className="viz-header">
        <div>
          <h3>Spending by bucket</h3>
        </div>
        <span className="story-pill neutral">{usedBuckets.length} {usedBuckets.length === 1 ? 'bucket' : 'buckets'}</span>
      </div>

      <div className="donut-layout">
        <div className="donut-stage">
          <svg viewBox="0 0 180 180" className="donut-svg" role="img" aria-label="Spending by bucket chart">
            <circle cx="90" cy="90" r={radius} fill="none" className="donut-track" strokeWidth="22" />
            {segments.map((seg) => {
              const isHovered = hoveredId === seg.item.envelope.id;
              return (
                <circle
                  key={seg.item.envelope.id}
                  cx="90"
                  cy="90"
                  r={radius}
                  fill="none"
                  stroke={seg.item.envelope.color}
                  strokeWidth={isHovered ? 26 : 22}
                  strokeDasharray={`${Math.max(0, seg.length - 3)} ${circumference}`}
                  strokeDashoffset={-seg.offset}
                  transform="rotate(-90 90 90)"
                  className="donut-slice"
                  opacity={hoveredId && !isHovered ? 0.38 : 1}
                  onMouseEnter={() => setHoveredId(seg.item.envelope.id)}
                  onMouseLeave={() => setHoveredId(null)}
                />
              );
            })}
          </svg>

          <div className="donut-center">
            {focused ? (
              <>
                <span className="donut-icon" style={{ color: focused.item.envelope.color }}>
                  <EnvelopeIcon id={focused.item.envelope.id} size={18} />
                </span>
                <strong className="donut-big">{focused.pct}%</strong>
                <span className="donut-sub">{focused.item.envelope === NO_BUCKET ? NO_BUCKET.name : focused.item.envelope.name.split(' ')[0]}</span>
                <span className="donut-amt">{formatMinorUnits(focused.item.spentMinor)}</span>
              </>
            ) : (
              <>
                <span className="donut-icon"><IconWallet size={18} /></span>
                <strong className="donut-big">{formatMinorUnits(totalExpenseMinor)}</strong>
                <span className="donut-sub">Spent this month</span>
              </>
            )}
          </div>
        </div>

        <div className="donut-legend">
          {segments.length === 0 ? (
            <p className="viz-story">No money out this month yet.</p>
          ) : (
            segments.map((seg) => (
              <button
                type="button"
                key={seg.item.envelope.id}
                className={`legend-pill ${hoveredId === seg.item.envelope.id ? 'active' : ''}`}
                onMouseEnter={() => setHoveredId(seg.item.envelope.id)}
                onMouseLeave={() => setHoveredId(null)}
              >
                <span className="legend-dot" style={{ background: seg.item.envelope.color }} />
                <span className="legend-name">{seg.item.envelope.name}</span>
                <span className="legend-pct">{seg.pct}%</span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

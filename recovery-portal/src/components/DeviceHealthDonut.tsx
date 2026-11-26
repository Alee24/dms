import React from 'react';

interface Props {
  total: number;
  normal: number;
  lostMode: number;
  recovered: number;
  inactive: number;
}

export const DeviceHealthDonut: React.FC<Props> = ({
  total,
  normal,
  lostMode,
  recovered,
  inactive,
}) => {
  const safeTotal = Math.max(1, total);
  const segments = [
    { label: 'Normal', count: normal, color: '#22C55E' },
    { label: 'Lost Mode', count: lostMode, color: '#EF4444' },
    { label: 'Recovered', count: recovered, color: '#38BDF8' },
    { label: 'Inactive', count: inactive, color: '#64748B' },
  ];

  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <div className="relative h-28 w-28 shrink-0">
        <svg viewBox="0 0 110 110" className="h-full w-full -rotate-90">
          <circle
            cx="55"
            cy="55"
            r={radius}
            fill="none"
            stroke="rgba(148,163,184,0.18)"
            strokeWidth="12"
          />
          {total > 0 &&
            segments.map((seg) => {
              const frac = seg.count / safeTotal;
              const dash = frac * circumference;
              const el = (
                <circle
                  key={seg.label}
                  cx="55"
                  cy="55"
                  r={radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth="12"
                  strokeDasharray={`${dash} ${circumference - dash}`}
                  strokeDashoffset={-offset}
                  strokeLinecap="butt"
                />
              );
              offset += dash;
              return el;
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-xl font-bold leading-none">{total}</span>
          <span className="mt-0.5 text-[11px] text-muted">Devices</span>
        </div>
      </div>

      <div className="w-full space-y-2 text-xs">
        {segments.map((seg) => {
          const pct = total > 0 ? ((seg.count / total) * 100).toFixed(1) : '0.0';
          return (
            <div key={seg.label} className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: seg.color }}
                />
                <span>
                  {seg.label} <span className="text-muted">({seg.count})</span>
                </span>
              </div>
              <span className="font-mono text-muted">{pct}%</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

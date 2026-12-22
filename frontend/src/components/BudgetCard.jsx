import React from 'react';

const TONES = {
  teal: 'bg-[#087E8B]/10 text-[#087E8B]',
  sky: 'bg-[#DCEEFF] text-[#397FC5]',
  amber: 'bg-[#E6A23C]/12 text-[#B87518]',
  navy: 'bg-[#123B63]/10 text-[#123B63]',
};

export default function BudgetCard({
  label,
  value,
  subtext,
  icon: Icon,
  tone = 'teal',
  progress,
}) {
  return (
    <div className="rounded-2xl border border-[#DCE7F2] bg-white p-5 shadow-soft transition-all duration-200 hover:-translate-y-0.5 hover:shadow-card">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">{label}</p>
          <p className="mt-2 font-display text-2xl font-extrabold text-[#172B45]">{value}</p>
          {subtext && <p className="mt-1 text-xs text-[#64748B]">{subtext}</p>}
        </div>
        {Icon && (
          <div
            className={`flex h-11 w-11 items-center justify-center rounded-2xl shrink-0 ${
              TONES[tone] || TONES.teal
            }`}
          >
            <Icon className="h-5 w-5" />
          </div>
        )}
      </div>
      {typeof progress === 'number' && (
        <div className="mt-4">
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#397FC5] to-[#78B8ED] transition-all duration-500"
              style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

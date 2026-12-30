import React from 'react';

export default function FeatureCard({ icon: Icon, title, description, badge, accent = 'teal' }) {
  const accentStyles = {
    teal: 'bg-[#0866E9]/10 text-[#0866E9] group-hover:bg-[#0866E9] group-hover:text-white',
    sky: 'bg-[#AFCBF1]/15 text-[#0866E9] group-hover:bg-[#AFCBF1] group-hover:text-[#102A50]',
    amber: 'bg-[#AFCBF1]/20 text-[#0866E9] group-hover:bg-[#AFCBF1] group-hover:text-[#102A50]',
  };

  return (
    <div className="group relative flex flex-col rounded-3xl border border-slate-100 bg-white p-6 shadow-soft transition-all duration-300 hover:-translate-y-1 hover:shadow-card">
      <div className="flex items-center justify-between gap-2">
        <div
          className={`flex h-12 w-12 items-center justify-center rounded-2xl transition-colors duration-300 ${
            accentStyles[accent] || accentStyles.teal
          }`}
        >
          {Icon && <Icon className="h-6 w-6" />}
        </div>
        {badge && (
          <span className="rounded-full bg-[#F2F6FC] border border-slate-200 px-3 py-1 text-[11px] font-semibold text-[#0866E9]">
            {badge}
          </span>
        )}
      </div>
      <h3 className="mt-5 font-display text-lg font-bold text-[#102A50]">{title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">{description}</p>
    </div>
  );
}

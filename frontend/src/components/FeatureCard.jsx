import React from 'react';

export default function FeatureCard({ icon: Icon, title, description, badge, accent = 'teal' }) {
  const accentStyles = {
    teal: 'bg-[#397FC5]/10 text-[#397FC5] group-hover:bg-[#397FC5] group-hover:text-white',
    sky: 'bg-[#78B8ED]/15 text-[#397FC5] group-hover:bg-[#78B8ED] group-hover:text-[#172B45]',
    amber: 'bg-[#78B8ED]/20 text-[#397FC5] group-hover:bg-[#78B8ED] group-hover:text-[#172B45]',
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
          <span className="rounded-full bg-[#F5F9FE] border border-slate-200 px-3 py-1 text-[11px] font-semibold text-[#397FC5]">
            {badge}
          </span>
        )}
      </div>
      <h3 className="mt-5 font-display text-lg font-bold text-[#172B45]">{title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">{description}</p>
    </div>
  );
}

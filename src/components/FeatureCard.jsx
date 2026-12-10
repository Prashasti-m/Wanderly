import React from 'react';

export default function FeatureCard({ icon: Icon, title, description, badge, accent = 'teal' }) {
  const accentStyles = {
    teal: 'bg-[#087E83]/10 text-[#087E83] group-hover:bg-[#087E83] group-hover:text-white',
    sky: 'bg-[#65B9D2]/15 text-[#49A2BD] group-hover:bg-[#65B9D2] group-hover:text-white',
    amber: 'bg-[#FFAA5C]/20 text-[#F08E35] group-hover:bg-[#FFAA5C] group-hover:text-white',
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
          <span className="rounded-full bg-[#F8FAFC] border border-slate-200 px-3 py-1 text-[11px] font-semibold text-[#087E83]">
            {badge}
          </span>
        )}
      </div>
      <h3 className="mt-5 font-display text-lg font-bold text-[#172B4D]">{title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">{description}</p>
    </div>
  );
}

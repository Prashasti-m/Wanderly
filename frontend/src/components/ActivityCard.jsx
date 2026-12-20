import React from 'react';
import { ThumbsUp, Receipt, Sliders, Mail, Sparkles, Compass } from 'lucide-react';

const ICON_MAP = {
  vote: { icon: ThumbsUp, bg: 'bg-[#78B8ED]/15 text-[#397FC5]' },
  expense: { icon: Receipt, bg: 'bg-[#78B8ED]/20 text-[#397FC5]' },
  preference: { icon: Sliders, bg: 'bg-[#397FC5]/10 text-[#397FC5]' },
  invite: { icon: Mail, bg: 'bg-indigo-50 text-indigo-600' },
  itinerary: { icon: Sparkles, bg: 'bg-emerald-50 text-emerald-600' },
  trip: { icon: Compass, bg: 'bg-[#397FC5]/10 text-[#397FC5]' },
};

export default function ActivityCard({ activity }) {
  const config = ICON_MAP[activity.type] || ICON_MAP.trip;
  const Icon = config.icon;

  return (
    <div className="flex items-start gap-3.5 rounded-2xl border border-slate-100 bg-white p-3.5 transition-colors hover:bg-slate-50/70">
      <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${config.bg}`}>
        <Icon className="h-4 w-4" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm text-[#172B45] leading-snug">
          <span className="font-semibold">{activity.user}</span>{' '}
          <span className="text-slate-600">{activity.action}</span>{' '}
          <span className="font-semibold text-[#397FC5]">{activity.target}</span>
        </p>
        <div className="mt-1 flex items-center gap-2 text-xs text-slate-400">
          <span className="truncate">{activity.tripName}</span>
          <span>•</span>
          <span className="shrink-0">{activity.time}</span>
        </div>
      </div>
    </div>
  );
}

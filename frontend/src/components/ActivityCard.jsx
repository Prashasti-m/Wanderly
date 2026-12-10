import React from 'react';
import { ThumbsUp, Receipt, Sliders, Mail, Sparkles, Compass } from 'lucide-react';

const ICON_MAP = {
  vote: { icon: ThumbsUp, bg: 'bg-[#65B9D2]/15 text-[#49A2BD]' },
  expense: { icon: Receipt, bg: 'bg-[#FFAA5C]/20 text-[#F08E35]' },
  preference: { icon: Sliders, bg: 'bg-[#087E83]/10 text-[#087E83]' },
  invite: { icon: Mail, bg: 'bg-indigo-50 text-indigo-600' },
  itinerary: { icon: Sparkles, bg: 'bg-emerald-50 text-emerald-600' },
  trip: { icon: Compass, bg: 'bg-[#087E83]/10 text-[#087E83]' },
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
        <p className="text-sm text-[#172B4D] leading-snug">
          <span className="font-semibold">{activity.user}</span>{' '}
          <span className="text-slate-600">{activity.action}</span>{' '}
          <span className="font-semibold text-[#087E83]">{activity.target}</span>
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

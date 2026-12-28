import React from 'react';
import { ThumbsUp, Receipt, UserPlus, Mail, Sparkles, CheckCircle2 } from 'lucide-react';

const ICON_MAP = {
  vote: { icon: ThumbsUp, bg: 'bg-[#E1EEFF] text-[#256FE8]' },
  expense: { icon: Receipt, bg: 'bg-[#FFEDD6] text-[#EE8828]' },
  preference: { icon: UserPlus, bg: 'bg-[#D7F4EC] text-[#0CA789]' },
  invite: { icon: Mail, bg: 'bg-[#E1EEFF] text-[#256FE8]' },
  itinerary: { icon: Sparkles, bg: 'bg-[#D7F4EC] text-[#0CA789]' },
  trip: { icon: CheckCircle2, bg: 'bg-[#EBE8FF] text-[#6E5BE0]' },
};

export default function ActivityCard({ activity, compact = false }) {
  const config = ICON_MAP[activity.type] || ICON_MAP.trip;
  const Icon = config.icon;

  return (
    <div
      className={`relative z-10 flex w-full items-start gap-3 ${
        compact ? '' : 'rounded-2xl border border-slate-100 bg-white p-3.5'
      } transition-colors`}
    >
      <div
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ring-4 ring-white ${config.bg}`}
      >
        <Icon className="h-4 w-4" strokeWidth={2.2} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p className="truncate text-[13px] font-bold leading-snug text-[#14284D]">
            {activity.user} {activity.action}
          </p>
          <span className="shrink-0 pt-0.5 text-[11px] font-medium text-[#8C9BB2]">
            {activity.time}
          </span>
        </div>
        <p className="mt-0.5 truncate text-[12px] text-[#64758F]">
          {activity.target ? `${activity.target} · ` : ''}
          {activity.tripName}
        </p>
      </div>
    </div>
  );
}

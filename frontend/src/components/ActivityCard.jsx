import React from 'react';

/** One line of the trip log: who did what, where, and when. */
export default function ActivityCard({ activity }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-3">
      <div className="min-w-0">
        <p className="text-sm leading-snug text-ink [overflow-wrap:anywhere]">
          <span className="font-semibold">{activity.user}</span> {activity.action}
        </p>
        <p className="mt-0.5 truncate text-sm text-muted">
          {activity.target ? `${activity.target}, ` : ''}
          {activity.tripName}
        </p>
      </div>
      <span className="shrink-0 text-xs text-muted">{activity.time}</span>
    </div>
  );
}

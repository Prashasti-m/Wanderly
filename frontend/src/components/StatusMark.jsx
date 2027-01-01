import React from 'react';

const TONES = {
  neutral: 'bg-slate-300 text-ink',
  wait: 'bg-sky text-ink',
  active: 'bg-action text-ink',
  done: 'bg-teal text-ink',
  alert: 'bg-warning text-ink',
};

const TRIP_TONES = {
  Draft: 'neutral',
  Planning: 'wait',
  Confirmed: 'active',
  Completed: 'done',
};

/** State shown as a small square and a word, so colour is never the only signal. */
export default function StatusMark({ status, tone, children, className = '' }) {
  const [square, text] = (TONES[tone || TRIP_TONES[status]] || TONES.neutral).split(' ');
  return (
    <span className={`inline-flex min-w-0 items-center gap-2 text-sm font-semibold ${text} ${className}`}>
      <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 ${square}`} />
      <span className="min-w-0 truncate">{children || status}</span>
    </span>
  );
}

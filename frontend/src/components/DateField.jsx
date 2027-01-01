import React from 'react';
import { CalendarDays } from 'lucide-react';
import DateRange, { nightsBetween, shortDate } from './DateRange';

/** Both travel dates in one field. */
export default function DateField({ start, end, min, onChange, compact = false }) {
  const nights = start && end ? nightsBetween(start, end) : 0;
  return (
    <DateRange
      start={start}
      end={end}
      min={min}
      onChange={onChange}
      trigger={({ open, toggle }) => (
        <button type="button" aria-haspopup="dialog" aria-expanded={open} onClick={toggle} className="field tap flex items-center gap-3 text-left">
          <CalendarDays className="h-5 w-5 shrink-0 text-action" strokeWidth={1.75} />
          <span className="tnum min-w-0 truncate">{shortDate(start)} to {shortDate(end)}</span>
          {!compact && <span className="tnum ml-auto shrink-0 text-muted">{nights} {nights === 1 ? 'night' : 'nights'}</span>}
        </button>
      )}
    />
  );
}

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import Popover from './Popover';
import { MONTHS } from '../data/moods';

const iso = (year, month, day) => new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);
const parts = (date) => date.split('-').map(Number);
export const shiftDate = (date, days) => {
  const [year, month, day] = parts(date);
  return iso(year, month - 1, day + days);
};
export const nightsBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000) || 0;
export const shortDate = (date) => {
  if (!date) return 'Pick a day';
  const [year, month, day] = parts(date);
  const weekday = new Date(Date.UTC(year, month - 1, day)).toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' });
  return `${weekday} ${day} ${MONTHS[month - 1].slice(0, 3)}`;
};

export function Month({ bare = false, year, month, start, end, hover, min, max, focus, onPick, onHover, onFocusDay }) {
  const lead = (new Date(Date.UTC(year, month, 1)).getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const until = end || (hover && hover > start ? hover : null);
  return (
    <div className="min-w-0 flex-1">
      {!bare && <p className="tnum text-center text-lg font-bold tracking-[-0.02em]">{MONTHS[month]} {year}</p>}
      <div aria-hidden="true" className="mt-3 grid grid-cols-7 text-center text-sm text-muted">
        {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((name) => <span key={name}>{name}</span>)}
      </div>
      <div className="mt-1.5 grid grid-cols-7 gap-y-1" onPointerLeave={() => onHover(null)}>
        {Array.from({ length: days }, (_, index) => {
          const date = iso(year, month, index + 1);
          const from = date === start;
          const to = date === until;
          const inside = until && date > start && date < until;
          const off = date < min || date > max;
          return (
            <button
              key={date}
              type="button"
              data-date={date}
              disabled={off}
              tabIndex={date === focus ? 0 : -1}
              aria-pressed={from || (Boolean(end) && to)}
              aria-label={`${index + 1} ${MONTHS[month]} ${year}`}
              onClick={() => onPick(date)}
              onPointerEnter={() => onHover(date)}
              onFocus={() => onFocusDay(date)}
              style={index ? undefined : { gridColumnStart: lead + 1 }}
              className={`tnum relative flex h-11 items-center justify-center text-base ${off ? 'text-slate-400 line-through decoration-slate-300' : 'font-medium'} ${
                inside ? 'bg-pale' : from && until && until !== start ? 'bg-[linear-gradient(90deg,transparent_50%,#DCEEFF_50%)]' : to && until !== start ? 'bg-[linear-gradient(90deg,#DCEEFF_50%,transparent_50%)]' : ''
              }`}
            >
              <span className={`flex h-10 w-10 items-center justify-center rounded-full transition-colors duration-100 ${from || to ? 'bg-action font-bold text-white' : off ? '' : 'hover:bg-sky/40'}`}>{index + 1}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Two dates on one calendar: press the first day, then the last. */
export default function DateRange({ start, end, min, onChange, trigger, className = '' }) {
  const anchor = useRef(null);
  const grid = useRef(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState({ start, end });
  const [hover, setHover] = useState(null);
  const [focus, setFocus] = useState(start);
  const [view, setView] = useState(() => parts(start || min).slice(0, 2));

  useEffect(() => {
    if (!open) return;
    setDraft({ start, end });
    setHover(null);
    setFocus(start || min);
    setView(parts(start || min).slice(0, 2));
    window.setTimeout(() => grid.current?.querySelector(`[data-date="${start || min}"]`)?.focus({ preventScroll: true }), 30);
  }, [open]);

  const months = useMemo(() => [0, 1].map((add) => {
    const date = new Date(Date.UTC(view[0], view[1] - 1 + add, 1));
    return [date.getUTCFullYear(), date.getUTCMonth()];
  }), [view]);
  const move = (by) => {
    const date = new Date(Date.UTC(view[0], view[1] - 1 + by, 1));
    setView([date.getUTCFullYear(), date.getUTCMonth() + 1]);
  };
  const atStart = iso(view[0], view[1] - 1, 1) <= min;

  const pick = (date) => {
    if (!draft.start || draft.end || date < draft.start) {
      setDraft({ start: date, end: null });
      return;
    }
    setDraft({ start: draft.start, end: date });
    onChange(draft.start, date);
    setOpen(false);
    anchor.current?.querySelector('button')?.focus();
  };
  const stay = (days) => {
    const from = draft.start || min;
    onChange(from, shiftDate(from, days - 1));
    setOpen(false);
  };
  const onKeyDown = (event) => {
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 7, ArrowUp: -7 }[event.key];
    if (!step || !event.target.dataset.date) return;
    event.preventDefault();
    const next = shiftDate(focus, step);
    if (next < min) return;
    setFocus(next);
    if (!draft.end) setHover(next);
    const [year, month] = parts(next);
    if (!months.some(([y, m]) => y === year && m === month - 1)) setView([year, month]);
    window.setTimeout(() => grid.current?.querySelector(`[data-date="${next}"]`)?.focus({ preventScroll: true }), 0);
  };
  const nights = draft.start && (draft.end || hover) ? nightsBetween(draft.start, draft.end || hover) : 0;

  return (
    <div ref={anchor} className={`min-w-0 ${className}`}>
      {trigger({ open, toggle: () => setOpen((now) => !now) })}
      {open && (
        <Popover anchor={anchor} onClose={() => setOpen(false)} label="Travel dates" width={700}>
          <div ref={grid} onKeyDown={onKeyDown} className="min-h-0 overflow-y-auto p-5 sm:p-6">
            <div className="relative flex gap-8">
              <button type="button" aria-label="Earlier months" disabled={atStart} onClick={() => move(-1)} className="tap absolute -top-2 left-0 flex h-11 w-11 items-center justify-center rounded-full hover:bg-pale disabled:opacity-30"><ChevronLeft className="h-5 w-5" /></button>
              <button type="button" aria-label="Later months" onClick={() => move(1)} className="tap absolute -top-2 right-0 flex h-11 w-11 items-center justify-center rounded-full hover:bg-pale"><ChevronRight className="h-5 w-5" /></button>
              {months.map(([year, month], index) => (
                <div key={`${year}-${month}`} className={`flex min-w-0 flex-1 ${index ? 'max-sm:hidden' : ''}`}>
                  <Month year={year} month={month} start={draft.start} end={draft.end} hover={hover} min={min} focus={focus} onPick={pick} onHover={setHover} onFocusDay={setFocus} />
                </div>
              ))}
            </div>
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
              <p aria-live="polite" className="tnum text-base font-medium">
                {draft.end ? `${shortDate(draft.start)} to ${shortDate(draft.end)}` : `${shortDate(draft.start)}, now the last day`}{nights > 0 ? `, ${nights} ${nights === 1 ? 'night' : 'nights'}` : ''}
              </p>
              <div className="flex gap-2">
                {[[3, 'Weekend'], [5, '5 days'], [7, 'A week']].map(([days, name]) => (
                  <button key={days} type="button" onClick={() => stay(days)} className="tap min-h-11 rounded bg-wash px-3.5 text-[15px] font-semibold text-action hover:bg-pale">{name}</button>
                ))}
              </div>
            </div>
          </div>
        </Popover>
      )}
    </div>
  );
}

import React, { useEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { Month, shiftDate, shortDate } from './DateRange';
import Popover from './Popover';
import { MONTHS } from '../data/moods';

const today = () => new Date().toISOString().slice(0, 10);
const parts = (date) => date.split('-').map(Number);
const pad = (number) => String(number).padStart(2, '0');

/**
 * One date. The month and year at the top open a list of years, and a date that is usually far
 * back (`far`, such as a birthday) starts there.
 */
export default function DayPicker({ id, label, value, min, max, onChange, far = false }) {
  const anchor = useRef(null);
  const grid = useRef(null);
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState('days');
  const [view, setView] = useState([2000, 1]);
  const [focus, setFocus] = useState('');
  const [year, month] = view;
  const last = Number((max || shiftDate(today(), 730)).slice(0, 4));
  const first = Number((min || `${last - (far ? 105 : 12)}`).slice(0, 4));

  const focusOn = (selector) => window.setTimeout(() => {
    const target = grid.current?.querySelector(selector);
    target?.scrollIntoView({ block: 'center', behavior: 'instant' });
    target?.focus({ preventScroll: true });
  }, 30);

  useEffect(() => {
    if (!open) return;
    const at = value || (far ? `${last - 25}-01-01` : today());
    setView(parts(at).slice(0, 2));
    setFocus(at);
    setStep(far && !value ? 'years' : 'days');
    focusOn(far && !value ? `[data-year="${last - 25}"]` : `[data-date="${at}"]`);
  }, [open]);

  const close = () => {
    setOpen(false);
    anchor.current?.querySelector('button')?.focus();
  };
  const show = (nextYear, nextMonth) => {
    const date = new Date(Date.UTC(nextYear, nextMonth - 1, 1));
    setView([date.getUTCFullYear(), date.getUTCMonth() + 1]);
    setFocus(date.toISOString().slice(0, 10));
  };
  const onKeyDown = (event) => {
    const by = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 7, ArrowUp: -7 }[event.key];
    if (!by || !event.target.dataset.date) return;
    event.preventDefault();
    const next = shiftDate(event.target.dataset.date, by);
    if ((min && next < min) || (max && next > max)) return;
    setView(parts(next).slice(0, 2));
    setFocus(next);
    focusOn(`[data-date="${next}"]`);
  };

  const text = value ? `${shortDate(value)} ${value.slice(0, 4)}` : 'Pick a day';
  const arrow = 'tap flex h-11 w-11 items-center justify-center rounded-full hover:bg-pale disabled:opacity-30';
  const choice = (on) => `tap tnum min-h-11 rounded-xl text-base font-medium disabled:text-slate-400 ${on ? 'bg-action text-white' : 'enabled:hover:bg-pale'}`;

  return (
    <div ref={anchor} className="min-w-0">
      <button type="button" id={id} aria-label={`${label}, ${text}`} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((now) => !now)} className="field tap flex items-center gap-3 text-left">
        <CalendarDays className="h-5 w-5 shrink-0 text-action" strokeWidth={1.75} />
        <span className={`tnum truncate ${value ? '' : 'text-muted'}`}>{text}</span>
      </button>
      {open && (
        <Popover anchor={anchor} onClose={() => setOpen(false)} label={label} width={380}>
          <div ref={grid} onKeyDown={onKeyDown} className="min-h-0 overflow-y-auto p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <button type="button" aria-label="Earlier month" disabled={step !== 'days' || Boolean(min && `${year}-${pad(month)}-01` <= min)} onClick={() => show(year, month - 1)} className={arrow}><ChevronLeft className="h-5 w-5" /></button>
              <button type="button" aria-expanded={step !== 'days'} onClick={() => { setStep(step === 'days' ? 'years' : 'days'); if (step === 'days') focusOn(`[data-year="${year}"]`); }} className="tap tnum flex min-h-11 items-center gap-2 rounded-xl px-3 text-lg font-bold tracking-[-0.02em] hover:bg-pale">
                {step === 'years' ? 'Which year?' : step === 'months' ? year : `${MONTHS[month - 1]} ${year}`}
                <ChevronDown className={`h-4 w-4 text-muted transition-transform duration-200 ${step === 'days' ? '' : 'rotate-180'}`} />
              </button>
              <button type="button" aria-label="Later month" disabled={step !== 'days' || Boolean(max && `${year}-${pad(month)}-31` >= max)} onClick={() => show(year, month + 1)} className={arrow}><ChevronRight className="h-5 w-5" /></button>
            </div>
            {step === 'years' && (
              <div className="no-scrollbar mt-2 grid max-h-[19rem] grid-cols-4 gap-1 overflow-y-auto">
                {Array.from({ length: last - first + 1 }, (_, index) => last - index).map((item) => (
                  <button key={item} type="button" data-year={item} aria-pressed={item === year} onClick={() => { show(item, month); setStep('months'); focusOn('[data-month="1"]'); }} className={choice(item === year)}>{item}</button>
                ))}
              </div>
            )}
            {step === 'months' && (
              <div className="mt-2 grid grid-cols-3 gap-1">
                {MONTHS.map((name, index) => (
                  <button key={name} type="button" data-month={index + 1} disabled={Boolean(max && `${year}-${pad(index + 1)}-01` > max)} onClick={() => { show(year, index + 1); setStep('days'); focusOn('[data-date]:not(:disabled)'); }} className={`${choice(false)} min-h-14`}>{name}</button>
                ))}
              </div>
            )}
            {step === 'days' && (
              <Month bare year={year} month={month - 1} start={value} end={value} min={min} max={max} focus={focus} onPick={(date) => { onChange(date); close(); }} onHover={() => {}} onFocusDay={setFocus} />
            )}
          </div>
        </Popover>
      )}
    </div>
  );
}

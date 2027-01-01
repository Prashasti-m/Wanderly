import React from 'react';
import { Minus, Plus } from 'lucide-react';

/** A small number changed with minus and plus, or typed. */
export default function Stepper({ id, value, onChange, min = 1, max = 30, label, large = false }) {
  const number = Math.min(max, Math.max(min, Number(value) || min));
  const button = `tap flex shrink-0 items-center justify-center rounded-full bg-pale text-navy hover:bg-sky/50 disabled:opacity-35 ${large ? 'h-12 w-12' : 'h-9 w-9'}`;
  return (
    <div className="flex items-center gap-2">
      <button type="button" aria-label={`Fewer ${label}`} disabled={number <= min} onClick={() => onChange(number - 1)} className={button}><Minus className="h-4 w-4" strokeWidth={2.5} /></button>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value.replace(/\D/g, '').slice(0, 2))}
        onBlur={() => onChange(number)}
        className={`tnum min-w-0 border-0 !bg-transparent p-0 text-center font-bold !shadow-none ${large ? 'w-16 text-4xl tracking-[-0.04em]' : 'w-8 text-lg'}`}
      />
      <button type="button" aria-label={`More ${label}`} disabled={number >= max} onClick={() => onChange(number + 1)} className={button}><Plus className="h-4 w-4" strokeWidth={2.5} /></button>
    </div>
  );
}

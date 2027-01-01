import React, { useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import Button from './Button';

const same = (a, b) => a.toLowerCase() === b.toLowerCase();

/** Pick from a list of words, or add your own. */
export default function TagPicker({ label, presets, selected, onChange, placeholder, maxItems = 15 }) {
  const [typed, setTyped] = useState('');
  const [adding, setAdding] = useState(false);
  const options = [...presets, ...selected.filter((item) => !presets.some((preset) => same(preset, item)))];
  const has = (item) => selected.some((entry) => same(entry, item));

  const toggle = (item) => {
    if (has(item)) onChange(selected.filter((entry) => !same(entry, item)));
    else if (selected.length < maxItems) onChange([...selected, item]);
  };
  const add = () => {
    const clean = typed.replace(/\s+/g, ' ').trim();
    if (clean.length < 2 || clean.length > 40) return;
    if (!has(clean) && selected.length < maxItems) onChange([...selected, clean]);
    setTyped('');
  };

  return (
    <fieldset className="min-w-0">
      <legend className="flex w-full items-baseline justify-between gap-3 text-xl font-bold tracking-[-0.025em] text-ink">
        {label}
        <span className="tnum shrink-0 text-[15px] font-medium tracking-normal text-muted">{selected.length ? `${selected.length} chosen` : ''}</span>
      </legend>
      <div className="mt-3.5 flex flex-wrap gap-2">
        {options.map((item) => {
          const on = has(item);
          const own = !presets.some((preset) => same(preset, item));
          return (
            <button
              key={item}
              type="button"
              onClick={() => toggle(item)}
              aria-pressed={on}
              className={`tap inline-flex min-h-11 items-center gap-1.5 rounded-xl px-4 text-base font-medium ${on ? 'bg-action text-white' : 'bg-wash text-ink hover:bg-pale'}`}
            >
              {on && <Check className="tick h-4 w-4" strokeWidth={2.5} />}
              {item}
              {own && on && <X className="h-4 w-4 opacity-80" />}
            </button>
          );
        })}
        {!adding && (
          <button type="button" onClick={() => setAdding(true)} className="tap inline-flex min-h-11 items-center gap-1.5 rounded-xl px-4 text-base font-semibold text-action hover:bg-wash">
            <Plus className="h-4 w-4" /> Your own
          </button>
        )}
      </div>
      {adding && (
        <div className="unfold mt-2.5 flex gap-2">
          <input
            type="text"
            maxLength={40}
            autoFocus
            aria-label={`Your own: ${label}`}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return;
              event.preventDefault();
              add();
            }}
            placeholder={placeholder}
            className="field min-w-0 flex-1"
          />
          <Button type="button" variant="outline" onClick={add}>Add</Button>
        </div>
      )}
    </fieldset>
  );
}

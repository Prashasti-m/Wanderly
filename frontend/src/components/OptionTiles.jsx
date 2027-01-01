import React from 'react';

/** One choice from a few, all in view. Each option is { value, label, icon }. */
export default function OptionTiles({ label, options, value, onChange, columns = 'grid-cols-3' }) {
  return (
    <div role="group" aria-label={label} className={`grid gap-2 ${columns}`}>
      {options.map(({ value: own, label: name, icon: Icon }) => {
        const on = own === value;
        return (
          <button
            key={own}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(own)}
            className={`tap flex min-h-12 min-w-0 items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-[15px] font-semibold leading-tight ${on ? 'bg-action text-white' : 'bg-wash text-ink hover:bg-pale'}`}
          >
            {Icon && <Icon className="h-5 w-5 shrink-0" strokeWidth={1.75} />}
            <span className="min-w-0">{name}</span>
          </button>
        );
      })}
    </div>
  );
}

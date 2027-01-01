import React from 'react';

/** Two or three views of one thing, side by side, with a white tile that slides under the one you are on. */
export default function Segments({ options, value, onChange, label }) {
  const at = options.findIndex((option) => option.id === value);
  return (
    <div
      role="group"
      aria-label={label}
      className="relative grid rounded-xl bg-pale p-1"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      <span
        aria-hidden="true"
        className="absolute inset-y-1 left-1 rounded-[0.5625rem] bg-white shadow-card transition-transform duration-200 ease-[var(--ease-out)] motion-reduce:transition-none"
        style={{ width: `calc((100% - 0.5rem) / ${options.length})`, transform: `translateX(${at * 100}%)` }}
      />
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          aria-pressed={option.id === value}
          onClick={() => onChange(option.id)}
          className={`relative min-h-11 truncate px-2 text-[15px] transition-colors duration-150 ${option.id === value ? 'font-semibold text-ink' : 'font-medium text-muted'}`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

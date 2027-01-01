import React from 'react';
import { formatCurrency } from '../utils/formatters';

export const SUGGESTED_BUDGETS = [5000, 8000, 10000, 15000, 20000, 30000];
export const MAX_BUDGET = 1000000;

// Most trips cost far less than the ceiling, so the slider spends its travel on small amounts.
const SLIDER_STEPS = 1000;
const toBudget = (position) => {
  const raw = MAX_BUDGET * (position / SLIDER_STEPS) ** 3;
  const step = raw < 20000 ? 500 : raw < 100000 ? 1000 : 10000;
  return Math.max(1, Math.round(raw / step) * step);
};
const toPosition = (budget) => Math.round(Math.cbrt(budget / MAX_BUDGET) * SLIDER_STEPS);

/** The amount is the control: type over it, drag the line, or take a round number. */
export default function BudgetSelector({ value, onChange, label = 'Budget per person', id = 'budget' }) {
  const amount = Number(value);
  const usable = Number.isFinite(amount) && amount > 0 ? Math.min(MAX_BUDGET, amount) : 1;
  const position = toPosition(usable);

  return (
    <div>
      <label htmlFor={id} className="text-xl font-bold tracking-[-0.025em] text-ink">{label}</label>
      <div className="mt-1 flex items-baseline gap-1 text-[2.5rem] sm:text-[clamp(3rem,8vw,4.75rem)] font-bold leading-none tracking-[-0.05em] text-navy">
        <span aria-hidden="true">₹</span>
        <input
          id={id}
          type="number"
          min="1"
          max={MAX_BUDGET}
          step="1"
          inputMode="numeric"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="0"
          className="number-plain min-w-0 flex-1 border-0 !bg-transparent p-0 !shadow-none [font:inherit] [letter-spacing:inherit]"
        />
      </div>
      <input
        type="range"
        min="0"
        max={SLIDER_STEPS}
        step="1"
        value={position}
        onChange={(event) => onChange(String(toBudget(Number(event.target.value))))}
        aria-label={`${label} slider`}
        aria-valuetext={formatCurrency(usable)}
        className="slide mt-3 w-full"
        style={{ '--at': `${(position / SLIDER_STEPS) * 100}%` }}
      />
      <div className="mt-3 flex flex-wrap gap-2">
        {SUGGESTED_BUDGETS.map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => onChange(String(option))}
            aria-pressed={amount === option}
            className={`tap tnum min-h-11 rounded-xl px-4 text-base font-medium ${amount === option ? 'bg-action text-white' : 'bg-wash text-ink hover:bg-pale'}`}
          >
            {formatCurrency(option)}
          </button>
        ))}
      </div>
    </div>
  );
}

import React from 'react';
import { formatCurrency } from '../utils/formatters';

export const SUGGESTED_BUDGETS = [3000, 5000, 8000, 10000, 15000, 20000];
export const MAX_BUDGET = 1000000;

export default function BudgetSelector({
  value,
  onChange,
  label = 'Target Budget Per Person',
  id = 'budget',
}) {
  const numericValue = Number(value);
  const sliderValue = Number.isFinite(numericValue) && numericValue > 0
    ? Math.min(MAX_BUDGET, numericValue)
    : 1;

  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-2">
        <label htmlFor={id} className="text-xs font-semibold text-[#172B4D]">{label}</label>
        {Number.isSafeInteger(numericValue) && numericValue > 0 && (
          <span className="font-display text-sm font-bold text-[#087E83]">
            {formatCurrency(numericValue)}
          </span>
        )}
      </div>
      <div className="flex items-center rounded-xl border border-slate-200 bg-white focus-within:border-[#087E83] focus-within:ring-2 focus-within:ring-[#087E83]/10">
        <span aria-hidden="true" className="pl-3 text-sm font-semibold text-slate-500">₹</span>
        <input
          id={id}
          type="number"
          min="1"
          max={MAX_BUDGET}
          step="1"
          inputMode="numeric"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Enter your budget"
          className="w-full rounded-xl border-0 bg-transparent px-2.5 py-2.5 text-sm text-[#172B4D] outline-none focus:ring-0"
        />
      </div>
      <input
        type="range"
        min="1"
        max={MAX_BUDGET}
        step="1"
        value={sliderValue}
        onChange={(event) => onChange(event.target.value)}
        aria-label={`${label} slider`}
        className="mt-4 w-full accent-[#087E83]"
      />
      <div className="mt-1 flex justify-between text-[10px] text-slate-400">
        <span>₹1</span>
        <span>₹10,000</span>
        <span>₹10,00,000</span>
      </div>
      <div className="mt-3">
        <p className="mb-2 text-[11px] font-semibold text-slate-500">Suggested budgets</p>
        <div className="flex flex-wrap gap-2">
          {SUGGESTED_BUDGETS.map((amount) => (
            <button
              key={amount}
              type="button"
              onClick={() => onChange(String(amount))}
              aria-pressed={numericValue === amount}
              className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                numericValue === amount
                  ? 'border-[#087E83] bg-[#087E83]/10 text-[#087E83]'
                  : 'border-slate-200 bg-white text-[#42526E] hover:border-[#087E83]/50'
              }`}
            >
              {formatCurrency(amount)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

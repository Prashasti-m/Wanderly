import React from 'react';
import { formatCurrency } from '../utils/formatters';

/** One row per category, longest is the dearest. `items` is [[label, amount], ...]. */
export default function CostBar({ items, className = '' }) {
  const top = Math.max(1, ...items.map(([, amount]) => Number(amount) || 0));
  return (
    <dl className={`space-y-2.5 ${className}`}>
      {items.map(([label, amount]) => (
        <div key={label} className="grid grid-cols-[5.5rem_minmax(0,1fr)_5rem] items-center gap-3 text-base">
          <dt>{label}</dt>
          <dd className="order-last tnum text-right font-semibold">{formatCurrency(amount || 0)}</dd>
          <span aria-hidden="true" className="h-3 overflow-hidden rounded bg-navy/10">
            <span className="bar-grow block h-full rounded bg-action" style={{ width: `${((Number(amount) || 0) / top) * 100}%` }} />
          </span>
        </div>
      ))}
    </dl>
  );
}

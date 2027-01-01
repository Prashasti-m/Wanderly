import React from 'react';
import { sumByCategory } from '../../components/category';
import { formatCurrency } from '../../utils/formatters';

/** Where the money went, biggest first. Pressing a row filters the list beside it. */
export default function SpendByCategory({ expenses, value, onChange }) {
  const rows = sumByCategory(expenses);
  const top = Math.max(1, ...rows.map((row) => row.total));
  const all = rows.reduce((sum, row) => sum + row.total, 0);
  return (
    <ul className="-mx-3">
      {rows.map(({ name, short, total, icon: Icon }) => {
        const selected = value === name;
        return (
          <li key={name}>
            <button
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(selected ? '' : name)}
              className={`tap grid w-full grid-cols-[2.25rem_minmax(0,1fr)] items-center gap-3 rounded-2xl px-3 py-2 sm:grid-cols-[2.75rem_minmax(0,1fr)] sm:gap-3.5 sm:p-3 text-left ${selected ? 'bg-pale' : 'hover:bg-wash'} ${value && !selected ? 'opacity-60' : ''}`}
            >
              <span className={`flex h-9 w-9 items-center sm:h-11 sm:w-11 justify-center rounded-xl ${selected ? 'bg-action text-white' : 'bg-pale text-navy'}`}><Icon className="h-5 w-5" /></span>
              <span className="min-w-0">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="truncate text-base font-medium">{short}</span>
                  <span className="tnum text-base font-bold">{formatCurrency(total)}</span>
                </span>
                <span className="mt-1.5 flex items-center gap-3">
                  <span aria-hidden="true" className="h-2 flex-1 overflow-hidden rounded-full bg-line">
                    <span className="bar-grow block h-full rounded-full bg-action" style={{ width: `${(total / top) * 100}%` }} />
                  </span>
                  <span className="tnum w-9 text-right text-sm text-muted">{Math.round((total / all) * 100)}%</span>
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

import React from 'react';
import { CheckCircle2, Circle } from 'lucide-react';
import {
  PASSWORD_REQUIREMENT_ITEMS,
  getPasswordChecks,
} from '../utils/validators';

export default function PasswordRequirementsChecklist({ password = '', className = '' }) {
  const checks = getPasswordChecks(password);
  const hasTyped = password.length > 0;

  return (
    <ul
      aria-label="Password requirements"
      className={`mt-2 space-y-1 rounded-xl border border-slate-200/80 bg-white/80 px-3 py-2.5 text-xs ${className}`}
    >
      {PASSWORD_REQUIREMENT_ITEMS.map((item) => {
        const met = Boolean(checks[item.key]);
        return (
          <li
            key={item.key}
            className={`flex items-center gap-2 transition-colors ${
              met
                ? 'font-medium text-emerald-700'
                : hasTyped
                ? 'text-slate-600'
                : 'text-slate-500'
            }`}
          >
            {met ? (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
            ) : (
              <Circle className="h-3.5 w-3.5 shrink-0 text-slate-300" />
            )}
            <span>{item.label}</span>
          </li>
        );
      })}
    </ul>
  );
}

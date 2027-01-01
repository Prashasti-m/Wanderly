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
      className={`mt-2.5 grid gap-x-4 gap-y-1.5 text-sm sm:grid-cols-2 ${className}`}
    >
      {PASSWORD_REQUIREMENT_ITEMS.map((item) => {
        const met = Boolean(checks[item.key]);
        return (
          <li
            key={item.key}
            className={`flex items-center gap-2 transition-colors ${
              met
                ? 'font-medium text-teal-700'
                : hasTyped
                ? 'text-slate-600'
                : 'text-muted'
            }`}
          >
            {met ? (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 tick text-teal" />
            ) : (
              <Circle className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            )}
            <span>{item.label}</span>
          </li>
        );
      })}
    </ul>
  );
}

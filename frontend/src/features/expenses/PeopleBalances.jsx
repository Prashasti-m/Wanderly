import React from 'react';
import MemberAvatar from '../../components/MemberAvatar';
import { formatCurrency } from '../../utils/formatters';
import { firstName } from '../../utils/tripInsights';

/** One bar per person from a centre line: to the right they owe you, to the left you owe them. */
export default function PeopleBalances({ people, light = false, max = 6 }) {
  const shown = people.slice(0, max);
  const top = Math.max(1, ...shown.map((person) => Math.abs(person.net)));
  return (
    <ul className="space-y-1">
      {shown.map((person) => {
        const theyOwe = person.net > 0;
        return (
          <li key={person.id} className="grid grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-3 py-2">
            <MemberAvatar name={person.name} color={person.avatarColor} size="sm" className={light ? '!ring-white/30' : ''} />
            <div className="min-w-0">
              <p className={`truncate text-[15px] font-medium leading-tight ${light ? 'text-white' : 'text-ink'}`}>
                {theyOwe ? `${firstName(person.name)} owes you` : `You owe ${firstName(person.name)}`}
              </p>
              <span aria-hidden="true" className={`mt-2 flex h-2 overflow-hidden rounded-full ${light ? 'bg-white/15' : 'bg-line'}`}>
                <span className={`bar-grow rounded-full ${theyOwe ? (light ? 'bg-sky' : 'bg-action') : 'bg-warning'}`} style={{ width: `${(Math.abs(person.net) / top) * 100}%` }} />
              </span>
            </div>
            <span className={`tnum text-lg font-bold tracking-[-0.02em] ${light ? 'text-white' : 'text-ink'}`}>{formatCurrency(Math.abs(person.net))}</span>
          </li>
        );
      })}
    </ul>
  );
}

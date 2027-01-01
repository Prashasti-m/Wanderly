import React from 'react';
import { Link } from 'react-router-dom';
import { Compass, House, Luggage, Users, Wallet } from 'lucide-react';

const ICONS = { dashboard: House, trips: Luggage, explore: Compass, expenses: Wallet, group: Users };

/** The main places, within reach of a thumb. Settings lives under the profile picture. */
export default function PhoneDock({ items, isActive }) {
  return (
    <nav aria-label="Main navigation" className="phone-dock fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white pb-[env(safe-area-inset-bottom,0px)] sm:hidden">
      <ul className="grid h-[3.75rem] grid-cols-5">
        {items.filter((item) => ICONS[item.id]).map((item) => {
          const Icon = ICONS[item.id];
          const active = isActive(item);
          return (
            <li key={item.id}>
              <Link
                to={item.to}
                aria-current={active ? 'page' : undefined}
                className={`tap flex h-full flex-col items-center justify-center gap-1 text-xs leading-none focus-visible:-outline-offset-4 ${active ? 'font-semibold text-action' : 'font-medium text-muted'}`}
              >
                <Icon className="h-[1.375rem] w-[1.375rem]" strokeWidth={active ? 2.25 : 1.75} />
                {item.id === 'dashboard' ? 'Home' : item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

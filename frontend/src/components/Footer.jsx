import React from 'react';
import { Link } from 'react-router-dom';
import WanderlyLogo from '../assets/WanderlyLogo';
import { useAuth } from '../context/AuthContext';

const LINKS = [
  { label: 'Home', to: '/' },
  { label: 'Explore destinations', to: '/explore' },
  { label: 'Trip dashboard', to: '/dashboard' },
  { label: 'Plan a group trip', to: '/trips/new' },
];

const INCLUDED = [
  'Day-by-day itineraries',
  'Group budget and cost split',
  'Voting on places',
  'Route maps',
  'Packing lists by weather',
];

export default function Footer() {
  const { isAuthenticated, isLoading } = useAuth();
  const account = isAuthenticated
    ? { label: 'Go to dashboard', to: '/dashboard' }
    : { label: 'Create a free account', to: '/signup' };

  return (
    <footer className="bg-ink text-white">
      <div className="frame pb-7 pt-8 sm:pb-8 sm:pt-20">
        <div className="grid grid-cols-2 gap-x-6 gap-y-7 sm:gap-x-8 sm:gap-y-12 lg:grid-cols-12">
          <div className="col-span-2 lg:col-span-6">
            <WanderlyLogo light />
            <p className="mt-4 max-w-sm text-base leading-snug sm:mt-6 sm:text-lg sm:leading-snug text-white/80">
              Your group. Your budget. One trip everyone agreed on.
            </p>
            {!isLoading && (
              <Link
                to={account.to}
                className="link-draw mt-3 sm:mt-6 inline-block pb-1 text-base font-semibold text-sky"
              >
                {account.label}
              </Link>
            )}
          </div>

          <nav aria-label="Footer" className="border-t border-white/25 pt-4 lg:col-span-3">
            <h2 className="text-sm font-semibold text-white">Go to</h2>
            <ul className="mt-3 text-[15px] text-white/75">
              {LINKS.map((link) => (
                <li key={link.to}>
                  <Link to={link.to} className="inline-block py-1.5 transition-colors hover:text-white">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className="border-t border-white/25 pt-4 lg:col-span-3">
            <h2 className="text-sm font-semibold text-white">Every trip includes</h2>
            <ul className="mt-3 text-[15px] text-white/75">
              {INCLUDED.map((item) => (
                <li key={item} className="py-1.5">
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-8 flex sm:mt-16 flex-col gap-3 border-t border-white/25 pt-5 text-sm text-white/65 sm:flex-row sm:justify-between">
          <p>© {new Date().getFullYear()} Wanderly Travel Tech. All rights reserved.</p>
          <p className="flex gap-6">
            <span>Privacy policy</span>
            <span>Terms of service</span>
          </p>
        </div>
      </div>
    </footer>
  );
}

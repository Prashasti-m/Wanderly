import React from 'react';
import { Link } from 'react-router-dom';
import { Mail, LayoutDashboard } from 'lucide-react';
import WanderlyLogo from '../assets/WanderlyLogo';
import { useAuth } from '../context/AuthContext';

export default function Footer() {
  const { isAuthenticated, isLoading } = useAuth();
  return (
    <footer className="bg-[#123B63] text-white">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4">
          <div className="lg:col-span-1">
            <WanderlyLogo light showTagline />
            <p className="mt-4 text-sm leading-relaxed text-slate-300">
              Your group. Your budget. One unforgettable journey. Collaborative trip planning built
              for modern friend groups.
            </p>
          </div>

          <div>
            <h4 className="font-display text-sm font-bold uppercase tracking-wider text-[#78B8ED]">
              Platform
            </h4>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-300">
              <li>
                <Link to="/" className="hover:text-white transition-colors">
                  Home
                </Link>
              </li>
              <li>
                <Link to="/explore" className="hover:text-white transition-colors">
                  Explore Destinations
                </Link>
              </li>
              <li>
                <Link to="/dashboard" className="hover:text-white transition-colors">
                  Trip Dashboard
                </Link>
              </li>
              <li>
                <Link to="/trips/new" className="hover:text-white transition-colors">
                  Plan a Group Trip
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="font-display text-sm font-bold uppercase tracking-wider text-[#78B8ED]">
              Capabilities
            </h4>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-300">
              <li>AI-Powered Itineraries</li>
              <li>Group Budget &amp; Cost Split</li>
              <li>Collaborative Place Voting</li>
              <li>Interactive Route Maps</li>
              <li>Weather-Ready Packing Lists</li>
            </ul>
          </div>

          <div>
            <h4 className="font-display text-sm font-bold uppercase tracking-wider text-[#78B8ED]">
              {isAuthenticated ? 'Your Workspace' : 'Get Started'}
            </h4>
            <p className="mt-4 text-sm text-slate-300">
              {isAuthenticated
                ? 'Jump back into your active trips, budgets, and shared itineraries.'
                : 'Ready to replace messy spreadsheets and 200-message group chats?'}
            </p>
            {!isLoading && (
              isAuthenticated ? (
                <Link
                  to="/dashboard"
                  className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#78B8ED] px-4 py-2.5 text-xs font-bold text-[#172B45] transition-colors hover:bg-[#397FC5] hover:text-white"
                >
                  <LayoutDashboard className="h-3.5 w-3.5" />
                  Go to Dashboard
                </Link>
              ) : (
                <Link
                  to="/signup"
                  className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#78B8ED] px-4 py-2.5 text-xs font-bold text-[#172B45] transition-colors hover:bg-[#397FC5] hover:text-white"
                >
                  <Mail className="h-3.5 w-3.5" />
                  Create Free Account
                </Link>
              )
            )}
          </div>
        </div>

        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-white/10 pt-8 text-xs text-slate-400 sm:flex-row">
          <p>© {new Date().getFullYear()} Wanderly Travel Tech. All rights reserved.</p>
          <div className="flex items-center gap-6">
            <span>Privacy Policy</span>
            <span>Terms of Service</span>
            <span>Built for Group Adventures</span>
          </div>
        </div>
      </div>
    </footer>
  );
}

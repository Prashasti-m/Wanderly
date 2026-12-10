import React from 'react';
import { Link } from 'react-router-dom';
import { Globe, Instagram, Twitter, Github, Mail } from 'lucide-react';
import WanderlyLogo from '../assets/WanderlyLogo';

export default function Footer() {
  return (
    <footer className="bg-[#172B4D] text-white">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4">
          <div className="lg:col-span-1">
            <WanderlyLogo light showTagline />
            <p className="mt-4 text-sm leading-relaxed text-slate-300">
              Your group. Your budget. One unforgettable journey. Collaborative trip planning built
              for modern friend groups.
            </p>
            <div className="mt-5 flex items-center gap-3">
              {[
                { icon: Twitter, label: 'Twitter', href: '#twitter' },
                { icon: Instagram, label: 'Instagram', href: '#instagram' },
                { icon: Github, label: 'GitHub', href: '#github' },
                { icon: Globe, label: 'Community', href: '#community' },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <a
                    key={item.label}
                    href={item.href}
                    onClick={(e) => e.preventDefault()}
                    aria-label={item.label}
                    className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-slate-200 transition-colors hover:bg-[#087E83] hover:text-white"
                  >
                    <Icon className="h-4 w-4" />
                  </a>
                );
              })}
            </div>
          </div>

          <div>
            <h4 className="font-display text-sm font-bold uppercase tracking-wider text-[#65B9D2]">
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
            <h4 className="font-display text-sm font-bold uppercase tracking-wider text-[#65B9D2]">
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
            <h4 className="font-display text-sm font-bold uppercase tracking-wider text-[#65B9D2]">
              Get Started
            </h4>
            <p className="mt-4 text-sm text-slate-300">
              Ready to replace messy spreadsheets and 200-message group chats?
            </p>
            <Link
              to="/signup"
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#FFAA5C] px-4 py-2.5 text-xs font-bold text-[#172B4D] transition-colors hover:bg-[#F08E35] hover:text-white"
            >
              <Mail className="h-3.5 w-3.5" />
              Create Free Account
            </Link>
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

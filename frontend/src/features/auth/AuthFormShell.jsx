import React from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import WanderlyLogo from '../../assets/WanderlyLogo';
import SmartImage from '../../components/SmartImage';

export default function AuthFormShell({ title, subtitle, children, footerText, footerLinkLabel, footerLinkTo, footerLinkState }) {
  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-[#F8FAFC]">
      {/* Visual Side Panel */}
      <div className="relative hidden lg:flex lg:col-span-5 flex-col justify-between overflow-hidden bg-[#172B4D] p-10 text-white">
        <SmartImage
          src="https://images.unsplash.com/photo-1539635278303-d4002c07eae3?auto=format&fit=crop&w=1200&q=80"
          alt="Friends traveling together"
          className="absolute inset-0 h-full w-full object-cover opacity-35"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-[#087E83]/85 via-[#172B4D]/80 to-[#172B4D]/95" />

        <div className="relative z-10">
          <Link to="/">
            <WanderlyLogo light showTagline />
          </Link>
        </div>

        <div className="relative z-10 space-y-6">
          <span className="inline-block rounded-full bg-white/15 px-3.5 py-1 text-xs font-semibold text-[#FFAA5C] backdrop-blur-sm">
            Group Travel, Simplified
          </span>
          <h2 className="font-display text-3xl font-extrabold leading-tight">
            Your group. Your budget. One unforgettable journey.
          </h2>
          <ul className="space-y-3 text-sm text-white/85">
            {[
              'Align everyone’s budget and travel vibe before booking',
              'Vote together on restaurants, stays, and must-see spots',
              'Split shared costs automatically with zero awkward math',
            ].map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <CheckCircle2 className="h-4.5 w-4.5 text-[#FFAA5C] shrink-0 mt-0.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative z-10 text-xs text-white/60">
          © {new Date().getFullYear()} Wanderly · Collaborative Travel Platform
        </p>
      </div>

      {/* Form Container */}
      <div className="flex flex-col justify-center px-4 py-10 sm:px-8 lg:col-span-7">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 lg:hidden">
            <Link to="/">
              <WanderlyLogo showTagline />
            </Link>
          </div>

          <div className="rounded-3xl border border-slate-100 bg-white p-7 sm:p-9 shadow-card">
            <h1 className="font-display text-2xl font-extrabold text-[#172B4D]">{title}</h1>
            <p className="mt-1.5 text-sm text-slate-500">{subtitle}</p>

            <div className="mt-6">{children}</div>

            <p className="mt-6 text-center text-sm text-slate-500">
              {footerText}{' '}
              <Link
                to={footerLinkTo}
                state={footerLinkState}
                className="font-semibold text-[#087E83] hover:text-[#066367] underline-offset-2 hover:underline"
              >
                {footerLinkLabel}
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

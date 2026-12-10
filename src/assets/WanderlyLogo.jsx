import React from 'react';

export default function WanderlyLogo({ className = '', showTagline = false, light = false }) {
  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#087E83] to-[#65B9D2] shadow-sm">
        <svg
          viewBox="0 0 32 32"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="h-5 w-5"
          aria-hidden="true"
        >
          <path
            d="M5 10L10.5 23L16 12.5L21.5 23L27 10"
            stroke="white"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="16" cy="7.5" r="2.2" fill="#FFAA5C" />
        </svg>
      </div>
      <div className="flex flex-col leading-none">
        <span
          className={`font-display text-xl font-extrabold tracking-tight ${
            light ? 'text-white' : 'text-[#172B4D]'
          }`}
        >
          Wander<span className={light ? 'text-[#FFAA5C]' : 'text-[#087E83]'}>ly</span>
        </span>
        {showTagline && (
          <span
            className={`mt-0.5 text-[10px] font-medium tracking-wide ${
              light ? 'text-white/75' : 'text-slate-500'
            }`}
          >
            GROUP TRIP PLANNER
          </span>
        )}
      </div>
    </div>
  );
}

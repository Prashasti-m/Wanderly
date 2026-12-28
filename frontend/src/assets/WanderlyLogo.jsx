import React from 'react';

export default function WanderlyLogo({
  className = '',
  showTagline = false,
  light = false,
  compact = false,
}) {
  return (
    <div className={`inline-flex items-center ${compact ? 'gap-2.5' : 'gap-[11px]'} select-none ${className}`}>
      <img
        src="/images/wanderly-logo.svg"
        alt=""
        aria-hidden="true"
        className={`${compact ? 'h-10 w-10' : 'h-[46px] w-[46px]'} shrink-0 object-contain`}
      />
      <div className="flex flex-col leading-none">
        <span
          className={`font-[Montserrat] ${compact ? 'text-[17px]' : 'text-[24px]'} font-semibold uppercase ${
            light ? 'text-white' : 'text-[#174B83]'
          }`}
          style={{ letterSpacing: compact ? '2px' : '4px' }}
        >
          Wanderly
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

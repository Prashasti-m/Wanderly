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
          className={`${compact ? 'text-xl' : 'text-2xl'} font-bold tracking-[-0.03em] ${
            light ? 'text-white' : 'text-navy'
          }`}
        >
          Wanderly
        </span>
        {showTagline && (
          <span className={`mt-1 text-xs font-medium ${light ? 'text-white/80' : 'text-muted'}`}>
            Group trip planner
          </span>
        )}
      </div>
    </div>
  );
}

import React from 'react';

const TONES = {
  teal: {
    iconWrap: 'bg-[#E1EEFF] text-[#256FE8]',
    border: 'hover:border-[#C7DEFF]',
    watermark: 'text-[#C6DEFF]',
  },
  sky: {
    iconWrap: 'bg-[#D7F4EC] text-[#0CA789]',
    border: 'hover:border-[#B6EADC]',
    watermark: 'text-[#B2E8DA]',
  },
  amber: {
    iconWrap: 'bg-[#FFEDD6] text-[#EE8828]',
    border: 'hover:border-[#FAD6AD]',
    watermark: 'text-[#F8D09E]',
  },
  navy: {
    iconWrap: 'bg-[#EBE8FF] text-[#6E5BE0]',
    border: 'hover:border-[#D4CEFF]',
    watermark: 'text-[#D0C8FF]',
  },
};

function CardWatermark({ tone }) {
  if (tone === 'sky') {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 110 72"
        preserveAspectRatio="xMaxYMax meet"
        className="pointer-events-none absolute bottom-1 right-1 z-0 h-14 w-20 object-contain opacity-55"
        fill="none"
      >
        <path
          d="M4 58C26 52 44 39 68 31"
          stroke="#9CD7C7"
          strokeWidth="1.5"
          strokeDasharray="4 4"
          strokeLinecap="round"
        />
        <g transform="translate(64 12) rotate(-14)">
          <path d="M2 18L36 4L24 30L17 19L2 18Z" fill="#CFEAE5" />
          <path d="M36 4L17 19L24 30L36 4Z" fill="#B5DFD6" />
        </g>
      </svg>
    );
  }

  if (tone === 'amber') {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 100 72"
        preserveAspectRatio="xMaxYMax meet"
        className="pointer-events-none absolute bottom-1 right-1.5 z-0 h-14 w-16 object-contain opacity-60"
        fill="none"
      >
        <ellipse cx="36" cy="58" rx="18" ry="6" fill="#FBE0BE" />
        <path d="M18 48v10c0 3.3 8 6 18 6s18-2.7 18-6V48" fill="#FCE7CC" />
        <ellipse cx="36" cy="48" rx="18" ry="6" fill="#FDEFD9" />
        <ellipse cx="66" cy="50" rx="18" ry="6" fill="#F8D4A8" />
        <path d="M48 34v16c0 3.3 8 6 18 6s18-2.7 18-6V34" fill="#FBE0BE" />
        <ellipse cx="66" cy="34" rx="18" ry="6" fill="#FDEFD9" />
        <path d="M48 24v10c0 3.3 8 6 18 6s18-2.7 18-6V24" fill="#F8D4A8" />
        <ellipse cx="66" cy="24" rx="18" ry="6" fill="#FCE8CE" />
      </svg>
    );
  }

  if (tone === 'navy') {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 100 72"
        preserveAspectRatio="xMaxYMax meet"
        className="pointer-events-none absolute bottom-1 right-1.5 z-0 h-14 w-16 object-contain opacity-60"
        fill="none"
      >
        <g transform="rotate(-9 52 38)">
          <rect x="20" y="14" width="60" height="46" rx="7" fill="#E3E0FB" stroke="#CFC8F7" strokeWidth="2" />
          <rect x="26" y="20" width="48" height="26" rx="3.5" fill="#F2F0FE" />
          <path d="M26 42L40 29L51 39L59 32L74 46V46H26V42Z" fill="#CBC3F7" />
          <circle cx="60" cy="27" r="4" fill="#DCD6FB" />
        </g>
      </svg>
    );
  }

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 120 72"
      preserveAspectRatio="xMaxYMax meet"
      className="pointer-events-none absolute bottom-0 right-0 z-0 h-14 w-24 object-contain opacity-55"
      fill="none"
    >
      <path d="M12 72L48 26L74 52L94 34L120 72H12Z" fill="#D9E8FB" />
      <path d="M48 26L58 44L44 41L36 47L48 26Z" fill="#EEF5FF" />
    </svg>
  );
}

export default function BudgetCard({
  label,
  value,
  subtext,
  icon: Icon,
  tone = 'teal',
  progress,
}) {
  const styles = TONES[tone] || TONES.teal;

  return (
    <div
      className={`relative min-h-[124px] overflow-hidden rounded-[20px] border border-[#E4ECF6] bg-white px-4 py-4 shadow-[0_10px_28px_-20px_rgba(21,84,199,0.28)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_16px_32px_-20px_rgba(21,84,199,0.34)] sm:px-5 sm:py-4.5 ${styles.border}`}
    >
      <div className="relative z-10 flex h-full items-start gap-3.5">
        {Icon && (
          <div className={`mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${styles.iconWrap}`}>
            <Icon className="h-5 w-5" strokeWidth={2.2} />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold uppercase leading-[1.28] tracking-[0.04em] text-[#274066]">
            {label}
          </p>
          <p className="mt-1.5 font-display text-[26px] font-extrabold leading-none tracking-tight text-[#0F274D]">
            {value}
          </p>
          {subtext && (
            <p className="mt-2 truncate text-[11px] font-medium leading-4 text-[#73849F]">
              {subtext}
            </p>
          )}
        </div>
      </div>

      <CardWatermark tone={tone} />

      {typeof progress === 'number' && (
        <div className="relative z-10 mt-4">
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#2573EC] to-[#78B8ED] transition-all duration-500"
              style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

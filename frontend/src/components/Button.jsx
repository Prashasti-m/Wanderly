import React from 'react';

const VARIANTS = {
  primary:
    'bg-[#0866E9] text-white hover:bg-[#102A50] shadow-sm hover:shadow-glow focus-visible:ring-[#0866E9]',
  secondary:
    'bg-[#E4EEFC] text-[#102A50] hover:bg-[#AFCBF1]/35 border border-[#AFCBF1]/40 focus-visible:ring-[#0866E9]',
  accent:
    'bg-[#0866E9] text-white hover:bg-[#102A50] shadow-sm focus-visible:ring-[#0866E9]',
  blue:
    'bg-[#0866E9] text-white hover:bg-[#102A50] shadow-[0_8px_18px_rgba(8,102,233,0.18)] focus-visible:ring-[#0866E9]',
  outline:
    'bg-white text-[#102A50] border border-[#E2E8F0] hover:border-[#0866E9]/50 hover:bg-[#F2F6FC] focus-visible:ring-[#0866E9]',
  ghost:
    'bg-transparent text-[#64748B] hover:bg-[#F8FAFD] hover:text-[#102A50] focus-visible:ring-[#AFCBF1]',
  danger:
    'bg-rose-50 text-rose-600 border border-rose-200 hover:bg-rose-600 hover:text-white focus-visible:ring-rose-500',
};

const SIZES = {
  sm: 'px-3.5 py-2 text-xs rounded-xl gap-1.5',
  md: 'px-4.5 py-2.5 px-5 text-sm rounded-xl gap-2',
  lg: 'px-6 py-3.5 text-base rounded-2xl gap-2.5',
};

export default function Button({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  disabled = false,
  iconLeft,
  iconRight,
  onClick,
  ...rest
}) {
  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex items-center justify-center font-semibold transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none active:scale-[0.99] ${
        VARIANTS[variant] || VARIANTS.primary
      } ${SIZES[size] || SIZES.md} ${className}`}
      {...rest}
    >
      {iconLeft && <span className="shrink-0">{iconLeft}</span>}
      {children}
      {iconRight && <span className="shrink-0">{iconRight}</span>}
    </button>
  );
}

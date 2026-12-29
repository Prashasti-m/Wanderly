import React from 'react';

const VARIANTS = {
  primary:
    'bg-[#397FC5] text-white hover:bg-[#123B63] shadow-sm hover:shadow-glow focus-visible:ring-[#397FC5]',
  secondary:
    'bg-[#DCEEFF] text-[#123B63] hover:bg-[#78B8ED]/35 border border-[#78B8ED]/40 focus-visible:ring-[#397FC5]',
  accent:
    'bg-[#087E8B] text-white hover:bg-[#123B63] shadow-sm focus-visible:ring-[#087E8B]',
  blue:
    'bg-[#397FC5] text-white hover:bg-[#123B63] shadow-[0_8px_18px_rgba(57,127,197,0.18)] focus-visible:ring-[#397FC5]',
  outline:
    'bg-white text-[#123B63] border border-[#DCE7F2] hover:border-[#397FC5]/50 hover:bg-[#F5F9FE] focus-visible:ring-[#397FC5]',
  ghost:
    'bg-transparent text-[#64748B] hover:bg-[#EDF4FB] hover:text-[#123B63] focus-visible:ring-[#78B8ED]',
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

import React from 'react';

const VARIANTS = {
  primary:
    'bg-[#087E83] text-white hover:bg-[#066367] shadow-sm hover:shadow-glow focus-visible:ring-[#087E83]',
  secondary:
    'bg-[#65B9D2]/15 text-[#087E83] hover:bg-[#65B9D2]/25 border border-[#65B9D2]/30 focus-visible:ring-[#65B9D2]',
  accent:
    'bg-[#FFAA5C] text-[#172B4D] hover:bg-[#F08E35] hover:text-white shadow-sm focus-visible:ring-[#FFAA5C]',
  outline:
    'bg-white text-[#172B4D] border border-slate-200 hover:border-[#087E83]/40 hover:bg-[#F8FAFC] focus-visible:ring-[#087E83]',
  ghost:
    'bg-transparent text-[#42526E] hover:bg-slate-100 hover:text-[#172B4D] focus-visible:ring-slate-300',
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

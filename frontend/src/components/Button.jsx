import React from 'react';
import { Link } from 'react-router-dom';
import { Loader2 } from 'lucide-react';

const VARIANTS = {
  primary: 'bg-action text-white hover:bg-navy',
  secondary: 'border border-action bg-white text-action hover:bg-wash hover:text-navy',
  accent: 'bg-navy text-white hover:bg-ink',
  blue: 'bg-action text-white hover:bg-navy',
  outline: 'border border-slate-300 bg-white text-ink hover:border-navy',
  ghost: 'bg-transparent text-muted hover:bg-wash hover:text-navy',
  danger: 'border border-rose-300 bg-white text-rose-700 hover:border-rose-600 hover:bg-rose-600 hover:text-white',
  inverse: 'bg-white text-navy hover:bg-pale',
  inverseOutline: 'border border-white/50 bg-transparent text-white hover:border-white hover:bg-white hover:text-navy',
};

const SIZES = {
  sm: 'min-h-9 [@media(pointer:coarse)]:min-h-11 px-3.5 py-1.5 text-sm gap-1.5',
  md: 'min-h-11 px-5 py-2.5 text-sm gap-2',
  lg: 'min-h-[52px] px-6 py-3 text-base gap-2.5',
};

/**
 * The one button. Pass `to` when it navigates, so it renders a real link instead of a
 * button nested inside one.
 */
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
  to,
  ...rest
}) {
  // A label ending in dots means the work is under way, so it always comes with the spinner.
  const busy = typeof children === 'string' && /(\.\.\.|…)\s*$/.test(children);
  const classes = `tap group inline-flex items-center justify-center rounded text-center font-semibold leading-tight disabled:pointer-events-none ${busy ? 'disabled:opacity-80' : 'disabled:opacity-50'} ${
    VARIANTS[variant] || VARIANTS.primary
  } ${SIZES[size] || SIZES.md} ${className}`;
  const content = (
    <>
      {busy ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" /> : iconLeft && <span className="shrink-0">{iconLeft}</span>}
      {children}
      {!busy && iconRight && <span className="arrow-nudge shrink-0">{iconRight}</span>}
    </>
  );

  if (to) {
    return (
      <Link to={to} onClick={onClick} className={classes} {...rest}>
        {content}
      </Link>
    );
  }

  return (
    <button type={type} disabled={disabled} onClick={onClick} className={classes} {...rest}>
      {content}
    </button>
  );
}

import React from 'react';

/** One loader for every page: someone walking up to the summit while the work is done. */
export default function Loader({ title = 'Getting things ready', full = false, compact = false, className = '' }) {
  return (
    <div role="status" className={`loader-in flex flex-col items-center justify-center text-center ${full ? 'min-h-[100dvh] bg-paper' : compact ? 'py-6' : 'min-h-[56svh] py-12'} ${className}`}>
      <img src="/scenes/climb.svg" alt="" width="320" height="156" className={compact ? 'w-40' : 'w-64 sm:w-80'} />
      <p className={`mt-5 font-bold tracking-[-0.025em] text-ink ${compact ? 'text-base' : 'text-2xl'}`}>{title}</p>
    </div>
  );
}

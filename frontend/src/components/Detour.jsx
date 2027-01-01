import React from 'react';
import WanderlyLogo from '../assets/WanderlyLogo';
import Button from './Button';

/** What people see when a page cannot be shown: what happened and two ways on. */
export default function Detour({ title, text, onRetry }) {
  return (
    <main className="flex min-h-[100dvh] flex-col bg-paper text-ink">
      <div className="frame flex h-14 items-center sm:h-[4.5rem]">
        <a href="/" aria-label="Wanderly home"><WanderlyLogo compact /></a>
      </div>
      <div className="frame flex flex-1 flex-col items-center justify-center pb-24 text-center">
        <img src="/scenes/climb.svg" alt="" width="320" height="156" className="w-64 sm:w-80" />
        <h1 className="mt-6 max-w-[18ch] text-[1.75rem] font-bold leading-tight tracking-[-0.035em] sm:text-[2.5rem] sm:leading-tight">{title}</h1>
        <p className="mt-3 max-w-[40ch] text-base leading-relaxed text-muted">{text}</p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          {onRetry && <Button onClick={onRetry}>Try again</Button>}
          <a href="/" className="tap inline-flex min-h-11 items-center rounded-xl px-5 text-[15px] font-semibold text-action hover:bg-pale">Go to the home page</a>
        </div>
      </div>
    </main>
  );
}

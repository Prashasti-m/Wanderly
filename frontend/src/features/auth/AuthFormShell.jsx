import React from 'react';
import { Link } from 'react-router-dom';
import WanderlyLogo from '../../assets/WanderlyLogo';
import PeakScene from '../../components/PeakScene';

/** Form on a white column with the mountain scene beside it. */
export default function AuthFormShell({
  title,
  subtitle,
  children,
  footerText,
  footerLinkLabel,
  footerLinkTo,
  footerLinkState,
}) {
  return (
    <main className="grid min-h-[100dvh] bg-white lg:grid-cols-[minmax(480px,5fr)_7fr]">
      <div className="flex flex-col px-5 py-6 sm:px-10 lg:px-14">
        <Link to="/" className="self-start" aria-label="Wanderly home">
          <WanderlyLogo />
        </Link>

        <section className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center py-10">
          <h1 className="text-[2.25rem] font-bold leading-[1.05] tracking-[-0.035em] text-ink sm:text-[2.75rem]">
            {title}
          </h1>
          <p className="mt-3 text-base leading-relaxed text-muted">{subtitle}</p>

          <div className="mt-8">{children}</div>

          <p className="mt-7 text-base text-muted">
            {footerText}{' '}
            <Link
              to={footerLinkTo}
              state={footerLinkState}
              className="link-draw font-semibold text-action hover:text-navy"
            >
              {footerLinkLabel}
            </Link>
          </p>
        </section>
      </div>

      <div className="hidden p-3 lg:block">
        <div className="sticky top-3 h-[calc(100vh-1.5rem)] overflow-hidden rounded-3xl">
          <PeakScene />
          <p className="absolute inset-x-0 top-[9%] px-10 text-center text-[clamp(3rem,5.6vw,6rem)] font-bold leading-[0.92] tracking-[-0.05em] text-white">
            See you up there
          </p>
        </div>
      </div>
    </main>
  );
}

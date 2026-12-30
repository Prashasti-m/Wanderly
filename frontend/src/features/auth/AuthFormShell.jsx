import React from 'react';
import { Link } from 'react-router-dom';
import WanderlyLogo from '../../assets/WanderlyLogo';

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
    <main className="flex min-h-screen items-center justify-center bg-[#F2F6FC] px-4 py-8 sm:px-6">
      <div className="w-full max-w-[470px]">
        <div className="mb-6 flex justify-center">
          <Link to="/" aria-label="Wanderly home">
            <WanderlyLogo showTagline />
          </Link>
        </div>

        <section className="rounded-[24px] border border-[#E2E8F0] bg-white px-6 py-7 shadow-[0_12px_34px_-24px_rgba(16,42,80,0.3)] sm:px-8 sm:py-8">
          <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.18em] text-[#0866E9]">
            Wanderly account
          </p>
          <h1 className="font-display text-[2rem] font-extrabold leading-tight text-[#102A50]">
            {title}
          </h1>
          <p className="mt-2 text-[15px] leading-6 text-[#64748B]">{subtitle}</p>

          <div className="mt-6">{children}</div>

          <p className="mt-6 text-center text-sm text-[#64748B]">
            {footerText}{' '}
            <Link
              to={footerLinkTo}
              state={footerLinkState}
              className="font-semibold text-[#0866E9] underline-offset-2 hover:text-[#075BD8] hover:underline"
            >
              {footerLinkLabel}
            </Link>
          </p>
        </section>
      </div>
    </main>
  );
}

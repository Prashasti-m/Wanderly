import React from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import WanderlyLogo from '../../assets/WanderlyLogo';
import SmartImage from '../../components/SmartImage';
import scenicLoginImage from '../../assets/retro-camper-background.png';

export default function AuthFormShell({
  title,
  subtitle,
  children,
  footerText,
  footerLinkLabel,
  footerLinkTo,
  footerLinkState,
  centeredTravel = false,
}) {
  if (centeredTravel) {
    return (
      <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#BFD8F4] px-5">
        <SmartImage
          src={scenicLoginImage}
          alt=""
          className="absolute inset-0 h-full w-full object-cover"
        />

        <Link
          to="/"
          className="absolute left-8 top-8 z-20 flex"
          aria-label="Wanderly home"
        >
          <WanderlyLogo />
        </Link>

        <section className="relative z-10 max-h-[calc(100vh-48px)] w-full max-w-[410px] translate-y-[18px] overflow-y-auto rounded-[28px] border border-white/90 bg-[#DCEBFB]/95 px-6 pb-7 pt-6 shadow-[0_18px_55px_rgba(45,82,128,0.12)] backdrop-blur-[2px] sm:px-8">
          <p className="text-[13px] font-bold uppercase tracking-[0.16em] text-[#3A5F9C]">
            Wanderly account
          </p>
          <h1 className="mt-2 font-display text-[34px] font-extrabold leading-tight text-[#174E9C]">
            {title}
          </h1>
          <p className="mt-2 max-w-[390px] text-[15.5px] font-medium leading-[1.45] text-[#2866A8]">
            {subtitle}
          </p>

          <div className="mt-6">{children}</div>

          <p className="mt-5 text-center text-sm font-medium text-[#285A99]">
            {footerText}{' '}
            <Link
              to={footerLinkTo}
              state={footerLinkState}
              className="font-bold text-[#1E72C9] hover:text-[#174E9C] underline-offset-2 hover:underline"
            >
              {footerLinkLabel}
            </Link>
          </p>
        </section>
      </main>
    );
  }

  return (
    <div className="min-h-screen grid bg-[#F4F6EF] lg:grid-cols-[minmax(0,0.92fr)_minmax(480px,1.08fr)]">
      <div className="relative hidden min-h-screen lg:flex flex-col justify-between overflow-hidden bg-[#172B45] p-12 xl:p-14 text-white">
        <SmartImage
          src={scenicLoginImage}
          alt="Airplane flying over mountains beside a camper van"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(32,35,31,0.08)_0%,rgba(32,35,31,0.18)_45%,rgba(32,35,31,0.82)_100%)]" />
        <div className="absolute -left-28 bottom-16 h-72 w-72 rounded-full border border-[#78B8ED]/20" />
        <div className="absolute -left-16 bottom-28 h-48 w-48 rounded-full border border-white/10" />

        <div className="relative z-10">
          <Link to="/">
            <WanderlyLogo light showTagline />
          </Link>
        </div>

        <div className="relative z-10 max-w-xl space-y-7">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-xs font-bold uppercase tracking-[0.18em] text-[#E7F2A4] backdrop-blur-md">
            <span className="h-1.5 w-1.5 rounded-full bg-[#78B8ED]" />
            Group travel, simplified
          </div>
          <h2 className="font-display max-w-lg text-4xl font-extrabold leading-[1.08] xl:text-[3.25rem]">
            Your people.
            <br />
            Your plans.
            <br />
            One unforgettable trip.
          </h2>
          <ul className="space-y-4 text-sm text-white/80 xl:text-[15px]">
            {[
              'Align everyone’s budget and travel vibe before booking',
              'Vote together on restaurants, stays, and must-see spots',
              'Split shared costs automatically with zero awkward math',
            ].map((item) => (
              <li key={item} className="flex items-start gap-3">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#78B8ED] text-[#172B45]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative z-10 text-xs text-white/60">
          © {new Date().getFullYear()} Wanderly · Collaborative Travel Platform
        </p>
      </div>

      <div className="relative flex min-h-screen flex-col justify-center px-5 py-8 sm:px-10 lg:px-12 xl:px-16">
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute right-[-110px] top-[-110px] h-72 w-72 rounded-full bg-[#78B8ED]/12 blur-3xl" />
        </div>
        <div className="relative mx-auto w-full max-w-[470px]">
          <div className="mb-7 lg:hidden">
            <Link to="/">
              <WanderlyLogo showTagline />
            </Link>
          </div>

          <div className="rounded-[2rem] border border-[#397FC5]/10 bg-white px-6 py-7 shadow-[0_24px_70px_-32px_rgba(39,52,33,0.30)] sm:px-8 sm:py-8">
            <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.18em] text-[#397FC5]">
              Wanderly account
            </p>
            <h1 className="font-display text-[2rem] font-extrabold leading-tight text-[#172B45]">
              {title}
            </h1>
            <p className="mt-2 text-[15px] leading-6 text-[#64748B]">{subtitle}</p>

            <div className="mt-6">{children}</div>

            <p className="mt-6 text-center text-sm text-slate-500">
              {footerText}{' '}
              <Link
                to={footerLinkTo}
                state={footerLinkState}
                className="font-semibold text-[#397FC5] hover:text-[#123B63] underline-offset-2 hover:underline"
              >
                {footerLinkLabel}
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

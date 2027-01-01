import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { glideTo } from '../../utils/glide';

const SECTIONS = [
  { id: 'top', label: 'Start' },
  { id: 'idea', label: 'The idea' },
  { id: 'a-day', label: 'A day away' },
  { id: 'how-it-works', label: 'How it works' },
  { id: 'explore', label: 'Places' },
  { id: 'about', label: 'Get going' },
];

/** Jump to any part of the page, or straight to the next one, without scrolling through the rest. */
export default function SectionRail() {
  const [current, setCurrent] = useState(0);
  const [away, setAway] = useState(false);

  useEffect(() => {
    let frame = 0;
    let rest = 0;
    const read = () => {
      frame = 0;
      const line = window.innerHeight * 0.45;
      const atEnd = window.innerHeight + window.scrollY > document.documentElement.scrollHeight - 80;
      const index = SECTIONS.reduce((found, section, at) => {
        const element = document.getElementById(section.id);
        return element && element.getBoundingClientRect().top <= line ? at : found;
      }, 0);
      setCurrent(atEnd ? SECTIONS.length - 1 : index);
    };
    const onScroll = () => {
      setAway(true);
      window.clearTimeout(rest);
      rest = window.setTimeout(() => setAway(false), 420);
      if (!frame) frame = requestAnimationFrame(read);
    };
    read();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(rest);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  const jump = (index) => glideTo(document.getElementById(SECTIONS[index]?.id));
  const last = current === SECTIONS.length - 1;
  const Icon = last ? ArrowUp : ArrowDown;
  const following = last ? 0 : current + 1;

  return (
    <nav
      aria-label="Parts of this page"
      data-away={away || undefined}
      className={`section-rail fixed bottom-4 right-4 z-30 flex flex-col items-center rounded-full bg-white p-1 text-ink shadow-float min-[1440px]:bottom-auto min-[1440px]:top-1/2 min-[1440px]:-translate-y-1/2 ${
        current === 0 || last ? 'max-[1439px]:hidden' : ''
      }`}
    >
      <ul className="hidden flex-col min-[1440px]:flex">
        {SECTIONS.map((section, index) => {
          const on = index === current;
          return (
            <li key={section.id}>
              <button
                type="button"
                aria-label={section.label}
                aria-current={on || undefined}
                onClick={() => jump(index)}
                className="group relative flex h-8 w-10 items-center justify-center rounded-full"
              >
                <span className={`rail-mark block h-[3px] w-5 rounded-full ${on ? 'bg-action' : 'scale-x-50 bg-slate-400 group-hover:scale-x-75 group-hover:bg-navy'}`} />
                <span className="rail-label pointer-events-none absolute right-full mr-3 whitespace-nowrap rounded bg-ink px-3 py-1.5 text-sm font-medium text-white">
                  {section.label}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        onClick={() => jump(following)}
        aria-label={last ? 'Back to the top' : `Skip to ${SECTIONS[following].label}`}
        className="tap flex h-11 w-11 items-center justify-center rounded-full bg-action text-white hover:bg-navy min-[1440px]:h-10 min-[1440px]:w-10"
      >
        <Icon className="h-5 w-5" />
      </button>
    </nav>
  );
}

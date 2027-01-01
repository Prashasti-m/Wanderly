import React, { useEffect, useRef } from 'react';
import { ArrowRight, Pause, Play } from 'lucide-react';
import Button from '../../components/Button';
import PhotoFade from '../../components/PhotoFade';
import { POPULAR_DESTINATIONS } from '../../data/mockData';
import { CALENDAR, MONTHS } from '../../data/moods';
import { unsplash } from '../../data/photoLibrary';
import { useCycle } from '../../hooks/useCycle';

const PICKS = CALENDAR.map((entry) => ({ ...entry, place: POPULAR_DESTINATIONS.find((item) => item.id === entry.id) })).filter((entry) => entry.place);
/* As wide as this screen can show and no wider: these are the heaviest pictures on the page. */
const WIDTH = Math.min(1800, Math.max(1200, Math.ceil((window.innerWidth * Math.min(1.5, window.devicePixelRatio || 1)) / 200) * 200));
const PICTURES = PICKS.map((entry) => ({ src: unsplash(entry.photo, WIDTH).replace('q=78', 'q=70') }));
const START = Math.max(0, PICKS.findIndex((entry) => entry.month === new Date().getMonth()));

/** The year going by, one place for every month. It starts at this month and comes round again. */
export default function MonthStage({ onOpen, onPlan, covered = false }) {
  const cycle = useCycle(PICKS.length, { delay: 6000, start: START, pause: covered });
  const at = cycle.index;
  const { place, why, month } = PICKS[at];
  const strip = useRef(null);
  const moved = useRef(false);

  // On a phone the months run past the edge, so the current one is kept in view.
  useEffect(() => {
    const row = strip.current;
    const chosen = row.children[at];
    row.scrollTo({ left: chosen.offsetLeft - (row.clientWidth - chosen.offsetWidth) / 2, behavior: moved.current ? 'smooth' : 'instant' });
    moved.current = true;
  }, [at]);

  return (
    <section ref={cycle.ref} aria-label="Where to go, month by month" className="relative isolate flex h-[25rem] sm:h-[min(78svh,42rem)] sm:min-h-[33rem] flex-col justify-between overflow-hidden rounded-3xl bg-navy text-white">
      <div className="absolute inset-0 -z-10">
        <PhotoFade photos={PICTURES} cycle={cycle} eager />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(15,33,56,0.55),rgba(15,33,56,0)_32%,rgba(15,33,56,0.1)_45%,rgba(15,33,56,0.88))]" />
      </div>
      <div className="flex items-start justify-between gap-4 py-2.5 pl-4 pr-2 sm:py-7 sm:pl-10 sm:pr-7">
        <h1 className="pt-2.5 text-base font-bold sm:pt-2 tracking-[-0.02em] sm:text-2xl">Where to go in {MONTHS[month]}</h1>
        <button
          type="button"
          aria-label={cycle.playing ? 'Pause the months' : 'Play the months'}
          onClick={() => cycle.setPlaying((value) => !value)}
          className="tap flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-white/15"
        >
          {cycle.playing ? <Pause className="h-4 w-4" fill="currentColor" strokeWidth={0} /> : <Play className="h-4 w-4" fill="currentColor" strokeWidth={0} />}
        </button>
      </div>
      <div {...cycle.holdProps}>
        <div key={place.id} aria-live={cycle.running ? 'off' : 'polite'} className="day-words flex flex-col gap-4 px-4 sm:gap-6 sm:px-10 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <h2 className="text-[2.125rem] sm:text-[clamp(2.5rem,7vw,6rem)] font-bold leading-[0.92] tracking-[-0.045em]">{place.name}</h2>
            <p className="mt-1.5 text-base leading-snug text-white sm:mt-3 sm:text-xl">{why}</p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2.5 max-sm:[&>*]:!h-11 max-sm:[&>*]:!min-h-11 max-sm:[&>*]:flex-1 max-sm:[&>*]:!px-2 max-sm:[&>*]:!text-[15px] sm:gap-3">
            <Button size="lg" variant="inverse" onClick={() => onPlan(place)} iconRight={<ArrowRight className="h-5 w-5" />}>Plan this trip</Button>
            <Button size="lg" variant="inverseOutline" onClick={() => onOpen(place, PICTURES[at].src)}>See a day there</Button>
          </div>
        </div>
        <div ref={strip} role="group" aria-label="Month" className="no-scrollbar relative mt-3 flex overflow-x-auto px-2 pb-2 sm:mt-6 sm:px-8 sm:pb-6">
          {PICKS.map((entry, index) => {
            const on = index === at;
            return (
              <button
                key={entry.month}
                type="button"
                aria-pressed={on}
                aria-label={MONTHS[entry.month]}
                onClick={() => cycle.go(index)}
                className={`min-h-12 min-w-[3.5rem] flex-1 px-2 pt-2.5 text-left text-[15px] sm:pt-3 sm:text-base font-semibold transition-opacity duration-200 ${on ? '' : 'opacity-75 hover:opacity-100'}`}
              >
                <span className="relative mb-2 block h-0.5 overflow-hidden rounded-full bg-white/40">
                  {on && <span key={String(cycle.running)} className={`absolute inset-0 origin-left bg-white ${cycle.running ? 'seg-fill' : ''}`} style={{ '--wait': `${cycle.delay}ms` }} />}
                </span>
                {MONTHS[entry.month].slice(0, 3)}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

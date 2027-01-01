import React, { useEffect, useMemo, useRef } from 'react';
import { ArrowRight, X } from 'lucide-react';
import Button from '../../components/Button';
import PhotoFade from '../../components/PhotoFade';
import { bestMonths, getMood } from '../../data/moods';
import { useCycle } from '../../hooks/useCycle';
import { formatCurrency } from '../../utils/formatters';

/** One place up close: a day there in photographs, and what it takes to go. */
export default function PlaceView({ place, poster, onClose, onPlan }) {
  const dialog = useRef(null);
  const scenes = useMemo(() => getMood(place, Math.min(1600, Math.max(1000, window.innerWidth))), [place]);
  const cycle = useCycle(scenes.length, { delay: 5600 });
  const scene = scenes[cycle.index];
  const months = bestMonths(place.id);

  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if (!dialog.current.open) dialog.current.showModal();
    return () => { document.body.style.overflow = overflow; };
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="place-view-name"
      onClose={onClose}
      onClick={(event) => event.target === dialog.current && dialog.current.close()}
      className="place-view m-auto h-[100dvh] max-h-none w-full max-w-none overflow-y-auto bg-white p-0 text-ink sm:h-[min(92dvh,52rem)] sm:w-[min(94vw,80rem)] sm:rounded-3xl lg:overflow-hidden"
    >
      <div className="lg:grid lg:h-full lg:grid-cols-[minmax(0,1fr)_25rem]">
        <div ref={cycle.ref} {...cycle.holdProps} className="relative h-[58dvh] min-h-[24rem] overflow-hidden bg-navy text-white lg:h-full">
          <PhotoFade photos={scenes} cycle={cycle} poster={poster} eager />
          <div className="absolute inset-0 bg-[linear-gradient(180deg,transparent_45%,rgba(15,33,56,0.88))]" />
          <div className="absolute inset-x-5 bottom-3 sm:inset-x-8 sm:bottom-5">
            <div key={cycle.index} className="day-words">
              <p className="text-[1.5rem] sm:text-[clamp(1.75rem,3.6vw,3rem)] font-bold leading-[1] tracking-[-0.04em]">{scene.title}</p>
              <p className="mt-2.5 max-w-[44ch] text-lg leading-snug">{scene.text}</p>
            </div>
            <div role="group" aria-label="Time of day" className="mt-5 flex gap-2">
              {scenes.map((item, index) => (
                <button
                  key={item.time}
                  type="button"
                  aria-pressed={index === cycle.index}
                  onClick={() => { cycle.go(index); cycle.setPlaying(false); }}
                  className={`min-h-12 min-w-0 flex-1 text-left text-[15px] font-semibold transition-opacity duration-200 sm:text-base ${index === cycle.index ? '' : 'opacity-75 hover:opacity-100'}`}
                >
                  <span className={`mb-2 block h-0.5 rounded-full transition-colors duration-300 ${index === cycle.index ? 'bg-white' : 'bg-white/40'}`} />
                  <span className="block truncate">{item.time}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-col p-6 sm:p-8 lg:overflow-y-auto">
          <h2 id="place-view-name" className="pr-12 text-[2.25rem] font-bold leading-[1] tracking-[-0.04em]">{place.name}</h2>
          <p className="mt-4 text-lg leading-relaxed text-muted">{place.description}</p>
          <dl className="mt-7 space-y-4 text-base">
            <div><dt className="text-muted">Usually costs</dt><dd className="tnum text-2xl font-bold tracking-[-0.03em]">{formatCurrency(place.avgBudget)} each, {place.duration}</dd></div>
            {months.length > 0 && <div><dt className="text-muted">Lovely in</dt><dd className="text-lg font-semibold">{months.join(' and ')}</dd></div>}
            {place.highlights?.length > 0 && <div><dt className="text-muted">Do not miss</dt><dd className="text-lg font-semibold leading-snug">{place.highlights.join(', ')}</dd></div>}
          </dl>
          <div className="mt-8 lg:mt-auto lg:pt-8">
            <Button size="lg" className="w-full" onClick={() => onPlan(place)} iconRight={<ArrowRight className="h-5 w-5" />}>Plan this trip</Button>
          </div>
        </div>
      </div>
      <button type="button" aria-label="Close" onClick={() => dialog.current.close()} className="tap fixed right-4 top-4 flex h-12 w-12 items-center justify-center rounded-full bg-white text-ink shadow-float hover:bg-pale sm:absolute"><X className="h-5 w-5" /></button>
    </dialog>
  );
}

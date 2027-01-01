import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2 } from 'lucide-react';
import CycleControls from '../../components/CycleControls';
import PhotoViewer from '../../components/PhotoViewer';
import Reel from '../../components/Reel';
import SmartImage from '../../components/SmartImage';
import { getTripPhotos } from '../../data/photoLibrary';
import { useCycle } from '../../hooks/useCycle';
import { getTiming } from '../../utils/tripInsights';

/** The trip's photographs as a film running the full width of the window behind the countdown. */
export default function TripPhotoStage({ trip }) {
  const photos = useMemo(() => getTripPhotos(trip, { width: 1600, max: 8 }), [trip]);
  const cycle = useCycle(photos.length, { delay: 4600 });
  const [viewing, setViewing] = useState(null);
  // First the photographs in view, then, once the page has settled, one more on either side.
  const [reach, setReach] = useState(1);
  const fetched = useRef(new Set());
  useEffect(() => {
    const timer = window.setTimeout(() => setReach(2), 3000);
    return () => window.clearTimeout(timer);
  }, []);
  const timing = getTiming(trip);
  const caption = photos[cycle.index]?.caption;

  return (
    <section ref={cycle.ref} {...cycle.holdProps} aria-label="Photographs of the trip" className="relative left-1/2 w-screen -translate-x-1/2">
      <Reel
        items={photos}
        cycle={cycle}
        label="Trip photographs"
        bend={9}
        haze="#EDF4FB"
        gap={20}
        className="h-[19rem] sm:h-[31rem]"
        cardClass="w-[calc(100vw-2rem)] max-w-[70rem] sm:w-[calc(100vw-9rem)]"
      >
        {(photo, { active, away, index, go }) => {
          if (away <= reach) fetched.current.add(photo.src);
          return (
          <button
            type="button"
            tabIndex={active ? 0 : -1}
            aria-label={active ? `Look at the photographs full screen, starting with ${photo.caption}` : undefined}
            onClick={() => (active ? setViewing(index) : go())}
            className="relative block h-full w-full bg-navy [clip-path:inset(0_round_1.5rem)] focus-visible:-outline-offset-4 focus-visible:outline-white"
          >
            <span data-pan className="absolute inset-0 block will-change-transform">
              {fetched.current.has(photo.src) && <SmartImage src={photo.src} alt="" eager={index < 2} className="h-full w-full object-cover" />}
            </span>
            <span className={`absolute inset-0 bg-[linear-gradient(180deg,rgba(15,33,56,0.3)_0%,rgba(15,33,56,0.04)_34%,rgba(15,33,56,0.86)_100%)] transition-opacity duration-500 ${active ? '' : 'opacity-50'}`} />
          </button>
          );
        }}
      </Reel>

      <div className="pointer-events-none absolute inset-0 mx-auto flex w-[calc(100vw-2rem)] max-w-[70rem] flex-col justify-between p-4 pb-7 text-white sm:w-[calc(100vw-9rem)] sm:p-9 sm:pb-12">
        <p className="tnum flex items-end gap-3 font-bold [text-shadow:0_2px_24px_rgba(15,33,56,0.55)]">
          {timing.phase === 'before' && timing.days > 1 ? (
            <>
              <span className="text-[3.25rem] sm:text-[clamp(4.5rem,10vw,8rem)] leading-[0.74] tracking-[-0.06em]">{timing.days}</span>
              <span className="text-lg leading-none sm:text-2xl sm:leading-none">days<br />to go</span>
            </>
          ) : (
            <span className="text-[1.625rem] sm:text-[clamp(2rem,5vw,4rem)] leading-none tracking-[-0.04em]">{timing.short}</span>
          )}
        </p>
        <div>
          <p className="max-w-[22ch] [text-wrap:balance] text-[1.5rem] sm:text-[clamp(1.9rem,4.4vw,3.5rem)] font-bold leading-[0.98] tracking-[-0.04em] [overflow-wrap:anywhere]">{trip.destination}</p>
          {trip.description && <p className="mt-1.5 line-clamp-2 max-w-[56ch] text-[15px] leading-snug sm:mt-2.5 sm:line-clamp-none sm:text-lg">{trip.description}</p>}
          <div className="pointer-events-auto mt-1.5 flex items-center gap-4 sm:mt-3">
            <CycleControls cycle={cycle} count={photos.length} label="photo" light arrows="sm" className="max-w-xl flex-1" />
            <button
              type="button"
              onClick={() => setViewing(cycle.index)}
              className="tap ml-auto flex min-h-11 max-w-[45%] items-center gap-2.5 rounded-full bg-white px-4 text-[15px] font-semibold text-navy hover:bg-pale"
              aria-label="Look at the photographs full screen"
            >
              <Maximize2 className="h-4 w-4 shrink-0" />
              <span className="hidden truncate sm:block">{caption}</span>
            </button>
          </div>
        </div>
      </div>

      {viewing !== null && <PhotoViewer photos={photos} start={viewing} title={trip.name} onClose={() => setViewing(null)} />}
    </section>
  );
}

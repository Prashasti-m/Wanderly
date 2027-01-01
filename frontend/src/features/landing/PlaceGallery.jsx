import React from 'react';
import { ArrowRight } from 'lucide-react';
import Button from '../../components/Button';
import CycleControls from '../../components/CycleControls';
import Reel from '../../components/Reel';
import SmartImage from '../../components/SmartImage';
import { formatCurrency } from '../../utils/formatters';
import { useCycle } from '../../hooks/useCycle';

/** Places on a curved wall that turns by itself. Drag it, use the arrows, or scroll straight past. */
export default function PlaceGallery({ destinations, onSelect }) {
  const cycle = useCycle(destinations.length, { delay: 3600, start: 1 });

  return (
    <section ref={cycle.ref} {...cycle.holdProps} className="overflow-hidden bg-navy pb-9 pt-12 text-white sm:pb-14 sm:pt-28">
      <div className="frame flex flex-wrap items-end justify-between gap-3.5 sm:gap-5">
        <h2 className="text-[2rem] sm:text-[clamp(2.4rem,6vw,5rem)] font-bold leading-[0.98] tracking-[-0.04em]">Start with a place</h2>
        <Button to="/explore" variant="inverseOutline" iconRight={<ArrowRight className="h-4 w-4" />}>
          All destinations
        </Button>
      </div>

      <Reel
        items={destinations}
        cycle={cycle}
        label="Places to start with"
        gap={24}
        haze="#123B63"
        className="mt-6 h-[clamp(19rem,48svh,26rem)] sm:h-[clamp(22rem,58svh,33rem)] cursor-grab active:cursor-grabbing sm:mt-12"
        cardClass="w-[72vw] max-w-[22rem]"
      >
        {(place, { active, go }) => (
          <button
            type="button"
            tabIndex={active ? 0 : -1}
            onClick={() => (active ? onSelect(place) : go())}
            className="group relative block h-full w-full bg-ink text-left focus-visible:-outline-offset-8 focus-visible:outline-white"
          >
            {/* The photograph stops just short of the edge, so none of it shows past the shading over it. */}
            <span className="absolute inset-0 block [clip-path:inset(2.5px_round_1.4rem)]">
              <span data-pan className="absolute inset-0 block will-change-transform">
                <SmartImage src={place.image} alt="" fallbackLabel="" className="h-full w-full object-cover" />
              </span>
            </span>
            <span className="absolute inset-x-0 bottom-0 block bg-[linear-gradient(180deg,transparent,rgba(15,33,56,0.9)_56%)] p-6 pt-24">
              <span className="block text-[1.75rem] font-bold leading-[1.05] tracking-[-0.03em]">{place.name}</span>
              <span className={`tnum mt-2 flex items-center justify-between gap-3 text-base transition-opacity duration-300 ${active ? '' : 'opacity-0'}`}>
                {place.duration}, {formatCurrency(place.avgBudget)} each
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-navy transition-colors duration-200 group-hover:bg-sky">
                  <ArrowRight className="h-5 w-5" />
                </span>
              </span>
            </span>
          </button>
        )}
      </Reel>

      <div className="frame mt-5 sm:mt-8">
        <CycleControls cycle={cycle} count={destinations.length} label="place" light arrows="sm" className="mx-auto max-w-2xl max-sm:pr-14" />
      </div>
    </section>
  );
}

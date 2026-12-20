import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Compass,
  MapPin,
} from 'lucide-react';
import SmartImage from './SmartImage';

export default function DestinationCarousel({ destinations, onSelect }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [hasCarouselFocus, setHasCarouselFocus] = useState(false);
  const touchStartX = useRef(null);
  const carouselPaused = isHovered || hasCarouselFocus;
  const normalizedActiveIndex = destinations.length ? activeIndex % destinations.length : 0;
  const activeDestination = destinations[normalizedActiveIndex];

  useEffect(() => {
    if (carouselPaused || destinations.length < 2) return undefined;
    const timerId = window.setInterval(() => {
      setActiveIndex((current) => (current + 1) % destinations.length);
    }, 3500);
    return () => window.clearInterval(timerId);
  }, [carouselPaused, destinations.length]);

  const moveCarousel = (direction) => {
    if (destinations.length < 2) return;
    setActiveIndex((current) => (current + direction + destinations.length) % destinations.length);
  };

  if (!activeDestination) return null;

  return (
    <section
      aria-label="Featured destinations"
      className="overflow-hidden bg-gradient-to-br from-[#123B63] via-[#172B45] to-[#123B63] py-14 text-white sm:py-18"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onFocusCapture={() => setHasCarouselFocus(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setHasCarouselFocus(false);
        }
      }}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#78B8ED]">
            <Compass className="h-3.5 w-3.5" />
            Find your somewhere
          </span>
          <h2 className="mt-4 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
            A little inspiration for the road ahead.
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-white/60 sm:text-base">
            Explore the places in your search, then bring your favorite to the whole crew.
          </p>
        </div>

        <div
          className="destination-carousel-stage mx-auto mt-10 max-w-6xl"
          onTouchStart={(event) => {
            touchStartX.current = event.changedTouches[0]?.clientX ?? null;
          }}
          onTouchEnd={(event) => {
            if (touchStartX.current === null) return;
            const delta = touchStartX.current - event.changedTouches[0].clientX;
            if (delta > 45) moveCarousel(1);
            if (delta < -45) moveCarousel(-1);
            touchStartX.current = null;
          }}
          onTouchCancel={() => {
            touchStartX.current = null;
          }}
        >
          {destinations.map((destination, index) => {
            let offset = index - normalizedActiveIndex;
            if (offset > destinations.length / 2) offset -= destinations.length;
            if (offset < -destinations.length / 2) offset += destinations.length;
            if (Math.abs(offset) > 2) return null;

            const isActive = offset === 0;
            return (
              <article
                key={destination.id}
                data-offset={offset}
                role={isActive ? undefined : 'button'}
                tabIndex={isActive ? undefined : 0}
                aria-label={isActive ? undefined : `Show ${destination.name}`}
                aria-current={isActive ? 'true' : undefined}
                onClick={isActive ? undefined : () => setActiveIndex(index)}
                onKeyDown={
                  isActive
                    ? undefined
                    : (event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          setActiveIndex(index);
                        }
                      }
                }
                className="destination-carousel-card group"
                style={{
                  zIndex: 5 - Math.abs(offset),
                  opacity: isActive ? 1 : Math.abs(offset) === 1 ? 0.82 : 0.54,
                }}
              >
                <SmartImage
                  src={destination.image}
                  alt={`${destination.name}, ${destination.country}`}
                  fallbackLabel={destination.name}
                  className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#10150F]/95 via-[#10150F]/20 to-transparent" />
                <div
                  key={isActive ? `${destination.id}-active` : destination.id}
                  className={`absolute inset-x-0 bottom-0 p-5 sm:p-6 ${
                    isActive ? 'destination-carousel-copy' : ''
                  }`}
                >
                  {isActive ? (
                    <>
                      <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#78B8ED]">
                        A place to remember
                      </span>
                      <h3 className="mt-2 font-display text-2xl font-bold leading-tight text-white sm:text-3xl">
                        {destination.name}
                      </h3>
                      <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-medium text-white/80">
                        <MapPin className="h-3.5 w-3.5 text-[#78B8ED]" />
                        {destination.country}
                      </p>
                      <p className="mt-3 line-clamp-3 text-xs leading-relaxed text-white/75 sm:text-sm">
                        {destination.description}
                      </p>
                      <button
                        type="button"
                        onClick={() => onSelect?.(destination)}
                        className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#78B8ED] px-4 py-2.5 text-xs font-bold text-[#172B45] transition-colors hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#123B63]"
                      >
                        Plan a trip here
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </>
                  ) : (
                    <>
                      <h3 className="font-display text-lg font-bold leading-tight text-white sm:text-xl">
                        {destination.name}
                      </h3>
                      <p className="mt-1 inline-flex items-center gap-1 text-xs text-white/75">
                        <MapPin className="h-3.5 w-3.5 text-[#78B8ED]" />
                        {destination.country}
                      </p>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>

        <div className="mt-5 flex items-center justify-center gap-5">
          <button
            type="button"
            onClick={() => moveCarousel(-1)}
            disabled={destinations.length < 2}
            aria-label="Previous destination"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-white/5 text-white transition-colors hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <p className="min-w-16 text-center text-xs font-medium tabular-nums text-white/60">
            <span className="text-sm font-semibold text-white">
              {String(normalizedActiveIndex + 1).padStart(2, '0')}
            </span>
            <span className="mx-1.5">/</span>
            {String(destinations.length).padStart(2, '0')}
          </p>
          <button
            type="button"
            onClick={() => moveCarousel(1)}
            disabled={destinations.length < 2}
            aria-label="Next destination"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-white/5 text-white transition-colors hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
      </div>
    </section>
  );
}

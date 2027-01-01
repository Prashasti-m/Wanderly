import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import SmartImage from '../../components/SmartImage';
import { getMood } from '../../data/moods';
import { atWidth } from '../../data/photoLibrary';
import { formatCurrency } from '../../utils/formatters';

const WIDTHS = [480, 640, 800, 1100];

/**
 * A place as a photograph. Moving the mouse across it goes from morning to evening; a small button
 * goes straight to planning. Each picture waits until it is ready, so the tile never shows a gap.
 */
function PlaceTile({ place, onOpen, onPlan, sizes, className = '' }) {
  const scenes = useMemo(() => getMood(place, 800), [place]);
  const [at, setAt] = useState(-1);
  const [shown, setShown] = useState(-1);
  const [ready, setReady] = useState({});
  // The day's pictures are only fetched once a mouse comes to rest here.
  const [wanted, setWanted] = useState(false);
  const pause = useRef(0);
  const picture = useRef(null);
  useEffect(() => () => window.clearTimeout(pause.current), []);
  useEffect(() => {
    if (at < 0 || ready[at]) setShown(at);
  }, [at, ready]);

  const scrub = (event) => {
    if (event.pointerType !== 'mouse') return;
    const box = event.currentTarget.getBoundingClientRect();
    const next = Math.min(scenes.length - 1, Math.max(0, Math.floor(((event.clientX - box.left) / box.width) * scenes.length)));
    if (at >= 0) {
      if (next !== at) setAt(next);
      return;
    }
    window.clearTimeout(pause.current);
    pause.current = window.setTimeout(() => {
      setWanted(true);
      setAt(next);
    }, 90);
  };
  const leave = () => {
    window.clearTimeout(pause.current);
    setAt(-1);
  };
  const markReady = (index) => (event) => {
    const done = () => setReady((now) => ({ ...now, [index]: true }));
    event.currentTarget.decode().then(done, done);
  };

  return (
    <article onPointerMove={scrub} onPointerLeave={leave} className={`place-tile group relative isolate h-60 overflow-hidden rounded-2xl bg-navy text-white sm:h-[26rem] sm:rounded-3xl ${className}`}>
      <div ref={picture} className="photo-zoom absolute inset-0 -z-10">
        <SmartImage
          src={atWidth(place.image, 800)}
          srcSet={WIDTHS.map((width) => `${atWidth(place.image, width)} ${width}w`).join(', ')}
          sizes={sizes}
          alt=""
          className="absolute inset-0 h-full w-full object-cover"
        />
        {wanted && scenes.map((scene, index) => (
          <img key={scene.time} src={scene.src} alt="" decoding="async" onLoad={markReady(index)} className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-500 ease-in-out ${index === shown ? '' : 'opacity-0'}`} />
        ))}
      </div>
      <button
        type="button"
        onClick={() => onOpen(place, picture.current.querySelector('img')?.currentSrc)}
        className="absolute inset-0 flex flex-col justify-end bg-[linear-gradient(180deg,rgba(15,33,56,0.28),transparent_30%,transparent_45%,rgba(15,33,56,0.86))] p-3.5 text-left focus-visible:-outline-offset-4 focus-visible:outline-white sm:p-6"
      >
        <span aria-hidden="true" className={`mb-3.5 hidden gap-1.5 transition-opacity duration-300 sm:flex ${shown < 0 ? 'opacity-0' : ''}`}>
          {scenes.map((scene, index) => (
            <span key={scene.time} className={`h-0.5 flex-1 rounded-full transition-colors duration-300 ${index === shown ? 'bg-white' : 'bg-white/40'}`} />
          ))}
        </span>
        <span className="block text-xl font-bold leading-[1.02] tracking-[-0.035em] sm:text-[1.75rem]">{place.name}</span>
        <span className="mt-2 flex flex-wrap items-baseline justify-between gap-x-4 text-[15px] sm:text-base">
          <span className="hidden sm:inline">{shown < 0 ? place.vibe : scenes[shown].title}</span>
          <span className="tnum">{formatCurrency(place.avgBudget)}, {place.duration}</span>
        </span>
      </button>
      <button type="button" aria-label={`Plan a trip to ${place.name}`} onClick={() => onPlan(place)} className="tile-plan">
        <span className="tile-plan-text">Plan this trip</span>
        <ArrowRight className="h-4 w-4" />
      </button>
    </article>
  );
}

export default memo(PlaceTile);

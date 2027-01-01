import React, { useRef, useState } from 'react';
import { ArrowRight, Pause, Play } from 'lucide-react';
import Button from '../../components/Button';
import PhotoFade from '../../components/PhotoFade';
import { POPULAR_DESTINATIONS } from '../../data/mockData';
import { getMood } from '../../data/moods';
import { useCycle } from '../../hooks/useCycle';
import { useScene } from '../../hooks/useScene';

/* As large as the window and no larger. Phones get the tall middle of each picture. */
const SIZE = window.innerWidth < 640 ? [760, 1520] : [Math.min(2000, Math.max(1200, Math.ceil(window.innerWidth / 200) * 200))];

const PLACES = [
  ['Kashmir', 'dest-kashmir'],
  ['Goa', 'dest-goa'],
  ['Kerala', 'dest-kerala'],
  ['Rajasthan', 'dest-jaipur'],
].map(([label, id]) => {
  const place = POPULAR_DESTINATIONS.find((item) => item.id === id);
  return { label, place, day: getMood(place, ...SIZE) };
});

/** One day somewhere, from first light to evening, filling the window. */
export default function DayScene() {
  const root = useRef(null);
  const frame = useRef(null);
  const [at, setAt] = useState(0);
  const { place, day, label } = PLACES[at];
  const cycle = useCycle(day.length, { delay: 5600 });
  const scene = day[cycle.index];

  // The picture opens out to the edges of the window as it arrives.
  useScene(root, ({ view, vw }) => {
    const t = Math.min(1, view / 0.5);
    const side = (1 - t) * Math.min(72, vw * 0.05);
    frame.current.style.clipPath = `inset(${side * 0.6}px ${side}px round ${(1 - t) * 36}px)`;
  });

  const choose = (index) => {
    setAt(index);
    cycle.go(0);
  };

  return (
    <section id="a-day" ref={root} aria-label="A day away" className="relative scroll-mt-[-5.5rem] bg-paper text-white">
      <div
        ref={(element) => { frame.current = element; cycle.ref.current = element; }}
        className="relative h-[100svh] min-h-[640px] overflow-clip bg-ink"
      >
        <PhotoFade key={label} photos={day} cycle={cycle} />
        <div aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(180deg,rgba(15,33,56,0.5)_0%,rgba(15,33,56,0)_30%,rgba(15,33,56,0)_42%,rgba(15,33,56,0.86)_100%)]" />

        <div className="frame absolute inset-x-0 top-24 flex flex-wrap items-center gap-x-6 gap-y-1 sm:top-28">
          <h2 className="text-xl font-bold tracking-[-0.02em] sm:text-2xl">A day in</h2>
          <div role="group" aria-label="Choose a place" className="flex gap-x-5 sm:gap-x-6">
            {PLACES.map((item, index) => (
              <button
                key={item.label}
                type="button"
                aria-pressed={index === at}
                onClick={() => choose(index)}
                className={`relative min-h-11 text-lg font-bold tracking-[-0.02em] transition-opacity duration-200 sm:text-2xl ${index === at ? '' : 'opacity-65 hover:opacity-100'}`}
              >
                {item.label}
                <span aria-hidden="true" className={`absolute inset-x-0 bottom-1 h-0.5 origin-left bg-white transition-transform duration-300 ${index === at ? '' : 'scale-x-0'}`} />
              </button>
            ))}
          </div>
        </div>

        <div className="frame absolute inset-x-0 bottom-8 sm:bottom-12">
          <div key={`${label}-${cycle.index}`} aria-live={cycle.playing ? 'off' : 'polite'} className="day-words">
            <p className="max-w-[14ch] text-[clamp(2.75rem,8vw,7.25rem)] font-bold leading-[0.94] tracking-[-0.045em]">{scene.title}</p>
            <p className="mt-4 max-w-[44ch] text-lg leading-snug sm:mt-5 sm:text-2xl">{scene.text}</p>
          </div>
          <div className="mt-8 flex flex-wrap items-end gap-x-8 gap-y-5 sm:mt-10">
            <div role="group" aria-label="Time of day" className="flex min-w-0 flex-1 basis-[20rem] gap-2 sm:gap-4">
              {day.map((item, index) => {
                const on = index === cycle.index;
                return (
                  <button key={item.time} type="button" aria-pressed={on} onClick={() => cycle.go(index)} className={`flex min-h-12 min-w-0 flex-1 flex-col justify-end gap-2.5 text-left text-[15px] font-semibold leading-tight sm:text-lg ${on ? '' : 'text-white/75 hover:text-white'}`}>
                    {item.time}
                    <span className="relative block h-1 overflow-hidden rounded-full bg-white/35">
                      {on && <span key={String(cycle.running)} className={`absolute inset-0 origin-left rounded-full bg-white ${cycle.running ? 'seg-fill' : ''}`} style={{ '--wait': `${cycle.delay}ms` }} />}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-2">
              <button type="button" aria-label={cycle.playing ? 'Pause the day' : 'Play the day'} onClick={() => cycle.setPlaying((value) => !value)} className="tap flex h-12 w-12 items-center justify-center rounded-full hover:bg-white/15">
                {cycle.playing ? <Pause className="h-4 w-4" fill="currentColor" strokeWidth={0} /> : <Play className="h-4 w-4" fill="currentColor" strokeWidth={0} />}
              </button>
              <Button to={`/trips/new?destination=${encodeURIComponent(`${place.name}, ${place.country}`)}`} size="lg" variant="inverse" iconRight={<ArrowRight className="h-5 w-5" />}>
                Take me there
              </Button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

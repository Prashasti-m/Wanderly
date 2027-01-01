import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, ChevronDown, Pause, Play } from 'lucide-react';
import DateRange, { shortDate } from '../../components/DateRange';
import PlacePicker from '../../components/PlacePicker';
import Snow from '../../components/Snow';
import { POPULAR_DESTINATIONS } from '../../data/mockData';
import { getUtcTodayIsoDate, formatCurrency } from '../../utils/formatters';
import { usePhone } from '../../hooks/usePhone';
import { useCycle } from '../../hooks/useCycle';
import { lerp, prefersStill, span, useScene } from '../../hooks/useScene';
import { afterBoot } from '../../utils/boot';
import PhonePlanBar from './PhonePlanBar';
import { PHOTOS, masked } from './scenery';

const DECK_IDS = ['dest-meghalaya', 'dest-kerala', 'dest-jaipur', 'dest-kashmir', 'dest-goa'];
const DECK = DECK_IDS.map((id) => POPULAR_DESTINATIONS.find((place) => place.id === id)).filter(Boolean);

const addDays = (iso, days) => {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
};
/** The scene takes a second and a half to come to rest; the cards follow a moment after that. */
const CARDS_AFTER_MS = 2700;
/* A phone shows the mountain smaller, so it needs less of the photograph. */
const PEAK_WIDTH = window.innerWidth < 640 ? 1800 : 2400;
const nameOf = (place) => `${place.name}, ${place.country}`;
const tripLength = (place) => Math.max(1, (parseInt(place?.duration, 10) || 5) - 1);

function Field({ id, title, children, className = '' }) {
  return (
    <div className={`relative rounded-xl px-3 pb-1 pt-1.5 transition-colors sm:px-4 sm:pb-2 sm:pt-2.5 focus-within:bg-wash hover:bg-wash ${className}`}>
      <label htmlFor={id} className="block text-sm text-muted">{title}</label>
      {children}
    </div>
  );
}

const fieldClass =
  'mt-0.5 block h-7 w-full min-w-0 border-0 !bg-transparent p-0 text-base font-semibold text-ink !shadow-none outline-none focus:outline-none';

/**
 * Where each card of the deck sits, counted back from the front one. Every card lets some of the
 * mountain through. The last seat is the one a card slips into as it leaves the front: a few
 * pixels back along the stack, fading, so the change never leaves the space the cards already take.
 */
const SEATS = [
  { x: 0, y: 0, z: 0, r: 0, o: 0.84 },
  { x: 58, y: -26, z: -120, r: 5, o: 0.72 },
  { x: 108, y: -48, z: -240, r: 9, o: 0.5 },
  { x: 124, y: -55, z: -290, r: 10.5, o: 0 },
  { x: 22, y: -10, z: -50, r: 2, o: 0 },
];

/**
 * The opening scene. One mountain photograph is cut into planes with the headline set
 * between them; scrolling walks the camera forward and the cloud closes over it.
 */
export default function HeroScene() {
  const phone = usePhone();
  return <Hero key={phone ? 'phone' : 'wide'} phone={phone} />;
}

function Hero({ phone }) {
  const navigate = useNavigate();
  const today = getUtcTodayIsoDate();
  const cycle = useCycle(DECK.length, { delay: 5200, offset: CARDS_AFTER_MS + 1200 });
  const front = cycle.index;
  const [plan, setPlan] = useState({
    destination: nameOf(DECK[0]),
    start: addDays(today, 21),
    end: addDays(today, 21 + tripLength(DECK[0])),
    travellers: 4,
  });

  const [cardsIn, setCardsIn] = useState(prefersStill);
  const swipe = useRef(null);
  useEffect(() => {
    let timer = 0;
    const stop = afterBoot(() => {
      timer = window.setTimeout(() => setCardsIn(true), CARDS_AFTER_MS);
    });
    return () => {
      stop();
      window.clearTimeout(timer);
    };
  }, []);

  const section = useRef(null);
  const title = useRef(null);
  const farCloud = useRef(null);
  const range = useRef(null);
  const midCloud = useRef(null);
  const near = useRef(null);
  const bank = useRef(null);
  const copy = useRef(null);
  const deck = useRef(null);
  const tilt = useRef(null);
  const bar = useRef(null);

  useScene(
    section,
    ({ p, x, y, intro, vh }) => {
      const go = span(p, 0, 1);
      const rise = 1 - intro;
      const put = (ref, transform, opacity) => {
        if (!ref.current) return;
        ref.current.style.transform = transform;
        if (opacity !== undefined) ref.current.style.opacity = opacity;
      };

      put(farCloud, `translate3d(${x * -10}px, ${go * vh * 0.1}px, 0)`);
      put(
        title,
        `translate3d(${x * -14}px, ${y * -6 + rise * vh * 0.22 + go * vh * 0.3}px, 0) scale(${1 - go * 0.1})`,
        Math.min(1, intro * 1.6)
      );
      put(range, `translate3d(${x * 10}px, ${y * 5 + rise * vh * 0.1 - go * vh * 0.05}px, 0) scale(${1.03 + go * 0.12})`);
      put(midCloud, `translate3d(${x * 26 - go * 80}px, ${y * 10 + rise * 60 - go * vh * 0.1}px, 0)`);
      put(near, `translate3d(${x * 34}px, ${y * 14 + rise * vh * 0.24 - go * vh * 0.12}px, 0) scale(${1.06 + go * 0.5})`);
      put(bank, `translate3d(${x * 44}px, ${lerp(0, -vh * 0.44, span(p, 0.1, 1))}px, 0)`);
      put(copy, `translate3d(0, ${rise * 50 - go * vh * 0.22}px, 0)`, Math.max(0, intro - span(p, 0.1, 0.4)));
      put(deck, `translate3d(${x * 18}px, ${rise * 140 - go * vh * 0.2}px, 0)`, Math.max(0, intro - span(p, 0.4, 0.75)));
      put(tilt, `rotateX(${y * -7 + go * 14}deg) rotateY(${x * 11 - 9}deg)`);
      put(bar, `translate3d(0, ${rise * 90}px, 0)`, intro);
    },
    { introMs: 1500 }
  );

  const setPlace = (id, typed = '') => {
    const place = POPULAR_DESTINATIONS.find((item) => item.id === id);
    const seat = DECK.findIndex((item) => item.id === id);
    if (seat >= 0) cycle.go(seat);
    setPlan((previous) => ({
      ...previous,
      destination: place ? nameOf(place) : typed,
      end: place ? addDays(previous.start, tripLength(place)) : previous.end,
    }));
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    const params = new URLSearchParams();
    if (plan.destination) params.set('destination', plan.destination);
    if (plan.start) params.set('start', plan.start);
    if (plan.end) params.set('end', plan.end);
    params.set('travellers', String(plan.travellers));
    navigate(`/trips/new?${params.toString()}`);
  };

  return (
    <section ref={section} className="relative h-[122svh] motion-reduce:h-auto sm:motion-safe:h-[138svh]">
      <div className="hero-sky sticky top-0 h-[100svh] min-h-[560px] sm:min-h-[660px] overflow-clip">
        <div ref={farCloud} aria-hidden="true" className="layer inset-0">
          <img src="/scenes/mist-puff.webp" alt="" className="drift absolute left-[58%] top-[9%] w-[46vw] min-w-[420px] opacity-45" />
          <img src="/scenes/mist-puff.webp" alt="" className="drift-back absolute -left-[12%] top-[26%] w-[40vw] min-w-[380px] -scale-x-100 opacity-40" />
        </div>

        <h1 ref={title} className="hero-title layer inset-x-0 text-center font-bold text-white">
          Travel <br className="sm:hidden" />
          together
        </h1>

        <div ref={range} aria-hidden="true" className="layer inset-0 origin-[50%_60%]">
          <div className="hero-plate plate" style={masked(PHOTOS.peak, 'peak-range', PEAK_WIDTH)}>
            <div className="h-full bg-[linear-gradient(180deg,transparent_52%,rgba(18,59,99,0.72)_86%)]" />
          </div>
        </div>
        <div ref={midCloud} aria-hidden="true" className="layer inset-0">
          <img src="/scenes/mist-puff.webp" alt="" className="drift absolute left-[30%] top-[56%] w-[58vw] min-w-[520px] opacity-50" />
        </div>
        <Snow depth={[0, 0.45]} density={1.1} />
        <div ref={near} aria-hidden="true" className="layer inset-0 origin-[50%_78%]">
          <div className="hero-plate plate" style={masked(PHOTOS.peak, 'peak-near', PEAK_WIDTH)} />
        </div>
        <Snow depth={[0.45, 1]} density={0.6} />
        <div ref={bank} aria-hidden="true" className="layer inset-x-[-8%] top-[78%] h-[190%]">
          <img src="/scenes/mist-bank.webp" alt="" className="h-[34svh] w-full object-fill" />
          <div className="-mt-px h-full bg-paper" />
        </div>

        <div className="frame pointer-events-none absolute inset-x-0 bottom-0 top-0 flex flex-col justify-end pb-5 sm:pb-8">
          <div className="flex items-end justify-between gap-4 pb-3 sm:pb-9">
            <div ref={copy} className="relative max-w-[23rem] pb-1 sm:max-w-[min(23rem,38vw)] text-white will-change-transform">
              <span
                aria-hidden="true"
                className="absolute -inset-x-28 -inset-y-24 -z-10 hidden bg-[radial-gradient(closest-side,rgba(15,33,56,0.62),transparent)] sm:block"
              />
              <p className="hidden text-xl leading-snug sm:block lg:text-2xl">
                Agree on a budget, vote on places, plan each day and split the bill. One place for
                the whole group.
              </p>
              <p className="text-base leading-snug sm:hidden">Budget, votes, days and bills in one place.</p>
            </div>

            {!phone && <div className="hero-cards shrink-0" data-in={cardsIn || undefined} inert={cardsIn ? undefined : ''}>
            <div
              ref={(element) => {
                deck.current = element;
                cycle.ref.current = element;
              }}
              {...cycle.holdProps}
              onKeyDown={(event) => ({ ArrowRight: cycle.next, ArrowLeft: cycle.prev })[event.key]?.()}
              onTouchStart={(event) => { swipe.current = event.touches[0].clientX; }}
              onTouchEnd={(event) => {
                const moved = event.changedTouches[0].clientX - swipe.current;
                if (Math.abs(moved) > 32) (moved < 0 ? cycle.next : cycle.prev)();
              }}
              className="pointer-events-auto touch-pan-y will-change-transform [perspective:1100px]"
            >
              <div ref={tilt} className="deck relative mr-9">
                {DECK.map((place, index) => {
                  const seat = SEATS[(index - front + DECK.length) % DECK.length];
                  const isFront = index === front;
                  return (
                    <button
                      key={place.id}
                      type="button"
                      tabIndex={seat.o ? 0 : -1}
                      aria-hidden={!seat.o}
                      aria-pressed={isFront}
                      aria-label={`Choose ${place.name}, ${place.duration}, about ${formatCurrency(place.avgBudget)} each`}
                      onClick={() => setPlace(place.id)}
                      className="deck-card absolute inset-0 rounded-2xl text-left text-white"
                      style={{
                        transform: `translate3d(calc(${seat.x / 320} * var(--deck-shift)), calc(${seat.y / 320} * var(--deck-shift)), ${seat.z}px) rotate(${seat.r / 3}deg)`,
                        opacity: seat.o,
                        pointerEvents: seat.o ? 'auto' : 'none',
                        '--under': seat.z > -100 ? 1 : 0,
                      }}
                    >
                      <img src={place.image} alt="" className="deck-photo h-full w-full rounded-2xl object-cover" />
                      <span className={`absolute inset-x-0 bottom-0 rounded-b-2xl bg-[linear-gradient(180deg,transparent,rgba(15,33,56,0.92)_55%)] px-2.5 pb-2.5 pt-8 transition-opacity sm:px-[8%] sm:pb-[8%] sm:pt-16 ${isFront ? 'delay-500 duration-500' : 'opacity-0 duration-300'}`}>
                        <span className="deck-name block text-sm font-bold leading-tight sm:tracking-[-0.02em]">{place.name}</span>
                        <span className="tnum mt-1 hidden text-sm leading-snug text-white sm:block lg:text-[15px]">
                          {place.duration}, {formatCurrency(place.avgBudget)} each
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                aria-label={cycle.playing ? 'Pause the places' : 'Play the places'}
                onClick={() => cycle.setPlaying((value) => !value)}
                className="tap absolute -bottom-2 -right-2 flex h-11 w-11 items-center justify-center rounded-full text-white sm:-left-14 sm:bottom-0 sm:right-auto"
              >
                <span className="relative flex h-8 w-8 items-center justify-center rounded-full bg-navy/80 sm:h-10 sm:w-10">
                  {cycle.playing ? <Pause className="h-3.5 w-3.5" fill="currentColor" strokeWidth={0} /> : <Play className="h-3.5 w-3.5" fill="currentColor" strokeWidth={0} />}
                  {cycle.running && (
                    <svg key={front} viewBox="0 0 48 48" className="absolute inset-0 hidden h-full w-full -rotate-90 sm:block" aria-hidden="true">
                      <circle cx="24" cy="24" r="22.5" pathLength="1" className="ring-fill !stroke-white" style={{ '--wait': `${cycle.delay}ms` }} />
                    </svg>
                  )}
                </span>
              </button>
            </div>
            </div>}
          </div>

          {phone ? (
            <div
              ref={(element) => {
                bar.current = element;
                cycle.ref.current = element;
              }}
              className="pointer-events-auto will-change-transform"
            >
              <PhonePlanBar
                deck={DECK}
                cycle={cycle}
                plan={plan}
                min={today}
                onSuggest={(place) => setPlan((previous) => ({ ...previous, destination: nameOf(place), end: addDays(previous.start, tripLength(place)) }))}
                onPlace={(destination, place) => setPlace(place?.id || '', destination)}
                onDates={(start, end) => setPlan((previous) => ({ ...previous, start, end }))}
                onSubmit={handleSubmit}
              />
            </div>
          ) : <form
            ref={bar}
            onSubmit={handleSubmit}
            aria-label="Plan a trip"
            className="pointer-events-auto grid grid-cols-2 gap-1 rounded-2xl bg-white p-2 shadow-card will-change-transform sm:rounded-[1.25rem] min-[880px]:grid-cols-[1.7fr_1fr_1fr_0.7fr_auto]"
          >
            <PlacePicker
              id="hero-destination"
              value={plan.destination}
              onChange={(destination, place) => setPlace(place?.id || '', destination)}
              className="col-span-2 min-[880px]:col-span-1"
              trigger={({ id, open, toggle }) => (
                <button type="button" id={id} aria-haspopup="dialog" aria-expanded={open} onClick={toggle} className={`block w-full rounded-xl px-3 pb-1 pt-1.5 text-left sm:px-4 sm:pb-2 sm:pt-2.5 transition-colors hover:bg-wash ${open ? 'bg-wash' : ''}`}>
                  <span className="block text-sm text-muted">Destination</span>
                  <span className="mt-0.5 flex h-7 items-center justify-between gap-3 text-base font-semibold text-ink">
                    <span className="truncate">{plan.destination.replace(/, India$/, '')}</span>
                    <ChevronDown className={`h-4 w-4 shrink-0 text-muted transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
                  </span>
                </button>
              )}
            />
            <DateRange
              start={plan.start}
              end={plan.end}
              min={today}
              onChange={(start, end) => setPlan((previous) => ({ ...previous, start, end }))}
              className="col-span-2"
              trigger={({ open, toggle }) => (
                <button type="button" aria-haspopup="dialog" aria-expanded={open} onClick={toggle} className={`grid w-full grid-cols-2 gap-1 rounded-xl text-left transition-colors hover:bg-wash ${open ? 'bg-wash' : ''}`}>
                  {[['From', plan.start], ['Until', plan.end]].map(([name, date]) => (
                    <span key={name} className="block min-w-0 px-3 pb-1 pt-1.5 sm:px-4 sm:pb-2 sm:pt-2.5">
                      <span className="block text-sm text-muted">{name}</span>
                      <span className="tnum mt-0.5 flex h-7 items-center truncate text-base font-semibold text-ink">{shortDate(date)}</span>
                    </span>
                  ))}
                </button>
              )}
            />
            <Field id="hero-travellers" title="Travellers" className="hidden sm:block">
              <input
                id="hero-travellers"
                type="number"
                required
                min="1"
                max="30"
                inputMode="numeric"
                value={plan.travellers}
                onChange={(event) => setPlan((previous) => ({ ...previous, travellers: event.target.value }))}
                className={fieldClass}
              />
            </Field>
            <button
              type="submit"
              className="tap group col-span-2 flex min-h-12 items-center justify-center gap-3 rounded-xl bg-action sm:min-h-[52px] px-7 text-lg font-semibold text-white hover:bg-navy sm:col-span-1 min-[880px]:min-h-[60px] min-[880px]:max-lg:px-5 min-[880px]:max-lg:text-base"
            >
              Plan this trip
              <ArrowRight className="arrow-nudge h-5 w-5" />
            </button>
          </form>}
        </div>
      </div>
    </section>
  );
}

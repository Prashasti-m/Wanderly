import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, ThumbsDown, ThumbsUp } from 'lucide-react';
import MemberAvatar from '../../components/MemberAvatar';
import { formatCurrency } from '../../utils/formatters';
import { calculateExpenseSplits } from '../../utils/splitCalculator';
import { prefersStill, useScene } from '../../hooks/useScene';
import { useNear } from '../../hooks/useNear';
import { PHOTOS, photo } from './scenery';

/* One example trip, reused by every fragment so the numbers agree with each other. */
const CREW = [
  { id: 'asha', name: 'Asha', avatarColor: '#123B63', budget: 24000 },
  { id: 'dev', name: 'Dev', avatarColor: '#3072B5', budget: 18000 },
  { id: 'meera', name: 'Meera', avatarColor: '#4C7FA8', budget: 21000 },
  { id: 'kabir', name: 'Kabir', avatarColor: '#087E8B', budget: 15000 },
];

const EXPENSES = [
  { id: 'e1', title: 'Homestay, two nights', amount: 9600, paidById: 'asha' },
  { id: 'e2', title: 'Shared taxi to Dawki', amount: 3200, paidById: 'dev' },
  { id: 'e3', title: 'Dinner at the market', amount: 1840, paidById: 'meera' },
];

const PLACES = [
  { id: 'roots', name: 'Double Decker Root Bridge', dislikes: 0 },
  { id: 'dawki', name: 'Dawki River boats', dislikes: 1 },
  { id: 'falls', name: 'Nohkalikai Falls', dislikes: 0 },
];

const DAYS = [
  {
    day: 1,
    title: 'Shillong',
    stops: [
      ['09:30', "Ward's Lake", '1 hr'],
      ['11:15', 'Don Bosco Museum', '2 hr'],
      ['16:00', 'Police Bazaar', '2 hr'],
    ],
  },
  {
    day: 2,
    title: 'Cherrapunji',
    stops: [
      ['07:30', 'Drive to Tyrna village', '2 hr'],
      ['10:00', 'Double Decker Root Bridge', '4 hr'],
      ['16:30', 'Nohkalikai Falls', '1 hr'],
    ],
  },
];

function BudgetFragment({ play }) {
  const max = Math.max(...CREW.map((person) => person.budget));
  const limit = Math.min(...CREW.map((person) => person.budget));
  return (
    <div>
      <ul className="space-y-3">
        {CREW.map((person, index) => (
          <li key={person.id} className="grid grid-cols-[3.75rem_1fr_4.75rem] items-center gap-3 text-base">
            <span className="font-medium">{person.name}</span>
            <span className="h-6">
              <span
                className={`block h-full rounded-md ${play ? 'bar-grow' : ''}`}
                style={{ width: `${(person.budget / max) * 100}%`, animationDelay: `${[120, 240, 340, 420][index]}ms`, backgroundColor: person.avatarColor }}
              />
            </span>
            <span className="tnum text-right font-semibold">{formatCurrency(person.budget)}</span>
          </li>
        ))}
      </ul>
      <p className={`mt-5 flex items-baseline justify-between border-t border-line pt-4 ${play ? 'rise-in' : ''}`} style={{ '--d': '760ms' }}>
        <span className="text-base text-muted">The plan is built to fit</span>
        <span className="tnum text-3xl font-bold tracking-[-0.03em]">{formatCurrency(limit)}</span>
      </p>
    </div>
  );
}

/* The order the example votes come in. */
const BALLOTS = ['dawki', 'roots', 'falls', 'roots', 'dawki', 'roots', 'falls'];

function VoteFragment({ play }) {
  const [votes, setVotes] = useState({});
  const [counted, setCounted] = useState(play && !prefersStill() ? 0 : BALLOTS.length);
  const rows = useRef(new Map());
  const positions = useRef(new Map());

  const ranked = useMemo(
    () =>
      PLACES.map((place) => ({
        ...place,
        likes: BALLOTS.slice(0, counted).filter((id) => id === place.id).length + (votes[place.id] === 'like' ? 1 : 0),
        dislikes: place.dislikes + (votes[place.id] === 'dislike' ? 1 : 0),
      })).sort((a, b) => b.likes - b.dislikes - (a.likes - a.dislikes)),
    [votes, counted]
  );

  // Votes come in one at a time, the way they do from friends.
  useEffect(() => {
    if (counted >= BALLOTS.length) return undefined;
    const timer = window.setTimeout(() => setCounted((count) => count + 1), counted ? 420 : 700);
    return () => window.clearTimeout(timer);
  }, [counted]);

  // FLIP: rows travel to their new rank instead of jumping.
  useLayoutEffect(() => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    rows.current.forEach((element, id) => {
      if (!element) return;
      const top = element.offsetTop;
      const before = positions.current.get(id);
      positions.current.set(id, top);
      if (before === undefined || before === top || still) return;
      element.animate([{ transform: `translateY(${before - top}px)` }, { transform: 'none' }], {
        duration: 420,
        easing: 'cubic-bezier(0.77, 0, 0.175, 1)',
      });
    });
  }, [ranked]);

  const vote = (id, value) =>
    setVotes((previous) => ({ ...previous, [id]: previous[id] === value ? undefined : value }));

  return (
    <ol className="relative border-t border-line">
      {ranked.map((place, index) => (
        <li
          key={place.id}
          ref={(element) => rows.current.set(place.id, element)}
          className="flex items-center gap-4 border-b border-line bg-white py-3"
        >
          <span className="tnum w-6 text-2xl font-bold tracking-[-0.03em] text-action">{index + 1}</span>
          <span className="min-w-0 flex-1 text-base font-medium leading-snug">{place.name}</span>
          <span className="flex shrink-0 gap-1.5">
            {[
              ['like', ThumbsUp, place.likes, `Vote yes for ${place.name}`],
              ['dislike', ThumbsDown, place.dislikes, `Pass on ${place.name}`],
            ].map(([value, Icon, count, label]) => {
              const active = votes[place.id] === value;
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={active}
                  aria-label={`${label}, ${count} votes`}
                  onClick={() => vote(place.id, value)}
                  className={`tap tnum flex h-11 min-w-[3.25rem] items-center justify-center gap-1.5 rounded border text-[15px] font-semibold ${
                    active
                      ? 'border-action bg-action text-white'
                      : 'border-slate-300 bg-white text-ink hover:border-navy'
                  }`}
                >
                  <Icon className="h-4 w-4" strokeWidth={2} />
                  {count}
                </button>
              );
            })}
          </span>
        </li>
      ))}
    </ol>
  );
}

function DayFragment({ play }) {
  const [day, setDay] = useState(2);
  const current = DAYS.find((item) => item.day === day);
  return (
    <div>
      <div className="flex gap-6 border-b border-line" role="group" aria-label="Example days">
        {DAYS.map((item) => (
          <button
            key={item.day}
            type="button"
            aria-pressed={item.day === day}
            onClick={() => setDay(item.day)}
            className={`-mb-px min-h-11 border-b-2 text-base font-semibold transition-colors ${
              item.day === day
                ? 'border-action text-ink'
                : 'border-transparent text-muted hover:text-action'
            }`}
          >
            Day {item.day}
          </button>
        ))}
      </div>
      <ol key={day}>
        {current.stops.map(([time, place, length], index) => (
          <li
            key={time}
            className={`grid grid-cols-[4.5rem_1fr_auto] items-baseline gap-3 border-b border-line py-3.5 ${play ? 'rise-in' : ''}`}
            style={{ '--d': `${[80, 200, 290][index]}ms` }}
          >
            <span className="tnum text-xl font-bold tracking-[-0.02em]">{time}</span>
            <span className="text-base font-medium leading-snug">{place}</span>
            <span className="text-[15px] text-muted">{length}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function SettleFragment({ play }) {
  const { settlements, totalSpent } = useMemo(() => calculateExpenseSplits(CREW, EXPENSES), []);
  return (
    <div className="grid gap-y-5">
      <div>
        <ul className="border-t border-line text-base">
          {EXPENSES.map((expense) => (
            <li key={expense.id} className="flex justify-between gap-3 border-b border-line py-2.5">
              <span>{expense.title}</span>
              <span className="tnum font-semibold">{formatCurrency(expense.amount)}</span>
            </li>
          ))}
        </ul>
        <p className="flex justify-between gap-3 pt-2.5 text-base">
          <span className="text-muted">Spent</span>
          <span className="tnum font-bold">{formatCurrency(totalSpent)}</span>
        </p>
      </div>
      <ul className="border-t border-line">
        {settlements.map((item, index) => (
          <li key={item.id} className={`flex items-center gap-2 border-b border-line py-2 text-base ${play ? 'rise-in' : ''}`} style={{ '--d': `${[300, 440, 550][index] || 600}ms` }}>
            <MemberAvatar name={item.from.name} color={item.from.avatarColor} size="xs" />
            <span className="font-medium">{item.from.name}</span>
            <ArrowRight className="h-4 w-4 shrink-0 text-muted" aria-label="pays" />
            <span className="font-medium">{item.to.name}</span>
            <span className="tnum ml-auto font-bold text-action">{formatCurrency(item.amount)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const CARDS = [
  {
    id: 'cost',
    short: 'Cost',
    title: 'Agree what it costs',
    text: 'Everyone enters what they are comfortable spending. The plan fits the lowest number, so nobody has to say it out loud.',
    photo: PHOTOS.backwater,
    alt: 'Rowing past houseboats on the Kerala backwaters',
    Demo: BudgetFragment,
  },
  {
    id: 'where',
    short: 'Places',
    title: 'Vote on where to go',
    text: 'Anyone can suggest a place. Vote yes or pass, and the list keeps itself in order.',
    photo: PHOTOS.windPalace,
    alt: 'Decorated horses outside the Hawa Mahal in Jaipur',
    Demo: VoteFragment,
  },
  {
    id: 'when',
    short: 'Days',
    title: 'Plan every day',
    text: 'A timed plan for each day with the travel between stops worked out. Replan one day without touching the rest.',
    photo: PHOTOS.hillTown,
    alt: 'A hill town under low cloud',
    Demo: DayFragment,
  },
  {
    id: 'settle',
    short: 'Bills',
    title: 'Come home even',
    text: 'Log what you pay along the way. Wanderly works out the fewest transfers that settle it.',
    photo: PHOTOS.beachHuts,
    alt: 'Painted beach huts under palms in Goa',
    Demo: SettleFragment,
  },
];

/**
 * Four parts of a trip. Pick one and its photograph dissolves in while the real interface on top
 * of it plays through once. Nothing changes until someone asks for it.
 */
export default function TripStack() {
  const root = useRef(null);
  const stage = useRef(null);
  const [at, setAt] = useState(0);
  const [seen, setSeen] = useState(false);
  const near = useNear(stage);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setSeen(true);
      observer.disconnect();
    }, { threshold: 0.35 });
    observer.observe(stage.current);
    return () => observer.disconnect();
  }, []);

  useScene(root, ({ view, x, y }) => {
    const drift = (view - 0.5) * 2;
    stage.current.querySelectorAll('[data-pan]').forEach((photo) => {
      photo.style.transform = `translate3d(${x * -8}px, ${drift * -3}%, 0) scale(1.1)`;
    });
    stage.current.querySelector('[data-work]').style.transform = `translate3d(${x * 8}px, ${y * 5}px, 0)`;
  });

  return (
    <section id="how-it-works" ref={root} className="scroll-mt-[-4rem] bg-paper pb-12 pt-12 sm:pb-28 sm:pt-28">
      <div className="frame">
        <h2 className="text-[2rem] sm:text-[clamp(2.4rem,6vw,5.5rem)] font-bold leading-[0.96] tracking-[-0.045em] text-ink">How a trip comes together</h2>

        <div className="mt-4 grid gap-x-12 gap-y-4 sm:mt-8 sm:gap-y-6 lg:mt-10 lg:grid-cols-[4fr_8fr] lg:items-center">
          <ol className="no-scrollbar max-lg:-mx-4 max-lg:flex max-lg:gap-6 max-lg:overflow-x-auto max-lg:px-4">
            {CARDS.map((card, index) => {
              const on = index === at;
              return (
                <li key={card.id} className="shrink-0 lg:border-t lg:border-line lg:last:border-b">
                  <button type="button" aria-pressed={on} onClick={() => setAt(index)} className={`relative w-full text-left font-bold tracking-[-0.03em] transition-colors duration-200 max-lg:min-h-12 max-lg:pb-2 max-lg:text-lg lg:py-5 lg:text-[clamp(1.5rem,2.3vw,2.1rem)] lg:leading-tight ${on ? 'text-ink' : 'text-muted hover:text-action'}`}>
                    <span className="lg:hidden">{card.short}</span>
                    <span className="hidden lg:inline">{card.title}</span>
                    <span aria-hidden="true" className={`absolute inset-x-0 bottom-0 h-[3px] origin-left rounded-full bg-action transition-transform duration-300 lg:hidden ${on ? '' : 'scale-x-0'}`} />
                  </button>
                  <div className={`step-text hidden lg:grid ${on ? 'is-open' : ''}`} aria-hidden={!on}>
                    <p className="overflow-hidden text-lg leading-relaxed text-muted"><span className="block max-w-[38ch] pb-6">{card.text}</span></p>
                  </div>
                </li>
              );
            })}
          </ol>

          <div ref={stage} className="relative lg:h-[min(42rem,calc(100svh-15rem))] lg:min-h-[33rem]">
            <div className="relative aspect-[16/10] sm:aspect-[16/11] overflow-hidden rounded-3xl bg-pale lg:absolute lg:inset-0 lg:aspect-auto">
              {CARDS.map((card, index) => (
                <img
                  key={card.id}
                  data-pan
                  src={near ? photo(card.photo, window.innerWidth < 640 ? 1000 : 1600) : undefined}
                  alt={index === at ? card.alt : ''}
                  className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ease-in-out will-change-transform ${index === at ? '' : 'opacity-0'}`}
                />
              ))}
            </div>
            <div data-work className="relative mx-3 max-sm:mb-6 -mt-16 will-change-transform sm:mx-8 lg:absolute lg:bottom-8 lg:right-8 lg:mx-0 lg:mt-0 lg:w-[27rem]">
            {/* On a phone the steps still to come lie under this one. */}
            {CARDS.slice(at + 1).map((card, index) => (
              <span key={card.id} aria-hidden="true" className="step-sheet sm:hidden" style={{ '--depth': index + 1 }} />
            )).reverse()}
            <div key={at} className="panel-swap step-front relative grid rounded-3xl bg-white p-5 shadow-float sm:p-7">
              {CARDS.map(({ id, title, text, Demo }, index) => {
                const on = index === at;
                return (
                  <div key={`${id}-${on && seen}`} inert={on ? undefined : ''} className={`col-start-1 row-start-1 min-w-0 ${on ? '' : 'invisible lg:hidden'}`}>
                    <h3 className="text-xl font-bold leading-tight tracking-[-0.03em] text-ink sm:text-2xl sm:leading-tight lg:sr-only">{title}</h3>
                    <p className="mb-4 mt-1.5 text-[15px] leading-snug sm:mb-5 sm:mt-2 sm:text-base sm:leading-relaxed text-muted lg:hidden">{text}</p>
                    <Demo play={on && seen} />
                  </div>
                );
              })}
            </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

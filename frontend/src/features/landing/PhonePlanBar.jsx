import React, { useEffect, useRef, useState } from 'react';
import { MapPin } from 'lucide-react';
import DateRange, { shortDate } from '../../components/DateRange';
import PlacePicker from '../../components/PlacePicker';
import { atWidth } from '../../data/photoLibrary';

const dayOf = (date) => shortDate(date).replace(/^\w+ /, '');
const cell = 'tap flex h-full w-full items-center text-left focus-visible:-outline-offset-2 focus-visible:outline-white';

/**
 * The phone's way to start a trip: one see-through line under the mountain. It suggests each place
 * of the deck once, then rests; touching it keeps the place that is showing.
 */
export default function PhonePlanBar({ deck, cycle, plan, onSuggest, onPlace, onDates, onSubmit, min }) {
  const [touched, setTouched] = useState(false);
  const reachedEnd = useRef(false);
  const { index, setPlaying } = cycle;

  useEffect(() => {
    if (touched) return;
    onSuggest(deck[index]);
    if (index === deck.length - 1) reachedEnd.current = true;
    else if (index === 0 && reachedEnd.current) setPlaying(false);
  }, [index]);

  const keep = () => {
    setTouched(true);
    setPlaying(false);
  };
  const known = deck.findIndex((place) => plan.destination.startsWith(place.name));
  const name = plan.destination.replace(/, India$/, '');

  return (
    <form
      onSubmit={onSubmit}
      onPointerDown={keep}
      onFocus={keep}
      aria-label="Plan a trip"
      className="flex h-16 items-stretch rounded-2xl bg-navy/75 p-1.5 text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.16)] backdrop-blur-md"
    >
      <PlacePicker
        id="hero-destination"
        value={plan.destination}
        onChange={onPlace}
        className="flex-1"
        trigger={({ id, open, toggle }) => (
          <button type="button" id={id} aria-haspopup="dialog" aria-expanded={open} aria-label={`Destination, ${name}`} onClick={toggle} className={`${cell} gap-2.5 rounded-xl pr-2`}>
            <span aria-hidden="true" className="relative flex h-[3.25rem] w-[3.25rem] shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white/15 max-[359px]:hidden">
              <MapPin className="h-5 w-5" />
              {deck.map((place, at) => (
                <img key={place.id} src={atWidth(place.image, 200)} alt="" className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ease-in-out ${at === known ? '' : 'opacity-0'}`} />
              ))}
            </span>
            <span key={name} className="panel-swap line-clamp-2 min-w-0 text-[15px] font-semibold leading-[1.2] max-[359px]:pl-2">{name}</span>
          </button>
        )}
      />
      <DateRange
        start={plan.start}
        end={plan.end}
        min={min}
        onChange={onDates}
        trigger={({ open, toggle }) => (
          <button type="button" aria-haspopup="dialog" aria-expanded={open} aria-label={`Dates, ${shortDate(plan.start)} to ${shortDate(plan.end)}`} onClick={toggle} className={`${cell} tnum relative rounded-xl px-3 text-sm leading-[1.35]`}>
            <span aria-hidden="true" className="absolute inset-y-2 left-0 w-px bg-white/25" />
            <span>{dayOf(plan.start)}<br />{dayOf(plan.end)}</span>
          </button>
        )}
      />
      <button type="submit" aria-label="Plan this trip" className="tap shrink-0 rounded-xl bg-white px-4 text-[15px] font-semibold text-navy focus-visible:outline-white">
        Plan
      </button>
    </form>
  );
}

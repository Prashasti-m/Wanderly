import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import Button from '../../components/Button';
import { shiftDate } from '../../components/DateRange';
import SmartImage from '../../components/SmartImage';
import { getTripPhotos, unsplash } from '../../data/photoLibrary';
import { POPULAR_DESTINATIONS } from '../../data/mockData';
import { CALENDAR, MONTHS } from '../../data/moods';
import { formatCurrency, formatDateRange } from '../../utils/formatters';
import { getTiming, localDay, plural } from '../../utils/tripInsights';
import { tripDays } from '../../utils/travelStats';

const placeOf = (trip) => String(trip.destination || trip.name).split(',')[0];
const listOf = (names) => {
  const shown = names.length > 3 ? [...names.slice(0, 2), `${names.length - 2} more places`] : names;
  return shown.length < 2 ? shown.join('') : `${shown.slice(0, -1).join(', ')} and ${shown[shown.length - 1]}`;
};
const two = (value) => String(value).padStart(2, '0');

/** Where to go in a month nobody has claimed yet, with dates ready to plan. */
function ideaFor(year, month, now) {
  const pick = CALENDAR[month];
  const place = POPULAR_DESTINATIONS.find((item) => item.id === pick.id);
  if (!place) return null;
  const thisMonth = year === now.getFullYear() && month === now.getMonth();
  const start = `${year}-${two(month + 1)}-${two(thisMonth ? Math.max(10, now.getDate() + 3) : 10)}`;
  const end = shiftDate(start, Math.max(1, (parseInt(place.duration, 10) || 5) - 1));
  return { ...pick, place, to: `/trips/new?${new URLSearchParams({ destination: `${place.name}, ${place.country}`, start, end })}` };
}

/**
 * A year of windows. Months with trips show where they went; months still free show, faintly, the
 * place that is at its best then. So a first-time traveller opens twelve invitations and a
 * frequent one sees their own year, and a busy month splits into slices instead of growing.
 */
export default function TravelYear({ trips, invitations = [], onOpenInvitations }) {
  const now = useMemo(() => new Date(), []);
  const items = useMemo(() => [
    ...trips.filter((trip) => trip.status !== 'Draft').map((trip) => ({ id: trip.id, trip })),
    ...invitations.map((invite) => ({ id: invite.id, invite, trip: { ...invite, name: invite.tripName, status: 'Pending' } })),
  ].map((item) => ({ ...item, from: localDay(item.trip.startDate), timing: getTiming(item.trip) }))
    .filter((item) => item.from).sort((a, b) => a.from - b.from), [trips, invitations]);

  const views = useMemo(() => {
    const thisYear = now.getFullYear();
    const at = (year, month) => ({ key: `${year}-${month}`, year, month, items: items.filter((item) => item.from.getFullYear() === year && item.from.getMonth() === month) });
    const past = [...new Set(items.map((item) => item.from.getFullYear()))].filter((year) => year < thisYear)
      .map((year) => ({ id: year, title: String(year), months: MONTHS.map((_, month) => at(year, month)).filter((entry) => entry.items.length) }));

    const months = MONTHS.slice(0, now.getMonth()).map((_, month) => at(thisYear, month)).filter((entry) => entry.items.length);
    const last = items.length ? items[items.length - 1].from : now;
    const wanted = Math.max(12, months.length + 6);
    for (let step = 0; step < 24; step += 1) {
      const day = new Date(thisYear, now.getMonth() + step, 1);
      if (months.length >= wanted && day > last) break;
      const entry = at(day.getFullYear(), day.getMonth());
      // With only days of this month left there is nothing to suggest.
      if (entry.items.length || step > 0 || now.getDate() <= 20) months.push({ ...entry, idea: entry.items.length ? null : ideaFor(entry.year, entry.month, now) });
    }
    return [...past, { id: 'now', title: 'Your travel year', months }];
  }, [items, now]);

  const [viewId, setViewId] = useState('now');
  const [picked, setPicked] = useState('');
  const row = useRef(null);
  const index = Math.max(0, views.findIndex((view) => view.id === viewId));
  const view = views[index];
  const chosen = view.months.find((entry) => entry.key === picked)
    || view.months.find((entry) => entry.items.some((item) => item.timing.phase !== 'after'))
    || view.months.find((entry) => entry.idea) || view.months[view.months.length - 1];

  // On a phone the row runs past the edge, so the chosen month is kept in view.
  useEffect(() => {
    const tile = row.current?.querySelector('[aria-pressed="true"]');
    if (tile && row.current.scrollWidth > row.current.clientWidth) row.current.scrollTo({ left: tile.offsetLeft - 24, behavior: 'instant' });
  }, [view.id]);

  const all = view.months.flatMap((entry) => entry.items);
  const been = all.filter((item) => item.timing.phase === 'after');
  const ahead = all.filter((item) => item.timing.phase !== 'after' && !item.invite);
  const summary = [
    been.length ? `${plural(been.reduce((sum, item) => sum + tripDays(item.trip), 0), 'day')} away in ${listOf([...new Set(been.map((item) => placeOf(item.trip)))])}.` : '',
    ahead.length ? `${plural(ahead.length, 'trip')} to come.` : '',
    view.id !== 'now' ? '' : all.length ? 'The pale months are ideas.' : 'All of it still free. This is where each month is at its best.',
  ].filter(Boolean).join(' ');
  const step = (by) => {
    setViewId(views[index + by].id);
    setPicked('');
  };
  const arrow = 'tap flex h-11 w-11 items-center justify-center rounded-full bg-wash text-navy hover:bg-pale disabled:opacity-35';
  const width = view.months.length < 5 ? 1400 : 640;

  return (
    <section aria-label={view.title} className="panel p-4 sm:p-8">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-2.5 sm:flex-nowrap sm:gap-x-6">
        <h2 className="tnum shrink-0 text-[clamp(1.35rem,min(6.9vw,1.05rem+2.4vw),3.25rem)] font-bold leading-none tracking-[-0.045em] text-navy">{view.title}</h2>
        <p aria-live="polite" className="tnum order-last w-full text-[15px] leading-snug text-muted sm:order-none sm:text-lg sm:leading-snug sm:w-auto sm:flex-1">{summary}</p>
        {views.length > 1 && (
          <div className="ml-auto flex shrink-0 gap-1.5 sm:gap-2">
            <button type="button" aria-label="Year before" disabled={index === 0} onClick={() => step(-1)} className={arrow}><ArrowLeft className="h-5 w-5" /></button>
            <button type="button" aria-label="Year after" disabled={index === views.length - 1} onClick={() => step(1)} className={arrow}><ArrowRight className="h-5 w-5" /></button>
          </div>
        )}
      </div>

      <div key={view.id} ref={row} className="tab-enter no-scrollbar relative -mx-4 mt-4 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mt-6 sm:-mx-8 sm:gap-2 sm:px-8" data-scroller>
        {view.months.map((entry, index) => {
          const on = entry.key === chosen.key;
          const own = entry.items.length > 0;
          const name = own ? listOf([...new Set(entry.items.map((item) => placeOf(item.trip)))]) : entry.idea?.place.name;
          if (!own && !entry.idea) return null;
          // The year is written once, where it begins.
          const newYear = view.id === 'now' && entry.year !== view.months[index - 1]?.year;
          return (
            <button
              key={entry.key}
              type="button"
              aria-pressed={on}
              aria-label={`${MONTHS[entry.month]} ${entry.year}, ${own ? plural(entry.items.length, 'trip') : `an idea: ${name}`}`}
              onClick={() => setPicked(entry.key)}
              className={`year-tile ${own ? 'is-own' : ''} group`}
            >
              <span className="absolute inset-0 flex flex-col">
                {own ? entry.items.slice(0, 3).map((item) => (
                  <span key={item.id} className="relative min-h-0 w-full flex-1 overflow-hidden">
                    <SmartImage src={getTripPhotos(item.trip, { width, max: 1 })[0].src} alt="" className="absolute inset-0 h-full w-full object-cover" />
                  </span>
                )) : <SmartImage src={unsplash(entry.idea.photo, 600)} alt="" className="absolute inset-0 h-full w-full object-cover" />}
              </span>
              <span className="year-tile-shade" />
              {!own && <span className="year-tile-veil" />}
              <span className="year-tile-words">
                <span className="year-tile-name">{name}</span>
                {newYear && <span className="tnum block text-[13px] font-semibold opacity-80">{entry.year}</span>}
                <span className="flex items-baseline justify-between gap-2">
                  {MONTHS[entry.month].slice(0, 3)}
                  {entry.items.length > 1 && <span className="tnum">{entry.items.length}</span>}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {chosen.idea ? (
        <div key={chosen.key} className="tab-enter mt-4 flex min-h-[4.5rem] flex-wrap items-center gap-x-6 gap-y-3 sm:mt-5 sm:gap-y-4">
          <p className="min-w-0 text-[15px] leading-snug text-muted sm:text-lg sm:leading-snug">
            <strong className="text-ink">{chosen.idea.place.name} in {MONTHS[chosen.month]}.</strong> {chosen.idea.why}. <span className="tnum">About {formatCurrency(chosen.idea.place.avgBudget)} each for {chosen.idea.place.duration}.</span>
          </p>
          <Button to={chosen.idea.to} iconRight={<ArrowRight className="h-4 w-4" />}>Plan it</Button>
        </div>
      ) : (
        <ul key={chosen.key} className="tab-enter -mx-2 mt-3 sm:mt-5 grid min-h-[4.5rem] items-center gap-x-6 sm:grid-cols-2 lg:grid-cols-3">
          {chosen.items.map((item) => {
            const note = item.invite ? 'Invitation' : item.timing.phase === 'after' ? plural(tripDays(item.trip), 'day') : item.timing.short;
            const tone = item.invite ? 'text-amber-700' : 'text-action';
            const body = (
              <>
                <SmartImage src={getTripPhotos(item.trip, { width: 200, max: 1 })[0].src} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover" />
                <span className="min-w-0 flex-1 text-left">
                  <span className="line-clamp-2 text-base font-bold leading-snug text-ink">{item.trip.name}</span>
                  <span className="tnum block truncate text-[15px] text-muted">{formatDateRange(item.trip.startDate, item.trip.endDate)}</span>
                  <span className={`tnum block text-[15px] font-semibold sm:hidden ${tone}`}>{note}</span>
                </span>
                <span className={`tnum hidden shrink-0 text-[15px] font-semibold sm:block ${tone}`}>{note}</span>
              </>
            );
            const line = 'tap flex w-full items-center gap-3.5 rounded-2xl p-2 hover:bg-wash';
            return <li key={item.id} className="min-w-0">{item.invite ? <button type="button" onClick={onOpenInvitations} className={line}>{body}</button> : <Link to={`/trips/${item.id}`} className={line}>{body}</Link>}</li>;
          })}
        </ul>
      )}
    </section>
  );
}

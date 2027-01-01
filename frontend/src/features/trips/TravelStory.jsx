import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import SmartImage from '../../components/SmartImage';
import { getTripPhotos } from '../../data/photoLibrary';
import { formatCurrency } from '../../utils/formatters';
import { getTravelStats } from '../../utils/travelStats';
import { plural } from '../../utils/tripInsights';

const number = (value) => value.toLocaleString('en-IN');

/** How far this traveller has been, and what the money bought. */
export default function TravelStory({ trips, user }) {
  const stats = useMemo(() => getTravelStats(trips, user), [trips, user]);
  if (!stats) return null;
  const { km, days, places, friends, perDay, passed, next, crossing, done } = stats;
  const share = next && km ? Math.max(2, Math.min(100, Math.round((km / next.km) * 100))) : 100;
  const photos = done.slice(0, 3).flatMap((trip) => getTripPhotos(trip, { width: 640, max: done.length > 1 ? 1 : 3 }).map((photo) => ({ ...photo, trip }))).slice(0, 3);

  return (
    <section aria-labelledby="travel-story" className="grid items-center gap-x-14 gap-y-6 sm:gap-y-10 lg:grid-cols-[7fr_5fr]">
      <div>
        <h2 id="travel-story" className="text-base font-medium text-muted sm:text-xl">So far you have travelled</h2>
        <p className="tnum mt-2 text-[2.5rem] sm:text-[clamp(3.5rem,9vw,7.5rem)] font-bold leading-[0.88] tracking-[-0.05em] text-navy">{km ? `${number(km)} km` : plural(days, 'day')}</p>
        {km > 0 && next && (
          <div className="mt-4 max-w-xl sm:mt-7">
            <div className="h-2 overflow-hidden rounded-full bg-line"><span className="bar-grow block h-full origin-left rounded-full bg-action" style={{ width: `${share}%` }} /></div>
            <p className="mt-2.5 text-base font-semibold sm:mt-3.5 sm:text-lg leading-snug sm:leading-snug">
              {passed ? `You have already done ${passed.name}. ` : ''}
              {share}% of the way {next.name === 'India from top to bottom' ? 'down India' : `to ${next.name}`}.
              {crossing ? ` ${crossing.name} takes you past it.` : ` ${number(next.km - km)} km to go.`}
            </p>
          </div>
        )}
        <p className="tnum mt-3 max-w-[48ch] text-[15px] leading-relaxed sm:text-lg sm:leading-relaxed text-muted">
          {km ? `${plural(days, 'day')} away, ` : ''}{plural(places, 'place')}{friends ? ` and ${plural(friends, 'friend')} along for it` : ''}.
          {perDay > 0 && ` It worked out at ${formatCurrency(perDay)} a day.`}
        </p>
      </div>
      <div className="prints">
        {photos.map((photo, index) => (
          <Link key={`${photo.trip.id}-${index}`} to={`/trips/${photo.trip.id}`} className="print tap">
            <SmartImage src={photo.src} alt="" className="aspect-[4/3] w-full rounded-lg object-cover" />
            <span className="mt-2.5 block truncate px-1 text-base font-semibold text-ink">{photo.trip.name}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

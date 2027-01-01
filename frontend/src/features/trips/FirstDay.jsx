import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import SmartImage from '../../components/SmartImage';
import { formatDate } from '../../utils/formatters';
import { getTiming } from '../../utils/tripInsights';

/** The stops of the first day, or of today once the trip has started, in one row. */
export default function FirstDay({ trip }) {
  const timing = getTiming(trip);
  const days = trip?.itinerary || [];
  const day = (timing.phase === 'during' && days.find((item) => item.day === timing.day)) || days[0];
  if (!day?.activities?.length) return null;
  const place = String(day.title || '').replace(/^Day \d+:\s*/, '');

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <h2 className="text-[clamp(1.75rem,3.4vw,2.5rem)] font-bold leading-[1.05] tracking-[-0.035em]">
          {timing.phase === 'during' ? 'Today' : 'The first day'}{place ? ` in ${place}` : ''}
        </h2>
        <Link to={`/trips/${trip.id}?tab=itinerary`} className="group flex min-h-11 items-center gap-2 text-[15px] font-semibold text-action hover:text-navy">
          {formatDate(day.date)}, open the plan <ArrowRight className="arrow-nudge h-4 w-4" />
        </Link>
      </div>
      <ol className="no-scrollbar -mx-4 mt-4 flex snap-x scroll-px-4 gap-4 overflow-x-auto px-4 pb-8 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
        {day.activities.map((stop) => (
          <li key={stop.id} className="flex min-w-[17rem] flex-1 snap-start items-center gap-4 rounded-2xl bg-white p-3 shadow-card">
            {stop.image && <SmartImage src={stop.image} alt="" className="h-20 w-20 shrink-0 rounded-xl object-cover" />}
            <div className={`min-w-0 ${stop.image ? '' : 'px-2 py-1.5'}`}>
              <p className="tnum text-2xl font-bold leading-none tracking-[-0.03em] text-action">{stop.startTime || stop.slot}</p>
              <p className="mt-1.5 line-clamp-2 text-base font-semibold leading-snug">{stop.title}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

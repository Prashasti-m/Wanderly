import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Copy, Plus } from 'lucide-react';
import Button from '../../components/Button';
import PeakScene from '../../components/PeakScene';
import PhotoFade from '../../components/PhotoFade';
import Snow from '../../components/Snow';
import { MemberAvatarGroup } from '../../components/MemberAvatar';
import { getTripPhotos } from '../../data/photoLibrary';
import { formatCurrency, formatDateRange, getTripDurationDays } from '../../utils/formatters';
import { getStages, getTiming, localDay } from '../../utils/tripInsights';

/** Day and month as a torn-off calendar leaf. */
export function DateLeaf({ date, className = '' }) {
  const day = localDay(date);
  if (!day) return null;
  return (
    <span className={`flex w-14 shrink-0 flex-col overflow-hidden rounded-xl bg-white text-center text-ink shadow-float ${className}`}>
      <span className="bg-action py-0.5 text-[13px] font-semibold text-white">{day.toLocaleDateString('en-US', { month: 'short' })}</span>
      <span className="tnum py-1 text-2xl font-bold leading-none tracking-[-0.03em]">{day.getDate()}</span>
    </span>
  );
}

const shell = 'lift group relative isolate flex min-h-[13.5rem] flex-col sm:min-h-[24rem] overflow-hidden rounded-3xl bg-navy p-4 text-white shadow-card sm:p-7';
const scrim = 'absolute inset-0 bg-[linear-gradient(180deg,rgba(15,33,56,0.34)_0%,rgba(15,33,56,0.05)_30%,rgba(15,33,56,0.68)_66%,rgba(15,33,56,0.92)_100%)]';

/** A trip as a poster made of its own photographs, which change while you look. */
export default function TripPoster({ trip, onDuplicate, offset = 0, className = '' }) {
  const photos = useMemo(() => getTripPhotos(trip, { width: 1100, max: 5 }), [trip]);
  const timing = getTiming(trip);
  const stages = getStages(trip);
  const ready = stages.filter((stage) => stage.done).length;
  const completed = trip.status === 'Completed';
  const days = getTripDurationDays(trip.startDate, trip.endDate);
  const spent = (trip.expenses || []).reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  const stops = (trip.itinerary || []).reduce((sum, day) => sum + (day.activities?.length || 0), 0);
  const generation = trip.generation?.status;
  const building = generation === 'pending' || generation === 'running';
  const failed = generation === 'failed' && !(trip.itinerary?.length > 0);
  const state = building ? 'Building the plan' : failed ? 'The plan failed, open to retry' : trip.status === 'Draft' ? 'Draft' : timing.short;

  return (
    <article className={`${shell} ${className}`}>
      <PhotoFade photos={photos} offset={offset} delay={5600} />
      <div aria-hidden="true" className={scrim} />
      {/* The whole poster opens the trip. */}
      <Link
        to={trip.status === 'Draft' ? `/trips/new?draft=${trip.id}` : `/trips/${trip.id}`}
        aria-label={`Open ${trip.name}`}
        className="absolute inset-0 rounded-3xl focus-visible:-outline-offset-4 focus-visible:outline-white"
      />
      <div className="pointer-events-none relative flex items-start justify-between gap-3">
        <DateLeaf date={trip.startDate} />
        <p className="rounded-xl bg-ink/70 px-3.5 py-2 text-[15px] font-semibold">{state}</p>
      </div>

      <div className="pointer-events-none relative mt-auto pt-5 sm:pt-20">
        <h3 className="line-clamp-3 text-[1.5rem] sm:text-[clamp(1.75rem,3vw,2.75rem)] font-bold leading-none tracking-[-0.035em] [overflow-wrap:anywhere]">
          {trip.name}
        </h3>
        <p className="mt-1.5 text-[15px] sm:mt-2.5 sm:text-base">{trip.destination}</p>
        <p className="tnum text-[15px] text-white/90 sm:text-base">
          {formatDateRange(trip.startDate, trip.endDate)}, {days} {days === 1 ? 'day' : 'days'}
        </p>

        <div className="mt-3 flex items-center justify-between gap-4 border-t border-white/30 pt-3 sm:mt-5 sm:pt-4">
          <MemberAvatarGroup members={trip.members || []} max={4} />
          {completed ? (
            <div className="flex items-center gap-4">
              <p className="tnum text-right text-[15px] leading-tight">
                {stops > 0 && <span className="hidden sm:block">{stops} stops</span>}
                {formatCurrency(spent)} spent
              </p>
              {onDuplicate && (
                <Button size="sm" variant="inverse" className="pointer-events-auto !min-h-11" iconLeft={<Copy className="h-4 w-4" />} onClick={() => onDuplicate(trip)}>
                  Plan again
                </Button>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-3 sm:gap-3.5">
              <div className="text-right">
                <p className="tnum text-[15px] font-semibold leading-tight">{ready} of {stages.length} ready</p>
                <span aria-hidden="true" className="mt-1.5 flex gap-1">
                  {stages.map((stage) => (
                    <span key={stage.id} className={`h-1.5 w-3 rounded-full sm:w-5 ${stage.done ? 'bg-white' : 'bg-white/35'}`} />
                  ))}
                </span>
              </div>
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-navy max-[359px]:hidden"><ArrowRight className="arrow-nudge h-5 w-5" /></span>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

/** An invitation in the same shape as a trip, with the answer on it. */
export function InvitationPoster({ invite, working, onAccept, onDecline, offset = 0, className = '' }) {
  const photos = useMemo(() => getTripPhotos({ ...invite, name: invite.tripName }, { width: 1100, max: 5 }), [invite]);
  return (
    <article className={`${shell} ${className}`}>
      <PhotoFade photos={photos} offset={offset} delay={5600} />
      <div aria-hidden="true" className={scrim} />
      <div className="relative flex items-start justify-between gap-3">
        <DateLeaf date={invite.startDate} />
        <p className="rounded-xl bg-ink/70 px-3.5 py-2 text-[15px] font-semibold">Invitation</p>
      </div>
      <div className="relative mt-auto pt-5 sm:pt-20">
        <h3 className="text-[1.5rem] sm:text-[clamp(1.75rem,3vw,2.75rem)] font-bold leading-none tracking-[-0.035em] [overflow-wrap:anywhere]">{invite.tripName}</h3>
        <p className="tnum mt-2.5 text-base">{invite.destination}, {formatDateRange(invite.startDate, invite.endDate)}</p>
        <p className="text-base text-white/90">{invite.invitedBy} asked you along. {invite.membersCount} going so far.</p>
        <div className="mt-5 flex gap-2.5 border-t border-white/30 pt-4">
          <Button variant="inverse" className="flex-1" disabled={working} onClick={() => onAccept(invite)}>{working ? 'Joining' : 'Accept'}</Button>
          <Button variant="inverseOutline" className="flex-1" disabled={working} onClick={() => onDecline(invite)}>Decline</Button>
        </div>
      </div>
    </article>
  );
}

/** The way to a new trip, in the same row as the others. */
export function NewTripPoster({ className = '' }) {
  return (
    <Link to="/trips/new" className={`${shell} max-sm:!min-h-[13rem] ${className}`}>
      <PeakScene width={1400} />
      <Snow density={1.6} />
      <div aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(180deg,transparent_40%,rgba(15,33,56,0.8))]" />
      <span className="relative flex h-14 w-14 items-center justify-center rounded-full bg-white text-navy shadow-float"><Plus className="h-7 w-7" /></span>
      <span className="relative mt-auto block pt-10 sm:pt-20 text-[1.5rem] sm:text-[clamp(1.75rem,3vw,2.75rem)] font-bold leading-none tracking-[-0.035em]">Where next?</span>
      <span className="relative mt-2.5 block text-base">Pick a place and dates, then bring the group in.</span>
    </Link>
  );
}

/** Column spans that fill every row of a twelve-column grid. */
export function posterSpans(total) {
  if (total === 1) return ['lg:col-span-12'];
  if (total === 3) return ['lg:col-span-5', 'lg:col-span-4', 'lg:col-span-3'];
  if (total === 4) return ['lg:col-span-7', 'lg:col-span-5', 'lg:col-span-5', 'lg:col-span-7'];
  const spans = ['lg:col-span-7', 'lg:col-span-5'];
  let left = total - 2;
  while (left > 0) {
    const row = left === 4 ? 2 : Math.min(3, left);
    for (let i = 0; i < row; i += 1) spans.push({ 1: 'lg:col-span-12', 2: 'lg:col-span-6', 3: 'lg:col-span-4' }[row]);
    left -= row;
  }
  return spans;
}

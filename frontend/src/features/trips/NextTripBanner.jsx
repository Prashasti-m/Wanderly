import React, { useMemo } from 'react';
import { ArrowRight, Plus } from 'lucide-react';
import Button from '../../components/Button';
import CycleControls from '../../components/CycleControls';
import PeakScene from '../../components/PeakScene';
import PhotoFade from '../../components/PhotoFade';
import Snow from '../../components/Snow';
import { MemberAvatarGroup } from '../../components/MemberAvatar';
import { getTripPhotos } from '../../data/photoLibrary';
import { useCycle } from '../../hooks/useCycle';
import { formatDateRange } from '../../utils/formatters';
import { getTiming } from '../../utils/tripInsights';
import StageTrack from './StageTrack';

function EmptyBanner() {
  return (
    <section className="relative isolate overflow-hidden rounded-3xl text-white shadow-card">
      <PeakScene />
      <Snow density={1.4} />
      <div aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(90deg,rgba(18,59,99,0.8),rgba(18,59,99,0.4)_50%,rgba(18,59,99,0)_80%)]" />
      <div className="relative flex min-h-[21rem] flex-col sm:min-h-[28rem] justify-end p-6 sm:p-10">
        <h1 className="max-w-[11ch] text-[clamp(2.5rem,6vw,5rem)] font-bold leading-[0.96] tracking-[-0.04em]">
          Plan the next one together
        </h1>
        <p className="mt-4 max-w-md text-lg leading-relaxed">
          Pick a place and dates, invite the group, and agree on the budget before anything is booked.
        </p>
        <Button to="/trips/new" size="lg" variant="inverse" className="mt-7 self-start" iconLeft={<Plus className="h-5 w-5" />}>
          Create trip
        </Button>
      </div>
    </section>
  );
}

function TripBanner({ trip }) {
  const photos = useMemo(() => getTripPhotos(trip, { width: 1600, max: 6 }), [trip]);
  const cycle = useCycle(photos.length, { delay: 6000 });
  const timing = getTiming(trip);

  return (
    <section
      ref={cycle.ref}
      {...cycle.holdProps}
      aria-label="Your next trip"
      className="relative isolate overflow-hidden rounded-3xl bg-navy text-white shadow-card"
    >
      <PhotoFade photos={photos} cycle={cycle} eager />
      <div aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(180deg,rgba(15,33,56,0.5)_0%,rgba(15,33,56,0.12)_28%,rgba(15,33,56,0.62)_64%,rgba(15,33,56,0.9)_100%)]" />

      <div className="relative flex min-h-[34rem] flex-col p-5 sm:p-9 lg:min-h-[35rem]">
        <div className="flex items-start justify-between gap-4">
          <p className="tnum flex items-end gap-3 font-bold [text-shadow:0_2px_24px_rgba(15,33,56,0.5)]">
            {timing.phase === 'before' && timing.days > 1 ? (
              <>
                <span className="text-[clamp(4.5rem,10vw,8.5rem)] leading-[0.74] tracking-[-0.06em]">{timing.days}</span>
                <span className="text-lg leading-none sm:text-2xl sm:leading-none">days<br />to go</span>
              </>
            ) : (
              <span className="text-[clamp(2rem,5vw,4rem)] leading-none tracking-[-0.04em]">{timing.short}</span>
            )}
          </p>
          <MemberAvatarGroup members={trip.members || []} max={4} />
        </div>

        <div className="mt-auto grid gap-x-10 gap-y-7 pt-16 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-8">
            <h1 className="line-clamp-3 text-[clamp(2.4rem,6vw,5rem)] font-bold leading-[0.96] tracking-[-0.04em] [overflow-wrap:anywhere]">
              {trip.name}
            </h1>
            <p className="mt-3 text-lg sm:text-xl">
              {trip.destination}
              <span className="tnum block sm:inline sm:before:content-[',_']">{formatDateRange(trip.startDate, trip.endDate)}</span>
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5 lg:col-span-4 lg:justify-end">
            <Button to={`/trips/${trip.id}`} size="lg" variant="inverse" iconRight={<ArrowRight className="h-5 w-5" />}>
              Open trip
            </Button>
            <Button to="/trips/new" size="lg" variant="inverseOutline" className="max-sm:hidden" iconLeft={<Plus className="h-5 w-5" />}>
              Create trip
            </Button>
          </div>
        </div>

        <div className="mt-7 grid gap-x-10 gap-y-3 border-t border-white/30 pt-5 lg:grid-cols-12 lg:items-center">
          <StageTrack trip={trip} light className="lg:col-span-8" />
          <CycleControls cycle={cycle} count={photos.length} label="photo" light arrows={false} className="lg:col-span-4" />
        </div>
      </div>
    </section>
  );
}

/** Dashboard opening: the next trip in its own photographs, how long is left and what is ready. */
export default function NextTripBanner({ trip }) {
  return trip ? <TripBanner key={trip.id} trip={trip} /> : <EmptyBanner />;
}

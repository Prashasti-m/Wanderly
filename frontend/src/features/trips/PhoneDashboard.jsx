import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronRight, Plus } from 'lucide-react';
import ActivityCard from '../../components/ActivityCard';
import Button from '../../components/Button';
import MemberAvatar, { MemberAvatarGroup } from '../../components/MemberAvatar';
import SmartImage from '../../components/SmartImage';
import { getTripPhotos } from '../../data/photoLibrary';
import { formatCurrency, formatDateRange } from '../../utils/formatters';
import { getGroupPreferences } from '../../utils/preferences';
import { firstName, getStages, getTiming } from '../../utils/tripInsights';
import { TASK_ICONS } from './NeedsYou';
import NextTripBanner from './NextTripBanner';

const photoOf = (trip, width) => getTripPhotos(trip, { width, max: 1 })[0].src;
const cityOf = (trip) => String(trip.destination || '').replace(/, India$/, '');

function Section({ id, title, count, to, more, children }) {
  return (
    <section id={id} className="mt-7 scroll-mt-20">
      <div className="flex min-h-11 items-center justify-between gap-4">
        <h2 className="text-xl font-bold leading-tight tracking-[-0.025em]">
          {title}{count > 0 && <span className="tnum ml-2 text-action">{count}</span>}
        </h2>
        {to && <Link to={to} className="-mr-2 flex min-h-11 shrink-0 items-center px-2 text-[15px] font-semibold text-action">{more}</Link>}
      </div>
      {children}
    </section>
  );
}

/** The next trip: its picture, how long is left, and the one thing that holds it up. */
function TripCard({ trip }) {
  const timing = getTiming(trip);
  const stages = getStages(trip);
  const ready = stages.filter((stage) => stage.done).length;
  const next = stages.find((stage) => !stage.done);

  return (
    <Link to={`/trips/${trip.id}`} aria-label={`Open ${trip.name}`} className="tap block overflow-hidden rounded-2xl bg-white shadow-card">
      <span className="relative flex h-[11.5rem] flex-col justify-between overflow-hidden bg-navy p-4 text-white">
        <SmartImage src={photoOf(trip, 900)} alt="" eager className="absolute inset-0 h-full w-full object-cover" />
        <span aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(180deg,rgba(15,33,56,0.42)_0%,rgba(15,33,56,0.06)_36%,rgba(15,33,56,0.84)_100%)]" />
        <span className="relative flex items-start justify-between gap-3">
          <span className="tnum flex items-end gap-2 font-bold">
            {timing.phase === 'before' && timing.days > 1 ? (
              <>
                <span className="text-[2.75rem] leading-[0.78] tracking-[-0.055em]">{timing.days}</span>
                <span className="text-sm leading-none">days<br />to go</span>
              </>
            ) : (
              <span className="text-2xl leading-none tracking-[-0.03em]">{timing.short}</span>
            )}
          </span>
          <MemberAvatarGroup members={trip.members || []} max={4} size="xs" />
        </span>
        <span className="relative block">
          <span role="heading" aria-level="1" className="line-clamp-2 text-[1.625rem] font-bold leading-[1.05] tracking-[-0.035em] [overflow-wrap:anywhere]">{trip.name}</span>
          <span className="tnum mt-1 block truncate text-[15px]">{cityOf(trip)}</span>
          <span className="tnum block text-[15px] text-white/90">{formatDateRange(trip.startDate, trip.endDate)}</span>
        </span>
      </span>
      <span className="block px-4 py-3">
        <span aria-hidden="true" className="flex gap-1">
          {stages.map((stage) => <span key={stage.id} className={`h-1.5 flex-1 rounded-full ${stage.done ? 'bg-action' : 'bg-line'}`} />)}
        </span>
        <span className="tnum mt-2 flex items-center justify-between gap-3 text-sm">
          <span className="font-semibold">{ready} of {stages.length} ready</span>
          <span className="truncate text-muted">{next ? `Next: ${next.label.toLowerCase()}, ${next.detail.toLowerCase()}` : 'All set to go'}</span>
        </span>
      </span>
    </Link>
  );
}

/** Three answers people open the app for, side by side. */
function Facts({ trip, net }) {
  const spent = (trip.expenses || []).reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  const budget = getGroupPreferences(trip).totalGroupBudget;
  const weather = trip.weatherMeta;
  const facts = [
    { label: net > 0 ? 'Owed to you' : net < 0 ? 'You owe' : 'Between you', value: net ? formatCurrency(Math.abs(net)) : 'Even', note: 'on all trips', to: '/expenses' },
    { label: 'Group spent', value: formatCurrency(spent), note: budget > 0 ? `${Math.round((spent / budget) * 100)}% used` : 'no budgets yet', to: `/trips/${trip.id}?tab=expenses` },
    { label: 'Weather', value: weather?.tempMaxC != null ? `${weather.tempMinC}° to ${weather.tempMaxC}°` : 'Not yet', note: weather?.tempMaxC != null ? `${weather.rainProbabilityMax ?? 0}% rain` : 'nearer the date', to: `/trips/${trip.id}?tab=packing` },
  ];
  return (
    <ul className="panel mt-3 grid grid-cols-3 divide-x divide-line">
      {facts.map((fact) => (
        <li key={fact.label} className="min-w-0">
          <Link to={fact.to} className="tap block px-2.5 py-3 min-[375px]:px-3">
            <span className="block truncate text-[13px] leading-tight text-muted">{fact.label}</span>
            <span className="tnum mt-1 block truncate text-[17px] font-bold leading-tight tracking-[-0.03em] min-[375px]:text-lg">{fact.value}</span>
            <span className="tnum mt-0.5 block truncate text-[13px] leading-tight text-muted">{fact.note}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Tasks({ tasks, nextTrip }) {
  const [all, setAll] = useState(false);
  const limit = tasks.length === 5 ? 5 : 4;
  return (
    <Section title={tasks.length ? 'Waiting on you' : 'Nothing is waiting on you'} count={tasks.length}>
      {tasks.length > 0 && (
        <ul className="panel divide-y divide-line px-4">
          {(all ? tasks : tasks.slice(0, limit)).map((task) => {
            const Icon = TASK_ICONS[task.kind.split('-')[0]] || ArrowRight;
            return (
              <li key={task.id}>
                <Link to={task.to} className="flex min-h-[3.25rem] items-center gap-3 py-2">
                  <Icon className="h-5 w-5 shrink-0 text-action" strokeWidth={1.9} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold leading-snug">{task.text}</span>
                    {task.trip !== nextTrip && <span className="block truncate text-sm leading-snug text-muted">{task.trip.name}</span>}
                  </span>
                  {task.amount && <span className="tnum text-[15px] font-semibold">{formatCurrency(task.amount)}</span>}
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted" />
                </Link>
              </li>
            );
          })}
          {tasks.length > limit && (
            <li>
              <button type="button" aria-expanded={all} onClick={() => setAll((value) => !value)} className="tap min-h-12 w-full text-[15px] font-semibold text-action">
                {all ? 'Show fewer' : `Show ${tasks.length - limit} more`}
              </button>
            </li>
          )}
        </ul>
      )}
    </Section>
  );
}

function DayPlan({ trip }) {
  const timing = getTiming(trip);
  const days = trip.itinerary || [];
  const day = (timing.phase === 'during' && days.find((item) => item.day === timing.day)) || days[0];
  if (!day?.activities?.length) return null;
  const place = String(day.title || '').replace(/^Day \d+:\s*/, '');
  return (
    <Section title={`${timing.phase === 'during' ? 'Today' : 'First day'}${place ? ` in ${place}` : ''}`} to={`/trips/${trip.id}?tab=itinerary`} more="Open plan">
      <ol className="panel px-4 py-1.5">
        {day.activities.slice(0, 5).map((stop) => (
          <li key={stop.id} className="flex items-baseline gap-3 py-2 text-[15px] leading-snug">
            <span className="tnum w-12 shrink-0 font-bold text-action">{stop.startTime || stop.slot}</span>
            <span className="min-w-0 font-medium">{stop.title}</span>
          </li>
        ))}
      </ol>
    </Section>
  );
}

function People({ people }) {
  if (!people.length) return null;
  return (
    <Section title="Who owes what" to="/expenses" more="All expenses">
      <ul className="panel divide-y divide-line px-4">
        {people.slice(0, 4).map((person) => (
          <li key={person.id} className="flex min-h-[3.25rem] items-center gap-3">
            <MemberAvatar name={person.name} color={person.avatarColor} size="sm" />
            <span className="min-w-0 flex-1 truncate text-[15px] font-medium">{person.net > 0 ? `${firstName(person.name)} owes you` : `You owe ${firstName(person.name)}`}</span>
            <span className="tnum text-base font-bold tracking-[-0.02em]">{formatCurrency(Math.abs(person.net))}</span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

const thumb = 'h-16 w-16 shrink-0 rounded-xl object-cover';

function OtherTrips({ trips, invitations, workingInviteId, onAccept, onDecline }) {
  return (
    <Section id="trips" title={trips.length || invitations.length ? 'More trips' : 'Where next?'} to="/trips" more="See all">
      <ul className="panel divide-y divide-line px-3">
        {invitations.map((invite) => (
          <li key={invite.id} className="py-3">
            <div className="flex items-center gap-3">
              <SmartImage src={photoOf({ ...invite, name: invite.tripName }, 200)} alt="" className={thumb} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-base font-semibold leading-snug">{invite.tripName}</span>
                <span className="tnum block text-sm leading-snug text-muted">{formatDateRange(invite.startDate, invite.endDate)}</span>
                <span className="block truncate text-sm font-semibold leading-snug text-action">{invite.invitedBy} invited you</span>
              </span>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Button disabled={workingInviteId === invite.id} onClick={() => onAccept(invite)}>{workingInviteId === invite.id ? 'Joining...' : 'Accept'}</Button>
              <Button variant="outline" disabled={workingInviteId === invite.id} onClick={() => onDecline(invite)}>Decline</Button>
            </div>
          </li>
        ))}
        {trips.map((trip) => (
          <li key={trip.id}>
            <Link to={trip.status === 'Draft' ? `/trips/new?draft=${trip.id}` : `/trips/${trip.id}`} className="flex items-center gap-3 py-3">
              <SmartImage src={photoOf(trip, 200)} alt="" className={thumb} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-base font-semibold leading-snug">{trip.name}</span>
                <span className="tnum block text-sm leading-snug text-muted">{formatDateRange(trip.startDate, trip.endDate)}</span>
                <span className="tnum block text-sm font-semibold leading-snug text-action">{trip.status === 'Draft' ? 'Draft' : getTiming(trip).short}</span>
              </span>
              <ChevronRight className="mr-1 h-4 w-4 shrink-0 text-muted" />
            </Link>
          </li>
        ))}
        <li>
          <Link to="/trips/new" className="flex min-h-14 items-center gap-3 text-[15px] font-semibold text-action">
            <span className="flex w-16 justify-center"><Plus className="h-5 w-5" /></span>
            Plan a new trip
          </Link>
        </li>
      </ul>
    </Section>
  );
}

/** The dashboard as a phone needs it: the trip, the numbers and the to-dos before any scrolling. */
export default function PhoneDashboard({ nextTrip, trips, upcomingTrips, invitations, tasks, people, activities, workingInviteId, onAccept, onDecline }) {
  const net = people.reduce((sum, person) => sum + person.net, 0);
  return (
    <>
      {nextTrip ? <TripCard trip={nextTrip} /> : <NextTripBanner trip={null} />}
      {nextTrip && <Facts trip={nextTrip} net={net} />}
      {trips.length > 0 && <Tasks tasks={tasks} nextTrip={nextTrip} />}
      {nextTrip && <DayPlan trip={nextTrip} />}
      <People people={people} />
      <OtherTrips
        trips={upcomingTrips.filter((trip) => trip !== nextTrip)}
        invitations={invitations}
        workingInviteId={workingInviteId}
        onAccept={onAccept}
        onDecline={onDecline}
      />
      {activities.length > 0 && (
        <Section title="Lately">
          <div className="panel divide-y divide-line px-4">
            {activities.slice(0, 3).map((activity) => <ActivityCard key={activity.id} activity={activity} />)}
          </div>
        </Section>
      )}
    </>
  );
}

import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Mail, Plus, Search, Users } from 'lucide-react';
import Button from '../components/Button';
import EmptyState from '../components/EmptyState';
import MemberAvatar, { MemberAvatarGroup } from '../components/MemberAvatar';
import PageHeader from '../components/PageHeader';
import PhotoFade from '../components/PhotoFade';
import SmartImage from '../components/SmartImage';
import Loader from '../components/Loader';
import DashboardLayout from '../layouts/DashboardLayout';
import { useAuth } from '../context/AuthContext';
import { useTrips } from '../context/TripContext';
import { getTripPhotos } from '../data/photoLibrary';
import { formatCurrency, formatDate, formatDateRange } from '../utils/formatters';
import { firstName, getTiming, isMe, plural } from '../utils/tripInsights';

const FILTERS = [
  { id: 'all', label: 'Every trip' },
  { id: 'current', label: 'Coming up' },
  { id: 'previous', label: 'Finished' },
];
const statusOf = (trip) => (trip.status === 'Completed' ? 'previous' : 'current');
const tastesOf = (member) => [
  ...(member?.interests || []),
  ...(member?.foodPreferences || []),
  ...(member?.accommodationPreferences || []),
  ...(member?.activityPreferences || []),
];
const personKey = (member) => String(member.email || member.userId || member.id).toLowerCase();
const isExpired = (invitation) => {
  if (invitation.status !== 'Pending' || !invitation.expiresAt) return false;
  const time = new Date(invitation.expiresAt).getTime();
  return Number.isFinite(time) && time <= Date.now();
};
const inviteNote = (invitation) => {
  if (isExpired(invitation)) return 'Invitation expired';
  if (invitation.status === 'Rejected') return 'Said no';
  if (invitation.deliveryStatus === 'failed') return 'The email did not arrive';
  if (invitation.deliveryStatus === 'queued') return 'Email on its way';
  return invitation.expiresAt ? `Invited, open until ${formatDate(String(invitation.expiresAt).slice(0, 10))}` : 'Invited, no answer yet';
};

/** Everyone you travel with, once each, with every trip you share. */
function collectPeople(trips, user) {
  const people = new Map();
  trips.forEach((trip) => {
    const members = trip.members || [];
    const me = members.find((member) => isMe(member, user));
    members.forEach((member) => {
      if (isMe(member, user)) return;
      const key = personKey(member);
      const person = people.get(key) || { key, name: member.name || member.email, email: member.email, avatarColor: member.avatarColor, trips: [], tastes: new Set(), shared: new Set() };
      person.trips.push({ trip, member });
      const mine = new Set(tastesOf(me));
      tastesOf(member).forEach((taste) => (mine.has(taste) ? person.shared : person.tastes).add(taste));
      people.set(key, person);
    });
  });
  return [...people.values()].sort((a, b) => b.trips.length - a.trips.length || a.name.localeCompare(b.name));
}

function Person({ person }) {
  const latest = person.trips.find(({ member }) => member.preferencesSubmitted)?.member;
  const others = [...person.tastes].filter((taste) => !person.shared.has(taste));
  return (
    <div key={person.key} id="person" className="tab-enter grid gap-6 rounded-3xl bg-navy p-5 text-white shadow-float sm:p-9 lg:grid-cols-[5fr_7fr] lg:gap-12">
      <div className="min-w-0">
        <h2 className="text-[1.5rem] sm:text-[clamp(2rem,3.5vw,3.25rem)] font-bold leading-[1] tracking-[-0.045em] [overflow-wrap:anywhere]">{person.name}</h2>
        {person.email && <a href={`mailto:${person.email}`} className="mt-3 inline-flex min-h-11 items-center gap-2.5 text-base text-pale underline-offset-4 hover:underline [overflow-wrap:anywhere]"><Mail className="h-4 w-4 shrink-0" />{person.email}</a>}
        <div className="mt-5 space-y-2 text-lg leading-snug">
          {person.shared.size > 0 && <p>You both like {[...person.shared].slice(0, 5).join(', ').toLowerCase()}.</p>}
          {others.length > 0 && <p className="text-pale">{person.shared.size ? 'They also like' : 'Likes'} {others.slice(0, 6).join(', ').toLowerCase()}.</p>}
          {latest && <p className="tnum text-pale">Usual budget {formatCurrency(latest.budget)}{latest.vibe ? `, ${latest.vibe.toLowerCase()} pace` : ''}.</p>}
          {!latest && <p className="text-pale">No budget or tastes added yet.</p>}
        </div>
      </div>
      <div className="min-w-0">
        <p className="text-lg font-semibold">{plural(person.trips.length, 'trip')} together</p>
        <ul className="no-scrollbar mt-3 grid gap-3 max-sm:-mx-5 max-sm:snap-x max-sm:snap-mandatory max-sm:scroll-px-5 max-sm:auto-cols-[68%] max-sm:grid-flow-col max-sm:overflow-x-auto max-sm:px-5 sm:mt-4 sm:grid-cols-2">
          {person.trips.map(({ trip, member }) => (
            <li key={trip.id} className="snap-start">
              <Link to={`/trips/${trip.id}`} className="tap group relative flex h-36 flex-col justify-end overflow-hidden rounded-2xl p-4">
                <SmartImage src={getTripPhotos(trip, { width: 640, max: 1 })[0]?.src} alt="" className="photo-zoom absolute inset-0 h-full w-full object-cover" />
                <span aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(180deg,rgba(15,33,56,0.05),rgba(15,33,56,0.88))]" />
                <span className="relative text-lg font-bold leading-tight tracking-[-0.02em]">{trip.name}</span>
                <span className="relative text-[15px]">{member.role === 'Organizer' ? `${firstName(person.name)} organised it` : getTiming(trip).short}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** One trip as a set of seats: who is in, who has been asked, and what is still free. */
function Crew({ trip, invitations, user, offset }) {
  const photos = useMemo(() => getTripPhotos(trip, { width: 1000, max: 4 }), [trip]);
  const members = trip.members || [];
  const finished = statusOf(trip) === 'previous';
  const open = finished ? [] : invitations.filter((invitation) => invitation.status !== 'Accepted');
  const holding = open.filter((invitation) => invitation.status === 'Pending' && !isExpired(invitation)).length;
  const free = finished ? 0 : Math.max(0, (Number(trip.expectedMembers) || 0) - members.length - holding);
  const ready = members.filter((member) => member.preferencesSubmitted).length;

  return (
    <li className="grid overflow-hidden rounded-3xl bg-white shadow-card lg:grid-cols-[5fr_7fr]">
      <Link to={`/trips/${trip.id}`} className="relative isolate flex min-h-[8.5rem] flex-col justify-end overflow-hidden bg-navy p-5 sm:min-h-[16rem] text-white focus-visible:-outline-offset-4 focus-visible:outline-white sm:p-8">
        <PhotoFade photos={photos} offset={offset} delay={6200} />
        <span aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(180deg,rgba(15,33,56,0.05)_20%,rgba(15,33,56,0.88))]" />
        <span className="relative text-[1.375rem] sm:text-[clamp(1.75rem,3.2vw,2.5rem)] font-bold leading-none tracking-[-0.04em] [overflow-wrap:anywhere]">{trip.name}</span>
        <span className="tnum relative mt-2 flex items-center justify-between gap-4 text-base">
          {formatDateRange(trip.startDate, trip.endDate)}
          <ArrowRight className="h-5 w-5 shrink-0" />
        </span>
      </Link>

      <div className="min-w-0 p-4 sm:p-8">
        <p className="text-base font-semibold sm:text-lg">
          {finished
            ? `${plural(members.length, 'person', 'people')} went`
            : [`${members.length} going`, holding && `${holding} asked`, free && `${plural(free, 'seat')} free`].filter(Boolean).join(', ')}
        </p>
        {finished && members.length > 0 && (
          <div className="mt-4 flex items-center gap-3.5 sm:hidden">
            <MemberAvatarGroup members={members} max={4} />
            <p className="min-w-0 text-[15px] leading-snug text-muted">{members.map((member) => (isMe(member, user) ? 'You' : firstName(member.name || member.email))).join(', ')}</p>
          </div>
        )}
        <ul className={`mt-3.5 grid grid-cols-1 gap-x-8 gap-y-2.5 sm:mt-5 sm:grid-cols-2 sm:gap-y-4 ${finished ? 'max-sm:hidden' : ''}`}>
          {members.map((member) => (
            <li key={member.id || member.email} className="flex min-w-0 items-center gap-3.5">
              <MemberAvatar name={member.name || member.email} color={member.avatarColor} size="lg" />
              <span className="min-w-0">
                <span className="block truncate text-base font-semibold">{isMe(member, user) ? 'You' : member.name || member.email}</span>
                <span className="block truncate text-[15px] text-muted">
                  {[member.role === 'Organizer' && (finished ? 'Organised it' : 'Organiser'), !finished && (member.preferencesSubmitted ? `${formatCurrency(member.budget)} budget` : 'No budget yet')].filter(Boolean).join(', ') || 'Came along'}
                </span>
              </span>
            </li>
          ))}
          {open.map((invitation) => (
            <li key={invitation.id} className="flex items-center gap-3.5">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-pale text-action"><Mail className="h-5 w-5" /></span>
              <span className="min-w-0">
                <span className="block truncate text-base font-semibold">{invitation.email}</span>
                <span className="block text-[15px] leading-snug text-muted">{inviteNote(invitation)}</span>
              </span>
            </li>
          ))}
          {free > 0 && (
            <li>
              <Link to={`/trips/${trip.id}?tab=overview`} className="tap group flex items-center gap-3.5 rounded-2xl">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-dashed border-slate-400 text-action group-hover:border-action"><Plus className="h-5 w-5" /></span>
                <span className="text-base font-semibold text-action">Invite {free === 1 ? 'one more' : `${free} more`}</span>
              </Link>
            </li>
          )}
        </ul>
        {!finished && ready < members.length && (
          <p className="mt-4 text-[15px] text-muted sm:mt-6">{ready} of {members.length} have added what they like. <Link to={`/trips/${trip.id}?tab=preferences`} className="font-semibold text-action underline-offset-2 hover:underline">See who has not</Link></p>
        )}
      </div>
    </li>
  );
}

export default function GroupPage() {
  const { user } = useAuth();
  const { trips, tripsLoading, tripsInitialized, tripsError, fetchTripById } = useTrips();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [chosen, setChosen] = useState('');
  const [invitationsByTrip, setInvitationsByTrip] = useState({});
  const [invitationsFailed, setInvitationsFailed] = useState(false);

  const tripIds = useMemo(() => trips.map((trip) => trip.id).sort().join(','), [trips]);

  useEffect(() => {
    if (!tripsInitialized || tripsLoading || !tripIds) {
      setInvitationsByTrip({});
      setInvitationsFailed(false);
      return undefined;
    }
    let cancelled = false;
    Promise.all(tripIds.split(',').map(async (id) => {
      try {
        const trip = await fetchTripById(id);
        return { id, invitations: trip?.invitations || [] };
      } catch {
        return { id, invitations: [], failed: true };
      }
    })).then((results) => {
      if (cancelled) return;
      setInvitationsByTrip(Object.fromEntries(results.map(({ id, invitations }) => [id, invitations])));
      setInvitationsFailed(results.some((result) => result.failed));
    });
    return () => {
      cancelled = true;
    };
  }, [fetchTripById, tripIds, tripsInitialized, tripsLoading]);

  const people = useMemo(() => collectPeople(trips, user), [trips, user]);
  const waiting = Object.values(invitationsByTrip).flat().filter((item) => item.status === 'Pending' && !isExpired(item)).length;
  const words = query.trim().toLowerCase();
  const matches = (...values) => !words || values.some((value) => String(value || '').toLowerCase().includes(words));

  const visiblePeople = people.filter((person) => matches(person.name, person.email, ...person.shared, ...person.tastes, ...person.trips.map(({ trip }) => trip.name)));
  const person = visiblePeople.find((item) => item.key === chosen) || visiblePeople[0];
  const crews = trips
    .filter((trip) => filter === 'all' || statusOf(trip) === filter)
    .filter((trip) => matches(
      trip.name, trip.destination,
      ...(trip.members || []).flatMap((member) => [member.name, member.email, ...tastesOf(member)]),
      ...(invitationsByTrip[trip.id] || []).map((item) => item.email)
    ))
    .sort((a, b) => {
      if (statusOf(a) !== statusOf(b)) return statusOf(a) === 'current' ? -1 : 1;
      return String(a.startDate || '').localeCompare(String(b.startDate || ''));
    });

  const summary = people.length
    ? `${plural(people.length, 'person', 'people')} across ${plural(trips.length, 'trip')}${waiting ? `, and ${plural(waiting, 'invitation')} waiting for an answer` : ''}.`
    : 'Everyone you travel with, and what each trip still needs.';

  return (
    <DashboardLayout>
      <PageHeader
        title="Your people"
        description={summary}
        actions={(
          <label className="relative block w-full sm:w-80">
            <span className="sr-only">Search people and trips</span>
            <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
            <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name, trip or taste" className="field h-12 pl-12 pr-4 text-base" />
          </label>
        )}
      />

      {tripsError && <p role="alert" className="mt-4 rounded-2xl bg-rose-50 px-5 py-4 text-[15px] text-rose-800">{tripsError}</p>}
      {invitationsFailed && <p role="status" className="mt-4 rounded-2xl bg-amber-50 px-5 py-4 text-[15px] text-amber-950">Some invitations could not be loaded. The people below are up to date.</p>}

      {tripsLoading && !tripsInitialized ? (
        <Loader title="Calling everyone over" />
      ) : tripsError && !trips.length ? null : !trips.length ? (
        <EmptyState icon={Users} title="Nobody here yet" description="Start a trip or accept an invitation, and the people you travel with appear here." actionLabel="Create a trip" onAction={() => navigate('/trips/new')} className="mt-6" />
      ) : !visiblePeople.length && !crews.length ? (
        <EmptyState icon={Search} title="No match" description="Try a shorter name, or look through every trip." actionLabel="Clear the search" onAction={() => { setQuery(''); setFilter('all'); }} className="mt-6" />
      ) : (
        <>
          {person && (
            <section aria-label="People" className="mt-1 sm:mt-4">
              <div role="group" aria-label="Choose a person" className="no-scrollbar -mx-4 flex gap-1 overflow-x-auto px-4 py-3 sm:gap-2 sm:-mx-2 sm:px-2">
                {visiblePeople.map((item) => {
                  const on = item.key === person.key;
                  return (
                    <button key={item.key} type="button" aria-pressed={on} onClick={() => setChosen(item.key)} className="tap flex w-[4.75rem] shrink-0 flex-col items-center gap-2.5 rounded-2xl py-1.5 sm:w-28 sm:gap-3 sm:py-3 text-center">
                      <span
                        style={{ backgroundColor: item.avatarColor || '#3072B5' }}
                        className={`flex h-14 w-14 items-center justify-center rounded-full text-lg sm:h-20 sm:w-20 sm:text-2xl font-bold tracking-[-0.03em] text-white transition-[box-shadow,transform] duration-200 ${on ? 'scale-105 shadow-[0_0_0_4px_#F5F9FE,0_0_0_8px_#3072B5]' : 'shadow-card'}`}
                      >
                        {item.name.split(' ').map((part) => part[0]).slice(0, 2).join('')}
                      </span>
                      <span className={`w-full truncate text-[15px] sm:text-base ${on ? 'font-bold' : 'font-medium text-muted'}`}>{firstName(item.name)}</span>
                    </button>
                  );
                })}
              </div>
              <div className="mt-3"><Person key={person.key} person={person} /></div>
            </section>
          )}

          <section className="mt-9 sm:mt-20">
            <div className="flex flex-wrap items-end justify-between gap-3.5 sm:gap-5">
              <h2 className="text-[1.375rem] sm:text-[clamp(1.75rem,3.4vw,2.75rem)] font-bold leading-[1.05] tracking-[-0.035em]">Who is on which trip</h2>
              <div role="group" aria-label="Which trips" className="flex flex-wrap gap-2">
                {FILTERS.map((item) => (
                  <button key={item.id} type="button" aria-pressed={filter === item.id} onClick={() => setFilter(item.id)} className={`tap min-h-11 rounded px-4 text-[15px] font-semibold ${filter === item.id ? 'bg-action text-white' : 'bg-white shadow-card hover:bg-pale'}`}>
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
            {crews.length ? (
              <ul className="mt-4 space-y-4 sm:mt-7 sm:space-y-6">
                {crews.map((trip, index) => <Crew key={trip.id} trip={trip} invitations={invitationsByTrip[trip.id] || []} user={user} offset={index * 1700} />)}
              </ul>
            ) : <p className="mt-7 text-lg text-muted">No trips here.</p>}
          </section>
        </>
      )}
    </DashboardLayout>
  );
}

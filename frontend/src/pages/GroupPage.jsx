import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Mail,
  MapPin,
  Search,
  Sparkles,
  Users,
  Wallet,
} from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import BudgetCard from '../components/BudgetCard';
import EmptyState from '../components/EmptyState';
import MemberAvatar from '../components/MemberAvatar';
import { useTrips } from '../context/TripContext';
import { formatCurrency, formatDate, formatDateRange } from '../utils/formatters';

const FILTERS = [
  { id: 'all', label: 'All groups' },
  { id: 'current', label: 'Current trips' },
  { id: 'previous', label: 'Previous trips' },
];

function getTripStatus(trip) {
  return trip.status === 'Completed' ? 'previous' : 'current';
}

function isInvitationExpired(invitation) {
  if (invitation.status !== 'Pending' || !invitation.expiresAt) return false;
  const expiresAt = new Date(invitation.expiresAt).getTime();
  return Number.isFinite(expiresAt) && expiresAt <= Date.now();
}

function getInvitationLabel(invitation) {
  if (isInvitationExpired(invitation)) return 'Expired';
  if (invitation.status === 'Pending' && invitation.deliveryStatus === 'failed') {
    return 'Delivery issue';
  }
  return invitation.status;
}

function getInvitationDescription(invitation) {
  if (isInvitationExpired(invitation)) return 'This invitation has expired.';
  if (invitation.status === 'Accepted') return 'Joined the trip.';
  if (invitation.status === 'Rejected') return 'Invitation declined.';
  if (invitation.deliveryStatus === 'failed') return 'Email could not be delivered.';
  if (invitation.deliveryStatus === 'queued') return 'Invitation email is queued.';
  return 'Waiting for a response.';
}

function preferenceTags(member) {
  return [
    ...(member.interests || []),
    ...(member.foodPreferences || []),
    ...(member.accommodationPreferences || []),
    ...(member.activityPreferences || []),
  ];
}

export default function GroupPage() {
  const {
    trips,
    tripsLoading,
    tripsInitialized,
    tripsError,
    fetchTripById,
  } = useTrips();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('all');
  const [invitationsByTrip, setInvitationsByTrip] = useState({});
  const [invitationErrors, setInvitationErrors] = useState({});
  const [invitationsLoading, setInvitationsLoading] = useState(false);

  const tripIds = useMemo(
    () => trips.map((trip) => trip.id).sort().join(','),
    [trips]
  );

  useEffect(() => {
    if (!tripsInitialized || tripsLoading || !tripIds) {
      setInvitationsByTrip({});
      setInvitationErrors({});
      setInvitationsLoading(false);
      return undefined;
    }

    let cancelled = false;
    const ids = tripIds.split(',');
    setInvitationsLoading(true);
    setInvitationErrors({});

    Promise.all(ids.map(async (tripId) => {
      try {
        const trip = await fetchTripById(tripId);
        return { tripId, invitations: trip?.invitations || [], error: '' };
      } catch (error) {
        return {
          tripId,
          invitations: [],
          error: error.message || 'Unable to load invitations for this trip.',
        };
      }
    })).then((results) => {
      if (cancelled) return;
      setInvitationsByTrip(
        Object.fromEntries(results.map(({ tripId, invitations }) => [tripId, invitations]))
      );
      setInvitationErrors(
        Object.fromEntries(
          results
            .filter(({ error }) => error)
            .map(({ tripId, error }) => [tripId, error])
        )
      );
    }).finally(() => {
      if (!cancelled) setInvitationsLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [fetchTripById, tripIds, tripsInitialized, tripsLoading]);

  const allInvitations = useMemo(
    () => Object.values(invitationsByTrip).flat(),
    [invitationsByTrip]
  );
  const pendingInvitationCount = allInvitations.filter(
    (invitation) => invitation.status === 'Pending' && !isInvitationExpired(invitation)
  ).length;
  const travelerCount = trips.reduce(
    (total, trip) => total + (trip.members?.length || 0),
    0
  );

  const visibleTrips = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return trips
      .filter((trip) => activeFilter === 'all' || getTripStatus(trip) === activeFilter)
      .filter((trip) => {
        const invitations = invitationsByTrip[trip.id] || [];
        const searchableValues = [
          trip.name,
          trip.destination,
          ...((trip.members || []).flatMap((member) => [
            member.name,
            member.email,
            member.role,
            member.vibe,
            ...preferenceTags(member),
          ])),
          ...invitations.map((invitation) => invitation.email),
        ];
        return !normalizedQuery || searchableValues.some(
          (value) => String(value || '').toLowerCase().includes(normalizedQuery)
        );
      })
      .sort((left, right) => {
        if (getTripStatus(left) !== getTripStatus(right)) {
          return getTripStatus(left) === 'current' ? -1 : 1;
        }
        return String(left.startDate || '').localeCompare(String(right.startDate || ''));
      });
  }, [activeFilter, invitationsByTrip, query, trips]);

  const groupCounts = useMemo(
    () => ({
      all: trips.length,
      current: trips.filter((trip) => getTripStatus(trip) === 'current').length,
      previous: trips.filter((trip) => getTripStatus(trip) === 'previous').length,
    }),
    [trips]
  );

  return (
    <DashboardLayout>
      <div className="space-y-6 sm:space-y-7">
        <section className="flex flex-col justify-between gap-4 rounded-[24px] border border-[#E2E8F0] bg-white p-5 shadow-[0_12px_34px_-24px_rgba(16,42,80,0.3)] sm:flex-row sm:items-center sm:p-6">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#E4EEFC] text-[#0866E9]">
              <Users className="h-6 w-6" />
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#0866E9]">
                Your travel crew
              </p>
              <h1 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-[#102A50] sm:text-[28px]">
                Groups
              </h1>
              <p className="mt-1 text-sm text-[#64748B]">
                See who is joining each trip, their preferences, and invitation updates.
              </p>
            </div>
          </div>
          <Link
            to="/trips"
            className="inline-flex items-center gap-2 self-start rounded-xl border border-[#D7E4F4] bg-[#F8FAFD] px-4 py-2.5 text-xs font-bold text-[#315B94] transition-colors hover:border-[#AFCBF1] hover:bg-[#F0F6FF] sm:self-center"
          >
            <CalendarDays className="h-4 w-4" />
            Browse trips
          </Link>
        </section>

        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label="Group totals">
          <BudgetCard
            label="Trips together"
            value={trips.length}
            subtext="Current and previous trip groups"
            icon={CalendarDays}
            tone="sky"
          />
          <BudgetCard
            label="Joined travelers"
            value={travelerCount}
            subtext="Includes you and accepted members"
            icon={Users}
            tone="teal"
          />
          <BudgetCard
            label="Pending invitations"
            value={invitationsLoading ? '…' : pendingInvitationCount}
            subtext={invitationsLoading ? 'Checking trip invitations' : 'Waiting for a response'}
            icon={Mail}
            tone="navy"
          />
        </section>

        <section className="space-y-4">
          <div className="flex flex-col gap-4 rounded-[24px] border border-[#E2E8F0] bg-white p-5 shadow-[0_12px_34px_-24px_rgba(16,42,80,0.3)] sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-[#102A50]">Your trip groups</h2>
              <p className="mt-1 text-xs text-[#64748B]">
                Open a trip to manage members or invite more people.
              </p>
            </div>
            <div className="relative w-full sm:max-w-[340px]">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8393A8]" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search trips or travelers..."
                aria-label="Search trips or travelers"
                className="h-11 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFD] pl-10 pr-4 text-sm text-[#102A50] placeholder:text-[#8393A8] transition-colors focus:border-[#0866E9] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#0866E9]/10"
              />
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="no-scrollbar flex max-w-full gap-1.5 overflow-x-auto rounded-full border border-[#E2E8F0] bg-white p-1.5">
              {FILTERS.map((filter) => {
                const selected = activeFilter === filter.id;
                return (
                  <button
                    key={filter.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setActiveFilter(filter.id)}
                    className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold transition-colors ${
                      selected
                        ? 'bg-[#0866E9] text-white shadow-[0_5px_14px_-7px_rgba(8,102,233,0.8)]'
                        : 'text-[#526780] hover:bg-[#F2F6FC] hover:text-[#0866E9]'
                    }`}
                  >
                    {filter.label} ({groupCounts[filter.id]})
                  </button>
                );
              })}
            </div>
            <p className="shrink-0 text-xs font-semibold text-[#64748B]">
              {visibleTrips.length} {visibleTrips.length === 1 ? 'group' : 'groups'}
            </p>
          </div>
        </section>

        {tripsError && (
          <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {tripsError}
          </div>
        )}
        {Object.keys(invitationErrors).length > 0 && (
          <div role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            Some invitation details could not be loaded. Trip members are still shown below.
          </div>
        )}

        {tripsLoading && !tripsInitialized ? (
          <div className="flex items-center justify-center rounded-[24px] border border-[#E2E8F0] bg-white py-16">
            <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#0866E9] border-t-transparent" />
          </div>
        ) : tripsError && trips.length === 0 ? null : visibleTrips.length === 0 ? (
          <EmptyState
            icon={Users}
            title={trips.length === 0 ? 'No trip groups yet' : 'No matching groups'}
            description={
              trips.length === 0
                ? 'Create a trip or accept an invitation to see your travel crew here.'
                : 'Try a different search or switch between current and previous trips.'
            }
            actionLabel={trips.length === 0 ? 'Create a trip' : 'Clear search and filters'}
            onAction={
              trips.length === 0
                ? () => navigate('/trips/new')
                : () => {
                    setQuery('');
                    setActiveFilter('all');
                  }
            }
            className="border-solid border-[#E2E8F0] bg-white"
          />
        ) : (
          <div className="space-y-5">
            {visibleTrips.map((trip) => {
              const members = trip.members || [];
              const invitations = invitationsByTrip[trip.id] || [];
              const isPrevious = getTripStatus(trip) === 'previous';

              return (
                <section
                  key={trip.id}
                  className="overflow-hidden rounded-[24px] border border-[#E2E8F0] bg-white shadow-[0_12px_34px_-24px_rgba(16,42,80,0.3)]"
                >
                  <header className="flex flex-col gap-4 border-b border-[#EEF2F7] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
                    <div className="min-w-0">
                      <div className="mb-2 flex flex-wrap items-center gap-2">
                        <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${
                          isPrevious ? 'bg-[#EDE7FF] text-[#6E5BE0]' : 'bg-[#D5F5ED] text-[#087E69]'
                        }`}>
                          {isPrevious ? 'Previous trip' : trip.status || 'Current trip'}
                        </span>
                        <span className="text-[11px] font-medium text-[#7A8BA2]">
                          {members.length} {members.length === 1 ? 'traveler' : 'travelers'}
                          {trip.expectedMembers ? ` · ${trip.expectedMembers} planned` : ''}
                        </span>
                      </div>
                      <h3 className="truncate font-display text-lg font-extrabold text-[#102A50]">
                        {trip.name}
                      </h3>
                      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#64748B]">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3" />
                          {trip.destination}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock3 className="h-3 w-3" />
                          {formatDateRange(trip.startDate, trip.endDate)}
                        </span>
                      </p>
                    </div>
                    <Link
                      to={`/trips/${trip.id}`}
                      className="inline-flex shrink-0 items-center justify-center gap-2 self-start rounded-xl bg-[#0866E9] px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#075BD8] sm:self-center"
                    >
                      Manage trip
                      <ArrowUpRight className="h-4 w-4" />
                    </Link>
                  </header>

                  <div className="grid gap-5 p-5 sm:p-6">
                    <div>
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h4 className="text-sm font-bold text-[#102A50]">Travelers</h4>
                          <p className="mt-0.5 text-xs text-[#64748B]">
                            People who have joined this trip and their shared details.
                          </p>
                        </div>
                        <span className="rounded-full bg-[#F2F6FC] px-2.5 py-1 text-[11px] font-bold text-[#526780]">
                          {members.length} joined
                        </span>
                      </div>

                      {members.length ? (
                        <div className="grid gap-3 lg:grid-cols-2">
                          {members.map((member) => {
                            const tags = preferenceTags(member);
                            return (
                              <article
                                key={`${trip.id}:${member.id || member.email}`}
                                className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFD] p-4"
                              >
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                  <div className="flex min-w-0 items-center gap-3">
                                    <MemberAvatar
                                      name={member.name || member.email}
                                      color={member.avatarColor}
                                      size="md"
                                    />
                                    <div className="min-w-0">
                                      <p className="truncate text-sm font-bold text-[#102A50]">
                                        {member.name || 'Trip member'}
                                      </p>
                                      <p className="truncate text-xs text-[#64748B]">
                                        {member.email || 'Email not available'}
                                      </p>
                                      <p className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-[#7A8BA2]">
                                        {member.role || 'Member'}
                                      </p>
                                    </div>
                                  </div>
                                  <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
                                    member.preferencesSubmitted
                                      ? 'bg-emerald-100 text-emerald-700'
                                      : 'bg-amber-100 text-amber-800'
                                  }`}>
                                    {member.preferencesSubmitted ? 'Preferences submitted' : 'Preferences pending'}
                                  </span>
                                </div>

                                {member.preferencesSubmitted ? (
                                  <div className="mt-3 border-t border-[#E2E8F0] pt-3">
                                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#526780]">
                                      <span className="inline-flex items-center gap-1.5">
                                        <Wallet className="h-3.5 w-3.5 text-[#0866E9]" />
                                        {formatCurrency(member.budget)} budget
                                      </span>
                                      {member.vibe && (
                                        <span className="inline-flex items-center gap-1.5">
                                          <Sparkles className="h-3.5 w-3.5 text-[#0866E9]" />
                                          {member.vibe}
                                        </span>
                                      )}
                                    </div>
                                    {tags.length > 0 && (
                                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                                        {tags.map((tag, index) => (
                                          <span
                                            key={`${tag}-${index}`}
                                            className="rounded-lg border border-[#E2E8F0] bg-white px-2 py-1 text-[10px] font-medium text-[#526780]"
                                          >
                                            {tag}
                                          </span>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <p className="mt-3 border-t border-[#E2E8F0] pt-3 text-xs text-[#7A8BA2]">
                                    Their trip preferences will appear here after they submit them.
                                  </p>
                                )}
                              </article>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="rounded-xl border border-dashed border-[#D7E4F4] bg-[#F8FAFD] px-4 py-5 text-center text-sm text-[#64748B]">
                          No travelers have joined this group yet.
                        </p>
                      )}
                    </div>

                    {invitations.length > 0 && (
                      <div className="border-t border-[#EEF2F7] pt-5">
                        <div className="mb-3 flex items-center justify-between gap-3">
                          <div>
                            <h4 className="text-sm font-bold text-[#102A50]">Invitations</h4>
                            <p className="mt-0.5 text-xs text-[#64748B]">
                              People invited to join this trip.
                            </p>
                          </div>
                          <span className="rounded-full bg-[#F2F6FC] px-2.5 py-1 text-[11px] font-bold text-[#526780]">
                            {invitations.length}
                          </span>
                        </div>
                        <div className="grid gap-2 sm:grid-cols-2">
                          {invitations.map((invitation) => {
                            const invitationLabel = getInvitationLabel(invitation);
                            const invitationTone = invitationLabel === 'Accepted'
                              ? 'bg-emerald-100 text-emerald-700'
                              : invitationLabel === 'Rejected' || invitationLabel === 'Expired' || invitationLabel === 'Delivery issue'
                                ? 'bg-rose-100 text-rose-700'
                                : 'bg-amber-100 text-amber-800';
                            return (
                              <div
                                key={invitation.id}
                                className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFD] px-3.5 py-3"
                              >
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-semibold text-[#102A50]">
                                    {invitation.email}
                                  </p>
                                  <p className="mt-0.5 text-[11px] text-[#64748B]">
                                    {getInvitationDescription(invitation)}
                                    {invitation.expiresAt && invitation.status === 'Pending' && !isInvitationExpired(invitation)
                                      ? ` Expires ${formatDate(String(invitation.expiresAt).slice(0, 10))}.`
                                      : ''}
                                  </p>
                                </div>
                                <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ${invitationTone}`}>
                                  {invitationLabel}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        )}

      </div>
    </DashboardLayout>
  );
}

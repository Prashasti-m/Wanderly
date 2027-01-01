import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Plus, Search } from 'lucide-react';
import Loader from '../components/Loader';
import DashboardLayout from '../layouts/DashboardLayout';
import ActivityCard from '../components/ActivityCard';
import Button from '../components/Button';
import EmptyState from '../components/EmptyState';
import PageHeader from '../components/PageHeader';
import Tabs from '../components/Tabs';
import FirstDay from '../features/trips/FirstDay';
import MoneySnapshot from '../features/trips/MoneySnapshot';
import NeedsYou from '../features/trips/NeedsYou';
import PhoneDashboard from '../features/trips/PhoneDashboard';
import NextTripBanner from '../features/trips/NextTripBanner';
import TripPoster, { InvitationPoster, NewTripPoster, posterSpans } from '../features/trips/TripPoster';
import TravelYear from '../features/trips/TravelYear';
import DuplicateTripModal from '../features/trips/DuplicateTripModal';
import { useAuth } from '../context/AuthContext';
import { useTrips } from '../context/TripContext';
import { useToast } from '../context/ToastContext';
import { usePhone } from '../hooks/usePhone';
import { glideTo } from '../utils/glide';
import { getPeopleBalances, getTasks } from '../utils/tripInsights';

export default function DashboardPage({ tripsOnly = false }) {
  const location = useLocation();
  const requestedTripTab = new URLSearchParams(location.search).get('tab');
  const {
    trips,
    tripsLoading,
    tripsError,
    invitations,
    invitationsLoading,
    invitationsError,
    refreshInvitations,
    activities,
    acceptInvitation,
    declineInvitation,
    duplicateTrip,
  } = useTrips();

  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const phone = usePhone();

  const [searchQuery, setSearchQuery] = useState('');
  const [activeTripTab, setActiveTripTab] = useState(() =>
    ['active', 'invitations', 'previous'].includes(requestedTripTab) ? requestedTripTab : 'active'
  );
  const [workingInviteId, setWorkingInviteId] = useState('');
  const [duplicateTarget, setDuplicateTarget] = useState(null);

  const handleDuplicateConfirm = async (payload) => {
    if (!duplicateTarget) return;

    const newTrip = await duplicateTrip(duplicateTarget.id, payload);

    setDuplicateTarget(null);
    showToast(`Draft created: ${newTrip.name}`);
    navigate(`/trips/new?draft=${newTrip.id}`);
  };

  useEffect(() => {
    refreshInvitations();
  }, [refreshInvitations]);

  useEffect(() => {
    setActiveTripTab(
      ['active', 'invitations', 'previous'].includes(requestedTripTab) ? requestedTripTab : 'active'
    );
  }, [requestedTripTab]);

  const filteredTrips = useMemo(() => {
    if (!searchQuery.trim()) return trips;

    const q = searchQuery.toLowerCase();

    return trips.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.destination.toLowerCase().includes(q) ||
        t.members?.some(
          (member) =>
            member.preferencesSubmitted &&
            member.vibe?.toLowerCase().includes(q)
        )
    );
  }, [trips, searchQuery]);

  const upcomingTrips = useMemo(
    () => filteredTrips.filter((t) => t.status !== 'Completed'),
    [filteredTrips]
  );

  const previousTrips = useMemo(
    () => filteredTrips.filter((t) => t.status === 'Completed'),
    [filteredTrips]
  );

  // The nearest trip that has not finished, whatever is typed in the search field.
  const nextTrip = useMemo(() => {
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    return trips
      .filter((trip) => !['Completed', 'Draft'].includes(trip.status) && String(trip.endDate || '').slice(0, 10) >= today)
      .sort((a, b) => String(a.startDate).localeCompare(String(b.startDate)))[0] || null;
  }, [trips]);

  const tasks = useMemo(() => {
    const open = trips.filter((trip) => trip.status !== 'Completed');
    const ordered = [...open].sort((a, b) => (b === nextTrip) - (a === nextTrip));
    return ordered.flatMap((trip) => getTasks(trip, user));
  }, [trips, nextTrip, user]);

  const people = useMemo(() => getPeopleBalances(trips, user), [trips, user]);

  const handleAcceptInvite = async (invite) => {
    setWorkingInviteId(invite.id);

    try {
      const result = await acceptInvitation(invite.id);

      showToast(
        result.alreadyAccepted
          ? `You are already in ${invite.tripName}`
          : `You joined ${invite.tripName}`
      );

      if (result?.tripId) {
        navigate(
          result.preferencesSubmitted
            ? `/trips/${result.tripId}`
            : `/trips/${result.tripId}/preferences`
        );
      }
    } catch (error) {
      showToast(
        error.message || 'Unable to accept invitation.',
        'error'
      );
    } finally {
      setWorkingInviteId('');
    }
  };

  const handleDeclineInvite = async (invite) => {
    setWorkingInviteId(invite.id);

    try {
      await declineInvitation(invite.id);

      showToast(
        `Declined invitation to ${invite.tripName}`,
        'info'
      );
    } catch (error) {
      showToast(
        error.message || 'Unable to decline invitation.',
        'error'
      );
    } finally {
      setWorkingInviteId('');
    }
  };

  const handleShowInvitations = () => {
    setActiveTripTab('invitations');
    glideTo(document.getElementById('trips'));
  };

  const invitationsSection = (
    <section aria-label="Trip invitations">
      {invitationsError && (
        <p role="alert" className="mb-4 rounded border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {invitationsError}
        </p>
      )}

      {invitationsLoading && invitations.length === 0 ? (
        <Loader compact title="Checking for invitations" />
      ) : invitations.length === 0 ? (
        <p className="border-b border-line py-8 text-base text-muted">
          No invitations waiting. When a friend adds you to a trip, it shows up here.
        </p>
      ) : (
        <div className="grid gap-5 lg:grid-cols-12">
          {invitations.map((invite, index) => (
            <InvitationPoster
              key={invite.id}
              invite={invite}
              offset={index * 1300}
              working={workingInviteId === invite.id}
              onAccept={handleAcceptInvite}
              onDecline={handleDeclineInvite}
              className={invitations.length === 1 ? 'lg:col-span-8 lg:min-h-[30rem]' : 'lg:col-span-6 lg:min-h-[28rem]'}
            />
          ))}
        </div>
      )}
    </section>
  );

  const tripTabs = [
    { id: 'active', label: 'Active and upcoming', count: upcomingTrips.length },
    { id: 'invitations', label: 'Invitations', count: invitations.length },
    { id: 'previous', label: 'Previous', count: previousTrips.length },
  ];

  const upcomingSpans = posterSpans(upcomingTrips.length + 1);
  const previousSpans = posterSpans(previousTrips.length);
  const rowTotal = invitations.length + upcomingTrips.length + 1;
  const rowSpans = posterSpans(rowTotal);

  if (!tripsOnly && phone && !(tripsLoading && trips.length === 0)) {
    return (
      <DashboardLayout invitationCount={invitations.length} onShowInvitations={handleShowInvitations}>
        {tripsError && (
          <p role="alert" className="mb-4 rounded border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-700">{tripsError}</p>
        )}
        <PhoneDashboard
          nextTrip={nextTrip}
          trips={trips}
          upcomingTrips={upcomingTrips}
          invitations={invitations}
          tasks={tasks}
          people={people}
          activities={activities}
          workingInviteId={workingInviteId}
          onAccept={handleAcceptInvite}
          onDecline={handleDeclineInvite}
        />
      </DashboardLayout>
    );
  }

  if (!tripsOnly) {
    return (
      <DashboardLayout invitationCount={invitations.length} onShowInvitations={handleShowInvitations}>
        {tripsLoading && trips.length === 0 ? (
          <Loader title="Finding your trips" />
        ) : (
          <NextTripBanner trip={nextTrip} />
        )}

        {tripsError && (
          <p role="alert" className="mt-6 rounded border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {tripsError}
          </p>
        )}

        {trips.length > 0 && (
          <div className="mt-6 grid gap-6 lg:grid-cols-[7fr_5fr]">
            <NeedsYou tasks={tasks} />
            <MoneySnapshot people={people} />
          </div>
        )}

        {nextTrip?.itinerary?.length > 0 && <div className="mt-14"><FirstDay trip={nextTrip} /></div>}

        <section id="trips" className="mt-10 scroll-mt-24">
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
            <h2 className="text-[1.375rem] sm:text-[clamp(1.75rem,3.4vw,2.5rem)] font-bold leading-[1.05] tracking-[-0.035em]">Your trips</h2>
            <Link to="/trips" className="group flex min-h-11 items-center gap-2 text-[15px] font-semibold text-action hover:text-navy">
              See them all <ArrowRight className="arrow-nudge h-4 w-4" />
            </Link>
          </div>
          <div className="mt-4 grid gap-5 lg:grid-cols-12">
            {upcomingTrips.map((trip, index) => (
              <TripPoster key={trip.id} trip={trip} offset={index * 1500} className={rowSpans[index]} />
            ))}
            {invitations.map((invite, index) => (
              <InvitationPoster
                key={invite.id}
                invite={invite}
                offset={2200 + index * 1500}
                working={workingInviteId === invite.id}
                onAccept={handleAcceptInvite}
                onDecline={handleDeclineInvite}
                className={rowSpans[upcomingTrips.length + index]}
              />
            ))}
            <NewTripPoster className={rowSpans[rowTotal - 1]} />
          </div>
        </section>

        {activities.length > 0 && (
          <section className="mt-14">
            <h2 className="text-[1.375rem] sm:text-[clamp(1.75rem,3.4vw,2.5rem)] font-bold leading-[1.05] tracking-[-0.035em]">What you did last</h2>
            <div className="panel mt-4 grid px-5 sm:px-7 lg:grid-cols-2 lg:gap-x-12">
              {activities.slice(0, 6).map((activity) => (
                <ActivityCard key={activity.id} activity={activity} />
              ))}
            </div>
          </section>
        )}
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout invitationCount={invitations.length} onShowInvitations={handleShowInvitations}>
      <PageHeader
        title="Your trips"
        actions={
          <>
            <div className="relative min-w-0 flex-1 sm:w-64 sm:flex-none">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search trips"
                aria-label="Search trips"
                className="h-11 w-full border pl-10 pr-3 text-base sm:text-sm"
              />
            </div>
            <Button to="/trips/new" iconLeft={<Plus className="h-4 w-4" />}>
              Create trip
            </Button>
          </>
        }
      />

      <div className="mb-6 mt-3">
        {!(tripsLoading && trips.length === 0) && <TravelYear trips={trips} invitations={invitations} onOpenInvitations={handleShowInvitations} />}
      </div>

      <section id="trips" className="scroll-mt-24">
        <Tabs label="Trips" tabs={tripTabs} value={activeTripTab} onChange={setActiveTripTab} />

        <div key={activeTripTab} className="tab-enter pt-6">
          {tripsError && activeTripTab === 'active' && (
            <p role="alert" className="mb-5 rounded border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {tripsError}
            </p>
          )}

          {activeTripTab === 'active' && (
            tripsLoading && trips.length === 0 ? (
              <Loader title="Finding your trips" />
            ) : searchQuery.trim() && upcomingTrips.length === 0 ? (
              <EmptyState
                title="No trips match that search"
                description="Try a trip name, a place, or a travel style."
                actionLabel="Clear search"
                onAction={() => setSearchQuery('')}
              />
            ) : (
              <div className="grid gap-5 lg:grid-cols-12">
                {upcomingTrips.map((trip, index) => (
                  <TripPoster key={trip.id} trip={trip} offset={index * 1500} className={`${upcomingSpans[index]} lg:min-h-[30rem]`} />
                ))}
                <NewTripPoster className={`${upcomingSpans[upcomingTrips.length]} lg:min-h-[30rem]`} />
              </div>
            )
          )}

          {activeTripTab === 'invitations' && invitationsSection}

          {activeTripTab === 'previous' && (
            previousTrips.length === 0 ? (
              <p className="border-b border-line py-8 text-base text-muted">
                Trips move here once they are marked completed.
              </p>
            ) : (
              <div className="grid gap-5 lg:grid-cols-12">
                {previousTrips.map((trip, index) => (
                  <TripPoster key={trip.id} trip={trip} offset={index * 1500} onDuplicate={setDuplicateTarget} className={`${previousSpans[index]} lg:min-h-[30rem]`} />
                ))}
              </div>
            )
          )}
        </div>
      </section>

      <DuplicateTripModal
        isOpen={Boolean(duplicateTarget)}
        onClose={() => setDuplicateTarget(null)}
        trip={duplicateTarget}
        onConfirm={handleDuplicateConfirm}
      />
    </DashboardLayout>
  );
}

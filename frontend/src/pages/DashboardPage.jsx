import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Plus,
  Compass,
  Calendar,
  Mail,
  Check,
  X,
  Users,
  Wallet,
  History,
  Search,
} from 'lucide-react';
import AppLayout from '../layouts/AppLayout';
import TripCard from '../components/TripCard';
import ActivityCard from '../components/ActivityCard';
import BudgetCard from '../components/BudgetCard';
import EmptyState from '../components/EmptyState';
import Button from '../components/Button';
import SmartImage from '../components/SmartImage';
import DuplicateTripModal from '../features/trips/DuplicateTripModal';
import { useAuth } from '../context/AuthContext';
import { useTrips } from '../context/TripContext';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatDateRange } from '../utils/formatters';
import { getGroupPreferences } from '../utils/preferences';

export default function DashboardPage() {
  const { user } = useAuth();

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

  const { showToast } = useToast();
  const navigate = useNavigate();

  const [searchQuery, setSearchQuery] = useState('');
  const [workingInviteId, setWorkingInviteId] = useState('');
  const [duplicateTarget, setDuplicateTarget] = useState(null);

  const handleDuplicateConfirm = async (payload) => {
    if (!duplicateTarget) return;

    const newTrip = await duplicateTrip(duplicateTarget.id, payload);

    setDuplicateTarget(null);
    showToast(`Created Draft trip "${newTrip.name}"!`);
    navigate(`/trips/new?draft=${newTrip.id}`);
  };

  useEffect(() => {
    refreshInvitations();
  }, [refreshInvitations]);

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

  const totalPlannedBudget = useMemo(
    () =>
      upcomingTrips.reduce(
        (sum, trip) =>
          sum + getGroupPreferences(trip).totalGroupBudget,
        0
      ),
    [upcomingTrips]
  );

  const handleAcceptInvite = async (invite) => {
    setWorkingInviteId(invite.id);

    try {
      const result = await acceptInvitation(invite.id);

      showToast(
        result.alreadyAccepted
          ? `You already joined "${invite.tripName}".`
          : `Joined "${invite.tripName}"!`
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

  const invitationsSection = (
    <section>
      <div className="mb-4 flex items-center justify-between">
        <h4 className="font-display text-base font-bold text-[#172B4D] flex items-center gap-2">
          <Mail className="h-4.5 w-4.5 text-[#F08E35]" />
          Trip Invitations ({invitations.length})
        </h4>
      </div>

      {invitationsError && (
        <div
          role="alert"
          className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700"
        >
          {invitationsError}
        </div>
      )}

      {invitationsLoading && invitations.length === 0 ? (
        <div className="flex items-center gap-3 rounded-2xl border border-dashed border-slate-200 bg-white/70 px-5 py-3.5 text-sm text-slate-500">
          <div className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-[#F08E35] border-t-transparent" />
          <span>Checking for invitations...</span>
        </div>
      ) : invitations.length === 0 ? (
        <div className="flex items-center gap-3 rounded-2xl border border-dashed border-slate-200 bg-white/70 px-5 py-4 text-sm text-slate-500">
          <Mail className="h-4.5 w-4.5 shrink-0 text-slate-400" />
          <span>
            All caught up — new trip invitations from friends will appear here.
          </span>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {invitations.map((invite) => {
            const isWorking = workingInviteId === invite.id;

            return (
              <div
                key={invite.id}
                className="flex flex-col overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-soft"
              >
                <div className="relative h-32 overflow-hidden">
                  <SmartImage
                    src={invite.coverImage}
                    alt={invite.destination}
                    className="h-full w-full object-cover"
                  />

                  <div className="absolute inset-0 bg-gradient-to-t from-[#172B4D]/80 to-transparent" />

                  <div className="absolute bottom-3 left-4 right-4 text-white">
                    <span className="text-[11px] font-semibold text-[#FFAA5C]">
                      Invited by {invite.invitedBy}
                    </span>

                    <h5 className="font-display text-base font-bold leading-snug">
                      {invite.tripName}
                    </h5>
                  </div>
                </div>

                <div className="flex flex-1 flex-col justify-between p-4">
                  <div className="space-y-1.5 text-xs text-slate-600">
                    <p className="font-semibold text-[#172B4D]">
                      {invite.destination}
                    </p>

                    <p>
                      {formatDateRange(
                        invite.startDate,
                        invite.endDate
                      )}
                    </p>

                    <div className="flex items-center justify-between pt-1">
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3.5 w-3.5 text-[#087E83]" />
                        {invite.membersCount} travelers
                      </span>

                      <span className="font-semibold text-[#087E83]">
                        Preferences after joining
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-2.5 pt-3 border-t border-slate-100">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isWorking}
                      iconLeft={<X className="h-3.5 w-3.5" />}
                      onClick={() => handleDeclineInvite(invite)}
                    >
                      Decline
                    </Button>

                    <Button
                      size="sm"
                      disabled={isWorking}
                      iconLeft={<Check className="h-3.5 w-3.5" />}
                      onClick={() => handleAcceptInvite(invite)}
                    >
                      {isWorking ? 'Joining...' : 'Accept'}
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );

  return (
    <AppLayout
      title="Trip Dashboard"
      subtitle="Manage upcoming group adventures, invitations, and shared budgets."
    >
      <div className="space-y-8">

        {/* Welcome Hero Banner */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#123B63] via-[#397FC5] to-[#78B8ED] p-6 sm:p-8 text-white shadow-card">
          <div className="relative z-10 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white backdrop-blur-sm">
                <Compass className="h-3.5 w-3.5" />
                Welcome back{user?.name ? `, ${user.name}` : ''}!
              </span>

              <h2 className="mt-3 font-display text-2xl font-extrabold sm:text-3xl">
                Ready to plan your next group journey?
              </h2>

              <p className="mt-1.5 max-w-xl text-sm text-white/80">
                Coordinate friends, align budgets, vote on activities, and split expenses seamlessly
                in one workspace.
              </p>
            </div>

            <Link to="/trips/new" className="shrink-0">
              <Button
                variant="accent"
                size="lg"
                iconLeft={<Plus className="h-5 w-5" />}
                className="font-bold"
              >
                Create New Trip
              </Button>
            </Link>
          </div>
        </section>

        {/* Quick Stats */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <BudgetCard
            label="Active & Upcoming Trips"
            value={upcomingTrips.length}
            subtext="Active & planning"
            icon={Compass}
            tone="teal"
          />

          <BudgetCard
            label="Pending Invites"
            value={invitations.length}
            subtext="Waiting for your RSVP"
            icon={Mail}
            tone="amber"
          />

          <BudgetCard
            label="Combined Group Budgets"
            value={formatCurrency(totalPlannedBudget)}
            subtext="Submitted individual budgets across upcoming trips"
            icon={Wallet}
            tone="sky"
          />

          <BudgetCard
            label="Completed Journeys"
            value={previousTrips.length}
            subtext="Archived memories & receipts"
            icon={History}
            tone="navy"
          />
        </section>

        {/* Search bar */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="font-display text-xl font-bold text-[#172B45]">
            Your Trips
          </h3>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />

            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter trips by destination..."
              className="w-full rounded-2xl border border-[#DCE7F2] bg-white py-2.5 pl-9 pr-4 text-sm focus:border-[#397FC5] focus:outline-none"
            />
          </div>
        </div>

        {/* Main Content Grid */}
        <div className="grid gap-8 xl:grid-cols-12">
          <div className="xl:col-span-8 space-y-8">

            {/* Invitations at the top when available */}
            {invitations.length > 0 && invitationsSection}

            {/* Upcoming Trips */}
            <section>
              <div className="mb-4 flex items-center justify-between">
                <h4 className="font-display text-base font-bold text-[#172B45] flex items-center gap-2">
                  <Calendar className="h-4.5 w-4.5 text-[#397FC5]" />
                  Active & Upcoming Trips ({upcomingTrips.length})
                </h4>
              </div>

              {tripsError && (
                <div
                  role="alert"
                  className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700"
                >
                  {tripsError}
                </div>
              )}

              {tripsLoading && trips.length === 0 ? (
                <div className="flex items-center justify-center rounded-3xl border border-slate-100 bg-white py-14 shadow-soft">
                  <div className="flex flex-col items-center gap-3">
                    <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#397FC5] border-t-transparent" />

                    <p className="text-xs font-medium text-slate-500">
                      Loading your trips...
                    </p>
                  </div>
                </div>
              ) : upcomingTrips.length === 0 ? (
                <EmptyState
                  icon={Compass}
                  title="No upcoming trips yet"
                  description="Start a brand new group trip to invite friends, align budgets, and build your itinerary."
                  actionLabel="Create New Trip"
                  onAction={() => navigate('/trips/new')}
                />
              ) : (
                <div className="grid gap-5 sm:grid-cols-2">
                  {upcomingTrips.map((trip) => (
                    <TripCard key={trip.id} trip={trip} />
                  ))}
                </div>
              )}
            </section>

            {/* Invitations when there are no pending invitations */}
            {invitations.length === 0 && invitationsSection}

            {/* Previous Trips */}
            <section>
              <div className="mb-4 flex items-center justify-between">
                <h4 className="font-display text-base font-bold text-[#172B45] flex items-center gap-2">
                  <History className="h-4.5 w-4.5 text-slate-500" />
                  Previous Trips ({previousTrips.length})
                </h4>
              </div>

              {previousTrips.length === 0 ? (
                <div className="flex items-center gap-3 rounded-2xl border border-dashed border-slate-200 bg-white/70 px-5 py-4 text-sm text-slate-500">
                  <History className="h-4.5 w-4.5 shrink-0 text-slate-400" />

                  <span>
                    No completed trips yet. Archived trips and past journeys will appear here.
                  </span>
                </div>
              ) : (
                <div className="grid gap-5 sm:grid-cols-2">
                  {previousTrips.map((trip) => (
                    <TripCard
                      key={trip.id}
                      trip={trip}
                      onDuplicate={(selected) =>
                        setDuplicateTarget(selected)
                      }
                    />
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Right Column: Recent Activity */}
          <aside className="xl:col-span-4 space-y-4">
            <div className="rounded-3xl border border-slate-100 bg-white p-5 shadow-soft">
              <h4 className="font-display text-base font-bold text-[#172B45]">
                Recent Group Activity
              </h4>

              <p className="mt-0.5 text-xs text-slate-500">
                Latest votes, expenses, and invites across your trips.
              </p>

              <div className="mt-4 space-y-3">
                {activities.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-400">
                    No activity recorded yet.
                  </p>
                ) : (
                  activities.map((activity) => (
                    <ActivityCard
                      key={activity.id}
                      activity={activity}
                    />
                  ))
                )}
              </div>
            </div>
          </aside>
        </div>
      </div>

      {/* Duplicate Trip Modal */}
      <DuplicateTripModal
        isOpen={Boolean(duplicateTarget)}
        onClose={() => setDuplicateTarget(null)}
        trip={duplicateTarget}
        onConfirm={handleDuplicateConfirm}
      />
    </AppLayout>
  );
}
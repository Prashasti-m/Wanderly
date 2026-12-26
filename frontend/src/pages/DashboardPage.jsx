import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Plus,
  CalendarDays,
  CheckCircle2,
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
import Button from '../components/Button';
import SmartImage from '../components/SmartImage';
import DuplicateTripModal from '../features/trips/DuplicateTripModal';
import dashboardHeroBanner from '../assets/dashboard-hero-banner.jpg';
import { useTrips } from '../context/TripContext';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatDateRange } from '../utils/formatters';
import { getGroupPreferences } from '../utils/preferences';

export default function DashboardPage() {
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
  const [activeTripTab, setActiveTripTab] = useState('active');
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
      subtitle="Plan. Explore. Travel Together."
    >
      <div className="space-y-5 sm:space-y-6">

        {/* Welcome Hero Banner */}
        <section
          className="relative flex min-h-[250px] flex-col justify-center overflow-hidden rounded-[22px] bg-[#9FD4FA] bg-cover bg-no-repeat px-6 py-7 text-[#092453] shadow-[0_14px_34px_-18px_rgba(21,84,199,0.34)] sm:min-h-[280px] sm:px-9 sm:py-8 lg:min-h-[300px]"
          style={{
            backgroundImage: `url(${dashboardHeroBanner})`,
            backgroundSize: 'cover',
            backgroundPosition: 'center center',
          }}
        >
          {/* Subtle left-upper scrim only behind text so van, mountains, and plane stay vivid */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[linear-gradient(105deg,rgba(232,244,255,0.82)_0%,rgba(232,244,255,0.58)_28%,rgba(232,244,255,0.12)_52%,rgba(232,244,255,0)_70%)]"
          />
          <div className="relative z-10 flex max-w-[490px] flex-col gap-3.5 pb-6 sm:pb-10 lg:pb-14">
            <div>
              <h2 className="font-display text-[26px] font-extrabold leading-[1.1] tracking-tight text-[#0A2552] sm:text-[34px]">
                Ready to plan your<br className="hidden sm:block" /> next group journey?
              </h2>

              <p className="mt-2.5 max-w-[420px] text-[13px] font-medium leading-[1.5] text-[#173663] sm:text-[13.5px]">
                Coordinate friends, align budgets, vote on activities, and split expenses seamlessly in one workspace.
              </p>
            </div>

            <Link to="/trips/new" className="w-fit">
              <button
                type="button"
                className="inline-flex items-center gap-2 rounded-full bg-[linear-gradient(135deg,#2573EC_0%,#1559CE_100%)] px-5.5 py-2.5 text-[13px] font-bold text-white shadow-[0_10px_22px_-6px_rgba(21,89,206,0.55)] transition-all hover:-translate-y-0.5 hover:shadow-[0_14px_26px_-6px_rgba(21,89,206,0.65)] sm:px-6 sm:py-3 sm:text-[13.5px]"
              >
                <Plus className="h-4 w-4" strokeWidth={2.6} />
                Create New Trip
              </button>
            </Link>
          </div>
        </section>

        {/* Quick Stats */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <BudgetCard
            label="Active & Upcoming Trips"
            value={upcomingTrips.length}
            subtext="Plan your next adventure!"
            icon={CalendarDays}
            tone="teal"
          />

          <BudgetCard
            label="Pending Invites"
            value={invitations.length}
            subtext="Waiting for your RSVP"
            icon={Mail}
            tone="sky"
          />

          <BudgetCard
            label="Combined Group Budgets"
            value={formatCurrency(totalPlannedBudget)}
            subtext="Manage shared expenses"
            icon={Wallet}
            tone="amber"
          />

          <BudgetCard
            label="Completed Journeys"
            value={previousTrips.length}
            subtext="Relive your memories"
            icon={CheckCircle2}
            tone="navy"
          />
        </section>

        {/* Trips and activity */}
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_352px]">
          <section className="min-w-0">
            <div className="mb-3.5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="font-display text-[22px] font-extrabold tracking-tight text-[#0F274D]">Your Trips</h3>
              </div>
              <div className="relative w-full sm:w-[270px]">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7E8EA6]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search trips..."
                  className="w-full rounded-full border border-[#DFE8F5] bg-white py-2.5 pl-10 pr-4 text-sm text-[#14284D] placeholder:text-[#8E9EB5] shadow-[0_6px_18px_-14px_rgba(21,84,199,0.25)] outline-none transition-colors focus:border-[#2573EC]"
                />
              </div>
            </div>

            <div className="mb-4 flex w-fit max-w-full gap-1.5 overflow-x-auto rounded-full border border-[#E6EDF7] bg-white p-1.5 shadow-[0_6px_18px_-14px_rgba(21,84,199,0.22)] no-scrollbar">
              {[
                ['active', 'Active & Upcoming', upcomingTrips.length],
                ['invitations', 'Invitations', invitations.length],
                ['previous', 'Previous', previousTrips.length],
              ].map(([key, label, count]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveTripTab(key)}
                  className={`whitespace-nowrap rounded-full px-4 py-2 text-xs font-bold transition-all ${
                    activeTripTab === key
                      ? 'bg-[linear-gradient(135deg,#2573EC_0%,#1559CE_100%)] text-white shadow-[0_6px_14px_-4px_rgba(21,89,206,0.48)]'
                      : 'text-[#5A6C88] hover:bg-[#F1F6FF] hover:text-[#0F274D]'
                  }`}
                >
                  {label} ({count})
                </button>
              ))}
            </div>

            {tripsError && activeTripTab === 'active' && (
              <div role="alert" className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
                {tripsError}
              </div>
            )}

            {activeTripTab === 'active' && (
              tripsLoading && trips.length === 0 ? (
                <div className="flex items-center justify-center rounded-[20px] border border-[#E4ECF6] bg-white py-14">
                  <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#1D63DC] border-t-transparent" />
                </div>
              ) : upcomingTrips.length === 0 ? (
                <div className="grid min-h-[196px] items-center gap-4 overflow-hidden rounded-[22px] border border-[#E4ECF6] bg-white px-6 py-6 shadow-[0_12px_30px_-20px_rgba(21,84,199,0.28)] sm:grid-cols-[minmax(190px,0.75fr)_1fr] sm:gap-8 sm:px-9">
                  <svg
                    className="mx-auto h-[138px] w-full max-w-[232px] object-contain"
                    viewBox="0 0 240 140"
                    preserveAspectRatio="xMidYMid meet"
                    fill="none"
                    aria-hidden="true"
                  >
                    <ellipse cx="120" cy="122" rx="92" ry="9" fill="#E8F1FD" />
                    <path d="M36 56L78 40V116L36 130V56Z" fill="#CFE2FB" />
                    <path d="M78 40L122 56V130L78 116V40Z" fill="#A9CBFA" />
                    <path d="M122 56L164 40V116L122 130V56Z" fill="#CFE2FB" />
                    <path d="M164 40L204 56V130L164 116V40Z" fill="#8DB7F7" />
                    <path d="M46 95C66 72 88 92 108 78C128 64 148 88 188 68" stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round" strokeDasharray="6 6" opacity="0.9" />
                    <path d="M112 46C112 31 124 19 139 19C154 19 166 31 166 46C166 66 139 92 139 92C139 92 112 66 112 46Z" fill="#F28A32" />
                    <circle cx="139" cy="46" r="9.5" fill="white" />
                    <path d="M26 118L20 96M26 118L34 101M26 118L17 107" stroke="#0FA89A" strokeWidth="4" strokeLinecap="round" />
                    <path d="M214 118L209 98M214 118L222 102M214 118L204 109" stroke="#0FA89A" strokeWidth="4" strokeLinecap="round" />
                  </svg>
                  <div className="min-w-0 text-center sm:text-left">
                    <h4 className="font-display text-[19px] font-extrabold text-[#0F274D]">No upcoming trips yet</h4>
                    <p className="mt-1.5 max-w-[350px] text-[13px] leading-[1.55] text-[#64758F]">
                      Start a brand new group trip to invite friends, align budgets, and build your itinerary.
                    </p>
                    <button
                      type="button"
                      onClick={() => navigate('/trips/new')}
                      className="mt-4 inline-flex items-center gap-2 rounded-full bg-[linear-gradient(135deg,#2573EC_0%,#1559CE_100%)] px-5 py-2.5 text-[13px] font-bold text-white shadow-[0_10px_20px_-6px_rgba(21,89,206,0.48)] transition-all hover:-translate-y-0.5 hover:shadow-[0_12px_24px_-6px_rgba(21,89,206,0.58)]"
                    >
                      <Plus className="h-4 w-4" strokeWidth={2.6} />
                      Create New Trip
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid gap-5 md:grid-cols-2">
                  {upcomingTrips.map((trip) => (
                    <TripCard key={trip.id} trip={trip} />
                  ))}
                </div>
              )
            )}

            {activeTripTab === 'invitations' && invitationsSection}

            {activeTripTab === 'previous' && (
              previousTrips.length === 0 ? (
                <div className="flex items-center gap-3 rounded-[20px] border border-dashed border-[#D6E1F0] bg-white px-5 py-6 text-sm text-[#64758F]">
                  <History className="h-5 w-5 shrink-0 text-[#7E8EA6]" />
                  <span>No completed trips yet. Past journeys will appear here.</span>
                </div>
              ) : (
                <div className="grid gap-5 md:grid-cols-2">
                  {previousTrips.map((trip) => (
                    <TripCard key={trip.id} trip={trip} onDuplicate={(selected) => setDuplicateTarget(selected)} />
                  ))}
                </div>
              )
            )}
          </section>

          <aside className="min-w-0">
            <div className="rounded-[22px] border border-[#E4ECF6] bg-white p-5 shadow-[0_12px_30px_-20px_rgba(21,84,199,0.28)]">
              <div className="flex items-center justify-between">
                <h4 className="font-display text-[17px] font-extrabold text-[#0F274D]">Recent Activity</h4>
                <span className="h-2.5 w-2.5 rounded-full bg-[#10B981] ring-4 ring-[#D1FAE5]" />
              </div>
              <div className="mt-4 space-y-0">
                {activities.length === 0 ? (
                  <div className="py-10 text-center text-xs font-medium text-[#73849F]">
                    No activity recorded yet.
                  </div>
                ) : (
                  activities.slice(0, 6).map((activity, index) => (
                    <div key={activity.id} className="relative flex gap-3 pb-4.5 last:pb-0">
                      {index < Math.min(activities.length, 6) - 1 && (
                        <div className="absolute left-[17px] top-9 h-[calc(100%-22px)] w-px bg-[#E8EEF7]" />
                      )}
                      <ActivityCard activity={activity} compact />
                    </div>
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
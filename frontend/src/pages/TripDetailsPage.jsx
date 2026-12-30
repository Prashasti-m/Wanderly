import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bell,
  Calendar,
  MapPin,
  MapPinned,
  LayoutGrid,
  Pencil,
  Sliders,
  Sparkles,
  ThumbsUp,
  Map as MapIcon,
  Receipt,
  CheckSquare,
  Trash2,
  RefreshCw,
  AlertTriangle,
  Archive,
  Copy,
  Lock,
  Share2,
} from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import SmartImage from '../components/SmartImage';
import { MemberAvatarGroup } from '../components/MemberAvatar';
import EmptyState from '../components/EmptyState';
import Button from '../components/Button';
import Modal from '../components/Modal';
import TripOverviewTab from '../features/trips/TripOverviewTab';
import CompletedTripSummaryView from '../features/trips/CompletedTripSummaryView';
import EditTripModal from '../features/trips/EditTripModal';
import DuplicateTripModal from '../features/trips/DuplicateTripModal';
import TripPreferencesTab from '../features/preferences/TripPreferencesTab';
import TripItineraryTab from '../features/itinerary/TripItineraryTab';
import TransportationPlanner from '../features/itinerary/TransportationPlanner';
import TripVotingTab from '../features/voting/TripVotingTab';
import TripMapTab from '../features/maps/TripMapTab';
import TripExpensesTab from '../features/expenses/TripExpensesTab';
import TripPackingTab from '../features/packing/TripPackingTab';
import { useAuth } from '../context/AuthContext';
import { useTrips } from '../context/TripContext';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatDateRange, getTripDurationDays } from '../utils/formatters';
import { getGroupPreferences } from '../utils/preferences';

const TABS = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'preferences', label: 'Preferences', icon: Sliders },
  { id: 'itinerary', label: 'AI Itinerary', icon: Sparkles },
  { id: 'transport', label: 'Transport', icon: MapPinned },
  { id: 'voting', label: 'Group Voting', icon: ThumbsUp },
  { id: 'map', label: 'Map', icon: MapIcon },
  { id: 'expenses', label: 'Expenses', icon: Receipt },
  { id: 'packing', label: 'Packing List', icon: CheckSquare },
];

export default function TripDetailsPage() {
  const { tripId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const {
    getTripById,
    fetchTripById,
    tripsLoading,
    tripsInitialized,
    invitations = [],
    deleteTrip,
    archiveTrip,
    duplicateTrip,
    updateTripDetails,
    markTripNotificationsRead,
    retryTripGeneration,
  } = useTrips();
  const { showToast } = useToast();
  const requestedTab = new URLSearchParams(location.search).get('tab');
  const [activeTab, setActiveTab] = useState(() =>
    TABS.some((tab) => tab.id === requestedTab) ? requestedTab : 'overview'
  );
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletingTrip, setDeletingTrip] = useState(false);
  const [confirmArchiveOpen, setConfirmArchiveOpen] = useState(false);
  const [archivingTrip, setArchivingTrip] = useState(false);
  const [duplicateOpen, setDuplicateOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [replanTrigger, setReplanTrigger] = useState(0);
  const [markingRead, setMarkingRead] = useState(false);
  const [retryingGeneration, setRetryingGeneration] = useState(false);
  const [fetchingTrip, setFetchingTrip] = useState(false);
  const [fetchError, setFetchError] = useState('');
  const [invitationLoad, setInvitationLoad] = useState({ tripId: '', status: 'loading' });

  useEffect(() => {
    if (TABS.some((tab) => tab.id === requestedTab)) {
      setActiveTab(requestedTab);
    }
  }, [requestedTab]);

  const trip = getTripById(tripId);
  const groupPreferences = trip ? getGroupPreferences(trip) : null;
  const hasTripRef = useRef(false);
  hasTripRef.current = Boolean(trip);

  useEffect(() => {
    let cancelled = false;
    if (!tripsInitialized || tripsLoading || !tripId) {
      return undefined;
    }

    if (!hasTripRef.current) {
      setFetchingTrip(true);
      setFetchError('');
    }
    setInvitationLoad((prev) => (prev.tripId === tripId && prev.status === 'loaded' ? prev : { tripId, status: 'loading' }));

    fetchTripById(tripId)
      .then(() => {
        if (!cancelled) {
          setFetchError('');
          setInvitationLoad({ tripId, status: 'loaded' });
        }
      })
      .catch((error) => {
        if (!cancelled && !hasTripRef.current) {
          setFetchError(error.message || "We couldn't find that trip.");
          setInvitationLoad({ tripId, status: 'error' });
        }
      })
      .finally(() => {
        if (!cancelled) {
          setFetchingTrip(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [tripId, tripsLoading, tripsInitialized, fetchTripById]);

  const invitationsLoading = invitationLoad.tripId !== tripId || invitationLoad.status === 'loading';
  const invitationsError = invitationLoad.tripId === tripId && invitationLoad.status === 'error'
    ? fetchError
    : '';

  // const invitationsLoading = invitationLoad.tripId !== tripId || invitationLoad.status === 'loading';
  // const invitationsError = invitationLoad.tripId === tripId && invitationLoad.status === 'error'
  //   ? fetchError
  //   : '';

  if (!trip && (!tripsInitialized || tripsLoading || fetchingTrip || invitationsLoading)) {
    return (
      <DashboardLayout
        invitationCount={invitations.length}
        onShowInvitations={() => navigate('/trips?tab=invitations')}
      >
        <div className="flex items-center justify-center rounded-3xl border border-slate-100 bg-white py-20 shadow-soft">
          <div className="flex flex-col items-center gap-3">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#0866E9] border-t-transparent" />
            <p className="text-sm font-medium text-slate-500">Loading trip workspace...</p>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  if (!trip) {
    return (
      <DashboardLayout
        invitationCount={invitations.length}
        onShowInvitations={() => navigate('/trips?tab=invitations')}
      >
        <EmptyState
          title="We couldn't find that trip"
          description={fetchError || 'It may have been removed or the link might be outdated.'}
          actionLabel="Back to Trips"
          onAction={() => navigate('/trips')}
        />
      </DashboardLayout>
    );
  }

  const handleDeleteTrip = async () => {
    setDeletingTrip(true);
    try {
      await deleteTrip(trip.id);
      showToast(`Permanently deleted "${trip.name}".`, 'info');
      setConfirmDeleteOpen(false);
      navigate('/dashboard');
    } catch (error) {
      showToast(error.message || 'Unable to delete this trip.', 'error');
    } finally {
      setDeletingTrip(false);
    }
  };

  const handleArchiveTrip = async () => {
    setArchivingTrip(true);
    try {
      await archiveTrip(trip.id);
      showToast(`"${trip.name}" marked as completed and moved to Previous Trips.`);
      setConfirmArchiveOpen(false);
    } catch (error) {
      showToast(error.message || 'Unable to archive this trip.', 'error');
    } finally {
      setArchivingTrip(false);
    }
  };

  const handleDuplicateTrip = async (payload) => {
    const newTrip = await duplicateTrip(trip.id, payload);
    setDuplicateOpen(false);
    showToast(`Created Draft trip "${newTrip.name}"!`);
    navigate(`/trips/new?draft=${newTrip.id}`);
  };

  const tripOwnerId = typeof trip.createdBy === 'object'
    ? trip.createdBy?.id || trip.createdBy?._id
    : trip.createdBy;
  const isOrganizer = String(tripOwnerId || '') === String(user?.id || '');
  const isCompleted = trip.status === 'Completed';
  const isDuplicatedDraft = trip.status === 'Draft' && Boolean(trip.duplicatedFrom);
  const unreadNotifications = (trip.notifications || []).filter((entry) => !entry.readAt);

  const handleSaveTripDetails = async (payload) => {
    const result = await updateTripDetails(trip.id, payload);
    if (result.itineraryWarning) {
      showToast('Trip details saved to MongoDB.', 'success');
      showToast(result.itineraryWarning, 'error');
    } else if (result.regenerated) {
      showToast('Trip updated and AI itinerary regenerated!');
    } else {
      showToast('Trip details updated and saved!');
    }
    return result;
  };

  const generationStatus = trip.generation?.status;
  const isGenerating = generationStatus === 'pending' || generationStatus === 'running';
  const generationFailed = generationStatus === 'failed' && !(trip.itinerary?.length > 0);
  const budgetRecommendation = trip.generation?.budgetRecommendation || null;

  const handleRetryGeneration = async () => {
    setRetryingGeneration(true);
    try {
      await retryTripGeneration(trip.id);
      showToast('Retrying itinerary generation…', 'info');
    } catch (error) {
      showToast(error.message || 'Unable to retry itinerary generation.', 'error');
    } finally {
      setRetryingGeneration(false);
    }
  };

  const handleMarkNotificationsRead = async () => {
    setMarkingRead(true);
    try {
      await markTripNotificationsRead(trip.id);
    } catch (error) {
      showToast(error.message || 'Unable to update notifications.', 'error');
    } finally {
      setMarkingRead(false);
    }
  };

  if (isCompleted) {
    return (
      <DashboardLayout
        invitationCount={invitations.length}
        onShowInvitations={() => navigate('/trips?tab=invitations')}
      >
        <CompletedTripSummaryView
          trip={trip}
          isOrganizer={isOrganizer}
          onDuplicate={() => setDuplicateOpen(true)}
          onDelete={isOrganizer ? () => setConfirmDeleteOpen(true) : undefined}
        />

        <DuplicateTripModal
          isOpen={duplicateOpen}
          onClose={() => setDuplicateOpen(false)}
          trip={trip}
          onConfirm={handleDuplicateTrip}
        />

        <Modal
          isOpen={confirmDeleteOpen}
          onClose={() => !deletingTrip && setConfirmDeleteOpen(false)}
          title="Delete Trip Permanently?"
          subtitle="This permanently deletes the trip, its itinerary, votes, packing list, and invitations for all members. This action cannot be undone."
          size="sm"
        >
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" disabled={deletingTrip} onClick={() => setConfirmDeleteOpen(false)}>
              Cancel
            </Button>
            <Button variant="danger" disabled={deletingTrip} onClick={handleDeleteTrip}>
              {deletingTrip ? 'Deleting...' : 'Delete Permanently'}
            </Button>
          </div>
        </Modal>
      </DashboardLayout>
    );
  }

  const handleShareTrip = async () => {
    const shareUrl = window.location.href;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        showToast('Trip link copied to clipboard!');
      } else {
        showToast('Copy the URL from your browser address bar to share.', 'info');
      }
    } catch {
      showToast('Copy the URL from your browser address bar to share.', 'info');
    }
  };

  const tripDurationDays = getTripDurationDays(trip.startDate, trip.endDate);

  return (
    <DashboardLayout
      invitationCount={invitations.length}
      onShowInvitations={() => navigate('/trips?tab=invitations')}
    >
      <div className="space-y-5 sm:space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              to="/trips"
              className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full border border-[#E2E8F0] bg-white px-3.5 text-xs font-semibold text-[#102A50] transition-colors hover:border-[#0866E9]/40 hover:text-[#0866E9]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Trips</span>
            </Link>
            {activeTab === 'itinerary' && (
              <div className="min-w-0">
                <h1 className="truncate font-display text-base font-extrabold text-[#102A50] sm:text-lg">
                  {trip.name}
                </h1>
                <p className="truncate text-[11px] font-medium text-[#64748B]">
                  {trip.destination} · {tripDurationDays} day{tripDurationDays === 1 ? '' : 's'}
                </p>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={handleShareTrip}
            className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full border border-[#E2E8F0] bg-white px-3.5 text-xs font-semibold text-[#102A50] transition-colors hover:border-[#0866E9]/40 hover:text-[#0866E9]"
          >
            <Share2 className="h-3.5 w-3.5" />
            <span>Share</span>
          </button>
        </div>
        {/* Trip Banner */}
        {activeTab !== 'itinerary' && (
        <div className="relative overflow-hidden rounded-3xl bg-[#102A50] text-white shadow-card">
          <div className="absolute inset-0">
            <SmartImage
              src={trip.coverImage}
              alt={trip.destination}
              className="h-full w-full object-cover opacity-50"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#102A50]/95 via-[#102A50]/60 to-[#102A50]/35" />
          </div>

          <div className="relative z-10 p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-[#AFCBF1] px-3 py-1 text-xs font-bold text-[#102A50]">
                  {trip.status}
                </span>
                <span className="rounded-full bg-white/15 backdrop-blur-sm px-3 py-1 text-xs font-semibold text-white">
                  {groupPreferences.submittedCount}/{trip.members?.length || 0} preferences
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {isCompleted ? (
                  <button
                    type="button"
                    onClick={() => setDuplicateOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0866E9] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#066367] transition-colors shadow-sm"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Duplicate / Plan Again
                  </button>
                ) : (
                  <>
{trip.itinerary?.length > 0 && trip.itineraryMeta?.status !== 'Finalized' && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab('itinerary');
                          setReplanTrigger((prev) => prev + 1);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#0866E9] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#066367] transition-colors shadow-sm"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Replan Itinerary
                      </button>
                    )}
                    {isOrganizer && (
                      <>
                        <button
                          type="button"
                          onClick={() => setEditOpen(true)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0866E9] transition-colors backdrop-blur-sm"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit Trip
                        </button>
                        {trip.status !== 'Draft' && (
                          <button
                            type="button"
                            onClick={() => setConfirmArchiveOpen(true)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#F08E35] transition-colors backdrop-blur-sm"
                          >
                            <Archive className="h-3.5 w-3.5" />
                            Mark Completed
                          </button>
                        )}
                      </>
                    )}
                  </>
                )}
                {isOrganizer && (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-medium text-white/85 hover:bg-rose-600 hover:text-white transition-colors backdrop-blur-sm"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete Trip
                  </button>
                )}
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
              <div className="min-w-0">
                <h2 className="font-display text-2xl font-extrabold break-words [overflow-wrap:anywhere] sm:text-3xl">{trip.name}</h2>
                <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-white/90">
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-4 w-4 text-[#AFCBF1]" />
                    {trip.destination}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="h-4 w-4 text-[#AFCBF1]" />
                    {formatDateRange(trip.startDate, trip.endDate)}
                  </span>
                </div>
                {trip.description && (
                  <p className="mt-2 max-w-2xl text-xs leading-relaxed text-white/80">
                    {trip.description}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-4 rounded-2xl bg-white/10 px-4 py-3 backdrop-blur-md border border-white/15">
                <MemberAvatarGroup members={trip.members || []} max={5} size="sm" />
                <div className="border-l border-white/20 pl-4">
                  <p className="text-[11px] uppercase tracking-wider text-white/70">
                    Total Group Budget
                  </p>
                  <p className="font-display text-base font-bold text-[#AFCBF1]">
                    {formatCurrency(groupPreferences.totalGroupBudget)}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
        )}

        {/* Tab Navigation */}
        <div className="sticky top-[73px] z-20 -mx-4 bg-[#F2F6FC]/95 px-4 py-1.5 backdrop-blur-sm sm:mx-0 sm:px-0">
          <div className="mx-auto flex w-full max-w-fit items-center justify-start gap-1 overflow-x-auto rounded-full border border-[#E5E7EB] bg-white px-2 py-1.5 shadow-sm no-scrollbar">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-all sm:text-[13px] ${
                    isActive
                      ? 'bg-[#0866E9] text-white shadow-sm'
                      : 'text-[#6B7280] hover:bg-[#F6F8FA] hover:text-[#0866E9]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {isCompleted && (
          <div role="status" className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-200 text-slate-700">
                <Lock className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-bold text-[#102A50]">This trip is completed (read-only)</p>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                  The itinerary, expenses, settlements, and member list remain viewable, but edits are locked. Want to go again? Duplicate this trip into a fresh draft.
                </p>
              </div>
            </div>
            <Button
              size="sm"
              className="shrink-0"
              iconLeft={<Copy className="h-3.5 w-3.5" />}
              onClick={() => setDuplicateOpen(true)}
            >
              Duplicate / Plan Again
            </Button>
          </div>
        )}

        {isDuplicatedDraft && isOrganizer && (
          <div role="status" className="flex flex-col gap-3 rounded-2xl border border-[#FFAA5C]/40 bg-[#FFF6ED] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-bold text-[#102A50]">Draft trip copied from a previous journey</p>
              <p className="mt-0.5 text-xs text-slate-600">
                Update dates, invite new travelers, and launch when you’re ready.
              </p>
            </div>
            <Link to={`/trips/new?draft=${trip.id}`} className="shrink-0">
              <Button size="sm" variant="accent">Continue &amp; Launch Draft</Button>
            </Link>
          </div>
        )}

        {isGenerating && (
          <div role="status" aria-live="polite" className="flex items-start gap-3 rounded-2xl border border-[#0866E9]/25 bg-[#0866E9]/5 p-4">
            <div className="mt-0.5 h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-[#0866E9] border-t-transparent" />
            <div>
              <p className="text-sm font-bold text-[#102A50]">Building your itinerary…</p>
              <p className="mt-0.5 text-xs leading-relaxed text-[#42526E]">
                Your trip is saved. Wanderly is researching verified places in the background. You can safely refresh or leave this page; this workspace updates automatically.
              </p>
            </div>
          </div>
        )}

        {generationFailed && (
          <div role="alert" className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
              <div className="min-w-0">
                <p className="text-sm font-bold text-amber-950">Itinerary generation didn’t finish</p>
                <p className="mt-0.5 text-xs leading-relaxed text-amber-900">
                  {trip.generation?.error || 'The itinerary could not be generated.'} Your trip is saved and nothing was lost.
                </p>
                {budgetRecommendation?.recommendedBudgetINR > 0 && (
                  <p className="mt-1 text-xs leading-relaxed text-amber-900">
                    Estimated minimum: {formatCurrency(budgetRecommendation.estimatedMinimumRequiredBudgetINR)} per person. Recommended budget: {formatCurrency(budgetRecommendation.recommendedBudgetINR)}.
                    {isOrganizer ? ' Use Edit Trip to raise the budget, then retry.' : ''}
                  </p>
                )}
              </div>
            </div>
            {isOrganizer && (
              <div className="flex justify-end">
                <Button size="sm" onClick={handleRetryGeneration} disabled={retryingGeneration}>
                  {retryingGeneration ? 'Retrying…' : 'Retry itinerary generation'}
                </Button>
              </div>
            )}
          </div>
        )}

        {unreadNotifications.length > 0 && (
          <div role="status" className="flex flex-col gap-3 rounded-2xl border border-[#0866E9]/25 bg-[#0866E9]/5 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0866E9] text-white">
                <Bell className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-bold text-[#102A50]">{unreadNotifications[0].title}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-[#64748B]">
                  {unreadNotifications[0].message}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <Button
                size="sm"
                onClick={() => {
                  setActiveTab('itinerary');
                  handleMarkNotificationsRead();
                }}
              >
                Review Itinerary
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={markingRead}
                onClick={handleMarkNotificationsRead}
              >
                {markingRead ? 'Dismissing...' : 'Dismiss'}
              </Button>
            </div>
          </div>
        )}

        {/* Active Tab Workspace */}
        <div>
          {activeTab === 'overview' && (
            <TripOverviewTab
              trip={trip}
              readOnly={isCompleted}
              invitationsLoading={invitationsLoading}
              invitationsError={invitationsError}
              onSwitchTab={setActiveTab}
              onEditTrip={isOrganizer && !isCompleted ? () => setEditOpen(true) : undefined}
            />
          )}
          {activeTab === 'preferences' && (
            <TripPreferencesTab
              trip={trip}
              readOnly={isCompleted}
              onSwitchToItinerary={() => setActiveTab('itinerary')}
            />
          )}
          {activeTab === 'transport' && (
            (trip.itinerary || []).length > 0 ? (
              <TransportationPlanner trip={trip} readOnly={isCompleted} />
            ) : (
              <EmptyState
                icon={MapPinned}
                title="No itinerary routes yet"
                description={isCompleted ? 'No transportation routes were saved for this completed trip.' : 'Generate an itinerary first so Wanderly can plan outbound and return transportation to your first and last stops.'}
                actionLabel={isCompleted ? undefined : 'Go to AI Itinerary'}
                onAction={isCompleted ? undefined : () => setActiveTab('itinerary')}
              />
            )
          )}
          {activeTab === 'itinerary' && (
  <div className="w-full min-w-0">
    <TripItineraryTab
      trip={trip}
      readOnly={isCompleted}
      replanTrigger={replanTrigger}
    />
  </div>
)}
          {activeTab === 'voting' && <TripVotingTab trip={trip} readOnly={isCompleted} />}
          {activeTab === 'map' && <TripMapTab trip={trip} />}
          {activeTab === 'expenses' && <TripExpensesTab trip={trip} readOnly={isCompleted} />}
          {activeTab === 'packing' && <TripPackingTab trip={trip} readOnly={isCompleted} />}
        </div>
      </div>

      {!isCompleted && (
        <EditTripModal
          isOpen={editOpen}
          onClose={() => setEditOpen(false)}
          trip={trip}
          onSave={handleSaveTripDetails}
          onAfterRegenerate={() => setActiveTab('itinerary')}
        />
      )}

      <DuplicateTripModal
        isOpen={duplicateOpen}
        onClose={() => setDuplicateOpen(false)}
        trip={trip}
        onConfirm={handleDuplicateTrip}
      />

      {/* Confirm Archive Modal */}
      <Modal
        isOpen={confirmArchiveOpen}
        onClose={() => !archivingTrip && setConfirmArchiveOpen(false)}
        title="Mark Trip as Completed?"
        subtitle="This moves the trip to Previous Trips and makes it read-only for all members. You can still view everything or duplicate it later."
        size="sm"
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" disabled={archivingTrip} onClick={() => setConfirmArchiveOpen(false)}>
            Cancel
          </Button>
          <Button disabled={archivingTrip} iconLeft={<Archive className="h-4 w-4" />} onClick={handleArchiveTrip}>
            {archivingTrip ? 'Archiving...' : 'Mark Completed'}
          </Button>
        </div>
      </Modal>

      {/* Confirm Delete Modal */}
      <Modal
        isOpen={confirmDeleteOpen}
        onClose={() => !deletingTrip && setConfirmDeleteOpen(false)}
        title="Delete Trip Permanently?"
        subtitle="This permanently deletes the trip, its itinerary, votes, packing list, and invitations for all members. This action cannot be undone."
        size="sm"
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" disabled={deletingTrip} onClick={() => setConfirmDeleteOpen(false)}>
            Cancel
          </Button>
          <Button variant="danger" disabled={deletingTrip} onClick={handleDeleteTrip}>
            {deletingTrip ? 'Deleting...' : 'Delete Permanently'}
          </Button>
        </div>
      </Modal>
    </DashboardLayout>
  );
}

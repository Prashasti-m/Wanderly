import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, Archive, MapPinned } from 'lucide-react';
import Loader from '../components/Loader';
import DashboardLayout from '../layouts/DashboardLayout';
import EmptyState from '../components/EmptyState';
import Button from '../components/Button';
import Modal from '../components/Modal';
import Tabs from '../components/Tabs';
import Segments from '../components/Segments';
import { usePhone } from '../hooks/usePhone';
import TripHeader from '../features/trips/TripHeader';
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
import { formatCurrency } from '../utils/formatters';

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'preferences', label: 'Preferences' },
  { id: 'itinerary', label: 'Itinerary' },
  { id: 'transport', label: 'Transport' },
  { id: 'voting', label: 'Voting' },
  { id: 'map', label: 'Map' },
  { id: 'expenses', label: 'Expenses' },
  { id: 'packing', label: 'Packing' },
];

/* Eight sections do not fit across a phone, so there they share five tabs. */
const PHONE_TABS = [
  { id: 'overview', label: 'Overview', parts: ['overview'] },
  { id: 'plan', label: 'Plan', parts: ['itinerary', 'map'] },
  { id: 'travel', label: 'Travel', parts: ['transport', 'packing'] },
  { id: 'choices', label: 'Choices', parts: ['voting', 'preferences'] },
  { id: 'money', label: 'Money', parts: ['expenses'] },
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

  // A new section starts at its top: if the tab strip is stuck, go back to where it rests.
  const tabsAnchorRef = useRef(null);
  const changeTab = (id) => {
    setActiveTab(id);
    const anchor = tabsAnchorRef.current;
    if (anchor && anchor.getBoundingClientRect().top < 72) {
      window.scrollTo({ top: anchor.getBoundingClientRect().top + window.scrollY - 72, behavior: 'instant' });
    }
  };

  const phone = usePhone();
  const phoneTab = PHONE_TABS.find((tab) => tab.parts.includes(activeTab));

  const trip = getTripById(tripId);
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

  if (!trip && (!tripsInitialized || tripsLoading || fetchingTrip || invitationsLoading)) {
    return (
      <DashboardLayout
        invitationCount={invitations.length}
        onShowInvitations={() => navigate('/trips?tab=invitations')}
      >
        <Loader title="Unfolding the map" />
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
          actionLabel="Back to trips"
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
      showToast(`"${trip.name}" marked as completed and moved to Previous trips.`);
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
  const unreadNotifications = (trip.notifications || []).filter((entry) => !entry.readAt && !entry.read);

  const handleSaveTripDetails = async (payload) => {
    const result = await updateTripDetails(trip.id, payload);
    if (result.itineraryWarning) {
      showToast('Trip details saved.', 'success');
      showToast(result.itineraryWarning, 'error');
    } else if (result.regenerated) {
      showToast('Trip updated and itinerary rebuilt.');
    } else {
      showToast('Trip details saved.');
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
          title="Delete trip permanently?"
          subtitle="This permanently deletes the trip, its itinerary, votes, packing list, and invitations for all members. This action cannot be undone."
          size="sm"
        >
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" disabled={deletingTrip} onClick={() => setConfirmDeleteOpen(false)}>
              Cancel
            </Button>
            <Button variant="danger" disabled={deletingTrip} onClick={handleDeleteTrip}>
              {deletingTrip ? 'Deleting...' : 'Delete permanently'}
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
        showToast('Trip link copied.');
      } else {
        showToast('Copy the URL from your browser address bar to share.', 'info');
      }
    } catch {
      showToast('Copy the URL from your browser address bar to share.', 'info');
    }
  };

  return (
    <DashboardLayout
      invitationCount={invitations.length}
      onShowInvitations={() => navigate('/trips?tab=invitations')}
    >
      <div className="space-y-5 sm:space-y-6">
        <TripHeader
          trip={trip}
          isOrganizer={isOrganizer}
          onShare={handleShareTrip}
          onEdit={() => setEditOpen(true)}
          onReplan={
            trip.itinerary?.length > 0 && trip.itineraryMeta?.status !== 'Finalized'
              ? () => {
                  changeTab('itinerary');
                  setReplanTrigger((prev) => prev + 1);
                }
              : undefined
          }
          onArchive={() => setConfirmArchiveOpen(true)}
          onDelete={() => setConfirmDeleteOpen(true)}
        />

        <div ref={tabsAnchorRef} aria-hidden="true" className="!mt-1 sm:!mt-4" />
        <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top,0px))] sm:top-[72px] z-20 -mx-4 !mt-0 pt-1 bg-paper px-4 sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10">
          {phone ? (
            <Tabs
              label="Trip sections"
              tabs={PHONE_TABS}
              value={phoneTab.id}
              onChange={(id) => changeTab(PHONE_TABS.find((tab) => tab.id === id).parts[0])}
              className="!gap-0 [&>button]:min-w-11 [&>button]:grow [&>button]:px-1"
            />
          ) : (
            <Tabs label="Trip sections" tabs={TABS} value={activeTab} onChange={changeTab} />
          )}
        </div>

        {phone && phoneTab.parts.length > 1 && (
          <Segments
            label={`${phoneTab.label} sections`}
            options={phoneTab.parts.map((id) => TABS.find((tab) => tab.id === id))}
            value={activeTab}
            onChange={changeTab}
          />
        )}

        {isDuplicatedDraft && isOrganizer && (
          <div role="status" className="flex flex-col gap-3 rounded border border-amber-600/40 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-bold text-ink">Draft trip copied from a previous journey</p>
              <p className="mt-0.5 text-xs text-slate-600">
                Update dates, invite new travelers, and launch when you’re ready.
              </p>
            </div>
            <Link to={`/trips/new?draft=${trip.id}`} className="shrink-0">
              <Button size="sm" variant="accent">Continue &amp; launch draft</Button>
            </Link>
          </div>
        )}

        {isGenerating && (
          <div role="status" aria-live="polite" className="flex items-start gap-3 rounded border border-action/25 bg-action/5 p-4">
                        <div>
              <p className="text-sm font-bold text-ink">Building your itinerary…</p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted">
                Your trip is saved. Wanderly is researching verified places in the background. You can safely refresh or leave this page; this workspace updates automatically.
              </p>
            </div>
          </div>
        )}

        {generationFailed && (
          <div role="alert" className="space-y-3 rounded border border-amber-200 bg-amber-50 p-4">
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
                    {isOrganizer ? ' Use Edit trip to raise the budget, then retry.' : ''}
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

        {unreadNotifications.length > 0 && activeTab === 'overview' && (
          <div role="status" className="flex flex-col gap-3 rounded-2xl bg-pale px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div>
                {unreadNotifications[0].title && <p className="text-sm font-bold text-ink">{unreadNotifications[0].title}</p>}
                <p className="text-[15px] leading-relaxed text-ink">
                  {unreadNotifications[0].message}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <Button
                size="sm"
                onClick={() => {
                  changeTab('itinerary');
                  handleMarkNotificationsRead();
                }}
              >
                Review itinerary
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

        <div key={activeTab} className="tab-enter">
          {activeTab === 'overview' && (
            <TripOverviewTab
              trip={trip}
              readOnly={isCompleted}
              invitationsLoading={invitationsLoading}
              invitationsError={invitationsError}
              onSwitchTab={changeTab}
              onEditTrip={isOrganizer && !isCompleted ? () => setEditOpen(true) : undefined}
            />
          )}
          {activeTab === 'preferences' && (
            <TripPreferencesTab
              trip={trip}
              readOnly={isCompleted}
              onSwitchToItinerary={() => changeTab('itinerary')}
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
                actionLabel={isCompleted ? undefined : 'Go to itinerary'}
                onAction={isCompleted ? undefined : () => changeTab('itinerary')}
              />
            )
          )}
          {activeTab === 'itinerary' && (
            <TripItineraryTab trip={trip} readOnly={isCompleted} replanTrigger={replanTrigger} />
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
          onAfterRegenerate={() => changeTab('itinerary')}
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
        subtitle="This moves the trip to Previous trips and makes it read-only for all members. You can still view everything or duplicate it later."
        size="sm"
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" disabled={archivingTrip} onClick={() => setConfirmArchiveOpen(false)}>
            Cancel
          </Button>
          <Button disabled={archivingTrip} iconLeft={<Archive className="h-4 w-4" />} onClick={handleArchiveTrip}>
            {archivingTrip ? 'Archiving...' : 'Mark completed'}
          </Button>
        </div>
      </Modal>

      {/* Confirm Delete Modal */}
      <Modal
        isOpen={confirmDeleteOpen}
        onClose={() => !deletingTrip && setConfirmDeleteOpen(false)}
        title="Delete trip permanently?"
        subtitle="This permanently deletes the trip, its itinerary, votes, packing list, and invitations for all members. This action cannot be undone."
        size="sm"
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" disabled={deletingTrip} onClick={() => setConfirmDeleteOpen(false)}>
            Cancel
          </Button>
          <Button variant="danger" disabled={deletingTrip} onClick={handleDeleteTrip}>
            {deletingTrip ? 'Deleting...' : 'Delete permanently'}
          </Button>
        </div>
      </Modal>
    </DashboardLayout>
  );
}

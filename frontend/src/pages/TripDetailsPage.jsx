import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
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
} from 'lucide-react';
import AppLayout from '../layouts/AppLayout';
import SmartImage from '../components/SmartImage';
import { MemberAvatarGroup } from '../components/MemberAvatar';
import EmptyState from '../components/EmptyState';
import Button from '../components/Button';
import Modal from '../components/Modal';
import TripOverviewTab from '../features/trips/TripOverviewTab';
import EditTripModal from '../features/trips/EditTripModal';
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
import { formatCurrency, formatDateRange } from '../utils/formatters';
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
  const { user } = useAuth();
  const {
    getTripById,
    fetchTripById,
    tripsLoading,
    tripsInitialized,
    deleteTrip,
    updateTripDetails,
    markTripNotificationsRead,
  } = useTrips();
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState('overview');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletingTrip, setDeletingTrip] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [replanTrigger, setReplanTrigger] = useState(0);
  const [markingRead, setMarkingRead] = useState(false);
  const [fetchingTrip, setFetchingTrip] = useState(false);
  const [fetchError, setFetchError] = useState('');
  const [invitationLoad, setInvitationLoad] = useState({ tripId: '', status: 'loading' });

  const trip = getTripById(tripId);
  const groupPreferences = trip ? getGroupPreferences(trip) : null;
  const hasTripRef = useRef(false);
  hasTripRef.current = Boolean(trip);

  useEffect(() => {
    let cancelled = false;
    if (tripsLoading || !tripId) {
      return undefined;
    }

    if (!hasTripRef.current) {
      setFetchingTrip(true);
      setFetchError('');
    }

    fetchTripById(tripId)
      .then(() => {
    if (!tripsInitialized || tripsLoading || !tripId) {
      return undefined;
    }

    setFetchingTrip(true);
    setFetchError('');
    setInvitationLoad({ tripId, status: 'loading' });

    fetchTripById(tripId)
      .then(() => {
        if (!cancelled) {
          setInvitationLoad({ tripId, status: 'loaded' });
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setFetchError('');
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
  }, [tripId, tripsLoading, activeTab, fetchTripById]);

  useEffect(() => {
    if (tripsLoading || !tripId) return undefined;
    const syncLatestTrip = () => {
      if (document.visibilityState === 'visible') {
        fetchTripById(tripId).catch(() => {});
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        fetchTripById(tripId).catch(() => {});
      }
    };
    window.addEventListener('focus', syncLatestTrip);
    document.addEventListener('visibilitychange', onVisibilityChange);
    const intervalId = setInterval(syncLatestTrip, 20000);
    return () => {
      window.removeEventListener('focus', syncLatestTrip);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      clearInterval(intervalId);
    };
  }, [tripId, tripsLoading, fetchTripById]);
  }, [tripId, tripsLoading, tripsInitialized, fetchTripById]);

  const invitationsLoading = invitationLoad.tripId !== tripId || invitationLoad.status === 'loading';
  const invitationsError = invitationLoad.tripId === tripId && invitationLoad.status === 'error'
    ? fetchError
    : '';

  if (!trip && (!tripsInitialized || tripsLoading || fetchingTrip || invitationsLoading)) {
    return (
      <AppLayout title="Loading Trip...">
        <div className="flex items-center justify-center rounded-3xl border border-slate-100 bg-white py-20 shadow-soft">
          <div className="flex flex-col items-center gap-3">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#087E83] border-t-transparent" />
            <p className="text-sm font-medium text-slate-500">Loading trip workspace...</p>
          </div>
        </div>
      </AppLayout>
    );
  }

  if (!trip) {
    return (
      <AppLayout title="Trip Not Found">
        <EmptyState
          title="We couldn't find that trip"
          description={fetchError || 'It may have been removed or the link might be outdated.'}
          actionLabel="Back to Dashboard"
          onAction={() => navigate('/dashboard')}
        />
      </AppLayout>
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

  const tripOwnerId = typeof trip.createdBy === 'object'
    ? trip.createdBy?.id || trip.createdBy?._id
    : trip.createdBy;
  const isOrganizer = String(tripOwnerId || '') === String(user?.id || '');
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

  return (
    <AppLayout
      title={trip.name}
      subtitle={trip.destination}
      headerActions={
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#172B4D] hover:bg-slate-50"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Dashboard
        </Link>
      }
    >
      <div className="space-y-6">
        {/* Trip Banner */}
        <div className="relative overflow-hidden rounded-3xl bg-[#172B4D] text-white shadow-card">
          <div className="absolute inset-0">
            <SmartImage
              src={trip.coverImage}
              alt={trip.destination}
              className="h-full w-full object-cover opacity-50"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#172B4D]/95 via-[#172B4D]/60 to-[#172B4D]/35" />
          </div>

          <div className="relative z-10 p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-[#FFAA5C] px-3 py-1 text-xs font-bold text-[#172B4D]">
                  {trip.status}
                </span>
                <span className="rounded-full bg-white/15 backdrop-blur-sm px-3 py-1 text-xs font-semibold text-white">
                  {groupPreferences.submittedCount}/{trip.members?.length || 0} preferences
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {trip.itinerary?.length > 0 && trip.itineraryMeta?.status !== 'Finalized' && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('itinerary');
                      setReplanTrigger((prev) => prev + 1);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#087E83] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#066367] transition-colors shadow-sm"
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
                      className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#087E83] transition-colors backdrop-blur-sm"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit Trip
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-medium text-white/85 hover:bg-rose-600 hover:text-white transition-colors backdrop-blur-sm"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete Trip
                    </button>
                  </>
                )}
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
              <div className="min-w-0">
                <h2 className="font-display text-2xl font-extrabold break-words [overflow-wrap:anywhere] sm:text-3xl">{trip.name}</h2>
                <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-white/90">
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-4 w-4 text-[#FFAA5C]" />
                    {trip.destination}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="h-4 w-4 text-[#65B9D2]" />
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
                  <p className="font-display text-base font-bold text-[#FFAA5C]">
                    {formatCurrency(groupPreferences.totalGroupBudget)}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="sticky top-16 z-20 -mx-4 px-4 sm:mx-0 sm:px-0 bg-[#F8FAFC]/95 backdrop-blur-sm py-1">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-soft">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-semibold transition-all ${
                    isActive
                      ? 'bg-[#087E83] text-white shadow-sm'
                      : 'text-[#42526E] hover:bg-[#F8FAFC] hover:text-[#087E83]'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {unreadNotifications.length > 0 && (
          <div role="status" className="flex flex-col gap-3 rounded-2xl border border-[#087E83]/25 bg-[#087E83]/5 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#087E83] text-white">
                <Bell className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-bold text-[#172B4D]">{unreadNotifications[0].title}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-[#42526E]">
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
              invitationsLoading={invitationsLoading}
              invitationsError={invitationsError}
              onSwitchTab={setActiveTab}
              onEditTrip={isOrganizer ? () => setEditOpen(true) : undefined}
            />
          )}
          {activeTab === 'preferences' && (
            <TripPreferencesTab
              trip={trip}
              onSwitchToItinerary={() => setActiveTab('itinerary')}
            />
          )}
          {activeTab === 'itinerary' && <TripItineraryTab trip={trip} />}
          {activeTab === 'transport' && (
            (trip.itinerary || []).length > 0 ? (
              <TransportationPlanner trip={trip} />
            ) : (
              <EmptyState
                icon={MapPinned}
                title="No itinerary routes yet"
                description="Generate an itinerary first so Wanderly can plan outbound and return transportation to your first and last stops."
                actionLabel="Go to AI Itinerary"
                onAction={() => setActiveTab('itinerary')}
              />
            )
          {activeTab === 'itinerary' && (
            <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,62fr)_minmax(0,38fr)] xl:grid-cols-[minmax(0,64fr)_minmax(0,36fr)]">
              <div className="min-w-0">
                <TripItineraryTab trip={trip} replanTrigger={replanTrigger} />
              </div>
              <aside className="min-w-0 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto lg:pr-0.5">
                <TransportationPlanner trip={trip} />
              </aside>
            </div>
          )}
          {activeTab === 'voting' && <TripVotingTab trip={trip} />}
          {activeTab === 'map' && <TripMapTab trip={trip} />}
          {activeTab === 'expenses' && <TripExpensesTab trip={trip} />}
          {activeTab === 'packing' && <TripPackingTab trip={trip} />}
        </div>
      </div>

      <EditTripModal
        isOpen={editOpen}
        onClose={() => setEditOpen(false)}
        trip={trip}
        onSave={handleSaveTripDetails}
        onAfterRegenerate={() => setActiveTab('itinerary')}
      />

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
    </AppLayout>
  );
}

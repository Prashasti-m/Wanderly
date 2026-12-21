import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Sparkles,
  Plus,
  Loader2,
  Bot,
  Utensils,
  MapPinned,
  CloudSun,
  Info,
  RefreshCw,
} from 'lucide-react';
import Button from '../../components/Button';
import Modal from '../../components/Modal';
import EmptyState from '../../components/EmptyState';
import { useTrips } from '../../context/TripContext';
import { useToast } from '../../context/ToastContext';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { getGroupPreferences } from '../../utils/preferences';
import { useAuth } from '../../context/AuthContext';
import TransportationPlanner from './TransportationPlanner';
import DailyRouteMap from './DailyRouteMap';
import ItineraryActivityCard from './ItineraryActivityCard';
import ItineraryReplanModal from './ItineraryReplanModal';
import WeatherImpactModal from './WeatherImpactModal';

export default function TripItineraryTab({ trip, replanTrigger = 0 }) {
  const {
    regenerateItinerary,
    reopenItinerary,
    approveItinerary,
    addItineraryActivity,
    analyzeWeatherImpact,
    replanItinerary,
    applyItineraryReplan,
    fetchTripById,
  } = useTrips();
  const { showToast } = useToast();
  const { user } = useAuth();
  const groupPreferences = getGroupPreferences(trip);
  const itineraryMeta = trip.itineraryMeta || {};
  const isCreator = String(trip.createdBy) === String(user?.id);
  const itineraryStatus = itineraryMeta.status || 'Preliminary';
  const protectedItinerary = Boolean(itineraryMeta.modifiedAt || itineraryMeta.voteCount > 0 || itineraryMeta.approvedBy?.length > 0);
  const currentUserId = String(user?.id || '');
  const hasApproved = (itineraryMeta.approvedBy || []).includes(currentUserId);
  const [selectedDay, setSelectedDay] = useState(trip.itinerary?.[0]?.day || 1);
  const [generating, setGenerating] = useState(false);
  const [reopening, setReopening] = useState(false);
  const [approving, setApproving] = useState(false);
  const [loadingReview, setLoadingReview] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewTrip, setReviewTrip] = useState(trip);
  const [selectedVersion, setSelectedVersion] = useState('current');
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [savingActivity, setSavingActivity] = useState(false);
  const [form, setForm] = useState({
    day: 1,
    slot: 'Morning',
    title: '',
    location: '',
    description: '',
    cost: '2500',
    visitDurationMinutes: '120',
  });
  const [formError, setFormError] = useState('');
  const [replanOpen, setReplanOpen] = useState(false);
  const [replanLoading, setReplanLoading] = useState(false);
  const [replanError, setReplanError] = useState('');
  const [replanData, setReplanData] = useState(null);
  const [applyingReplan, setApplyingReplan] = useState(false);
  const replanAbortRef = useRef(null);
  const [impactOpen, setImpactOpen] = useState(false);
  const [impactLoading, setImpactLoading] = useState(false);
  const [impactError, setImpactError] = useState('');
  const [impactData, setImpactData] = useState(null);
  const impactAbortRef = useRef(null);

  const itinerary = trip.itinerary || [];
  const versionHistory = trip.itineraryVersions || [];
  const selectedArchive = selectedVersion === 'current'
    ? null
    : versionHistory.find((version) => String(version.version) === selectedVersion) || null;
  const viewingArchive = Boolean(selectedArchive);
  const displayedItinerary = selectedArchive?.days || itinerary;
  const displayedMeta = selectedArchive || itineraryMeta;
  const displayedGroupSize = selectedArchive?.groupSize || trip.members?.length || 1;
  const activeDay = displayedItinerary.find((d) => d.day === selectedDay) || displayedItinerary[0];

  const handleGenerateAI = () => {
    if (!isCreator || itineraryStatus === 'Finalized') return;
    setLoadingReview(true);
    fetchTripById(trip.id)
      .then((latestTrip) => {
        if (latestTrip.itineraryMeta?.status === 'Finalized') {
          showToast('The group finalized this itinerary already.', 'info');
          return;
        }
        setReviewTrip(latestTrip);
        setReviewOpen(true);
      })
      .catch((error) => showToast(error.message || 'Unable to refresh group preferences.', 'error'))
      .finally(() => setLoadingReview(false));
  };

  const handleConfirmGenerate = async () => {
    setGenerating(true);
    try {
      const expectedReview = {
        version: Number(reviewTrip.itineraryMeta?.version) || 0,
        voteCount: Number(reviewTrip.itineraryMeta?.voteCount) || 0,
        modifiedAt: reviewTrip.itineraryMeta?.modifiedAt
          ? new Date(reviewTrip.itineraryMeta.modifiedAt).toISOString()
          : null,
        status: reviewTrip.itineraryMeta?.status || 'Preliminary',
        members: (reviewTrip.members || []).map((member) => ({
          memberId: String(member.userId || member.id),
          submitted: member.preferencesSubmitted === true,
          budget: member.preferencesSubmitted === true ? member.budget : null,
          vibe: member.preferencesSubmitted === true ? member.vibe || '' : '',
          interests: member.preferencesSubmitted === true ? member.interests || [] : [],
        })),
      };
      await regenerateItinerary(trip.id, {
        mode: 'group',
        preserveCurrentVersion: previewProtected,
        expectedReview,
      });
      setReviewOpen(false);
      setSelectedVersion('current');
      setSelectedDay(1);
      showToast('Group itinerary generated from the preferences currently submitted.');
    } catch (error) {
      if (error.status === 409) {
        try {
          const latestTrip = await fetchTripById(trip.id);
          if (latestTrip.itineraryMeta?.status === 'Finalized') {
            setReviewOpen(false);
            showToast('The group finalized this itinerary before regeneration completed.', 'info');
          } else {
            setReviewTrip(latestTrip);
            showToast('The trip changed after your review. Check the updated preferences and confirm again.', 'error');
          }
        } catch {
          showToast(error.message || 'The trip changed after your review. Refresh and try again.', 'error');
        }
      } else {
        showToast(error.message || 'Unable to generate the group itinerary.', 'error');
      }
    } finally {
      setGenerating(false);
    }
  };

  const handleApprove = async () => {
    setApproving(true);
    try {
      const updated = await approveItinerary(trip.id);
      const approvals = updated.itineraryMeta?.approvedBy?.length || 0;
      const accepted = updated.members?.length || updated.itineraryMeta?.groupSize || 1;
      showToast(updated.itineraryMeta?.status === 'Finalized'
        ? 'All accepted members approved this itinerary. It is now finalized.'
        : `Your approval was saved (${approvals} of ${accepted}).`);
    } catch (error) {
      showToast(error.message || 'Unable to approve this itinerary.', 'error');
    } finally {
      setApproving(false);
    }
  };

  const handleReopenFinalized = async () => {
    setReopening(true);
    try {
      await reopenItinerary(trip.id);
      showToast('Finalized itinerary reopened. The finalized version was preserved in version history.');
    } catch (error) {
      showToast(error.message || 'Unable to reopen the finalized itinerary.', 'error');
    } finally {
      setReopening(false);
    }
  };

  const handleAddActivity = async (e) => {
    e.preventDefault();
    if (!form.title.trim() || !form.location.trim()) {
      setFormError('Activity name and location are required.');
      return;
    }
    if (!Number.isSafeInteger(Number(form.cost)) || Number(form.cost) < 0) {
      setFormError('Enter an estimated cost as a whole-rupee amount.');
      return;
    }
    setSavingActivity(true);
    try {
      const updatedTrip = await addItineraryActivity(trip.id, form.day, form);
      const targetDay = updatedTrip?.itinerary?.find((d) => d.day === Number(form.day));
      const lastAdded = targetDay?.activities?.[targetDay.activities.length - 1];
      const hasVerifiedPin = Array.isArray(lastAdded?.coords) && lastAdded.coords.length === 2;
      showToast(
        hasVerifiedPin
          ? 'Added stop to your itinerary and verified its map pin!'
          : 'Added stop to your itinerary! Map pin omitted because coordinates could not be verified.',
        hasVerifiedPin ? 'success' : 'info'
      );
      setSelectedDay(Number(form.day));
      setForm({ day: 1, slot: 'Morning', title: '', location: '', description: '', cost: '2500', visitDurationMinutes: '120' });
      setFormError('');
      setAddModalOpen(false);
    } catch (error) {
      setFormError(error.message || 'Unable to add this activity.');
    } finally {
      setSavingActivity(false);
    }
  };

  const handleOpenReplan = useCallback(async () => {
    if (!trip.itinerary?.length || itineraryStatus === 'Finalized') return;
    if (replanAbortRef.current) {
      replanAbortRef.current.abort();
    }
    const controller = new AbortController();
    replanAbortRef.current = controller;
    setSelectedVersion('current');
    setReplanOpen(true);
    setReplanLoading(true);
    setReplanError('');
    setReplanData(null);
    try {
      const data = await replanItinerary(trip.id, { signal: controller.signal });
      if (!controller.signal.aborted) {
        setReplanData(data);
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setReplanError(error.message || 'Unable to analyze weather impact right now.');
      }
    } finally {
      if (!controller.signal.aborted) {
        setReplanLoading(false);
      }
    }
  }, [trip.id, trip.itinerary?.length, itineraryStatus, replanItinerary]);

  const handleCloseReplan = () => {
    if (replanAbortRef.current) {
      replanAbortRef.current.abort();
      replanAbortRef.current = null;
    }
    setReplanOpen(false);
    setReplanLoading(false);
    setReplanError('');
  };

  const handleKeepOriginal = () => {
    handleCloseReplan();
    if (replanData?.suggestions?.length) {
      showToast('Kept your original itinerary unchanged.', 'info');
    }
  };

  const handleAcceptReplan = async (selectedChanges) => {
    if (!selectedChanges?.length) return;
    setApplyingReplan(true);
    try {
      const payload = selectedChanges.map((item) => ({
        activityId: item.activityId,
        day: item.day,
        suggestionToken: item.suggestionToken,
      }));
      const result = await applyItineraryReplan(trip.id, payload);
      setReplanOpen(false);
      setReplanData(null);
      setSelectedDay(selectedChanges[0].day || 1);
      const count = result?.updatedCount || selectedChanges.length;
      showToast(`Updated ${count} weather-affected activit${count === 1 ? 'y' : 'ies'} in your itinerary.`);
    } catch (error) {
      showToast(error.message || 'Unable to apply itinerary changes.', 'error');
    } finally {
      setApplyingReplan(false);
    }
  };

  useEffect(() => {
    if (replanTrigger > 0) {
      handleOpenReplan();
    }
  }, [replanTrigger]);

  useEffect(() => () => {
    if (replanAbortRef.current) {
      replanAbortRef.current.abort();
    }
    if (impactAbortRef.current) {
      impactAbortRef.current.abort();
    }
  }, []);

  const handleOpenWeatherImpact = useCallback(async () => {
    if (!trip.itinerary?.length) return;
    if (impactAbortRef.current) {
      impactAbortRef.current.abort();
    }
    const controller = new AbortController();
    impactAbortRef.current = controller;
    setSelectedVersion('current');
    setImpactOpen(true);
    setImpactLoading(true);
    setImpactError('');
    setImpactData(null);
    try {
      const data = await analyzeWeatherImpact(trip.id, { signal: controller.signal });
      if (!controller.signal.aborted) {
        setImpactData(data);
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setImpactError(error.message || 'Unable to analyze weather impact right now.');
      }
    } finally {
      if (!controller.signal.aborted) {
        setImpactLoading(false);
      }
    }
  }, [trip.id, trip.itinerary?.length, analyzeWeatherImpact]);

  const handleCloseWeatherImpact = () => {
    if (impactAbortRef.current) {
      impactAbortRef.current.abort();
      impactAbortRef.current = null;
    }
    setImpactOpen(false);
    setImpactLoading(false);
    setImpactError('');
  };

  const handleProceedToReplanFromImpact = () => {
    handleCloseWeatherImpact();
    handleOpenReplan();
  };

  const dayEstimatedTotal = Number(activeDay?.budgetBreakdown?.total) ||
    (activeDay?.activities || []).reduce((sum, activity) => sum + (Number(activity.cost) || 0), 0);
  const approvalCount = (itineraryMeta.approvedBy || []).length;
  const acceptedCount = trip.members?.length || 1;
  const previewPreferences = getGroupPreferences(reviewTrip);
  const previewAcceptedCount = reviewTrip.members?.length || 1;
  const previewProtected = Boolean(
    reviewTrip.itineraryMeta?.modifiedAt || reviewTrip.itineraryMeta?.voteCount > 0 || reviewTrip.itineraryMeta?.approvedBy?.length > 0
  );
  const usedPreferenceIds = new Set(itineraryMeta.preferenceMemberIds || []);
  const generatedAt = itineraryMeta.generatedAt ? new Date(itineraryMeta.generatedAt).getTime() : 0;
  const hasUnconsideredPreferences = groupPreferences.members.some((member) =>
    member.submitted && (
      !usedPreferenceIds.has(String(member.userId)) ||
      (member.submittedAt && new Date(member.submittedAt).getTime() > generatedAt)
    )
  );
  const itineraryNeedsGroupRefresh = Boolean(itinerary.length && itineraryStatus !== 'Finalized' && (
    itineraryMeta.needsRegeneration === true ||
    Number(itineraryMeta.groupSize || 1) !== acceptedCount ||
    hasUnconsideredPreferences
  ));

  return (
    <div className="space-y-6">
      {/* ROW 1: Two-Column Summary (62-65% Left) + How to Get There (35-38% Right) */}
      <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-[minmax(0,58fr)_minmax(0,42fr)] lg:grid-cols-[minmax(0,63fr)_minmax(0,37fr)]">
        {/* LEFT COLUMN: AI-Powered Day-Wise Itinerary Summary */}
        <section className="min-w-0 space-y-4 rounded-3xl border border-slate-100 bg-white p-5 sm:p-6 shadow-soft">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#087E83] to-[#65B9D2] text-white">
              <Bot className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-lg font-bold text-[#172B4D]">
                  AI-Powered Day-Wise Itinerary
                </h3>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    displayedMeta.status === 'Finalized'
                      ? 'bg-emerald-50 text-emerald-700'
                      : displayedMeta.status === 'Group Personalized'
                      ? 'bg-[#087E83]/10 text-[#087E83]'
                      : 'bg-amber-50 text-amber-700'
                  }`}
                >
                  {displayedMeta.status === 'Preliminary'
                    ? 'Preliminary – Based on Creator Preferences'
                    : displayedMeta.status === 'Group Personalized'
                    ? 'Group Personalized – Available Group Preferences'
                    : 'Finalized – Approved by Group'}
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                {itinerary.length
                  ? `${displayedMeta.preferenceMemberCount || 0} of ${displayedGroupSize} accepted members’ preferences considered · ${displayedGroupSize} accepted member${displayedGroupSize === 1 ? '' : 's'} in expense estimate.`
                  : `A preliminary itinerary will use ${trip.startingLocation || 'your starting location'} and the creator’s preferences.`}
              </p>
            </div>
          </div>

          {/* Budget & Cost Summary Cards */}
          {displayedMeta.perPersonBudget > 0 && (
            <div className="grid gap-2.5 sm:grid-cols-3">
              <div className="rounded-2xl border border-slate-100 bg-[#F8FAFC] p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  Est. Total / Person
                </p>
                <p className="mt-0.5 font-display text-base font-extrabold text-[#087E83]">
                  {formatCurrency(displayedMeta.totalBudget || 0)}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-100 bg-[#F8FAFC] p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  Total Group ({displayedGroupSize})
                </p>
                <p className="mt-0.5 font-display text-base font-extrabold text-[#172B4D]">
                  {formatCurrency((displayedMeta.totalBudget || 0) * displayedGroupSize)}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-100 bg-[#F8FAFC] p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  Per-Person Budget Cap
                </p>
                <p className="mt-0.5 font-display text-base font-extrabold text-[#172B4D]">
                  {formatCurrency(displayedMeta.perPersonBudget)}
                </p>
              </div>
            </div>
          )}

          {/* 5-Category Expense Breakdown */}
          {displayedMeta.budgetBreakdown && (
            <div className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-100 bg-[#F8FAFC] p-3 sm:grid-cols-5">
              {[
                ['Accommodation', displayedMeta.budgetBreakdown.accommodation],
                ['Food', displayedMeta.budgetBreakdown.food],
                ['Transport', displayedMeta.budgetBreakdown.transport],
                ['Activities', displayedMeta.budgetBreakdown.activities],
                ['Other', displayedMeta.budgetBreakdown.miscellaneous],
              ].map(([label, amount]) => (
                <div key={label} className="min-w-0">
                  <p className="truncate text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                    {label}
                  </p>
                  <p className="mt-0.5 text-xs font-bold text-[#172B4D]">
                    {formatCurrency(amount || 0)}
                  </p>
                </div>
              ))}
            </div>
          )}

          {/* Controls: Version Selector, Add Activity, Regenerate, Approve */}
          <div className="flex flex-wrap items-center gap-2.5 border-t border-slate-100 pt-3">
            {versionHistory.length > 0 && (
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                <span className="sr-only">Itinerary version</span>
                <select
                  value={selectedArchive ? String(selectedArchive.version) : 'current'}
                  onChange={(event) => {
                    setSelectedVersion(event.target.value);
                    setSelectedDay(1);
                  }}
                  className="max-w-52 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:border-[#087E83] focus:outline-none"
                >
                  <option value="current">Current itinerary</option>
                  {versionHistory.slice().reverse().map((version) => (
                    <option key={version.version} value={String(version.version)}>
                      Version {version.version} · {version.status} · {formatDate(version.savedAt)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {itinerary.length > 0 && !viewingArchive && itineraryStatus !== 'Finalized' && (
              <Button
                variant="outline"
                size="sm"
                iconLeft={<Plus className="h-4 w-4" />}
                onClick={() => {
                  setForm((prev) => ({ ...prev, day: activeDay?.day || 1 }));
                  setAddModalOpen(true);
                }}
              >
                Add Activity
              </Button>
            )}
            {itinerary.length > 0 && !viewingArchive && (
              <Button
                variant="outline"
                size="sm"
                disabled={impactLoading}
                onClick={handleOpenWeatherImpact}
                iconLeft={
                  impactLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CloudSun className="h-4 w-4 text-[#087E83]" />
                  )
                }
              >
                Check Weather Impact
              </Button>
            )}
            {itinerary.length > 0 && !viewingArchive && itineraryStatus !== 'Finalized' && (
              <Button
                variant="secondary"
                size="sm"
                disabled={replanLoading}
                onClick={handleOpenReplan}
                iconLeft={
                  replanLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <RefreshCw className="h-4 w-4" />
                  )
                }
              >
                Replan Itinerary
              </Button>
            )}
            {isCreator && !viewingArchive && itineraryStatus !== 'Finalized' && (
              <Button
                size="sm"
                disabled={generating || loadingReview}
                onClick={handleGenerateAI}
                iconLeft={
                  generating || loadingReview ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )
                }
              >
                {generating
                  ? 'Researching Places...'
                  : loadingReview
                  ? 'Refreshing Preferences...'
                  : itinerary.length
                  ? 'Regenerate for Group'
                  : 'Generate Itinerary'}
              </Button>
            )}
            {isCreator && !viewingArchive && itineraryStatus === 'Finalized' && (
              <Button
                variant="outline"
                size="sm"
                disabled={reopening}
                onClick={handleReopenFinalized}
              >
                {reopening ? 'Reopening...' : 'Reopen Finalized Itinerary'}
              </Button>
            )}
            {itinerary.length > 0 && !viewingArchive && itineraryStatus !== 'Finalized' && !hasApproved && (
              <Button variant="outline" size="sm" disabled={approving} onClick={handleApprove}>
                {approving ? 'Saving approval...' : `Approve Itinerary (${approvalCount}/${acceptedCount})`}
              </Button>
            )}
            {itinerary.length > 0 && !viewingArchive && itineraryStatus !== 'Finalized' && hasApproved && (
              <span className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
                Approved ({approvalCount}/{acceptedCount})
              </span>
            )}
          </div>

          {trip.weatherSummary && (
            <p className="flex items-center gap-2 rounded-xl bg-[#F0F9FC] px-3.5 py-2 text-xs text-[#172B4D]">
              <CloudSun className="h-4 w-4 shrink-0 text-[#087E83]" />
              <span>{trip.weatherSummary}</span>
            </p>
          )}

          {displayedMeta.limitedAttractionsNotice && (
            <div role="status" className="flex items-start gap-2 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs leading-relaxed text-sky-900">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
              <span>{displayedMeta.limitedAttractionsNotice}</span>
            </div>
          )}

          {itineraryNeedsGroupRefresh && !viewingArchive && (
            <div role="status" className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-900">
              {itineraryMeta.staleReason
                ? `${itineraryMeta.staleReason}. Regenerate for the group to recalculate places, routes, and budget with the latest trip details and member preferences.`
                : 'New accepted members or preference updates are available. This version still reflects the preferences listed above; the creator can regenerate for the group to include current preferences and group size. No preferences are assumed for members who have not submitted them.'}
            </div>
          )}

          {viewingArchive && (
            <div role="status" className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs leading-relaxed text-slate-600">
              You are viewing a saved itinerary version. It is read only; switch to the current itinerary to add activities, approve, or regenerate.
            </div>
          )}
        </section>

        {/* RIGHT COLUMN: How to Get There (Existing Component Reused in Compact Mode) */}
        <div className="min-w-0">
          {itinerary.length > 0 && !viewingArchive ? (
            <TransportationPlanner trip={trip} compact />
          ) : (
            <section className="rounded-3xl border border-slate-100 bg-white p-5 shadow-soft">
              <div className="flex items-center gap-2 text-[#087E83]">
                <MapPinned className="h-4.5 w-4.5" />
                <p className="text-[10px] font-bold uppercase tracking-[0.16em]">
                  Transportation planning
                </p>
              </div>
              <h3 className="mt-1 font-display text-lg font-bold text-[#172B4D]">
                How to Get There
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                {viewingArchive
                  ? 'Switch back to Current itinerary to view and manage live outbound and return journey selections.'
                  : `Generate your itinerary first to compare verified outbound and return routes between ${trip.startingLocation || 'your starting location'} and ${trip.destination}.`}
              </p>
            </section>
          )}
        </div>
      </div>

      {/* ROW 2: FULL-WIDTH DAY-WISE ITINERARY */}
      {itinerary.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title="No itinerary days yet"
          description={trip.itineraryWarning || 'Generate a source-checked preliminary itinerary from the creator’s preferences. Group regeneration is available after members accept and submit preferences.'}
          actionLabel={isCreator ? 'Generate Preliminary Itinerary' : undefined}
          onAction={isCreator ? handleGenerateAI : undefined}
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Day Selector Sidebar */}
          <div className="lg:col-span-3 flex lg:flex-col gap-2 overflow-x-auto no-scrollbar pb-1">
            {displayedItinerary.map((day) => {
              const isSelected = day.day === activeDay?.day;
              const dayCost = Number(day.budgetBreakdown?.total) || day.activities.reduce((s, a) => s + (Number(a.cost) || 0), 0);
              return (
                <button
                  key={day.day}
                  type="button"
                  onClick={() => setSelectedDay(day.day)}
                  className={`shrink-0 text-left rounded-2xl border p-4 transition-all min-w-[170px] lg:min-w-0 ${
                    isSelected
                      ? 'border-[#087E83] bg-[#087E83] text-white shadow-sm'
                      : 'border-slate-100 bg-white text-[#172B4D] hover:border-[#087E83]/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-xs font-bold uppercase tracking-wider ${
                        isSelected ? 'text-[#FFAA5C]' : 'text-[#087E83]'
                      }`}
                    >
                      Day {day.day}
                    </span>
                    <span
                      className={`text-[11px] font-medium ${
                        isSelected ? 'text-white/80' : 'text-slate-400'
                      }`}
                    >
                      ~{formatCurrency(dayCost)}
                    </span>
                  </div>
                  <p className="mt-1 font-display text-sm font-bold line-clamp-1">
                    {day.title.replace(/^Day \d+:\s*/, '')}
                  </p>
                  <p
                    className={`mt-0.5 text-[11px] ${
                      isSelected ? 'text-white/75' : 'text-slate-500'
                    }`}
                  >
                    {formatDate(day.date)}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Active Day Full Timeline */}
          <div className="lg:col-span-9 space-y-5 min-w-0">
            {activeDay && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-gradient-to-r from-[#087E83]/10 via-[#65B9D2]/10 to-white border border-[#087E83]/15 px-5 py-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="font-display text-lg font-bold text-[#172B4D]">
                        {activeDay.title}
                      </h4>
                      <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-[#087E83] border border-[#087E83]/20">
                        {formatDate(activeDay.date)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600 flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-[#087E83] shrink-0" />
                      <span>{activeDay.paceNote ? `${activeDay.paceNote} · ` : ''}{activeDay.aiNote}</span>
                    </p>
                  </div>
                  <div className="rounded-2xl bg-white px-4 py-2.5 border border-slate-200/80 text-right shrink-0">
                    <span className="block text-[10px] uppercase tracking-wider text-slate-400">
                      Est. Daily Cost
                    </span>
                    <span className="font-display text-base font-extrabold text-[#087E83]">
                      {formatCurrency(dayEstimatedTotal)} / person
                    </span>
                  </div>
                </div>

                {activeDay.budgetBreakdown && (
                  <div className="grid grid-cols-2 gap-3 rounded-2xl border border-slate-100 bg-white p-4 sm:grid-cols-5 shadow-soft">
                    {[
                      ['Accommodation', activeDay.budgetBreakdown.accommodation],
                      ['Food', activeDay.budgetBreakdown.food],
                      ['Transportation', activeDay.budgetBreakdown.transport],
                      ['Activities', activeDay.budgetBreakdown.activities],
                      ['Other', activeDay.budgetBreakdown.miscellaneous],
                    ].map(([label, amount]) => (
                      <div key={label}>
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
                        <p className="mt-1 text-sm font-bold text-[#172B4D]">{formatCurrency(amount || 0)}</p>
                      </div>
                    ))}
                  </div>
                )}

                {activeDay.mealBreaks?.length > 0 && (
                  <div className="grid gap-2.5 sm:grid-cols-3">
                    {activeDay.mealBreaks.map((brk) => (
                      <div
                        key={brk.meal}
                        className="flex items-start gap-2.5 rounded-2xl border border-[#FFAA5C]/25 bg-[#FFF9F2] px-3.5 py-2.5"
                      >
                        <Utensils className="mt-0.5 h-4 w-4 shrink-0 text-[#C96B16]" />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#172B4D]">
                            {brk.meal} · <span className="font-semibold text-[#C96B16]">{brk.timeWindow}</span>
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-600 line-clamp-2">{brk.note}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Daily Route Map showing attractions in visiting order */}
                <DailyRouteMap day={activeDay} />

                {/* Redesigned Attraction Cards */}
                <div className="space-y-4">
                  {activeDay.activities.map((activity, idx) => (
                    <ItineraryActivityCard
                      key={activity.id}
                      activity={activity}
                      stopNumber={idx + 1}
                    />
                  ))}
                </div>

                {activeDay.foodRecommendations?.length > 0 && (
                  <section className="rounded-3xl border border-[#FFAA5C]/30 bg-[#FFF9F2] p-4 sm:p-5">
                    <h5 className="font-display text-sm font-bold text-[#172B4D]">
                      Verified Food &amp; Dining Picks
                    </h5>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      {activeDay.foodRecommendations.map((food) => (
                        <div key={food.sourceId || food.name} className="rounded-2xl border border-white bg-white p-4 shadow-soft">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-sm font-bold text-[#172B4D]">{food.name}</p>
                            {food.cuisine && (
                              <span className="rounded-full bg-[#FFAA5C]/20 px-2.5 py-0.5 text-[10px] font-semibold text-[#C96B16]">
                                {food.cuisine}
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-xs text-slate-500">{food.location}</p>
                          {food.openingHours && (
                            <p className="mt-1 text-[11px] text-slate-400">
                              Hours: {food.openingHours}
                            </p>
                          )}
                          {food.recommendation && (
                            <p className="mt-2 text-xs leading-relaxed text-slate-600">
                              {food.recommendation}
                            </p>
                          )}
                          {food.sourceUrl && (
                            <a
                              href={food.sourceUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="mt-2 inline-block text-xs font-semibold text-[#087E83] hover:underline"
                            >
                              OpenStreetMap source
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                <p className="text-[11px] leading-relaxed text-slate-400">
                  Costs are estimates, not live prices. Place names, opening hours, and locations: OpenStreetMap contributors. Attraction photographs: Wikimedia Commons / Wikipedia with verified attribution. Travel times and distances are routing or geographic estimates and do not reflect live traffic conditions.
                </p>
              </>
            )}
          </div>
        </div>
      )}

      <Modal
        isOpen={reviewOpen}
        onClose={() => setReviewOpen(false)}
        title="Review group preferences"
        subtitle="This generation uses preferences already submitted by accepted trip members."
      >
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#087E83]/15 bg-[#087E83]/5 p-4 text-sm text-[#42526E]">
            <p className="font-semibold text-[#172B4D]">
              {previewPreferences.submittedCount} of {previewAcceptedCount} accepted members’ preferences will be considered.
            </p>
            <p className="mt-1 text-xs leading-relaxed">
              The plan uses the lowest submitted per-person budget to stay within every considered member’s limit. Invited people who have not accepted are excluded from group size and expenses.
            </p>
          </div>
          <div className="max-h-64 space-y-2 overflow-y-auto">
            {previewPreferences.members.map((member) => (
              <div key={member.userId} className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 bg-white p-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#172B4D]">{member.name}{String(member.userId) === currentUserId ? ' (you)' : ''}</p>
                  {member.submitted ? (
                    <>
                      <p className="mt-1 text-xs text-slate-500">{formatCurrency(member.budget)} / person · {member.travelVibe} · {(member.interests || []).join(', ')}</p>
                      {(member.foodPreferences?.length > 0 || member.accommodationPreferences?.length > 0 || member.activityPreferences?.length > 0) && (
                        <p className="mt-1 text-[11px] text-slate-400">
                          {[
                            member.foodPreferences?.length ? `Food: ${member.foodPreferences.join(', ')}` : '',
                            member.accommodationPreferences?.length ? `Stay: ${member.accommodationPreferences.join(', ')}` : '',
                            member.activityPreferences?.length ? `Activities: ${member.activityPreferences.join(', ')}` : '',
                          ].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </>
                  ) : (
                    <p className="mt-1 text-xs text-slate-500">No preferences submitted; none will be assumed.</p>
                  )}
                </div>
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ${member.submitted ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                  {member.submitted ? 'Included' : 'Waiting'}
                </span>
              </div>
            ))}
          </div>
          {previewProtected && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">
              The current itinerary has group edits, votes, or approvals. Confirming will keep it in version history before generating a new version.
            </p>
          )}
          {generating && (
            <p role="status" className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
              Research and itinerary generation continue if you close this dialog.
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2 pt-1">
            <Button variant="ghost" onClick={() => setReviewOpen(false)}>Cancel</Button>
            <Button disabled={generating || reviewTrip.itineraryMeta?.status === 'Finalized'} onClick={handleConfirmGenerate} iconLeft={generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}>
              {generating ? 'Researching places…' : previewProtected ? 'Archive & Regenerate' : 'Regenerate for Group'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Add Activity Modal */}
      <Modal
        isOpen={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title="Add Itinerary Activity"
        subtitle="Add a custom stop to any day of your trip"
      >
        <form onSubmit={handleAddActivity} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#172B4D] mb-1">Day</label>
              <select
                value={form.day}
                onChange={(e) => setForm({ ...form, day: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-[#087E83] focus:outline-none"
              >
                {displayedItinerary.map((d) => (
                  <option key={d.day} value={d.day}>
                    Day {d.day}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#172B4D] mb-1">Time Slot</label>
              <select
                value={form.slot}
                onChange={(e) => setForm({ ...form, slot: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-[#087E83] focus:outline-none"
              >
                <option value="Morning">Morning</option>
                <option value="Afternoon">Afternoon</option>
                <option value="Evening">Evening</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#172B4D] mb-1">
              Activity Title
            </label>
            <input
              type="text"
              value={form.title}
              onChange={(e) => {
                setForm({ ...form, title: e.target.value });
                setFormError('');
              }}
              placeholder="e.g., Sunset Kayak Tour"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#087E83] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#172B4D] mb-1">Location</label>
            <input
              type="text"
              value={form.location}
              onChange={(e) => {
                setForm({ ...form, location: e.target.value });
                setFormError('');
              }}
              placeholder="e.g., Harbor Pier 4"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#087E83] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#172B4D] mb-1">Description (optional)</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="What does the group plan to do here?"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#087E83] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#172B4D] mb-1">
                Est. Cost (₹ / person)
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={form.cost}
                onChange={(e) => setForm({ ...form, cost: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#087E83] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#172B4D] mb-1">Duration (minutes)</label>
              <input
                type="number"
                min="15"
                max="600"
                value={form.visitDurationMinutes}
                onChange={(e) => setForm({ ...form, visitDurationMinutes: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#087E83] focus:outline-none"
              />
            </div>
          </div>

          {formError && <p className="text-xs text-rose-600">{formError}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setAddModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={savingActivity}>{savingActivity ? 'Saving...' : 'Add Stop'}</Button>
          </div>
        </form>
      </Modal>

      <WeatherImpactModal
        isOpen={impactOpen}
        onClose={handleCloseWeatherImpact}
        trip={trip}
        loading={impactLoading}
        error={impactError}
        impactData={impactData}
        isFinalized={itineraryStatus === 'Finalized'}
        onRetry={handleOpenWeatherImpact}
        onProceedToReplan={handleProceedToReplanFromImpact}
      />

      <ItineraryReplanModal
        isOpen={replanOpen}
        onClose={handleCloseReplan}
        trip={trip}
        loading={replanLoading}
        error={replanError}
        replanData={replanData}
        applying={applyingReplan}
        onRetry={handleOpenReplan}
        onAcceptChanges={handleAcceptReplan}
        onKeepOriginal={handleKeepOriginal}
      />
    </div>
  );
}

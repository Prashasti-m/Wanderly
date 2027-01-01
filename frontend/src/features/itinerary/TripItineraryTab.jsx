import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CloudSun,
  Download,
  Loader2,
  Plus,
  RefreshCw,
  Route,
  Sunrise,
  Sun,
  Moon,
} from 'lucide-react';
import Button from '../../components/Button';
import OptionTiles from '../../components/OptionTiles';
import Modal from '../../components/Modal';
import EmptyState from '../../components/EmptyState';
import CostBar from '../../components/CostBar';
import { MemberAvatarGroup } from '../../components/MemberAvatar';
import PhotoFade from '../../components/PhotoFade';
import SectionHead from '../../components/SectionHead';
import SmartImage from '../../components/SmartImage';
import { useTrips } from '../../context/TripContext';
import { useToast } from '../../context/ToastContext';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { getGroupPreferences } from '../../utils/preferences';
import { useAuth } from '../../context/AuthContext';
import DailyRouteMap from './DailyRouteMap';
import ItineraryActivityCard, { formatTravelMinutes } from './ItineraryActivityCard';
import ItineraryReplanModal from './ItineraryReplanModal';
import WeatherImpactModal from './WeatherImpactModal';
import { downloadItineraryPdf } from '../../utils/itineraryPdf';

export default function TripItineraryTab({ trip, readOnly = false, replanTrigger = 0 }) {
  const isReadOnly = readOnly || trip.status === 'Completed';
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
  const [searchParams] = useSearchParams();
  const [selectedDay, setSelectedDay] = useState(Number(searchParams.get('day')) || trip.itinerary?.[0]?.day || 1);
  const [selectedActivityId, setSelectedActivityId] = useState('');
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
  const [downloadingPdf, setDownloadingPdf] = useState(false);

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

  const handleDownloadPdf = async () => {
    if (!displayedItinerary.length || downloadingPdf) return;
    setDownloadingPdf(true);
    try {
      await downloadItineraryPdf({
        trip,
        itinerary: displayedItinerary,
        itineraryMeta: displayedMeta,
        groupSize: displayedGroupSize,
      });
    } catch (error) {
      showToast(error?.message || 'Unable to generate PDF right now.', 'error');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const dayEstimatedTotal = Number(activeDay?.budgetBreakdown?.total) ||
    (activeDay?.activities || []).reduce((sum, activity) => sum + (Number(activity.cost) || 0), 0);
  const activeDayStopsCount = (activeDay?.activities || []).length;
  const activeDayDistanceKm = (activeDay?.activities || []).reduce(
    (sum, activity) => sum + (Number(activity.travelDistanceKm) || 0),
    0
  );
  const activeDayBannerImage =
    activeDay?.activities?.find((activity) => activity.image)?.image || trip.coverImage;
  const activeDayBreakdown = activeDay?.budgetBreakdown || null;
  const actualRecordedTotal = (trip.expenses || []).reduce(
    (sum, exp) => sum + (Number(exp.amount) || 0),
    0
  );
  const actualPerPerson = displayedGroupSize > 0
    ? actualRecordedTotal / displayedGroupSize
    : actualRecordedTotal;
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

  const dayTitle = (day) => (day.title || `Day ${day.day}`).replace(/^Day \d+:\s*/, '');
  const dayPhotos = (day) => (day.activities || []).filter((stop) => stop.image).map((stop) => ({ src: stop.image, caption: stop.title }));
  const activePhotos = activeDay ? dayPhotos(activeDay) : [];
  const dayIndex = displayedItinerary.indexOf(activeDay);
  const editable = !isReadOnly && !viewingArchive && itinerary.length > 0;
  const undecided = editable && itineraryStatus !== 'Finalized';
  const approvers = (trip.members || []).filter((member) => (itineraryMeta.approvedBy || []).map(String).includes(String(member.userId || member.id)));
  const openDay = (day) => {
    setSelectedDay(day.day);
    setSelectedActivityId('');
  };

  return (
    <div className="space-y-8">
      <SectionHead
        title={!itinerary.length ? 'No plan yet' : displayedMeta.status === 'Finalized' ? 'The agreed plan' : 'The plan so far'}
        description={itinerary.length
          ? `Built around what ${displayedMeta.preferenceMemberCount || 0} of ${displayedGroupSize} travellers asked for.`
          : `The first plan starts from ${trip.startingLocation || 'your starting location'} and the organiser’s preferences.`}
      >
        {undecided && (
          <Button
            variant="outline"
            iconLeft={<Plus className="h-4 w-4" />}
            onClick={() => {
              setForm((prev) => ({ ...prev, day: activeDay?.day || 1 }));
              setAddModalOpen(true);
            }}
          >
            Add activity
          </Button>
        )}
        {undecided && !hasApproved && (
          <Button disabled={approving} onClick={handleApprove} iconLeft={<Check className="h-4 w-4" />}>
            {approving ? 'Saving approval...' : <span>Approve <span className="max-sm:sr-only">itinerary </span>({approvalCount}/{acceptedCount})</span>}
          </Button>
        )}
      </SectionHead>

      {itineraryNeedsGroupRefresh && !viewingArchive && (
        <p role="status" className="rounded-2xl bg-amber-50 px-5 py-4 text-[15px] leading-relaxed text-amber-950">
          {itineraryMeta.staleReason
            ? `${itineraryMeta.staleReason}. Regenerate for the group to update the places, routes and costs.`
            : 'Someone joined or changed their preferences after this plan was made. The organiser can regenerate it to include them.'}
        </p>
      )}
      {viewingArchive && (
        <p role="status" className="rounded-2xl bg-pale px-5 py-4 text-[15px] leading-relaxed text-ink">
          This is an older version, for reading only. Switch back to the current plan to change anything.
        </p>
      )}
      {displayedMeta.limitedAttractionsNotice && (
        <p role="status" className="rounded-2xl bg-pale px-5 py-4 text-[15px] leading-relaxed text-ink">{displayedMeta.limitedAttractionsNotice}</p>
      )}

      {itinerary.length === 0 ? (
        <EmptyState
          icon={Route}
          title="No itinerary days yet"
          description={isReadOnly ? 'No itinerary was saved for this completed trip.' : (trip.itineraryWarning || 'Start with a first plan built from the organiser’s preferences. It can be redone for everyone once they have joined.')}
          actionLabel={!isReadOnly && isCreator ? (generating || loadingReview ? 'Working on it' : 'Generate itinerary') : undefined}
          onAction={!isReadOnly && isCreator ? handleGenerateAI : undefined}
        />
      ) : activeDay && (
        <>
          <div role="group" aria-label="Days" className="no-scrollbar -mx-4 !mt-5 flex snap-x scroll-px-4 gap-2.5 sm:!mt-6 sm:gap-3 overflow-x-auto px-4 pb-3 pt-1 sm:-mx-6 sm:scroll-px-6 sm:px-6 lg:-mx-10 lg:scroll-px-10 lg:px-10">
            {displayedItinerary.map((day) => {
              const selected = day === activeDay;
              return (
                <button
                  key={day.day}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => openDay(day)}
                  className={`tap group flex min-w-[12.5rem] flex-1 snap-start items-center gap-3 rounded-2xl p-2 pr-3.5 sm:min-w-[15.5rem] sm:gap-4 sm:p-2.5 sm:pr-5 text-left shadow-card ${selected ? 'bg-navy text-white' : 'bg-white hover:bg-pale'}`}
                >
                  <span className="h-12 w-12 shrink-0 overflow-hidden sm:h-16 sm:w-16 rounded-xl bg-pale">
                    <SmartImage src={dayPhotos(day)[0]?.src || trip.coverImage} alt="" className="photo-zoom h-full w-full object-cover" />
                  </span>
                  <span className="min-w-0">
                    <span className={`tnum block whitespace-nowrap text-[0.875rem] sm:text-[15px] ${selected ? 'text-pale' : 'text-muted'}`}>Day {day.day}, {formatDate(day.date).replace(/,\s*\d{4}$/, '')}</span>
                    <span className="block truncate text-base font-bold sm:text-xl tracking-[-0.025em]">{dayTitle(day)}</span>
                  </span>
                </button>
              );
            })}
          </div>

          <div key={`${selectedVersion}-${activeDay.day}`} className="tab-enter !mt-2 space-y-5 sm:!mt-3 sm:space-y-8">
            <section className="relative isolate flex min-h-[11rem] flex-col justify-end overflow-hidden rounded-3xl bg-navy p-4 text-white shadow-card sm:min-h-[27rem] sm:p-9">
              <div className="absolute inset-0 -z-10">
                <PhotoFade photos={activePhotos.length ? activePhotos : [{ src: activeDayBannerImage || trip.coverImage }]} delay={4200} eager />
                <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(15,33,56,0.22),rgba(15,33,56,0.12)_35%,rgba(15,33,56,0.88))]" />
              </div>
              <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
                <div className="min-w-0">
                  <h3 className="text-[2.125rem] sm:text-[clamp(3rem,9vw,7.5rem)] font-bold leading-[0.86] tracking-[-0.055em] [overflow-wrap:anywhere]">{dayTitle(activeDay)}</h3>
                  <p className="tnum mt-2 text-[15px] leading-snug sm:mt-4 sm:text-lg">
                    {[
                      `${activeDayStopsCount} ${activeDayStopsCount === 1 ? 'stop' : 'stops'}`,
                      activeDayDistanceKm > 0 ? `${activeDayDistanceKm.toFixed(0)} km` : '',
                      `${formatCurrency(dayEstimatedTotal)} each`,
                      activeDay.paceNote ? activeDay.paceNote.toLowerCase() : '',
                    ].filter(Boolean).join(', ')}
                  </p>
                </div>
                {displayedItinerary.length > 1 && (
                  <div className="hidden gap-2.5 sm:flex">
                    {[[-1, 'Day before', ArrowLeft], [1, 'Next day', ArrowRight]].map(([step, label, Icon]) => (
                      <button
                        key={label}
                        type="button"
                        aria-label={label}
                        disabled={!displayedItinerary[dayIndex + step]}
                        onClick={() => openDay(displayedItinerary[dayIndex + step])}
                        className="tap flex h-12 w-12 items-center justify-center rounded-full bg-white text-navy hover:bg-pale disabled:opacity-40"
                      >
                        <Icon className="h-5 w-5" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </section>

            <div className="grid gap-x-8 gap-y-8 lg:grid-cols-[7fr_5fr]">
              <ol className="min-w-0">
                {(activeDay.activities || []).map((activity, index) => (
                  <li key={activity.id}>
                    {index > 0 && (
                      <p className="tnum ml-7 flex min-h-9 sm:min-h-12 items-center border-l-2 border-dashed border-sky pl-6 text-[15px] text-muted">
                        {activity.travelTimeMinutes > 0
                          ? `${formatTravelMinutes(activity.travelTimeMinutes)} on the way${activity.travelDistanceKm > 0 ? `, ${activity.travelDistanceKm} km` : ''}`
                          : ''}
                      </p>
                    )}
                    <ItineraryActivityCard
                      activity={activity}
                      stopNumber={index + 1}
                      isSelected={Boolean(selectedActivityId) && activity.id === selectedActivityId}
                      onSelect={(id) => setSelectedActivityId(id === selectedActivityId ? '' : id)}
                    />
                  </li>
                ))}
              </ol>

              <aside className="min-w-0 lg:relative">
                <div className="space-y-6 lg:sticky lg:top-36">
                  <DailyRouteMap day={activeDay} selectedActivityId={selectedActivityId} onSelectActivity={setSelectedActivityId} />
                  <section className="px-1">
                    <h4 className="flex items-baseline justify-between gap-4 text-xl font-bold tracking-[-0.025em]">
                      What day {activeDay.day} costs <span className="tnum">{formatCurrency(dayEstimatedTotal)}</span>
                    </h4>
                    <CostBar
                      className="mt-4"
                      items={[
                        ['Stay', activeDayBreakdown?.accommodation || 0],
                        ['Food', activeDayBreakdown?.food || 0],
                        ['Transport', activeDayBreakdown?.transport || 0],
                        [
                          'Activities',
                          activeDayBreakdown
                            ? activeDayBreakdown.activities || 0
                            : (activeDay.activities || []).reduce((sum, a) => sum + (Number(a.cost) || 0), 0),
                        ],
                        ['Other', activeDayBreakdown?.miscellaneous || 0],
                      ]}
                    />
                  </section>
                </div>
              </aside>
            </div>

            {activeDay.mealBreaks?.length > 0 && (
              <section>
                <h4 className="text-[1.375rem] sm:text-[1.75rem] font-bold leading-tight tracking-[-0.03em]">When to eat</h4>
                <ul className="mt-4 grid gap-x-8 sm:grid-cols-3">
                  {activeDay.mealBreaks.map((meal) => (
                    <li key={meal.meal} className="border-t-2 border-action py-4">
                      <p className="flex items-baseline justify-between gap-3 text-lg font-bold tracking-[-0.02em]">{meal.meal} <span className="tnum text-[15px] font-medium tracking-normal text-muted">{meal.timeWindow}</span></p>
                      <p className="mt-1 text-[15px] leading-relaxed text-muted">{meal.note}</p>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {activeDay.foodRecommendations?.length > 0 && (
              <section>
                <h4 className="text-[1.375rem] sm:text-[1.75rem] font-bold leading-tight tracking-[-0.03em]">Where to eat</h4>
                <ul className="mt-4 grid gap-x-8 sm:grid-cols-2">
                  {activeDay.foodRecommendations.map((food) => (
                    <li key={food.sourceId || food.name} className="border-t border-line py-4">
                      <p className="flex items-baseline justify-between gap-3 text-lg font-semibold tracking-[-0.015em]">{food.name} {food.cuisine && <span className="text-[15px] font-normal tracking-normal text-muted">{food.cuisine}</span>}</p>
                      <p className="mt-0.5 text-[15px] text-muted">{[food.location, food.openingHours && `open ${food.openingHours}`].filter(Boolean).join(', ')}</p>
                      {food.recommendation && <p className="mt-1.5 text-[15px] leading-relaxed">{food.recommendation}</p>}
                      {food.sourceUrl && (
                        <a href={food.sourceUrl} target="_blank" rel="noreferrer" className="mt-1 inline-flex min-h-11 items-center text-[15px] font-semibold text-action hover:underline">See it on OpenStreetMap</a>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          <section className="!mt-9 rounded-3xl bg-pale p-4 sm:!mt-14 sm:p-9">
            <div className="grid gap-x-12 gap-y-8 lg:grid-cols-[5fr_7fr] lg:items-center">
              {displayedMeta.perPersonBudget > 0 && (
                <div>
                  <h4 className="text-lg font-medium text-navy">The whole trip, for each person</h4>
                  <p className="tnum mt-1 text-[2.125rem] sm:text-[clamp(2.75rem,6vw,4.75rem)] font-bold leading-[0.95] tracking-[-0.05em]">{formatCurrency(displayedMeta.totalBudget || 0)}</p>
                  <p className="tnum mt-3 text-base text-ink">
                    The limit is {formatCurrency(displayedMeta.perPersonBudget)}. {actualRecordedTotal > 0 ? `${formatCurrency(actualPerPerson)} each is already spent.` : 'Nothing is spent yet.'}
                  </p>
                </div>
              )}
              {displayedMeta.budgetBreakdown && (
                <CostBar
                  items={[
                    ['Stay', displayedMeta.budgetBreakdown.accommodation],
                    ['Food', displayedMeta.budgetBreakdown.food],
                    ['Transport', displayedMeta.budgetBreakdown.transport],
                    ['Activities', displayedMeta.budgetBreakdown.activities],
                    ['Other', displayedMeta.budgetBreakdown.miscellaneous],
                  ]}
                />
              )}
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-2.5 border-t border-navy/15 pt-4 sm:mt-8 sm:pt-6 max-sm:[&>button]:flex-1 max-sm:[&>button]:px-3 max-sm:[&>p]:w-full">
              {displayedMeta.status && (
                <p className="mr-auto flex items-center gap-3 text-base font-medium">
                  {approvers.length > 0 && <MemberAvatarGroup members={approvers} max={5} size="sm" />}
                  {displayedMeta.status === 'Finalized' ? 'Approved by the group' : hasApproved ? `You approved it, ${approvalCount} of ${acceptedCount} have` : `${approvalCount} of ${acceptedCount} have approved it`}
                </p>
              )}
              {versionHistory.length > 0 && (
                <select
                  aria-label="Version of the plan"
                  value={selectedArchive ? String(selectedArchive.version) : 'current'}
                  onChange={(event) => {
                    setSelectedVersion(event.target.value);
                    setSelectedDay(1);
                  }}
                  className="field sm:!w-auto sm:max-w-60"
                >
                  <option value="current">Current plan</option>
                  {versionHistory.slice().reverse().map((version) => (
                    <option key={version.version} value={String(version.version)}>
                      Version {version.version}, saved {formatDate(version.savedAt)}
                    </option>
                  ))}
                </select>
              )}
              {editable && (
                <Button variant="outline" disabled={impactLoading} onClick={handleOpenWeatherImpact} iconLeft={impactLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <CloudSun className="h-4 w-4" />}>
                  Check weather
                </Button>
              )}
              <Button variant="outline" disabled={downloadingPdf} onClick={handleDownloadPdf} iconLeft={downloadingPdf ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}>
                {downloadingPdf ? 'Preparing PDF' : 'Download PDF'}
              </Button>
              {undecided && isCreator && (
                <Button variant="outline" disabled={generating || loadingReview} onClick={handleGenerateAI} iconLeft={generating || loadingReview ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}>
                  {generating ? 'Researching places...' : loadingReview ? 'Refreshing preferences...' : 'Regenerate for group'}
                </Button>
              )}
              {editable && isCreator && itineraryStatus === 'Finalized' && (
                <Button variant="outline" disabled={reopening} onClick={handleReopenFinalized}>{reopening ? 'Reopening...' : 'Reopen finalized itinerary'}</Button>
              )}
            </div>
            <p className="mt-5 max-w-[90ch] text-sm leading-relaxed text-slate-600">
              Costs, distances and times are estimates, not live prices or traffic. Places and opening hours come from OpenStreetMap contributors, photographs from Wikimedia Commons and Wikipedia.
            </p>
          </section>
        </>
      )}

      <Modal
        isOpen={reviewOpen}
        onClose={() => setReviewOpen(false)}
        title="Review group preferences"
        subtitle="This generation uses preferences already submitted by accepted trip members."
      >
        <div className="space-y-4">
          <div className="rounded border border-action/15 bg-action/5 p-4 text-sm text-muted">
            <p className="font-semibold text-ink">
              {previewPreferences.submittedCount} of {previewAcceptedCount} accepted members’ preferences will be considered.
            </p>
            <p className="mt-1 text-sm leading-relaxed">
              The plan uses the lowest submitted per-person budget to stay within every considered member’s limit. Invited people who have not accepted are excluded from group size and expenses.
            </p>
          </div>
          <div className="max-h-64 space-y-2 overflow-y-auto">
            {previewPreferences.members.map((member) => (
              <div key={member.userId} className="flex items-start justify-between gap-3 rounded border border-line bg-white p-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">{member.name}{String(member.userId) === currentUserId ? ' (you)' : ''}</p>
                  {member.submitted ? (
                    <>
                      <p className="mt-1 text-sm text-muted">{formatCurrency(member.budget)} / person, {member.travelVibe}, {(member.interests || []).join(', ')}</p>
                      {(member.foodPreferences?.length > 0 || member.accommodationPreferences?.length > 0 || member.activityPreferences?.length > 0) && (
                        <p className="mt-1 text-sm text-muted">
                          {[
                            member.foodPreferences?.length ? `Food: ${member.foodPreferences.join(', ')}` : '',
                            member.accommodationPreferences?.length ? `Stay: ${member.accommodationPreferences.join(', ')}` : '',
                            member.activityPreferences?.length ? `Activities: ${member.activityPreferences.join(', ')}` : '',
                          ].filter(Boolean).join(', ')}
                        </p>
                      )}
                    </>
                  ) : (
                    <p className="mt-1 text-sm text-muted">No preferences submitted; none will be assumed.</p>
                  )}
                </div>
                <span className={`shrink-0 rounded px-2.5 py-1 text-sm font-bold ${member.submitted ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                  {member.submitted ? 'Included' : 'Waiting'}
                </span>
              </div>
            ))}
          </div>
          {previewProtected && (
            <p className="rounded border border-amber-200 bg-amber-50 p-3 text-sm leading-relaxed text-amber-800">
              The current itinerary has group edits, votes, or approvals. Confirming will keep it in version history before generating a new version.
            </p>
          )}
          {generating && (
            <p role="status" className="rounded border border-line bg-slate-50 p-3 text-sm leading-relaxed text-slate-600">
              Research and itinerary generation continue if you close this dialog.
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2 pt-1">
            <Button variant="ghost" onClick={() => setReviewOpen(false)}>Cancel</Button>
            <Button disabled={generating || reviewTrip.itineraryMeta?.status === 'Finalized'} onClick={handleConfirmGenerate} iconLeft={generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}>
              {generating ? 'Researching places…' : previewProtected ? 'Archive & regenerate' : 'Regenerate for group'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Add activity Modal */}
      <Modal
        isOpen={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title="Add a stop"
              >
        <form onSubmit={handleAddActivity} className="space-y-6">
          <OptionTiles
            label="Day"
            columns="grid-cols-3 sm:grid-cols-4"
            options={displayedItinerary.map((d) => ({ value: d.day, label: `Day ${d.day}` }))}
            value={form.day}
            onChange={(day) => setForm({ ...form, day })}
          />
          <OptionTiles
            label="Time of day"
            options={[{ value: 'Morning', label: 'Morning', icon: Sunrise }, { value: 'Afternoon', label: 'Afternoon', icon: Sun }, { value: 'Evening', label: 'Evening', icon: Moon }]}
            value={form.slot}
            onChange={(slot) => setForm({ ...form, slot })}
          />

          <div>
            <label className="field-label">
              What is it?
            </label>
            <input
              type="text"
              value={form.title}
              onChange={(e) => {
                setForm({ ...form, title: e.target.value });
                setFormError('');
              }}
              placeholder="e.g., Sunset Kayak Tour"
              className="field"
            />
          </div>

          <div>
            <label className="field-label">Location</label>
            <input
              type="text"
              value={form.location}
              onChange={(e) => {
                setForm({ ...form, location: e.target.value });
                setFormError('');
              }}
              placeholder="e.g., Harbor Pier 4"
              className="field"
            />
          </div>

          <div>
            <label className="field-label">Description (optional)</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="What does the group plan to do here?"
              className="field"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="field-label">
                Cost per person (₹)
              </label>
              <input
                type="number" inputMode="decimal"
                min="0"
                step="1"
                value={form.cost}
                onChange={(e) => setForm({ ...form, cost: e.target.value })}
                className="field"
              />
            </div>
            <div>
              <label className="field-label">Duration (minutes)</label>
              <input
                type="number" inputMode="decimal"
                min="15"
                max="600"
                value={form.visitDurationMinutes}
                onChange={(e) => setForm({ ...form, visitDurationMinutes: e.target.value })}
                className="field"
              />
            </div>
          </div>

          {formError && <p className="text-sm text-rose-600">{formError}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setAddModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={savingActivity}>{savingActivity ? 'Saving...' : 'Add stop'}</Button>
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
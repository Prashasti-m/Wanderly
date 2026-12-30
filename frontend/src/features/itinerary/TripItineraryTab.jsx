// import React, { useCallback, useEffect, useRef, useState } from 'react';
// import {
//   Sparkles,
//   Plus,
//   Loader2,
//   Bot,
//   Utensils,
//   CloudSun,
//   Info,
//   RefreshCw,
// } from 'lucide-react';
// import Button from '../../components/Button';
// import Modal from '../../components/Modal';
// import EmptyState from '../../components/EmptyState';
// import { useTrips } from '../../context/TripContext';
// import { useToast } from '../../context/ToastContext';
// import { formatCurrency, formatDate } from '../../utils/formatters';
// import { getGroupPreferences } from '../../utils/preferences';
// import { useAuth } from '../../context/AuthContext';
// import DailyRouteMap from './DailyRouteMap';
// import ItineraryActivityCard from './ItineraryActivityCard';
// import ItineraryReplanModal from './ItineraryReplanModal';
// import WeatherImpactModal from './WeatherImpactModal';

// <<<<<<< HEAD
// export default function TripItineraryTab({ trip, readOnly = false, replanTrigger = 0 }) {
//   const isReadOnly = readOnly || trip.status === 'Completed';
// =======
// const SLOT_CONFIG = {
//   Morning: { icon: Sun, badge: 'bg-[#AFCBF1]/20 text-[#102A50]' },
//   Afternoon: { icon: Sunset, badge: 'bg-[#AFCBF1]/20 text-[#0866E9]' },
//   Evening: { icon: Moon, badge: 'bg-[#102A50]/10 text-[#102A50]' },
// };

// export default function TripItineraryTab({ trip }) {
// >>>>>>> origin/wanderly-ui-redesign
//   const {
//     regenerateItinerary,
//     reopenItinerary,
//     approveItinerary,
//     addItineraryActivity,
//     analyzeWeatherImpact,
//     replanItinerary,
//     applyItineraryReplan,
//     fetchTripById,
//   } = useTrips();
//   const { showToast } = useToast();
//   const { user } = useAuth();
//   const groupPreferences = getGroupPreferences(trip);
//   const itineraryMeta = trip.itineraryMeta || {};
//   const isCreator = String(trip.createdBy) === String(user?.id);
//   const itineraryStatus = itineraryMeta.status || 'Preliminary';
//   const protectedItinerary = Boolean(itineraryMeta.modifiedAt || itineraryMeta.voteCount > 0 || itineraryMeta.approvedBy?.length > 0);
//   const currentUserId = String(user?.id || '');
//   const hasApproved = (itineraryMeta.approvedBy || []).includes(currentUserId);
//   const [selectedDay, setSelectedDay] = useState(trip.itinerary?.[0]?.day || 1);
//   const [generating, setGenerating] = useState(false);
//   const [reopening, setReopening] = useState(false);
//   const [approving, setApproving] = useState(false);
//   const [loadingReview, setLoadingReview] = useState(false);
//   const [reviewOpen, setReviewOpen] = useState(false);
//   const [reviewTrip, setReviewTrip] = useState(trip);
//   const [selectedVersion, setSelectedVersion] = useState('current');
//   const [addModalOpen, setAddModalOpen] = useState(false);
//   const [savingActivity, setSavingActivity] = useState(false);
//   const [form, setForm] = useState({
//     day: 1,
//     slot: 'Morning',
//     title: '',
//     location: '',
//     description: '',
//     cost: '2500',
//     visitDurationMinutes: '120',
//   });
//   const [formError, setFormError] = useState('');
//   const [replanOpen, setReplanOpen] = useState(false);
//   const [replanLoading, setReplanLoading] = useState(false);
//   const [replanError, setReplanError] = useState('');
//   const [replanData, setReplanData] = useState(null);
//   const [applyingReplan, setApplyingReplan] = useState(false);
//   const replanAbortRef = useRef(null);
//   const [impactOpen, setImpactOpen] = useState(false);
//   const [impactLoading, setImpactLoading] = useState(false);
//   const [impactError, setImpactError] = useState('');
//   const [impactData, setImpactData] = useState(null);
//   const impactAbortRef = useRef(null);

//   const itinerary = trip.itinerary || [];
//   const versionHistory = trip.itineraryVersions || [];
//   const selectedArchive = selectedVersion === 'current'
//     ? null
//     : versionHistory.find((version) => String(version.version) === selectedVersion) || null;
//   const viewingArchive = Boolean(selectedArchive);
//   const displayedItinerary = selectedArchive?.days || itinerary;
//   const displayedMeta = selectedArchive || itineraryMeta;
//   const displayedGroupSize = selectedArchive?.groupSize || trip.members?.length || 1;
//   const activeDay = displayedItinerary.find((d) => d.day === selectedDay) || displayedItinerary[0];

//   const handleGenerateAI = () => {
//     if (!isCreator || itineraryStatus === 'Finalized') return;
//     setLoadingReview(true);
//     fetchTripById(trip.id)
//       .then((latestTrip) => {
//         if (latestTrip.itineraryMeta?.status === 'Finalized') {
//           showToast('The group finalized this itinerary already.', 'info');
//           return;
//         }
//         setReviewTrip(latestTrip);
//         setReviewOpen(true);
//       })
//       .catch((error) => showToast(error.message || 'Unable to refresh group preferences.', 'error'))
//       .finally(() => setLoadingReview(false));
//   };

//   const handleConfirmGenerate = async () => {
//     setGenerating(true);
//     try {
//       const expectedReview = {
//         version: Number(reviewTrip.itineraryMeta?.version) || 0,
//         voteCount: Number(reviewTrip.itineraryMeta?.voteCount) || 0,
//         modifiedAt: reviewTrip.itineraryMeta?.modifiedAt
//           ? new Date(reviewTrip.itineraryMeta.modifiedAt).toISOString()
//           : null,
//         status: reviewTrip.itineraryMeta?.status || 'Preliminary',
//         members: (reviewTrip.members || []).map((member) => ({
//           memberId: String(member.userId || member.id),
//           submitted: member.preferencesSubmitted === true,
//           budget: member.preferencesSubmitted === true ? member.budget : null,
//           vibe: member.preferencesSubmitted === true ? member.vibe || '' : '',
//           interests: member.preferencesSubmitted === true ? member.interests || [] : [],
//         })),
//       };
//       await regenerateItinerary(trip.id, {
//         mode: 'group',
//         preserveCurrentVersion: previewProtected,
//         expectedReview,
//       });
//       setReviewOpen(false);
//       setSelectedVersion('current');
//       setSelectedDay(1);
//       showToast('Group itinerary generated from the preferences currently submitted.');
//     } catch (error) {
//       if (error.status === 409) {
//         try {
//           const latestTrip = await fetchTripById(trip.id);
//           if (latestTrip.itineraryMeta?.status === 'Finalized') {
//             setReviewOpen(false);
//             showToast('The group finalized this itinerary before regeneration completed.', 'info');
//           } else {
//             setReviewTrip(latestTrip);
//             showToast('The trip changed after your review. Check the updated preferences and confirm again.', 'error');
//           }
//         } catch {
//           showToast(error.message || 'The trip changed after your review. Refresh and try again.', 'error');
//         }
//       } else {
//         showToast(error.message || 'Unable to generate the group itinerary.', 'error');
//       }
//     } finally {
//       setGenerating(false);
//     }
//   };

//   const handleApprove = async () => {
//     setApproving(true);
//     try {
//       const updated = await approveItinerary(trip.id);
//       const approvals = updated.itineraryMeta?.approvedBy?.length || 0;
//       const accepted = updated.members?.length || updated.itineraryMeta?.groupSize || 1;
//       showToast(updated.itineraryMeta?.status === 'Finalized'
//         ? 'All accepted members approved this itinerary. It is now finalized.'
//         : `Your approval was saved (${approvals} of ${accepted}).`);
//     } catch (error) {
//       showToast(error.message || 'Unable to approve this itinerary.', 'error');
//     } finally {
//       setApproving(false);
//     }
//   };

//   const handleReopenFinalized = async () => {
//     setReopening(true);
//     try {
//       await reopenItinerary(trip.id);
//       showToast('Finalized itinerary reopened. The finalized version was preserved in version history.');
//     } catch (error) {
//       showToast(error.message || 'Unable to reopen the finalized itinerary.', 'error');
//     } finally {
//       setReopening(false);
//     }
//   };

//   const handleAddActivity = async (e) => {
//     e.preventDefault();
//     if (!form.title.trim() || !form.location.trim()) {
//       setFormError('Activity name and location are required.');
//       return;
//     }
//     if (!Number.isSafeInteger(Number(form.cost)) || Number(form.cost) < 0) {
//       setFormError('Enter an estimated cost as a whole-rupee amount.');
//       return;
//     }
//     setSavingActivity(true);
//     try {
//       const updatedTrip = await addItineraryActivity(trip.id, form.day, form);
//       const targetDay = updatedTrip?.itinerary?.find((d) => d.day === Number(form.day));
//       const lastAdded = targetDay?.activities?.[targetDay.activities.length - 1];
//       const hasVerifiedPin = Array.isArray(lastAdded?.coords) && lastAdded.coords.length === 2;
//       showToast(
//         hasVerifiedPin
//           ? 'Added stop to your itinerary and verified its map pin!'
//           : 'Added stop to your itinerary! Map pin omitted because coordinates could not be verified.',
//         hasVerifiedPin ? 'success' : 'info'
//       );
//       setSelectedDay(Number(form.day));
//       setForm({ day: 1, slot: 'Morning', title: '', location: '', description: '', cost: '2500', visitDurationMinutes: '120' });
//       setFormError('');
//       setAddModalOpen(false);
//     } catch (error) {
//       setFormError(error.message || 'Unable to add this activity.');
//     } finally {
//       setSavingActivity(false);
//     }
//   };

//   const handleOpenReplan = useCallback(async () => {
//     if (!trip.itinerary?.length || itineraryStatus === 'Finalized') return;
//     if (replanAbortRef.current) {
//       replanAbortRef.current.abort();
//     }
//     const controller = new AbortController();
//     replanAbortRef.current = controller;
//     setSelectedVersion('current');
//     setReplanOpen(true);
//     setReplanLoading(true);
//     setReplanError('');
//     setReplanData(null);
//     try {
//       const data = await replanItinerary(trip.id, { signal: controller.signal });
//       if (!controller.signal.aborted) {
//         setReplanData(data);
//       }
//     } catch (error) {
//       if (!controller.signal.aborted) {
//         setReplanError(error.message || 'Unable to analyze weather impact right now.');
//       }
//     } finally {
//       if (!controller.signal.aborted) {
//         setReplanLoading(false);
//       }
//     }
//   }, [trip.id, trip.itinerary?.length, itineraryStatus, replanItinerary]);

//   const handleCloseReplan = () => {
//     if (replanAbortRef.current) {
//       replanAbortRef.current.abort();
//       replanAbortRef.current = null;
//     }
//     setReplanOpen(false);
//     setReplanLoading(false);
//     setReplanError('');
//   };

//   const handleKeepOriginal = () => {
//     handleCloseReplan();
//     if (replanData?.suggestions?.length) {
//       showToast('Kept your original itinerary unchanged.', 'info');
//     }
//   };

//   const handleAcceptReplan = async (selectedChanges) => {
//     if (!selectedChanges?.length) return;
//     setApplyingReplan(true);
//     try {
//       const payload = selectedChanges.map((item) => ({
//         activityId: item.activityId,
//         day: item.day,
//         suggestionToken: item.suggestionToken,
//       }));
//       const result = await applyItineraryReplan(trip.id, payload);
//       setReplanOpen(false);
//       setReplanData(null);
//       setSelectedDay(selectedChanges[0].day || 1);
//       const count = result?.updatedCount || selectedChanges.length;
//       showToast(`Updated ${count} weather-affected activit${count === 1 ? 'y' : 'ies'} in your itinerary.`);
//     } catch (error) {
//       showToast(error.message || 'Unable to apply itinerary changes.', 'error');
//     } finally {
//       setApplyingReplan(false);
//     }
//   };

//   useEffect(() => {
//     if (replanTrigger > 0) {
//       handleOpenReplan();
//     }
//   }, [replanTrigger]);

//   useEffect(() => () => {
//     if (replanAbortRef.current) {
//       replanAbortRef.current.abort();
//     }
//     if (impactAbortRef.current) {
//       impactAbortRef.current.abort();
//     }
//   }, []);

//   const handleOpenWeatherImpact = useCallback(async () => {
//     if (!trip.itinerary?.length) return;
//     if (impactAbortRef.current) {
//       impactAbortRef.current.abort();
//     }
//     const controller = new AbortController();
//     impactAbortRef.current = controller;
//     setSelectedVersion('current');
//     setImpactOpen(true);
//     setImpactLoading(true);
//     setImpactError('');
//     setImpactData(null);
//     try {
//       const data = await analyzeWeatherImpact(trip.id, { signal: controller.signal });
//       if (!controller.signal.aborted) {
//         setImpactData(data);
//       }
//     } catch (error) {
//       if (!controller.signal.aborted) {
//         setImpactError(error.message || 'Unable to analyze weather impact right now.');
//       }
//     } finally {
//       if (!controller.signal.aborted) {
//         setImpactLoading(false);
//       }
//     }
//   }, [trip.id, trip.itinerary?.length, analyzeWeatherImpact]);

//   const handleCloseWeatherImpact = () => {
//     if (impactAbortRef.current) {
//       impactAbortRef.current.abort();
//       impactAbortRef.current = null;
//     }
//     setImpactOpen(false);
//     setImpactLoading(false);
//     setImpactError('');
//   };

//   const handleProceedToReplanFromImpact = () => {
//     handleCloseWeatherImpact();
//     handleOpenReplan();
//   };

//   const dayEstimatedTotal = Number(activeDay?.budgetBreakdown?.total) ||
//     (activeDay?.activities || []).reduce((sum, activity) => sum + (Number(activity.cost) || 0), 0);
//   const approvalCount = (itineraryMeta.approvedBy || []).length;
//   const acceptedCount = trip.members?.length || 1;
//   const previewPreferences = getGroupPreferences(reviewTrip);
//   const previewAcceptedCount = reviewTrip.members?.length || 1;
//   const previewProtected = Boolean(
//     reviewTrip.itineraryMeta?.modifiedAt || reviewTrip.itineraryMeta?.voteCount > 0 || reviewTrip.itineraryMeta?.approvedBy?.length > 0
//   );
//   const usedPreferenceIds = new Set(itineraryMeta.preferenceMemberIds || []);
//   const generatedAt = itineraryMeta.generatedAt ? new Date(itineraryMeta.generatedAt).getTime() : 0;
//   const hasUnconsideredPreferences = groupPreferences.members.some((member) =>
//     member.submitted && (
//       !usedPreferenceIds.has(String(member.userId)) ||
//       (member.submittedAt && new Date(member.submittedAt).getTime() > generatedAt)
//     )
//   );
//   const itineraryNeedsGroupRefresh = Boolean(itinerary.length && itineraryStatus !== 'Finalized' && (
//     itineraryMeta.needsRegeneration === true ||
//     Number(itineraryMeta.groupSize || 1) !== acceptedCount ||
//     hasUnconsideredPreferences
//   ));

//   return (
//     <div className="space-y-6">
// <<<<<<< HEAD
//       {/* AI-Powered Day-Wise Itinerary Summary */}
//       <section className="min-w-0 space-y-4 rounded-3xl border border-slate-100 bg-white p-5 sm:p-6 shadow-soft">
//           <div className="flex items-start gap-3.5">
//             <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0866E9] to-[#65B9D2] text-white">
//               <Bot className="h-5 w-5" />
//             </div>
//             <div className="min-w-0 flex-1">
//               <div className="flex flex-wrap items-center gap-2">
//                 <h3 className="font-display text-lg font-bold text-[#102A50]">
//                   AI-Powered Day-Wise Itinerary
//                 </h3>
//                 <span
//                   className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
//                     displayedMeta.status === 'Finalized'
//                       ? 'bg-emerald-50 text-emerald-700'
//                       : displayedMeta.status === 'Group Personalized'
//                       ? 'bg-[#0866E9]/10 text-[#0866E9]'
//                       : 'bg-amber-50 text-amber-700'
//                   }`}
//                 >
//                   {displayedMeta.status === 'Preliminary'
//                     ? 'Preliminary – Based on Creator Preferences'
//                     : displayedMeta.status === 'Group Personalized'
//                     ? 'Group Personalized – Available Group Preferences'
//                     : 'Finalized – Approved by Group'}
//                 </span>
// =======
//       {/* Top Action Bar */}
//       <div className="flex flex-col gap-4 rounded-3xl border border-slate-100 bg-white p-5 sm:flex-row sm:items-center sm:justify-between shadow-soft">
//         <div className="flex items-start gap-3">
//           <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0866E9] to-[#AFCBF1] text-white">
//             <Bot className="h-5 w-5" />
//           </div>
//           <div>
//             <div className="flex flex-wrap items-center gap-2">
//               <h3 className="font-display text-lg font-bold text-[#102A50]">
//                 AI-Powered Day-Wise Itinerary
//               </h3>
//               <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
//                 displayedMeta.status === 'Finalized'
//                   ? 'bg-emerald-50 text-emerald-700'
//                   : displayedMeta.status === 'Group Personalized'
//                   ? 'bg-[#0866E9]/10 text-[#0866E9]'
//                   : 'bg-amber-50 text-amber-700'
//               }`}>
//                 {displayedMeta.status === 'Preliminary'
//                   ? 'Preliminary – Based on Trip Creator’s Preferences'
//                   : displayedMeta.status === 'Group Personalized'
//                   ? 'Group Personalized – Based on Available Group Preferences'
//                   : 'Finalized – Reviewed and Approved by the Group'}
//               </span>
//             </div>
//             <p className="text-xs text-slate-500">
//               {itinerary.length
//                 ? `${displayedMeta.preferenceMemberCount || 0} of ${displayedGroupSize} accepted members’ preferences considered · ${displayedGroupSize} accepted member${displayedGroupSize === 1 ? '' : 's'} in the expense estimate.`
//                 : `A preliminary itinerary will use ${trip.startingLocation || 'your starting location'} and the creator’s preferences.`}
//             </p>
//             {displayedMeta.perPersonBudget > 0 && (
//               <p className="mt-1 text-xs font-medium text-[#0866E9]">
//                 Estimated total: {formatCurrency(displayedMeta.totalBudget)} / person · {formatCurrency((displayedMeta.totalBudget || 0) * displayedGroupSize)} for {displayedGroupSize} accepted · Cap: {formatCurrency(displayedMeta.perPersonBudget)} / person
//               </p>
//             )}
//             {displayedMeta.budgetBreakdown && (
//               <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-500">
//                 {[
//                   ['Stay', displayedMeta.budgetBreakdown.accommodation],
//                   ['Food', displayedMeta.budgetBreakdown.food],
//                   ['Transport', displayedMeta.budgetBreakdown.transport],
//                   ['Activities', displayedMeta.budgetBreakdown.activities],
//                   ['Other', displayedMeta.budgetBreakdown.miscellaneous],
//                 ].map(([label, amount]) => (
//                   <span key={label}>{label}: <strong className="text-[#64748B]">{formatCurrency(amount || 0)}</strong> / person</span>
//                 ))}
// >>>>>>> origin/wanderly-ui-redesign
//               </div>
//               <p className="mt-1 text-xs leading-relaxed text-slate-500">
//                 {itinerary.length
//                   ? `${displayedMeta.preferenceMemberCount || 0} of ${displayedGroupSize} accepted members’ preferences considered · ${displayedGroupSize} accepted member${displayedGroupSize === 1 ? '' : 's'} in expense estimate.`
//                   : `A preliminary itinerary will use ${trip.startingLocation || 'your starting location'} and the creator’s preferences.`}
//               </p>
//             </div>
//           </div>

//           {/* Budget & Cost Summary Cards */}
//           {displayedMeta.perPersonBudget > 0 && (
//             <div className="grid gap-2.5 sm:grid-cols-3">
//               <div className="rounded-2xl border border-slate-100 bg-[#F8FAFC] p-3">
//                 <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
//                   Est. Total / Person
//                 </p>
//                 <p className="mt-0.5 font-display text-base font-extrabold text-[#0866E9]">
//                   {formatCurrency(displayedMeta.totalBudget || 0)}
//                 </p>
//               </div>
//               <div className="rounded-2xl border border-slate-100 bg-[#F8FAFC] p-3">
//                 <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
//                   Total Group ({displayedGroupSize})
//                 </p>
//                 <p className="mt-0.5 font-display text-base font-extrabold text-[#102A50]">
//                   {formatCurrency((displayedMeta.totalBudget || 0) * displayedGroupSize)}
//                 </p>
//               </div>
//               <div className="rounded-2xl border border-slate-100 bg-[#F8FAFC] p-3">
//                 <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
//                   Per-Person Budget Cap
//                 </p>
//                 <p className="mt-0.5 font-display text-base font-extrabold text-[#102A50]">
//                   {formatCurrency(displayedMeta.perPersonBudget)}
//                 </p>
//               </div>
//             </div>
//           )}

//           {/* 5-Category Expense Breakdown */}
//           {displayedMeta.budgetBreakdown && (
//             <div className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-100 bg-[#F8FAFC] p-3 sm:grid-cols-5">
//               {[
//                 ['Accommodation', displayedMeta.budgetBreakdown.accommodation],
//                 ['Food', displayedMeta.budgetBreakdown.food],
//                 ['Transport', displayedMeta.budgetBreakdown.transport],
//                 ['Activities', displayedMeta.budgetBreakdown.activities],
//                 ['Other', displayedMeta.budgetBreakdown.miscellaneous],
//               ].map(([label, amount]) => (
//                 <div key={label} className="min-w-0">
//                   <p className="truncate text-[10px] font-semibold uppercase tracking-wide text-slate-400">
//                     {label}
//                   </p>
//                   <p className="mt-0.5 text-xs font-bold text-[#102A50]">
//                     {formatCurrency(amount || 0)}
//                   </p>
//                 </div>
//               ))}
//             </div>
//           )}

//           {/* Controls: Version Selector, Add Activity, Regenerate, Approve */}
//           <div className="flex flex-wrap items-center gap-2.5 border-t border-slate-100 pt-3">
//             {versionHistory.length > 0 && (
//               <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
//                 <span className="sr-only">Itinerary version</span>
//                 <select
//                   value={selectedArchive ? String(selectedArchive.version) : 'current'}
//                   onChange={(event) => {
//                     setSelectedVersion(event.target.value);
//                     setSelectedDay(1);
//                   }}
//                   className="max-w-52 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:border-[#0866E9] focus:outline-none"
//                 >
//                   <option value="current">Current itinerary</option>
//                   {versionHistory.slice().reverse().map((version) => (
//                     <option key={version.version} value={String(version.version)}>
//                       Version {version.version} · {version.status} · {formatDate(version.savedAt)}
//                     </option>
//                   ))}
//                 </select>
//               </label>
//             )}
//             {!isReadOnly && itinerary.length > 0 && !viewingArchive && itineraryStatus !== 'Finalized' && (
//               <Button
//                 variant="outline"
//                 size="sm"
//                 iconLeft={<Plus className="h-4 w-4" />}
//                 onClick={() => {
//                   setForm((prev) => ({ ...prev, day: activeDay?.day || 1 }));
//                   setAddModalOpen(true);
//                 }}
//               >
//                 Add Activity
//               </Button>
//             )}
//             {!isReadOnly && itinerary.length > 0 && !viewingArchive && (
//               <Button
//                 variant="outline"
//                 size="sm"
//                 disabled={impactLoading}
//                 onClick={handleOpenWeatherImpact}
//                 iconLeft={
//                   impactLoading ? (
//                     <Loader2 className="h-4 w-4 animate-spin" />
//                   ) : (
//                     <CloudSun className="h-4 w-4 text-[#0866E9]" />
//                   )
//                 }
//               >
//                 Check Weather Impact
//               </Button>
//             )}
//             {!isReadOnly && itinerary.length > 0 && !viewingArchive && itineraryStatus !== 'Finalized' && (
//               <Button
//                 variant="secondary"
//                 size="sm"
//                 disabled={replanLoading}
//                 onClick={handleOpenReplan}
//                 iconLeft={
//                   replanLoading ? (
//                     <Loader2 className="h-4 w-4 animate-spin" />
//                   ) : (
//                     <RefreshCw className="h-4 w-4" />
//                   )
//                 }
//               >
//                 Replan Itinerary
//               </Button>
//             )}
//             {!isReadOnly && isCreator && !viewingArchive && itineraryStatus !== 'Finalized' && (
//               <Button
//                 size="sm"
//                 disabled={generating || loadingReview}
//                 onClick={handleGenerateAI}
//                 iconLeft={
//                   generating || loadingReview ? (
//                     <Loader2 className="h-4 w-4 animate-spin" />
//                   ) : (
//                     <Sparkles className="h-4 w-4" />
//                   )
//                 }
//               >
//                 {generating
//                   ? 'Researching Places...'
//                   : loadingReview
//                   ? 'Refreshing Preferences...'
//                   : itinerary.length
//                   ? 'Regenerate for Group'
//                   : 'Generate Itinerary'}
//               </Button>
//             )}
//             {!isReadOnly && isCreator && !viewingArchive && itineraryStatus === 'Finalized' && (
//               <Button
//                 variant="outline"
//                 size="sm"
//                 disabled={reopening}
//                 onClick={handleReopenFinalized}
//               >
//                 {reopening ? 'Reopening...' : 'Reopen Finalized Itinerary'}
//               </Button>
//             )}
//             {!isReadOnly && itinerary.length > 0 && !viewingArchive && itineraryStatus !== 'Finalized' && !hasApproved && (
//               <Button variant="outline" size="sm" disabled={approving} onClick={handleApprove}>
//                 {approving ? 'Saving approval...' : `Approve Itinerary (${approvalCount}/${acceptedCount})`}
//               </Button>
//             )}
//             {!isReadOnly && itinerary.length > 0 && !viewingArchive && itineraryStatus !== 'Finalized' && hasApproved && (
//               <span className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
//                 Approved ({approvalCount}/{acceptedCount})
//               </span>
//             )}
//           </div>

// <<<<<<< HEAD
//           {trip.weatherSummary && (
//             <p className="flex items-center gap-2 rounded-xl bg-[#F0F9FC] px-3.5 py-2 text-xs text-[#102A50]">
//               <CloudSun className="h-4 w-4 shrink-0 text-[#0866E9]" />
//               <span>{trip.weatherSummary}</span>
//             </p>
// =======
//         <div className="flex flex-wrap items-center gap-2.5">
//           {versionHistory.length > 0 && (
//             <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
//               <span className="sr-only">Itinerary version</span>
//               <select
//                 value={selectedArchive ? String(selectedArchive.version) : 'current'}
//                 onChange={(event) => {
//                   setSelectedVersion(event.target.value);
//                   setSelectedDay(1);
//                 }}
//                 className="max-w-48 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:border-[#0866E9] focus:outline-none"
//               >
//                 <option value="current">Current itinerary</option>
//                 {versionHistory.slice().reverse().map((version) => (
//                   <option key={version.version} value={String(version.version)}>
//                     Version {version.version} · {version.status} · {formatDate(version.savedAt)}
//                   </option>
//                 ))}
//               </select>
//             </label>
// >>>>>>> origin/wanderly-ui-redesign
//           )}

//           {displayedMeta.limitedAttractionsNotice && (
//             <div role="status" className="flex items-start gap-2 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs leading-relaxed text-sky-900">
//               <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
//               <span>{displayedMeta.limitedAttractionsNotice}</span>
//             </div>
//           )}

//           {itineraryNeedsGroupRefresh && !viewingArchive && (
//             <div role="status" className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-900">
//               {itineraryMeta.staleReason
//                 ? `${itineraryMeta.staleReason}. Regenerate for the group to recalculate places, routes, and budget with the latest trip details and member preferences.`
//                 : 'New accepted members or preference updates are available. This version still reflects the preferences listed above; the creator can regenerate for the group to include current preferences and group size. No preferences are assumed for members who have not submitted them.'}
//             </div>
//           )}

//           {viewingArchive && (
//             <div role="status" className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs leading-relaxed text-slate-600">
//               You are viewing a saved itinerary version. It is read only; switch to the current itinerary to add activities, approve, or regenerate.
//             </div>
//           )}
//       </section>

//       {/* DAY-WISE ITINERARY */}
//       {itinerary.length === 0 ? (
//         <EmptyState
//           icon={Sparkles}
//           title="No itinerary days yet"
//           description={isReadOnly ? 'No itinerary was saved for this completed trip.' : (trip.itineraryWarning || 'Generate a source-checked preliminary itinerary from the creator’s preferences. Group regeneration is available after members accept and submit preferences.')}
//           actionLabel={!isReadOnly && isCreator ? 'Generate Preliminary Itinerary' : undefined}
//           onAction={!isReadOnly && isCreator ? handleGenerateAI : undefined}
//         />
//       ) : (
//         <div className="grid gap-6 lg:grid-cols-12">
//           {/* Day Selector Sidebar */}
//           <div className="lg:col-span-3 flex lg:flex-col gap-2 overflow-x-auto no-scrollbar pb-1">
//             {displayedItinerary.map((day) => {
//               const isSelected = day.day === activeDay?.day;
//               const dayCost = Number(day.budgetBreakdown?.total) || day.activities.reduce((s, a) => s + (Number(a.cost) || 0), 0);
//               return (
//                 <button
//                   key={day.day}
//                   type="button"
//                   onClick={() => setSelectedDay(day.day)}
//                   className={`shrink-0 text-left rounded-2xl border p-4 transition-all min-w-[170px] lg:min-w-0 ${
//                     isSelected
//                       ? 'border-[#0866E9] bg-[#0866E9] text-white shadow-sm'
//                       : 'border-slate-100 bg-white text-[#102A50] hover:border-[#0866E9]/40'
//                   }`}
//                 >
//                   <div className="flex items-center justify-between gap-2">
//                     <span
//                       className={`text-xs font-bold uppercase tracking-wider ${
//                         isSelected ? 'text-[#AFCBF1]' : 'text-[#0866E9]'
//                       }`}
//                     >
//                       Day {day.day}
//                     </span>
//                     <span
//                       className={`text-[11px] font-medium ${
//                         isSelected ? 'text-white/80' : 'text-slate-400'
//                       }`}
//                     >
//                       ~{formatCurrency(dayCost)}
//                     </span>
//                   </div>
//                   <p className="mt-1 font-display text-sm font-bold line-clamp-1">
//                     {day.title.replace(/^Day \d+:\s*/, '')}
//                   </p>
//                   <p
//                     className={`mt-0.5 text-[11px] ${
//                       isSelected ? 'text-white/75' : 'text-slate-500'
//                     }`}
//                   >
//                     {formatDate(day.date)}
//                   </p>
//                 </button>
//               );
//             })}
//           </div>

//           {/* Active Day Full Timeline */}
//           <div className="lg:col-span-9 space-y-5 min-w-0">
//             {activeDay && (
//               <>
// <<<<<<< HEAD
//                 <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-gradient-to-r from-[#0866E9]/10 via-[#65B9D2]/10 to-white border border-[#0866E9]/15 px-5 py-4">
//                   <div className="min-w-0">
//                     <div className="flex flex-wrap items-center gap-2">
//                       <h4 className="font-display text-lg font-bold text-[#102A50]">
//                         {activeDay.title}
//                       </h4>
//                       <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-[#0866E9] border border-[#0866E9]/20">
//                         {formatDate(activeDay.date)}
//                       </span>
//                     </div>
//                     <p className="mt-1 text-xs text-slate-600 flex items-center gap-1.5">
//                       <Sparkles className="h-3.5 w-3.5 text-[#0866E9] shrink-0" />
//                       <span>{activeDay.paceNote ? `${activeDay.paceNote} · ` : ''}{activeDay.aiNote}</span>
// =======
//                 <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-[#0866E9]/10 via-[#AFCBF1]/10 to-white border border-[#0866E9]/15 px-5 py-4">
//                   <div>
//                     <h4 className="font-display text-base font-bold text-[#102A50]">
//                       Day {activeDay.day} — {activeDay.title}
//                     </h4>
//                     <p className="mt-0.5 text-xs text-slate-600 flex items-center gap-1.5">
//                       <Sparkles className="h-3.5 w-3.5 text-[#0866E9] shrink-0" />
//                       {activeDay.aiNote}
// >>>>>>> origin/wanderly-ui-redesign
//                     </p>
//                   </div>
//                   <div className="rounded-2xl bg-white px-4 py-2.5 border border-slate-200/80 text-right shrink-0">
//                     <span className="block text-[10px] uppercase tracking-wider text-slate-400">
//                       Est. Daily Cost
//                     </span>
// <<<<<<< HEAD
//                     <span className="font-display text-base font-extrabold text-[#0866E9]">
// =======
//                     <span className="font-display text-sm font-bold text-[#0866E9]">
// >>>>>>> origin/wanderly-ui-redesign
//                       {formatCurrency(dayEstimatedTotal)} / person
//                     </span>
//                   </div>
//                 </div>

//                 {activeDay.budgetBreakdown && (
//                   <div className="grid grid-cols-2 gap-3 rounded-2xl border border-slate-100 bg-white p-4 sm:grid-cols-5 shadow-soft">
//                     {[
//                       ['Accommodation', activeDay.budgetBreakdown.accommodation],
//                       ['Food', activeDay.budgetBreakdown.food],
//                       ['Transportation', activeDay.budgetBreakdown.transport],
//                       ['Activities', activeDay.budgetBreakdown.activities],
//                       ['Other', activeDay.budgetBreakdown.miscellaneous],
//                     ].map(([label, amount]) => (
//                       <div key={label}>
//                         <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
// <<<<<<< HEAD
//                         <p className="mt-1 text-sm font-bold text-[#102A50]">{formatCurrency(amount || 0)}</p>
// =======
//                         <p className="mt-1 text-xs font-bold text-[#102A50]">{formatCurrency(amount || 0)}</p>
// >>>>>>> origin/wanderly-ui-redesign
//                       </div>
//                     ))}
//                   </div>
//                 )}

//                 {activeDay.mealBreaks?.length > 0 && (
//                   <div className="grid gap-2.5 sm:grid-cols-3">
//                     {activeDay.mealBreaks.map((brk) => (
//                       <div
//                         key={brk.meal}
//                         className="flex items-start gap-2.5 rounded-2xl border border-[#FFAA5C]/25 bg-[#FFF9F2] px-3.5 py-2.5"
//                       >
// <<<<<<< HEAD
//                         <Utensils className="mt-0.5 h-4 w-4 shrink-0 text-[#C96B16]" />
//                         <div className="min-w-0">
//                           <p className="text-xs font-bold text-[#102A50]">
//                             {brk.meal} · <span className="font-semibold text-[#C96B16]">{brk.timeWindow}</span>
//                           </p>
//                           <p className="mt-0.5 text-[11px] text-slate-600 line-clamp-2">{brk.note}</p>
// =======
//                         <div className="sm:w-52 h-44 sm:h-auto shrink-0 overflow-hidden">
//                           <SmartImage
//                             src={activity.image}
//                             alt={activity.title}
//                             fallbackLabel={activity.location}
//                             className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
//                           />
//                         </div>
//                         <div className="flex flex-1 flex-col justify-between p-5">
//                           <div>
//                             <div className="flex flex-wrap items-center justify-between gap-2">
//                               <span
//                                 className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${slotCfg.badge}`}
//                               >
//                                 <SlotIcon className="h-3.5 w-3.5" />
//                                 {activity.slot}
//                               </span>
//                               {activity.aiRecommended && (
//                                 <span className="inline-flex items-center gap-1 rounded-full bg-[#0866E9]/10 px-2.5 py-1 text-[11px] font-semibold text-[#0866E9]">
//                                   <Sparkles className="h-3 w-3" />
//                                   AI Recommended
//                                 </span>
//                               )}
//                             </div>

//                             <h5 className="mt-3 font-display text-base font-bold text-[#102A50]">
//                               {activity.title}
//                             </h5>
//                             <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-slate-500">
//                               <MapPin className="h-3.5 w-3.5 text-[#0866E9]" />
//                               {activity.location}
//                             </p>
//                             {activity.description && (
//                               <p className="mt-2 text-sm leading-relaxed text-slate-600">{activity.description}</p>
//                             )}
//                           </div>

//                           <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
//                             <span className="inline-flex items-center gap-1.5 text-slate-500">
//                               <Clock className="h-3.5 w-3.5 text-[#AFCBF1]" />
//                               {activity.duration}
//                             </span>
//                             {activity.travelTimeMinutes > 0 && (
//                               <span className="text-xs text-slate-500">
//                                 Est. ~{activity.travelTimeMinutes < 60
//                                   ? `${activity.travelTimeMinutes} min`
//                                   : `${Math.floor(activity.travelTimeMinutes / 60)} hr ${activity.travelTimeMinutes % 60} min`}
//                                 {activity.travelDistanceKm > 0 ? ` (${activity.travelDistanceKm} km)` : ''}
//                                 {` from ${activity.travelFrom || 'previous stop'}`}
//                                 {' · '}
//                                 {activity.travelEstimateSource === 'geographic' ? 'geographic estimate, no live traffic' : 'routing estimate, no live traffic'}
//                               </span>
//                             )}
//                             <span className="font-display text-sm font-bold text-[#102A50]">
//                               Est. {formatCurrency(activity.cost)}
//                               <span className="font-sans text-xs font-normal text-slate-400">
//                                 {' '}
//                                 / person
//                               </span>
//                             </span>
//                             {activity.sourceUrl && (
//                               <a href={activity.sourceUrl} target="_blank" rel="noreferrer" className="text-xs font-semibold text-[#0866E9] hover:underline">
//                                 OpenStreetMap source
//                               </a>
//                             )}
//                           </div>
// >>>>>>> origin/wanderly-ui-redesign
//                         </div>
//                       </div>
//                     ))}
//                   </div>
//                 )}

//                 {/* Daily Route Map showing attractions in visiting order */}
//                 <DailyRouteMap day={activeDay} />

//                 {/* Redesigned Attraction Cards */}
//                 <div className="space-y-4">
//                   {activeDay.activities.map((activity, idx) => (
//                     <ItineraryActivityCard
//                       key={activity.id}
//                       activity={activity}
//                       stopNumber={idx + 1}
//                     />
//                   ))}
//                 </div>

//                 {activeDay.foodRecommendations?.length > 0 && (
// <<<<<<< HEAD
//                   <section className="rounded-3xl border border-[#FFAA5C]/30 bg-[#FFF9F2] p-4 sm:p-5">
//                     <h5 className="font-display text-sm font-bold text-[#102A50]">
//                       Verified Food &amp; Dining Picks
//                     </h5>
//                     <div className="mt-3 grid gap-3 sm:grid-cols-2">
//                       {activeDay.foodRecommendations.map((food) => (
//                         <div key={food.sourceId || food.name} className="rounded-2xl border border-white bg-white p-4 shadow-soft">
//                           <div className="flex flex-wrap items-center justify-between gap-2">
//                             <p className="text-sm font-bold text-[#102A50]">{food.name}</p>
//                             {food.cuisine && (
//                               <span className="rounded-full bg-[#FFAA5C]/20 px-2.5 py-0.5 text-[10px] font-semibold text-[#C96B16]">
//                                 {food.cuisine}
//                               </span>
//                             )}
//                           </div>
//                           <p className="mt-1 text-xs text-slate-500">{food.location}</p>
//                           {food.openingHours && (
//                             <p className="mt-1 text-[11px] text-slate-400">
//                               Hours: {food.openingHours}
//                             </p>
//                           )}
//                           {food.recommendation && (
//                             <p className="mt-2 text-xs leading-relaxed text-slate-600">
//                               {food.recommendation}
//                             </p>
//                           )}
//                           {food.sourceUrl && (
//                             <a
//                               href={food.sourceUrl}
//                               target="_blank"
//                               rel="noreferrer"
//                               className="mt-2 inline-block text-xs font-semibold text-[#0866E9] hover:underline"
//                             >
//                               OpenStreetMap source
//                             </a>
//                           )}
// =======
//                   <section className="rounded-2xl border border-[#AFCBF1]/30 bg-[#FFF9F2] p-4 sm:p-5">
//                     <h5 className="font-display text-sm font-bold text-[#102A50]">Food recommendations</h5>
//                     <div className="mt-3 grid gap-3 sm:grid-cols-2">
//                       {activeDay.foodRecommendations.map((food) => (
//                         <div key={food.sourceId || food.name} className="rounded-xl border border-white bg-white p-3.5">
//                           <p className="text-sm font-semibold text-[#102A50]">{food.name}</p>
//                           <p className="mt-1 text-xs text-slate-500">{food.location}</p>
//                           {food.recommendation && <p className="mt-2 text-xs leading-relaxed text-slate-600">{food.recommendation}</p>}
//                           {food.sourceUrl && <a href={food.sourceUrl} target="_blank" rel="noreferrer" className="mt-2 inline-block text-xs font-semibold text-[#0866E9] hover:underline">OpenStreetMap source</a>}
// >>>>>>> origin/wanderly-ui-redesign
//                         </div>
//                       ))}
//                     </div>
//                   </section>
//                 )}

//                 <p className="text-[11px] leading-relaxed text-slate-400">
//                   Costs are estimates, not live prices. Place names, opening hours, and locations: OpenStreetMap contributors. Attraction photographs: Wikimedia Commons / Wikipedia with verified attribution. Travel times and distances are routing or geographic estimates and do not reflect live traffic conditions.
//                 </p>
//               </>
//             )}
//           </div>
//         </div>
//       )}

//       <Modal
//         isOpen={reviewOpen}
//         onClose={() => setReviewOpen(false)}
//         title="Review group preferences"
//         subtitle="This generation uses preferences already submitted by accepted trip members."
//       >
//         <div className="space-y-4">
//           <div className="rounded-2xl border border-[#0866E9]/15 bg-[#0866E9]/5 p-4 text-sm text-[#64748B]">
//             <p className="font-semibold text-[#102A50]">
//               {previewPreferences.submittedCount} of {previewAcceptedCount} accepted members’ preferences will be considered.
//             </p>
//             <p className="mt-1 text-xs leading-relaxed">
//               The plan uses the lowest submitted per-person budget to stay within every considered member’s limit. Invited people who have not accepted are excluded from group size and expenses.
//             </p>
//           </div>
//           <div className="max-h-64 space-y-2 overflow-y-auto">
//             {previewPreferences.members.map((member) => (
//               <div key={member.userId} className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 bg-white p-3">
//                 <div className="min-w-0">
//                   <p className="truncate text-sm font-semibold text-[#102A50]">{member.name}{String(member.userId) === currentUserId ? ' (you)' : ''}</p>
//                   {member.submitted ? (
//                     <>
//                       <p className="mt-1 text-xs text-slate-500">{formatCurrency(member.budget)} / person · {member.travelVibe} · {(member.interests || []).join(', ')}</p>
//                       {(member.foodPreferences?.length > 0 || member.accommodationPreferences?.length > 0 || member.activityPreferences?.length > 0) && (
//                         <p className="mt-1 text-[11px] text-slate-400">
//                           {[
//                             member.foodPreferences?.length ? `Food: ${member.foodPreferences.join(', ')}` : '',
//                             member.accommodationPreferences?.length ? `Stay: ${member.accommodationPreferences.join(', ')}` : '',
//                             member.activityPreferences?.length ? `Activities: ${member.activityPreferences.join(', ')}` : '',
//                           ].filter(Boolean).join(' · ')}
//                         </p>
//                       )}
//                     </>
//                   ) : (
//                     <p className="mt-1 text-xs text-slate-500">No preferences submitted; none will be assumed.</p>
//                   )}
//                 </div>
//                 <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ${member.submitted ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
//                   {member.submitted ? 'Included' : 'Waiting'}
//                 </span>
//               </div>
//             ))}
//           </div>
//           {previewProtected && (
//             <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">
//               The current itinerary has group edits, votes, or approvals. Confirming will keep it in version history before generating a new version.
//             </p>
//           )}
//           {generating && (
//             <p role="status" className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
//               Research and itinerary generation continue if you close this dialog.
//             </p>
//           )}
//           <div className="flex flex-wrap justify-end gap-2 pt-1">
//             <Button variant="ghost" onClick={() => setReviewOpen(false)}>Cancel</Button>
//             <Button disabled={generating || reviewTrip.itineraryMeta?.status === 'Finalized'} onClick={handleConfirmGenerate} iconLeft={generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}>
//               {generating ? 'Researching places…' : previewProtected ? 'Archive & Regenerate' : 'Regenerate for Group'}
//             </Button>
//           </div>
//         </div>
//       </Modal>

//       {/* Add Activity Modal */}
//       <Modal
//         isOpen={addModalOpen}
//         onClose={() => setAddModalOpen(false)}
//         title="Add Itinerary Activity"
//         subtitle="Add a custom stop to any day of your trip"
//       >
//         <form onSubmit={handleAddActivity} className="space-y-4">
//           <div className="grid grid-cols-2 gap-3">
//             <div>
//               <label className="block text-xs font-semibold text-[#102A50] mb-1">Day</label>
//               <select
//                 value={form.day}
//                 onChange={(e) => setForm({ ...form, day: Number(e.target.value) })}
//                 className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-[#0866E9] focus:outline-none"
//               >
//                 {displayedItinerary.map((d) => (
//                   <option key={d.day} value={d.day}>
//                     Day {d.day}
//                   </option>
//                 ))}
//               </select>
//             </div>
//             <div>
//               <label className="block text-xs font-semibold text-[#102A50] mb-1">Time Slot</label>
//               <select
//                 value={form.slot}
//                 onChange={(e) => setForm({ ...form, slot: e.target.value })}
//                 className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-[#0866E9] focus:outline-none"
//               >
//                 <option value="Morning">Morning</option>
//                 <option value="Afternoon">Afternoon</option>
//                 <option value="Evening">Evening</option>
//               </select>
//             </div>
//           </div>

//           <div>
//             <label className="block text-xs font-semibold text-[#102A50] mb-1">
//               Activity Title
//             </label>
//             <input
//               type="text"
//               value={form.title}
//               onChange={(e) => {
//                 setForm({ ...form, title: e.target.value });
//                 setFormError('');
//               }}
//               placeholder="e.g., Sunset Kayak Tour"
//               className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#0866E9] focus:outline-none"
//             />
//           </div>

//           <div>
//             <label className="block text-xs font-semibold text-[#102A50] mb-1">Location</label>
//             <input
//               type="text"
//               value={form.location}
//               onChange={(e) => {
//                 setForm({ ...form, location: e.target.value });
//                 setFormError('');
//               }}
//               placeholder="e.g., Harbor Pier 4"
//               className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#0866E9] focus:outline-none"
//             />
//           </div>

//           <div>
//             <label className="block text-xs font-semibold text-[#102A50] mb-1">Description (optional)</label>
//             <textarea
//               rows={2}
//               value={form.description}
//               onChange={(e) => setForm({ ...form, description: e.target.value })}
//               placeholder="What does the group plan to do here?"
//               className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#0866E9] focus:outline-none"
//             />
//           </div>

//           <div className="grid grid-cols-2 gap-3">
//             <div>
//               <label className="block text-xs font-semibold text-[#102A50] mb-1">
//                 Est. Cost (₹ / person)
//               </label>
//               <input
//                 type="number"
//                 min="0"
//                 step="1"
//                 value={form.cost}
//                 onChange={(e) => setForm({ ...form, cost: e.target.value })}
//                 className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#0866E9] focus:outline-none"
//               />
//             </div>
//             <div>
//               <label className="block text-xs font-semibold text-[#102A50] mb-1">Duration (minutes)</label>
//               <input
//                 type="number"
//                 min="15"
//                 max="600"
//                 value={form.visitDurationMinutes}
//                 onChange={(e) => setForm({ ...form, visitDurationMinutes: e.target.value })}
//                 className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#0866E9] focus:outline-none"
//               />
//             </div>
//           </div>

//           {formError && <p className="text-xs text-rose-600">{formError}</p>}

//           <div className="flex justify-end gap-2 pt-2">
//             <Button variant="ghost" onClick={() => setAddModalOpen(false)}>
//               Cancel
//             </Button>
//             <Button type="submit" disabled={savingActivity}>{savingActivity ? 'Saving...' : 'Add Stop'}</Button>
//           </div>
//         </form>
//       </Modal>

//       <WeatherImpactModal
//         isOpen={impactOpen}
//         onClose={handleCloseWeatherImpact}
//         trip={trip}
//         loading={impactLoading}
//         error={impactError}
//         impactData={impactData}
//         isFinalized={itineraryStatus === 'Finalized'}
//         onRetry={handleOpenWeatherImpact}
//         onProceedToReplan={handleProceedToReplanFromImpact}
//       />

//       <ItineraryReplanModal
//         isOpen={replanOpen}
//         onClose={handleCloseReplan}
//         trip={trip}
//         loading={replanLoading}
//         error={replanError}
//         replanData={replanData}
//         applying={applyingReplan}
//         onRetry={handleOpenReplan}
//         onAcceptChanges={handleAcceptReplan}
//         onKeepOriginal={handleKeepOriginal}
//       />
//     </div>
//   );
// }
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Sparkles,
  Plus,
  Loader2,
  Bot,
  Utensils,
  CloudSun,
  Info,
  RefreshCw,
  Download,
  MapPin,
  Route,
  Wallet,
  Receipt,
  Calendar,
} from 'lucide-react';
import Button from '../../components/Button';
import Modal from '../../components/Modal';
import EmptyState from '../../components/EmptyState';
import SmartImage from '../../components/SmartImage';
import { useTrips } from '../../context/TripContext';
import { useToast } from '../../context/ToastContext';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { getGroupPreferences } from '../../utils/preferences';
import { useAuth } from '../../context/AuthContext';
import DailyRouteMap from './DailyRouteMap';
import ItineraryActivityCard from './ItineraryActivityCard';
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
  const [selectedDay, setSelectedDay] = useState(trip.itinerary?.[0]?.day || 1);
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

  const activeDayBreakdown = activeDay?.budgetBreakdown || null;
  const activeDayFood = Number(activeDayBreakdown?.food) || 0;
  const activeDayTransport = Number(activeDayBreakdown?.transport) || 0;
  const activeDayActivities = activeDayBreakdown
    ? Number(activeDayBreakdown.activities) || 0
    : (activeDay?.activities || []).reduce((sum, activity) => sum + (Number(activity.cost) || 0), 0);
  const activeDayMisc = Number(activeDayBreakdown?.miscellaneous) || 0;
  const dayEstimatedTotal = activeDayBreakdown
    ? activeDayFood + activeDayTransport + activeDayActivities + activeDayMisc
    : activeDayActivities;
  const summaryBreakdown = displayedMeta.budgetBreakdown
    ? {
        food: Number(displayedMeta.budgetBreakdown.food) || 0,
        transport: Number(displayedMeta.budgetBreakdown.transport) || 0,
        activities: Number(displayedMeta.budgetBreakdown.activities) || 0,
        miscellaneous: Number(displayedMeta.budgetBreakdown.miscellaneous) || 0,
      }
    : null;
  const summaryEstimatedTotal = summaryBreakdown
    ? summaryBreakdown.food +
      summaryBreakdown.transport +
      summaryBreakdown.activities +
      summaryBreakdown.miscellaneous
    : Math.max(0, Number(displayedMeta.totalBudget || 0));
  const activeDayStopsCount = (activeDay?.activities || []).length;
  const activeDayDistanceKm = (activeDay?.activities || []).reduce(
    (sum, activity) => sum + (Number(activity.travelDistanceKm) || 0),
    0
  );
  const activeDayBannerImage =
    activeDay?.activities?.find((activity) => activity.image)?.image || trip.coverImage;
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

  return (
    <div className="space-y-6">
      {/* AI-Powered Day-Wise Itinerary Summary */}
      <section className="min-w-0 space-y-4 rounded-3xl border border-slate-100 bg-white p-5 sm:p-6 shadow-soft">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex min-w-0 flex-1 items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0866E9] to-[#65B9D2] text-white">
                <Bot className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-lg font-bold text-[#102A50]">
                    AI-Powered Day-Wise Itinerary
                  </h3>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      displayedMeta.status === 'Finalized'
                        ? 'bg-emerald-50 text-emerald-700'
                        : displayedMeta.status === 'Group Personalized'
                        ? 'bg-[#0866E9]/10 text-[#0866E9]'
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

            {displayedItinerary.length > 0 && (
              <div className="flex shrink-0 flex-col gap-1.5 sm:items-end">
                <Button
                  variant="blue"
                  size="sm"
                  className="w-full shadow-sm sm:w-auto"
                  disabled={downloadingPdf}
                  onClick={handleDownloadPdf}
                  iconLeft={
                    downloadingPdf ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Download className="h-4 w-4" />
                    )
                  }
                >
                  {downloadingPdf ? 'Preparing PDF...' : 'Download itinerary PDF'}
                </Button>
                <p className="text-[10px] text-slate-500">
                  Save a shareable copy of this itinerary.
                </p>
              </div>
            )}
          </div>

          {/* Budget & Cost Summary Cards */}
          {displayedMeta.perPersonBudget > 0 && (
            <div className="grid gap-2.5 sm:grid-cols-3">
              <div className="rounded-2xl border border-slate-100 bg-[#F8FAFC] p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  Est. Total / Person
                </p>
                <p className="mt-0.5 font-display text-base font-extrabold text-[#0866E9]">
                  {formatCurrency(summaryEstimatedTotal)}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-100 bg-[#F8FAFC] p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  Total Group ({displayedGroupSize})
                </p>
                <p className="mt-0.5 font-display text-base font-extrabold text-[#102A50]">
                  {formatCurrency(summaryEstimatedTotal * displayedGroupSize)}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-100 bg-[#F8FAFC] p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  Per-Person Budget Cap
                </p>
                <p className="mt-0.5 font-display text-base font-extrabold text-[#102A50]">
                  {formatCurrency(displayedMeta.perPersonBudget)}
                </p>
              </div>
            </div>
          )}

          {/* 4-Category Expense Breakdown */}
          {summaryBreakdown && (
            <div className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-100 bg-[#F8FAFC] p-3 sm:grid-cols-4">
              {[
                ['Food', summaryBreakdown.food],
                ['Transport', summaryBreakdown.transport],
                ['Activities', summaryBreakdown.activities],
                ['Other', summaryBreakdown.miscellaneous],
              ].map(([label, amount]) => (
                <div key={label} className="min-w-0">
                  <p className="truncate text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                    {label}
                  </p>
                  <p className="mt-0.5 text-xs font-bold text-[#102A50]">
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
                  className="max-w-52 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:border-[#0866E9] focus:outline-none"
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
            {!isReadOnly && itinerary.length > 0 && !viewingArchive && itineraryStatus !== 'Finalized' && (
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
            {!isReadOnly && itinerary.length > 0 && !viewingArchive && (
              <Button
                variant="outline"
                size="sm"
                disabled={impactLoading}
                onClick={handleOpenWeatherImpact}
                iconLeft={
                  impactLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CloudSun className="h-4 w-4 text-[#0866E9]" />
                  )
                }
              >
                Check Weather Impact
              </Button>
            )}
            {!isReadOnly && itinerary.length > 0 && !viewingArchive && itineraryStatus !== 'Finalized' && (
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
            {!isReadOnly && isCreator && !viewingArchive && itineraryStatus !== 'Finalized' && (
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
            {!isReadOnly && isCreator && !viewingArchive && itineraryStatus === 'Finalized' && (
              <Button
                variant="outline"
                size="sm"
                disabled={reopening}
                onClick={handleReopenFinalized}
              >
                {reopening ? 'Reopening...' : 'Reopen Finalized Itinerary'}
              </Button>
            )}
            {!isReadOnly && itinerary.length > 0 && !viewingArchive && itineraryStatus !== 'Finalized' && !hasApproved && (
              <Button variant="outline" size="sm" disabled={approving} onClick={handleApprove}>
                {approving ? 'Saving approval...' : `Approve Itinerary (${approvalCount}/${acceptedCount})`}
              </Button>
            )}
            {!isReadOnly && itinerary.length > 0 && !viewingArchive && itineraryStatus !== 'Finalized' && hasApproved && (
              <span className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
                Approved ({approvalCount}/{acceptedCount})
              </span>
            )}
          </div>

          {trip.weatherSummary && (
            <p className="flex items-center gap-2 rounded-xl bg-[#F0F9FC] px-3.5 py-2 text-xs text-[#102A50]">
              <CloudSun className="h-4 w-4 shrink-0 text-[#0866E9]" />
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

      {/* DAY-WISE ITINERARY */}
      {itinerary.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title="No itinerary days yet"
          description={isReadOnly ? 'No itinerary was saved for this completed trip.' : (trip.itineraryWarning || 'Generate a source-checked preliminary itinerary from the creator’s preferences. Group regeneration is available after members accept and submit preferences.')}
          actionLabel={!isReadOnly && isCreator ? 'Generate Preliminary Itinerary' : undefined}
          onAction={!isReadOnly && isCreator ? handleGenerateAI : undefined}
        />
      ) : (
        <div className="space-y-4">
          {/* Compact Pill Day-Wise Selector */}
          <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
            {displayedItinerary.map((day) => {
              const isSelected = day.day === activeDay?.day;
              const dayCost = day.budgetBreakdown
                ? (Number(day.budgetBreakdown.food) || 0) +
                  (Number(day.budgetBreakdown.transport) || 0) +
                  (Number(day.budgetBreakdown.activities) || 0) +
                  (Number(day.budgetBreakdown.miscellaneous) || 0)
                : (day.activities || []).reduce((s, a) => s + (Number(a.cost) || 0), 0);
              const shortDate = formatDate(day.date).replace(/,\s*\d{4}$/, '');
              const shortTitle = (day.title || `Day ${day.day}`).replace(/^Day \d+:\s*/, '');
              return (
                <button
                  key={day.day}
                  type="button"
                  onClick={() => {
                    setSelectedDay(day.day);
                    setSelectedActivityId('');
                  }}
                  className={`shrink-0 rounded-xl border px-4 py-2 text-left transition-all ${
                    isSelected
                      ? 'border-[#0866E9] bg-[#0866E9] text-white shadow-[0_6px_16px_-6px_rgba(20,125,120,0.55)]'
                      : 'border-[#E5E7EB] bg-white text-[#1F2937] hover:border-[#0866E9]/45'
                  }`}
                >
                  <span
                    className={`block whitespace-nowrap text-[10.5px] font-bold uppercase tracking-wide ${
                      isSelected ? 'text-white' : 'text-[#1F2937]'
                    }`}
                  >
                    Day {day.day}{shortDate ? ` · ${shortDate}` : ''}
                  </span>
                  <span
                    className={`block max-w-[175px] truncate text-[10.5px] ${
                      isSelected ? 'text-white/90' : 'text-[#6B7280]'
                    }`}
                  >
                    {shortTitle}
                    {dayCost > 0 && isSelected ? ` · ${formatCurrency(dayCost)}` : ''}
                  </span>
                </button>
              );
            })}
          </div>

          {activeDay && (
            /* Main 67% / 33% Two-Column Layout starting AT THE TOP (banner + timeline left, expenses + tall map right) */
            <div className="grid gap-5 lg:grid-cols-12 lg:items-start">
              {/* LEFT COLUMN (~67%): Scenic Banner + Vertical Timestamp Timeline */}
              <div className="min-w-0 space-y-4 lg:col-span-8">
                {/* Compact Wide Scenic Destination Banner */}
                <section className="relative overflow-hidden rounded-2xl bg-[#075BD8] text-white shadow-sm">
                  <div className="absolute inset-0">
                    <SmartImage
                      src={activeDayBannerImage}
                      alt={activeDay.title || trip.destination}
                      fallbackLabel={trip.destination}
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(15,23,42,0.18)_0%,rgba(15,23,42,0.72)_100%)]" />
                  </div>

                  <div className="relative z-10 flex min-h-[156px] flex-col justify-end p-5 sm:min-h-[172px]">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <h4 className="font-display text-lg font-extrabold leading-tight sm:text-xl">
                        Day {activeDay.day}: {(activeDay.title || `Day ${activeDay.day}`).replace(/^Day \d+:\s*/, '')}
                      </h4>
                      <span className="text-xs font-medium text-white/85">
                        · {formatDate(activeDay.date)}
                      </span>
                    </div>
                    <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] font-medium">
                      <span className="inline-flex items-center gap-1 rounded-full bg-black/35 px-2.5 py-1 backdrop-blur-sm">
                        <Wallet className="h-3 w-3 text-teal-200" />
                        Est. Budget: {formatCurrency(dayEstimatedTotal)} / person
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-black/35 px-2.5 py-1 backdrop-blur-sm">
                        <MapPin className="h-3 w-3 text-teal-200" />
                        {activeDayStopsCount} Stop{activeDayStopsCount === 1 ? '' : 's'}
                        {activeDayDistanceKm > 0 ? ` · ${activeDayDistanceKm.toFixed(1)} km total` : ''}
                      </span>
                      {activeDay.paceNote && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-black/35 px-2.5 py-1 backdrop-blur-sm">
                          {activeDay.paceNote}
                        </span>
                      )}
                    </div>
                  </div>
                </section>

                {/* Vertical Timeline with Left Timestamp + Hollow Teal Ring Rail */}
                <div className="relative space-y-3.5">
                  {(activeDay.activities || []).map((activity, idx) => {
                    const isSelected = Boolean(selectedActivityId) && activity.id === selectedActivityId;
                    const isLast = idx === (activeDay.activities || []).length - 1;
                    const timeLabel = activity.startTime || activity.slot || `Stop ${idx + 1}`;
                    return (
                      <div key={activity.id} className="relative flex gap-3 sm:gap-4">
                        {/* Left Timestamp Column */}
                        <div className="hidden w-[62px] shrink-0 pt-3.5 text-right sm:block">
                          <span className="text-[11px] font-bold text-[#1F2937]">{timeLabel}</span>
                        </div>

                        {/* Vertical Rail + Hollow Teal Circle Marker */}
                        <div className="relative hidden w-4 shrink-0 flex-col items-center sm:flex">
                          {!isLast && (
                            <span
                              aria-hidden="true"
                              className="absolute bottom-[-18px] top-6 w-px bg-[#E5E7EB]"
                            />
                          )}
                          <button
                            type="button"
                            onClick={() => setSelectedActivityId(isSelected ? '' : activity.id)}
                            aria-label={`Focus stop ${idx + 1}: ${activity.title}`}
                            className={`relative z-10 mt-4 h-3 w-3 rounded-full border-2 transition-transform ${
                              isSelected
                                ? 'scale-125 border-[#075BD8] bg-[#0866E9]'
                                : 'border-[#0866E9] bg-white hover:scale-110'
                            }`}
                          />
                        </div>

                        {/* Activity Card */}
                        <div className="min-w-0 flex-1">
                          <ItineraryActivityCard
                            activity={activity}
                            stopNumber={idx + 1}
                            isSelected={isSelected}
                            onSelect={(id) => setSelectedActivityId(id === selectedActivityId ? '' : id)}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {activeDay.mealBreaks?.length > 0 && (
                  <div className="grid gap-2.5 sm:grid-cols-3">
                    {activeDay.mealBreaks.map((brk) => (
                      <div
                        key={brk.meal}
                        className="flex items-start gap-2.5 rounded-2xl border border-amber-200/70 bg-amber-50/70 px-3.5 py-2.5"
                      >
                        <Utensils className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#1F2937]">
                            {brk.meal} · <span className="font-semibold text-amber-700">{brk.timeWindow}</span>
                          </p>
                          <p className="mt-0.5 line-clamp-2 text-[11px] text-[#6B7280]">{brk.note}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {activeDay.foodRecommendations?.length > 0 && (
                  <section className="rounded-2xl border border-[#E5E7EB] bg-white p-4 sm:p-5 shadow-sm">
                    <h5 className="font-display text-sm font-bold text-[#1F2937]">
                      Verified Food &amp; Dining Picks
                    </h5>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      {activeDay.foodRecommendations.map((food) => (
                        <div key={food.sourceId || food.name} className="rounded-xl border border-[#E5E7EB] bg-[#F6F8FA] p-3.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-sm font-bold text-[#1F2937]">{food.name}</p>
                            {food.cuisine && (
                              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                                {food.cuisine}
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-xs text-[#6B7280]">{food.location}</p>
                          {food.openingHours && (
                            <p className="mt-1 text-[11px] text-[#6B7280]">Hours: {food.openingHours}</p>
                          )}
                          {food.recommendation && (
                            <p className="mt-1.5 text-xs leading-relaxed text-[#6B7280]">{food.recommendation}</p>
                          )}
                          {food.sourceUrl && (
                            <a
                              href={food.sourceUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="mt-2 inline-block text-xs font-semibold text-[#0866E9] hover:underline"
                            >
                              OpenStreetMap source
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                <p className="text-[11px] leading-relaxed text-[#6B7280]">
                  Costs are estimates, not live prices. Place names, opening hours, and locations: OpenStreetMap contributors. Attraction photographs: Wikimedia Commons / Wikipedia with verified attribution. Travel times and distances are routing or geographic estimates and do not reflect live traffic conditions.
                </p>
              </div>

              {/* RIGHT COLUMN (~33%): Compact Pill-Chip Expense Breakdown + Tall Interactive Map */}
              <aside className="min-w-0 space-y-4 lg:sticky lg:top-[132px] lg:col-span-4">
                <section className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <h5 className="font-display text-sm font-bold text-[#1F2937]">
                      Day {activeDay.day} Expenses &amp; Breakdown
                    </h5>
                    <span className="rounded-full bg-[#0866E9]/10 px-2 py-0.5 text-[10px] font-semibold text-[#0866E9]">
                      Estimated
                    </span>
                  </div>

                  {/* Pill-chip breakdown matching reference */}
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {[
                      ['Food', activeDayFood],
                      ['Transport', activeDayTransport],
                      ['Activities', activeDayActivities],
                      ['Other', activeDayMisc],
                    ].map(([label, amount]) => (
                      <span
                        key={label}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-[#F6F8FA] px-2.5 py-1.5 text-[11px] text-[#4B5563]"
                      >
                        <span>{label}:</span>
                        <strong className="font-bold text-[#1F2937]">{formatCurrency(amount)}</strong>
                      </span>
                    ))}
                    <span className="inline-flex items-center gap-1 rounded-lg border border-[#0866E9]/25 bg-[#0866E9]/10 px-2.5 py-1.5 text-[11px] font-bold text-[#075BD8]">
                      <Wallet className="h-3 w-3" />
                      <span>Total: {formatCurrency(dayEstimatedTotal)} / person</span>
                    </span>
                  </div>

                  <p className="mt-2.5 flex items-center justify-between border-t border-[#E5E7EB]/80 pt-2 text-[10.5px] text-[#6B7280]">
                    <span className="inline-flex items-center gap-1">
                      <Receipt className="h-3 w-3 text-[#0866E9]" />
                      Actual recorded (trip)
                    </span>
                    <strong className="text-[#1F2937]">
                      {actualRecordedTotal > 0
                        ? `${formatCurrency(actualRecordedTotal)} (~${formatCurrency(actualPerPerson)}/person)`
                        : '₹0 logged'}
                    </strong>
                  </p>
                </section>

                {/* Tall Interactive Daily Route Map */}
                <DailyRouteMap
                  day={activeDay}
                  selectedActivityId={selectedActivityId}
                  onSelectActivity={setSelectedActivityId}
                />
              </aside>
            </div>
          )}
        </div>
      )}

      <Modal
        isOpen={reviewOpen}
        onClose={() => setReviewOpen(false)}
        title="Review group preferences"
        subtitle="This generation uses preferences already submitted by accepted trip members."
      >
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#0866E9]/15 bg-[#0866E9]/5 p-4 text-sm text-[#42526E]">
            <p className="font-semibold text-[#102A50]">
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
                  <p className="truncate text-sm font-semibold text-[#102A50]">{member.name}{String(member.userId) === currentUserId ? ' (you)' : ''}</p>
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
              <label className="block text-xs font-semibold text-[#102A50] mb-1">Day</label>
              <select
                value={form.day}
                onChange={(e) => setForm({ ...form, day: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-[#0866E9] focus:outline-none"
              >
                {displayedItinerary.map((d) => (
                  <option key={d.day} value={d.day}>
                    Day {d.day}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A50] mb-1">Time Slot</label>
              <select
                value={form.slot}
                onChange={(e) => setForm({ ...form, slot: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-[#0866E9] focus:outline-none"
              >
                <option value="Morning">Morning</option>
                <option value="Afternoon">Afternoon</option>
                <option value="Evening">Evening</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#102A50] mb-1">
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
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#0866E9] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#102A50] mb-1">Location</label>
            <input
              type="text"
              value={form.location}
              onChange={(e) => {
                setForm({ ...form, location: e.target.value });
                setFormError('');
              }}
              placeholder="e.g., Harbor Pier 4"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#0866E9] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#102A50] mb-1">Description (optional)</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="What does the group plan to do here?"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#0866E9] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#102A50] mb-1">
                Est. Cost (₹ / person)
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={form.cost}
                onChange={(e) => setForm({ ...form, cost: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#0866E9] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A50] mb-1">Duration (minutes)</label>
              <input
                type="number"
                min="15"
                max="600"
                value={form.visitDurationMinutes}
                onChange={(e) => setForm({ ...form, visitDurationMinutes: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#0866E9] focus:outline-none"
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
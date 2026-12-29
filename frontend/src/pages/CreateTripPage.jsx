import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  MapPin,
  Calendar,
  Users,
  Mail,
  Plus,
  X,
  Wallet,
  Sparkles,
  Check,
  ArrowLeft,
  ArrowRight,
  RotateCw,
} from 'lucide-react';
import AppLayout from '../layouts/AppLayout';
import Button from '../components/Button';
import BudgetSelector, { MAX_BUDGET } from '../components/BudgetSelector';
import PlaceAutocompleteInput from '../components/PlaceAutocompleteInput';
import { POPULAR_DESTINATIONS, TRAVEL_INTERESTS, TRAVEL_VIBES } from '../data/mockData';
import { useTrips } from '../context/TripContext';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatDateRange, getUtcTodayIsoDate } from '../utils/formatters';
import { isValidGmailAddress, normalizeEmail } from '../utils/validators';
import { useAuth } from '../context/AuthContext';
import { tripService } from '../services/tripService';

const STEPS = [
  { id: 1, title: 'Basic Details', desc: 'Trip info & dates' },
  { id: 2, title: 'Invite Friends', desc: 'Build your crew' },
  { id: 3, title: 'Your Preferences', desc: 'Your budget & travel vibe' },
  { id: 4, title: 'Review & Create', desc: 'Confirm workspace' },
];

function addDaysToIsoDate(date, days) {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

export default function CreateTripPage() {
  const [searchParams] = useSearchParams();
  const initialDest = searchParams.get('destination') || '';
  const draftParamId = searchParams.get('draft') || '';
  const navigate = useNavigate();
  const { createTrip } = useTrips();
  const { showToast } = useToast();
  const { user } = useAuth();
  const draftStorageKey = `wanderly_trip_draft_${user?.id || 'guest'}`;
  const [savedDraft] = useState(() => {
    if (draftParamId) return null;
    try {
      const raw = user?.id ? sessionStorage.getItem(draftStorageKey) : null;
      const saved = raw ? JSON.parse(raw) : null;
      return saved?.draftTripId && saved?.formData ? saved : null;
    } catch {
      return null;
    }
  });
  const [initialDraftId] = useState(draftParamId || savedDraft?.draftTripId || '');

  const [step, setStep] = useState(draftParamId ? 1 : (savedDraft?.step || 1));
  const [emailInput, setEmailInput] = useState('');
  const [stepError, setStepError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [generationStatus, setGenerationStatus] = useState('');
  const [budgetRecommendation, setBudgetRecommendation] = useState(null);
  const [hasGenerationFailed, setHasGenerationFailed] = useState(false);
  const [isInviting, setIsInviting] = useState(false);
  const [draftTripId, setDraftTripId] = useState(draftParamId || savedDraft?.draftTripId || '');
  const [invitationStatuses, setInvitationStatuses] = useState([]);
  const submissionLockRef = useRef(false);
  const submissionIdRef = useRef(0);
  const generationControllerRef = useRef(null);
  const todayIso = getUtcTodayIsoDate();

  const defaultFormData = {
    name: initialDest ? `${initialDest.split(',')[0]} Group Escape` : '',
    destination: initialDest,
    startingLocation: '',
    startDate: todayIso,
    endDate: addDaysToIsoDate(todayIso, 5),
    memberCount: 4,
    invitedEmails: [],
    budgetPerPerson: 8000,
    vibe: 'Food and Culture',
    interests: ['Street Food', 'Photography', 'Local Markets'],
  };
  const [formData, setFormData] = useState(savedDraft?.formData || defaultFormData);

  useEffect(() => () => generationControllerRef.current?.abort(), []);

  useEffect(() => {
    if (!initialDraftId) return undefined;
    let cancelled = false;
    tripService.getTripById(initialDraftId)
      .then((trip) => {
        if (cancelled) return;
        if (trip.status !== 'Draft' || ['pending', 'running', 'failed'].includes(trip.generation?.status)) {
          sessionStorage.removeItem(draftStorageKey);
          showToast('Your trip was already submitted. Opening it now.');
          navigate(`/trips/${trip.id}`, { replace: true });
          return;
        }
        const invitations = trip.invitations || [];
        setInvitationStatuses(invitations);
        setFormData((previous) => ({
          ...previous,
          name: trip.name,
          destination: trip.destination,
          startingLocation: trip.startingLocation || '',
          startDate: trip.startDate,
          endDate: trip.endDate,
          memberCount: trip.expectedMembers,
          invitedEmails: invitations.map((invitation) => invitation.email),
          budgetPerPerson: trip.budgetPerPerson || previous.budgetPerPerson,
          vibe: trip.vibe || previous.vibe,
          interests: Array.isArray(trip.interests) && trip.interests.length > 0
            ? trip.interests
            : previous.interests,
        }));
        setStep((previous) => (draftParamId ? 1 : Math.max(2, previous)));
      })
      .catch(() => {
        if (cancelled) return;
        sessionStorage.removeItem(draftStorageKey);
        setDraftTripId('');
        setInvitationStatuses([]);
        setFormData(defaultFormData);
        setStep(1);
        setStepError('Your saved trip draft expired or is no longer available. Start again.');
      });
    return () => { cancelled = true; };
  }, [initialDraftId]);

  useEffect(() => {
    if (!user?.id) return;
    try {
      if (!draftTripId) {
        sessionStorage.removeItem(draftStorageKey);
        return;
      }
      sessionStorage.setItem(draftStorageKey, JSON.stringify({ draftTripId, formData, step }));
    } catch {
      // Draft persistence is a convenience; the database remains authoritative.
    }
  }, [draftStorageKey, draftTripId, formData, step, user?.id]);

  const selectedVibes = Array.isArray(formData.vibe)
    ? formData.vibe
    : String(formData.vibe || '')
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);

  const toggleVibe = (vibe) => {
    setFormData((prev) => {
      const current = Array.isArray(prev.vibe)
        ? prev.vibe
        : String(prev.vibe || '')
            .split(',')
            .map((item) => item.trim())
            .filter(Boolean);
      const exists = current.includes(vibe);
      const next = exists ? current.filter((item) => item !== vibe) : [...current, vibe];
      return { ...prev, vibe: next.join(', ') };
    });
  };

  const validateCurrentStep = () => {
    if (step === 1) {
      if (!formData.name.trim()) {
        setStepError('Please enter a trip name.');
        return false;
      }
      if (!formData.destination.trim()) {
        setStepError('Please choose or type a destination.');
        return false;
      }
      if (!(formData.startingLocation || '').trim()) {
        setStepError('Please enter your starting location.');
        return false;
      }
      if (!formData.startDate || !formData.endDate) {
        setStepError('Please select both starting and ending dates.');
        return false;
      }
      if (formData.startDate < todayIso) {
        setStepError('Starting date cannot be in the past. Choose today or a future date.');
        return false;
      }
      if (formData.endDate < formData.startDate) {
        setStepError('Ending date cannot be earlier than starting date.');
        return false;
      }
      if (Number(formData.memberCount) < 1) {
        setStepError('Number of members must be at least 1.');
        return false;
      }
    }
    if (step === 3) {
      const budget = Number(formData.budgetPerPerson);
      if (!Number.isSafeInteger(budget) || budget <= 0 || budget > MAX_BUDGET) {
        setStepError('Enter a whole-rupee budget from ₹1 to ₹10,00,000.');
        return false;
      }
      if (!selectedVibes.length) {
        setStepError('Select at least one preferred travel vibe.');
        return false;
      }
      if (!formData.interests.length) {
        setStepError('Select at least one travel interest.');
        return false;
      }
    }
    setStepError('');
    return true;
  };

  const updateInvitationStatuses = (items) => {
    setInvitationStatuses(items || []);
  };

  const ensureDraftTrip = async (draftFormData = formData) => {
    if (!draftTripId) {
      const draft = await tripService.createTripDraft(draftFormData);
      setDraftTripId(draft.id);
      return draft.id;
    }
    const updated = await tripService.updateTripDraft(draftTripId, draftFormData);
    updateInvitationStatuses(updated.invitations);
    return draftTripId;
  };

  const handleNext = async () => {
    if (!validateCurrentStep()) return;
    setStepError('');
    if ((step === 1 && draftTripId) || step === 3) {
      setIsSubmitting(true);
      try {
        await ensureDraftTrip();
      } catch (error) {
        setStepError(error.message || 'Unable to save trip details. Please try again.');
        setIsSubmitting(false);
        return;
      }
      setIsSubmitting(false);
    }
    setStep((prev) => Math.min(4, prev + 1));
  };

  const handleBack = () => {
    if (step === 4 && submissionLockRef.current) {
      submissionIdRef.current += 1;
      submissionLockRef.current = false;
      generationControllerRef.current?.abort();
      generationControllerRef.current = null;
      setIsSubmitting(false);
      setGenerationStatus('');
    }
    setStepError('');
    setBudgetRecommendation(null);
    setHasGenerationFailed(false);
    setStep((prev) => Math.max(1, prev - 1));
  };

  const handleAddEmail = async () => {
    if (isInviting) return;
    const trimmed = normalizeEmail(emailInput);
    if (!trimmed) {
      setStepError('Enter your friend’s Gmail address.');
      return;
    }
    if (!isValidGmailAddress(trimmed)) {
      setStepError('Enter a valid Gmail address ending in @gmail.com.');
      return;
    }
    if (trimmed === normalizeEmail(user?.email)) {
      setStepError('You cannot invite your own email address.');
      return;
    }
    if (formData.invitedEmails.includes(trimmed)) {
      setStepError('That friend has already been added.');
      return;
    }
    setIsInviting(true);
    setStepError('');
    try {
      const activeDraftId = await ensureDraftTrip();
      const invitation = await tripService.inviteMemberToTrip(activeDraftId, trimmed);
      setFormData((prev) => ({
        ...prev,
        invitedEmails: [...prev.invitedEmails, trimmed],
      }));
      setInvitationStatuses((prev) => [
        ...prev.filter((item) => item.email !== trimmed),
        invitation,
      ]);
      setEmailInput('');
      if (invitation.deliveryStatus === 'failed') {
        setStepError(`The invitation to ${trimmed} was saved, but the email could not be delivered. Use Retry to send it again.`);
      }
    } catch (error) {
      setStepError(error.message || 'Unable to send this invitation. Please try again.');
    } finally {
      setIsInviting(false);
    }
  };

  const handleRemoveEmail = async (email) => {
    const invitation = invitationStatuses.find((item) => item.email === email);
    if (invitation?.status === 'Accepted') {
      setStepError('This friend has already accepted and cannot be removed from the invitation list.');
      return;
    }
    if (draftTripId && invitation) {
      try {
        await tripService.removeTripInvitation(draftTripId, invitation.id);
      } catch (error) {
        setStepError(error.message || 'Unable to remove this pending invitation.');
        return;
      }
    }
    setFormData((prev) => ({
      ...prev,
      invitedEmails: prev.invitedEmails.filter((item) => item !== email),
    }));
    setInvitationStatuses((prev) => prev.filter((item) => item.email !== email));
    setStepError('');
  };

  const handleResendInvitation = async (invitation) => {
    if (!draftTripId || isInviting) return;
    setIsInviting(true);
    setStepError('');
    try {
      const updated = await tripService.resendTripInvitation(draftTripId, invitation.id);
      setInvitationStatuses((prev) => prev.map((item) => item.id === updated.id ? updated : item));
      if (updated.deliveryStatus === 'failed') {
        setStepError(`The email to ${invitation.email} still could not be delivered.`);
      }
    } catch (error) {
      setStepError(error.message || 'Unable to resend this invitation.');
    } finally {
      setIsInviting(false);
    }
  };

  const toggleInterest = (interest) => {
    setFormData((prev) => {
      const exists = prev.interests.includes(interest);
      return {
        ...prev,
        interests: exists
          ? prev.interests.filter((i) => i !== interest)
          : [...prev.interests, interest],
      };
    });
  };

  const handleCreateTrip = async (tripFormData = formData) => {
    if (submissionLockRef.current) return;
    submissionLockRef.current = true;
    const requestId = ++submissionIdRef.current;
    const controller = new AbortController();
    generationControllerRef.current = controller;
    setStepError('');
    setBudgetRecommendation(null);
    setHasGenerationFailed(false);
    setGenerationStatus('Saving your trip. Your itinerary is generated in the background, so you can safely leave or refresh this page.');
    setIsSubmitting(true);
    try {
      const activeDraftId = draftTripId || await ensureDraftTrip(tripFormData);
      if (requestId !== submissionIdRef.current || controller.signal.aborted) return;
      const created = await createTrip(
        { ...tripFormData, draftId: activeDraftId },
        { signal: controller.signal }
      );
      if (requestId !== submissionIdRef.current || controller.signal.aborted) return;
      sessionStorage.removeItem(draftStorageKey);
      showToast(
        created.generation && ['pending', 'running'].includes(created.generation.status)
          ? `"${created.name}" saved! Your itinerary is being generated.`
          : `"${created.name}" created and saved!`
      );
      if (created.invitationWarnings?.length) {
        showToast(created.invitationWarnings[0], 'error');
      }
      navigate(`/trips/${created.id}`);
    } catch (error) {
      if (controller.signal.aborted || requestId !== submissionIdRef.current) return;
      if (error.budgetRecommendation) setBudgetRecommendation(error.budgetRecommendation);
      setHasGenerationFailed(true);
      setStepError(error.message || 'Unable to create the trip. Please retry.');
    } finally {
      if (requestId === submissionIdRef.current) {
        submissionLockRef.current = false;
        generationControllerRef.current = null;
        setIsSubmitting(false);
        setGenerationStatus('');
      }
    }
  };

  const handleCancel = async () => {
    if (isSubmitting) return;
    if (draftTripId) {
      setIsSubmitting(true);
      try {
        await tripService.deleteTripDraft(draftTripId);
        sessionStorage.removeItem(draftStorageKey);
      } catch (error) {
        setStepError(error.message || 'Unable to cancel this trip draft.');
        setIsSubmitting(false);
        return;
      }
      setIsSubmitting(false);
    }
    navigate('/dashboard');
  };

  return (
    <AppLayout
      title="Create a Group Trip"
      subtitle="Set up your collaborative workspace in 4 easy steps."
    >
      <div className="mx-auto max-w-3xl space-y-6">
        {/* Progress Stepper */}
        <div className="rounded-3xl border border-slate-100 bg-white p-5 shadow-soft">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {STEPS.map((s) => {
              const isCompleted = step > s.id;
              const isCurrent = step === s.id;
              return (
                <div
                  key={s.id}
                  className={`flex items-center gap-3 rounded-2xl p-2.5 transition-colors ${
                    isCurrent ? 'bg-[#397FC5]/10' : ''
                  }`}
                >
                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                      isCompleted
                        ? 'bg-[#397FC5] text-white'
                        : isCurrent
                        ? 'bg-[#397FC5] text-white ring-4 ring-[#397FC5]/15'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {isCompleted ? <Check className="h-4 w-4" /> : s.id}
                  </div>
                  <div className="min-w-0">
                    <p
                      className={`truncate text-xs font-bold ${
                        isCurrent || isCompleted ? 'text-[#172B45]' : 'text-slate-400'
                      }`}
                    >
                      {s.title}
                    </p>
                    <p className="truncate text-[11px] text-slate-400">{s.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Wizard Card */}
        <div className="rounded-3xl border border-slate-100 bg-white p-6 sm:p-8 shadow-card">
          {/* Step 1: Basic Details */}
          {step === 1 && (
            <div className="space-y-5">
              <div>
                <h2 className="font-display text-xl font-bold text-[#172B45]">
                  Step 1: Basic Trip Details
                </h2>
                <p className="text-sm text-slate-500">
                  Name your adventure, pick your destination, and lock in rough dates.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#172B45] mb-1.5">
                  Trip Name
                </label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => {
                    setFormData({ ...formData, name: e.target.value });
                    setStepError('');
                  }}
                  placeholder="e.g., Reunion Summer Trip "
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm focus:border-[#397FC5] focus:outline-none focus:ring-2 focus:ring-[#397FC5]/15"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#172B45] mb-1.5">
                  Destination
                </label>
                <div className="relative">
                  <MapPin className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#397FC5]" />
                  <PlaceAutocompleteInput
                    value={formData.destination}
                    onChange={(nextDest) => {
                      setFormData({ ...formData, destination: nextDest });
                      setStepError('');
                    }}
                    placeholder="City or Country (e.g., Goa or Mumbai, India)"
                    className="w-full rounded-xl border border-slate-200 py-3 pl-10 pr-4 text-sm focus:border-[#397FC5] focus:outline-none focus:ring-2 focus:ring-[#397FC5]/15"
                  />
                </div>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  <span className="text-[11px] font-medium text-slate-400 self-center mr-1">
                    Popular:
                  </span>
                  {POPULAR_DESTINATIONS.slice(0, 4).map((d) => {
                    const label = `${d.name}, ${d.country}`;
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() =>
                          setFormData((prev) => ({
                            ...prev,
                            destination: label,
                            name: prev.name || `${d.name} Crew Trip`,
                          }))
                        }
                        className="rounded-lg bg-[#F5F9FE] border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-[#64748B] hover:border-[#397FC5]/40 hover:text-[#397FC5]"
                      >
                        {d.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#172B45] mb-1.5">
                  Starting Location
                </label>
                <div className="relative">
                  <MapPin className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#397FC5]" />
                  <PlaceAutocompleteInput
                    value={formData.startingLocation || ''}
                    onChange={(nextOrigin) => {
                      setFormData({ ...formData, startingLocation: nextOrigin });
                      setStepError('');
                    }}
                    placeholder="City or address you will travel from"
                    className="w-full rounded-xl border border-slate-200 py-3 pl-10 pr-4 text-sm focus:border-[#397FC5] focus:outline-none focus:ring-2 focus:ring-[#397FC5]/15"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-[#172B45] mb-1.5">
                    Starting Date
                  </label>
                  <input
                    type="date"
                    min={todayIso}
                    value={formData.startDate}
                    onChange={(e) => {
                      const startDate = e.target.value;
                      setFormData((previous) => ({
                        ...previous,
                        startDate,
                        endDate: previous.endDate < startDate ? startDate : previous.endDate,
                      }));
                      setStepError('');
                    }}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#397FC5] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#172B45] mb-1.5">
                    Ending Date
                  </label>
                  <input
                    type="date"
                    min={formData.startDate || todayIso}
                    value={formData.endDate}
                    onChange={(e) => {
                      setFormData({ ...formData, endDate: e.target.value });
                      setStepError('');
                    }}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#397FC5] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#172B45] mb-1.5">
                    Number of Members
                  </label>
                  <div className="relative">
                    <Users className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="number"
                      min="1"
                      max="30"
                      value={formData.memberCount}
                      onChange={(e) =>
                        setFormData({ ...formData, memberCount: Number(e.target.value) })
                      }
                      className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-3.5 text-sm focus:border-[#397FC5] focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Step 2: Invite Friends */}
          {step === 2 && (
            <div className="space-y-5">
              <div>
                <h2 className="font-display text-xl font-bold text-[#172B45]">
                  Step 2: Invite Your Travel Crew
                </h2>
                <p className="text-sm text-slate-500">
                  Add friends with Gmail addresses and send invitations now. The trip workspace is
                  finalized when you complete the four steps.
                </p>
                {user?.isEmailVerified === false && (
                  <p className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-900">
                    Please verify your email in{' '}
                    <Link to="/settings" className="font-bold underline underline-offset-2">
                      Account Settings
                    </Link>{' '}
                    before sending invitations, or click Next to continue as a solo organizer.
                  </p>
                )}
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    value={emailInput}
                    onChange={(e) => {
                      setEmailInput(e.target.value);
                      setStepError('');
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddEmail();
                      }
                    }}
                    placeholder="friend@gmail.com"
                    className="w-full rounded-xl border border-slate-200 py-3 pl-10 pr-4 text-sm focus:border-[#397FC5] focus:outline-none"
                  />
                </div>
                <Button
                  type="button"
                  onClick={handleAddEmail}
                  disabled={isInviting}
                  iconLeft={<Plus className="h-4 w-4" />}
                >
                  {isInviting ? 'Sending...' : 'Add Friend'}
                </Button>
              </div>

              <div className="rounded-2xl border border-slate-100 bg-[#F5F9FE] p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Invited Members ({formData.invitedEmails.length})
                </p>
                {formData.invitedEmails.length === 0 ? (
                  <p className="mt-3 text-xs text-slate-500">
                    No friends added yet. Enter a Gmail address above or skip to continue as solo organizer.
                  </p>
                ) : (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {formData.invitedEmails.map((email) => {
                      const invitation = invitationStatuses.find((item) => item.email === email);
                      const accepted = invitation?.status === 'Accepted';
                      const needsResend = invitation?.status === 'Pending' &&
                        (invitation.deliveryStatus === 'failed' || new Date(invitation.expiresAt) <= new Date());
                      return (
                        <span
                          key={email}
                          className="inline-flex items-center gap-2 rounded-full border border-[#397FC5]/25 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#172B45]"
                        >
                          <span>{email}</span>
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${accepted ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                            {invitation?.status || 'Pending'}
                          </span>
                          {invitation?.deliveryStatus === 'failed' && (
                            <span className="text-[10px] font-medium text-rose-600">Email failed</span>
                          )}
                          {needsResend && (
                            <button
                              type="button"
                              disabled={isInviting}
                              onClick={() => handleResendInvitation(invitation)}
                              className="inline-flex items-center gap-1 rounded-full bg-[#397FC5]/10 px-2 py-1 text-[10px] font-bold text-[#397FC5] disabled:opacity-50"
                              aria-label={`Resend invitation to ${email}`}
                            >
                              <RotateCw className="h-3 w-3" /> Retry
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRemoveEmail(email)}
                            disabled={accepted || isInviting}
                            className="rounded-full p-0.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-40"
                            aria-label={`Remove ${email}`}
                            title={accepted ? 'Invitation already accepted' : 'Remove pending invitation'}
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Step 3: Preferences */}
          {step === 3 && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-xl font-bold text-[#172B45]">
                  Your Budget &amp; Travel Preferences
                </h2>
                <p className="text-sm text-slate-500">
                  Tell us how you like to travel. Your preferences will help Wanderly build a trip that works for everyone. These are your individual preferences, not a shared group budget.
                </p>
              </div>

              <BudgetSelector
                id="creator-budget"
                value={formData.budgetPerPerson}
                onChange={(budgetPerPerson) => setFormData((previous) => ({ ...previous, budgetPerPerson }))}
              />

              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-[#172B45]">
                    Preferred Travel Vibe
                  </label>
                  <span className="text-[11px] text-slate-400">Select one or more</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {TRAVEL_VIBES.map((vibe) => {
                    const active = selectedVibes.includes(vibe);
                    return (
                      <button
                        key={vibe}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleVibe(vibe)}
                        className={`inline-flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-xs font-semibold text-left transition-all ${
                          active
                            ? 'border-[#397FC5] bg-[#397FC5] text-white shadow-sm'
                            : 'border-slate-200 bg-[#F5F9FE] text-[#172B45] hover:border-[#397FC5]/40'
                        }`}
                      >
                        <span>{vibe}</span>
                        {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#172B45] mb-2">
                  Travel Interests
                </label>
                <div className="flex flex-wrap gap-2">
                  {TRAVEL_INTERESTS.map((interest) => {
                    const active = formData.interests.includes(interest);
                    return (
                      <button
                        key={interest}
                        type="button"
                        onClick={() => toggleInterest(interest)}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-all ${
                          active
                            ? 'border-[#397FC5] bg-[#397FC5]/10 text-[#397FC5] font-semibold'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {active && <Check className="h-3.5 w-3.5" />}
                        {interest}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Step 4: Review & Create */}
          {step === 4 && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-xl font-bold text-[#172B45]">
                  Step 4: Review &amp; Launch Trip
                </h2>
                <p className="text-sm text-slate-500">
                  Creating your trip will research verified local places and generate your preliminary itinerary and packing list.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 rounded-3xl border border-slate-100 bg-[#F5F9FE] p-5">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Trip Name
                  </p>
                  <p className="mt-1 font-display text-base font-bold text-[#172B45]">
                    {formData.name}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Destination
                  </p>
                  <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-[#397FC5]">
                    <MapPin className="h-4 w-4" />
                    {formData.destination}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Starting Location
                  </p>
                  <p className="mt-1 text-sm font-semibold text-[#172B45]">{formData.startingLocation}</p>
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Travel Dates
                  </p>
                  <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-medium text-[#172B45]">
                    <Calendar className="h-4 w-4 text-slate-400" />
                    {formatDateRange(formData.startDate, formData.endDate)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Your Budget &amp; Vibe
                  </p>
                  <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-[#172B45]">
                    <Wallet className="h-4 w-4 text-[#78B8ED]" />
                    {formatCurrency(formData.budgetPerPerson)} / person · {formData.vibe}
                  </p>
                </div>
                <div className="sm:col-span-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Invited Crew ({formData.invitedEmails.length + 1} total)
                  </p>
                  <p className="mt-1 text-xs text-slate-600">
                    You (Organizer)
                    {formData.invitedEmails.length > 0
                      ? ` + ${formData.invitedEmails.join(', ')}`
                      : ` · Target group size: ${formData.memberCount}`}
                  </p>
                </div>
                {formData.interests.length > 0 && (
                  <div className="sm:col-span-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                      Selected Interests
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {formData.interests.map((i) => (
                        <span
                          key={i}
                          className="rounded-lg bg-white border border-slate-200 px-2.5 py-1 text-xs font-medium text-[#64748B]"
                        >
                          {i}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {step === 4 && isSubmitting && (
            <div role="status" aria-live="polite" className="mt-5 flex items-start gap-3 rounded-2xl border border-[#397FC5]/20 bg-[#397FC5]/5 px-4 py-3.5">
              <div className="mt-0.5 h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-[#397FC5] border-t-transparent" />
              <p className="text-sm leading-5 text-[#64748B]">{generationStatus}</p>
            </div>
          )}

          {stepError && !budgetRecommendation && (
            <p className="mt-4 rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-600">
              {stepError}
            </p>
          )}

          {budgetRecommendation && (
            <div role="alert" className="mt-5 space-y-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4 text-sm text-amber-950">
              <div>
                <p className="font-bold">This trip needs a higher budget</p>
                <p className="mt-1 text-xs leading-5 text-amber-900">{stepError}</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl bg-white/80 px-3 py-2.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Entered budget / person</p>
                  <p className="mt-1 font-semibold">{formatCurrency(budgetRecommendation.enteredBudgetINR)}</p>
                </div>
                <div className="rounded-xl bg-white/80 px-3 py-2.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Estimated minimum / person</p>
                  <p className="mt-1 font-semibold">{formatCurrency(budgetRecommendation.estimatedMinimumRequiredBudgetINR)}</p>
                </div>
                <div className="rounded-xl bg-white/80 px-3 py-2.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Recommended budget / person</p>
                  <p className="mt-1 font-semibold">{formatCurrency(budgetRecommendation.recommendedBudgetINR)}</p>
                </div>
              </div>
              <p className="text-xs leading-5 text-amber-900">{budgetRecommendation.explanation}</p>
              {budgetRecommendation.breakdownPerPersonINR && (
                <p className="text-[11px] text-amber-900">
                  Estimated total includes {Object.entries(budgetRecommendation.breakdownPerPersonINR)
                    .map(([category, amount]) => `${category}: ${formatCurrency(amount)}`)
                    .join(' · ')} per person.
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {budgetRecommendation.recommendedBudgetINR > budgetRecommendation.enteredBudgetINR &&
                budgetRecommendation.recommendedBudgetINR <= MAX_BUDGET ? (
                  <>
                    <Button
                      type="button"
                      onClick={() => {
                        const updatedFormData = {
                          ...formData,
                          budgetPerPerson: budgetRecommendation.recommendedBudgetINR,
                        };
                        setFormData(updatedFormData);
                        setBudgetRecommendation(null);
                        handleCreateTrip(updatedFormData);
                      }}
                      disabled={isSubmitting}
                      iconLeft={<RotateCw className="h-4 w-4" />}
                    >
                      Increase budget and retry
                    </Button>
                    <p className="text-[11px] text-amber-900">Your budget only changes if you choose this option.</p>
                  </>
                ) : (
                  <p className="text-xs font-medium text-amber-950">
                    This estimate is at or above Wanderly’s maximum supported budget. Shorten the trip or choose a less costly destination, then retry.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Footer Controls */}
          <div className="mt-8 flex items-center justify-between border-t border-slate-100 pt-5">
            {step > 1 ? (
              <Button
                variant="outline"
                onClick={handleBack}
                disabled={isSubmitting && step !== 4}
                iconLeft={<ArrowLeft className="h-4 w-4" />}
              >
                Back
              </Button>
            ) : (
              <Button variant="ghost" onClick={handleCancel} disabled={isSubmitting}>
                Cancel
              </Button>
            )}

            {step < 4 ? (
              <Button onClick={handleNext} disabled={isSubmitting || isInviting} iconRight={<ArrowRight className="h-4 w-4" />}>
                {isSubmitting ? 'Saving...' : 'Continue'}
              </Button>
            ) : (
              <Button
                onClick={() => handleCreateTrip()}
                variant="primary"
                disabled={isSubmitting}
                iconLeft={<Sparkles className="h-4 w-4" />}
              >
                {isSubmitting ? 'Creating Trip...' : hasGenerationFailed ? 'Retry Generation' : 'Create Trip Workspace'}
              </Button>
            )}
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
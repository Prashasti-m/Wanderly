import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Plus, RotateCw, X } from 'lucide-react';
import DateField from '../components/DateField';
import Loader from '../components/Loader';
import PhotoChoice from '../components/PhotoChoice';
import SmartImage from '../components/SmartImage';
import Stepper from '../components/Stepper';
import TagPicker from '../components/TagPicker';
import TripTicket from '../features/trips/TripTicket';
import AppLayout from '../layouts/AppLayout';
import Button from '../components/Button';
import TripPreviewCard from '../features/trips/TripPreviewCard';
import BudgetSelector, { MAX_BUDGET } from '../components/BudgetSelector';
import { POPULAR_DESTINATIONS, TRAVEL_INTERESTS, TRAVEL_VIBES } from '../data/mockData';
import { useTrips } from '../context/TripContext';
import { useToast } from '../context/ToastContext';
import { formatCurrency, getUtcTodayIsoDate } from '../utils/formatters';
import { isValidGmailAddress, normalizeEmail } from '../utils/validators';
import { useAuth } from '../context/AuthContext';
import { tripService } from '../services/tripService';

const STEPS = [
  { id: 1, title: 'Where' },
  { id: 2, title: 'Who' },
  { id: 3, title: 'How' },
  { id: 4, title: 'Go' },
];

const QUESTION = 'text-[1.75rem] sm:text-[clamp(2.25rem,5vw,4rem)] font-bold leading-[0.98] tracking-[-0.045em]';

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

  // The landing page's planning bar hands over dates and group size in the URL.
  const isoParam = (key) => (/^\d{4}-\d{2}-\d{2}$/.test(searchParams.get(key) || '') ? searchParams.get(key) : '');
  const initialStart = isoParam('start') >= todayIso ? isoParam('start') : todayIso;
  const initialEnd = isoParam('end') >= initialStart ? isoParam('end') : addDaysToIsoDate(initialStart, 5);
  const travellersParam = Number(searchParams.get('travellers'));
  const initialTravellers = Number.isInteger(travellersParam) && travellersParam >= 1 && travellersParam <= 30
    ? travellersParam
    : 4;

  const defaultFormData = {
    name: initialDest ? `${initialDest.split(',')[0]} Group Escape` : '',
    destination: initialDest,
    startingLocation: '',
    startDate: initialStart,
    endDate: initialEnd,
    memberCount: initialTravellers,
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

  const shownStep = useRef(step);
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [step]);

  const seats = Math.max(Number(formData.memberCount) || 1, formData.invitedEmails.length + 1);
  const wanted = formData.destination.trim().toLowerCase();
  const matches = POPULAR_DESTINATIONS.filter((place) => `${place.name}, ${place.country} ${place.vibe}`.toLowerCase().includes(wanted));
  const places = matches.length && !POPULAR_DESTINATIONS.some((place) => `${place.name}, ${place.country}`.toLowerCase() === wanted) ? matches : POPULAR_DESTINATIONS;
  const set = (values) => {
    setFormData((previous) => ({ ...previous, ...values }));
    setStepError('');
  };

  return (
    <AppLayout>
      <div className="grid gap-10 lg:grid-cols-12 lg:items-start">
        <aside className="order-last hidden lg:sticky lg:top-28 lg:col-span-4 lg:block">
          <TripPreviewCard form={formData} />
        </aside>
        <div className="min-w-0 lg:col-span-8">
          <h1 className="sr-only">Create a trip</h1>
          <ol aria-label="Steps" className="flex gap-2 sm:gap-4">
            {STEPS.map(({ id, title }) => (
              <li key={id} aria-current={step === id ? 'step' : undefined} className={`min-w-0 flex-1 text-[15px] font-semibold sm:text-base ${step === id ? 'text-ink' : 'text-muted'}`}>
                <span className="block h-1.5 overflow-hidden rounded-full bg-line">
                  <span className={`block h-full origin-left rounded-full bg-action transition-transform duration-500 ease-in-out ${step >= id ? '' : 'scale-x-0'}`} />
                </span>
                <span className="mt-2.5 block truncate">{title}</span>
              </li>
            ))}
          </ol>

          <div key={step} className="rise-in mt-9 sm:mt-12">
            {step === 1 && (
              <>
                <h2 className={QUESTION}>Where are you going?</h2>
                <input
                  type="text"
                  aria-label="Destination"
                  value={formData.destination}
                  onChange={(event) => set({ destination: event.target.value })}
                  placeholder="Goa, or anywhere else"
                  className="line-field mt-6"
                />
                <div role="group" aria-label="Places to start with" className="no-scrollbar -mx-4 mt-5 flex snap-x gap-3 max-sm:scroll-px-4 overflow-x-auto px-4 py-1.5 sm:-mx-1.5 sm:px-1.5">
                  {places.map((place) => {
                    const name = `${place.name}, ${place.country}`;
                    const on = formData.destination === name;
                    return (
                      <button
                        key={place.id}
                        type="button"
                        aria-pressed={on}
                        onClick={() => set({ destination: name, name: formData.name || `${place.name} crew trip` })}
                        className={`tap group relative h-44 w-36 shrink-0 snap-start overflow-hidden rounded-2xl bg-navy text-left text-white sm:h-52 sm:w-40 ${on ? 'shadow-[0_0_0_3px_#F5F9FE,0_0_0_6px_#3072B5]' : ''}`}
                      >
                        <SmartImage src={place.image.replace(/w=\d+/, 'w=480')} alt="" className="photo-zoom absolute inset-0 h-full w-full object-cover" />
                        <span className="absolute inset-x-0 bottom-0 bg-[linear-gradient(180deg,transparent,rgba(15,33,56,0.88))] px-3.5 pb-3.5 pt-14 text-base font-bold leading-tight tracking-[-0.015em]">{place.name}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-9 grid gap-x-6 gap-y-6 sm:grid-cols-2">
                  <div>
                    <p className="field-label">When</p>
                    <DateField start={formData.startDate} end={formData.endDate} min={todayIso} onChange={(startDate, endDate) => set({ startDate, endDate })} />
                  </div>
                  <div>
                    <label htmlFor="trip-from" className="field-label">Leaving from</label>
                    <input id="trip-from" type="text" value={formData.startingLocation || ''} onChange={(event) => set({ startingLocation: event.target.value })} placeholder="City or address you will travel from" className="field" />
                  </div>
                  <div>
                    <label htmlFor="trip-name" className="field-label">Give it a name</label>
                    <input id="trip-name" type="text" value={formData.name} onChange={(event) => set({ name: event.target.value })} placeholder="e.g., Reunion Summer Trip" className="field" />
                  </div>
                  <div>
                    <label htmlFor="trip-people" className="field-label">How many of you</label>
                    <Stepper id="trip-people" label="travellers" large value={formData.memberCount} onChange={(memberCount) => set({ memberCount: Number(memberCount) || '' })} />
                  </div>
                </div>
              </>
            )}

            {step === 2 && (
              <>
                <h2 className={QUESTION}>Who is coming?</h2>
                <p className="mt-3 max-w-[52ch] text-lg leading-relaxed text-muted">Invite friends by their Gmail address. You can also skip this and do it later.</p>
                {user?.isEmailVerified === false && (
                  <p className="mt-5 rounded-xl bg-amber-50 px-4 py-3 text-base text-amber-950">
                    Verify your email in <Link to="/settings" className="font-bold underline underline-offset-2">Account settings</Link> before sending invitations, or continue on your own for now.
                  </p>
                )}
                <ul aria-label={`${formData.invitedEmails.length + 1} of ${seats} seats taken`} className="mt-8 flex flex-wrap gap-3">
                  {Array.from({ length: seats }, (_, index) => {
                    const email = formData.invitedEmails[index - 1];
                    const taken = index === 0 || email;
                    return (
                      <li
                        key={index === 0 ? 'you' : email || `free-${index}`}
                        aria-hidden={!taken || undefined}
                        title={email}
                        className={`flex h-16 w-16 items-center justify-center rounded-full text-xl font-bold sm:h-20 sm:w-20 sm:text-2xl ${index === 0 ? 'bg-navy text-white' : email ? 'rise-in bg-action text-white' : 'border-2 border-dashed border-slate-300'}`}
                      >
                        {index === 0 ? 'You' : email ? email.slice(0, 2).toUpperCase() : ''}
                      </li>
                    );
                  })}
                </ul>
                <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                  <input
                    type="email"
                    aria-label="Friend's Gmail address"
                    value={emailInput}
                    onChange={(event) => {
                      setEmailInput(event.target.value);
                      setStepError('');
                    }}
                    onKeyDown={(event) => {
                      if (event.key !== 'Enter') return;
                      event.preventDefault();
                      handleAddEmail();
                    }}
                    placeholder="friend@gmail.com"
                    className="field flex-1"
                  />
                  <Button type="button" size="lg" onClick={handleAddEmail} disabled={isInviting} iconLeft={<Plus className="h-5 w-5" />}>
                    {isInviting ? 'Sending...' : 'Add friend'}
                  </Button>
                </div>
                {formData.invitedEmails.length > 0 && (
                  <ul className="mt-6 border-t border-line">
                    {formData.invitedEmails.map((email) => {
                      const invitation = invitationStatuses.find((item) => item.email === email);
                      const accepted = invitation?.status === 'Accepted';
                      const failed = invitation?.deliveryStatus === 'failed';
                      const needsResend = invitation?.status === 'Pending' && (failed || new Date(invitation.expiresAt) <= new Date());
                      return (
                        <li key={email} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line py-2 text-base">
                          <span className="min-w-0 flex-1 font-semibold [overflow-wrap:anywhere]">{email}</span>
                          <span className={failed ? 'text-rose-700' : accepted ? 'text-teal' : 'text-muted'}>{failed ? 'Email did not arrive' : accepted ? 'Coming' : 'Invited'}</span>
                          {needsResend && (
                            <button type="button" disabled={isInviting} onClick={() => handleResendInvitation(invitation)} aria-label={`Resend invitation to ${email}`} className="tap min-h-11 rounded-xl px-3 font-semibold text-action hover:bg-wash disabled:opacity-50">Retry</button>
                          )}
                          <button type="button" onClick={() => handleRemoveEmail(email)} disabled={accepted || isInviting} aria-label={`Remove ${email}`} title={accepted ? 'Invitation already accepted' : 'Remove pending invitation'} className="tap flex h-11 w-11 items-center justify-center rounded-xl text-muted hover:bg-rose-50 hover:text-rose-700 disabled:opacity-40"><X className="h-5 w-5" /></button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </>
            )}

            {step === 3 && (
              <>
                <h2 className={QUESTION}>What is your kind of trip?</h2>
                <p className="mt-3 max-w-[52ch] text-lg leading-relaxed text-muted">These answers are yours. Everyone else gives their own, and the plan fits the group.</p>
                <div className="mt-8"><PhotoChoice label="Travel style" options={TRAVEL_VIBES} selected={selectedVibes} onToggle={toggleVibe} /></div>
                <div className="mt-12"><BudgetSelector id="creator-budget" label="What you are happy to spend" value={formData.budgetPerPerson} onChange={(budgetPerPerson) => set({ budgetPerPerson })} /></div>
                <div className="mt-12">
                  <TagPicker label="Things you never skip" presets={TRAVEL_INTERESTS} selected={formData.interests} onChange={(interests) => set({ interests })} placeholder="Temple architecture" maxItems={20} />
                </div>
              </>
            )}

            {step === 4 && (
              <>
                <h2 className={QUESTION}>Ready when you are</h2>
                <p className="mt-3 max-w-[52ch] text-lg leading-relaxed text-muted">Wanderly looks up real places and drafts a day-by-day plan and a packing list. You can change all of it.</p>
                <div className="mt-8"><TripTicket form={formData} /></div>
              </>
            )}
          </div>

          {step === 4 && isSubmitting && (
            <div aria-live="polite" className="mt-6">
              <Loader compact title="Building your trip" />
              <p className="mx-auto max-w-[48ch] text-center text-base text-muted">{generationStatus}</p>
            </div>
          )}

          {stepError && !budgetRecommendation && (
            <p role="alert" className="mt-6 rounded-xl bg-rose-50 px-4 py-3 text-base font-medium text-rose-800">
              {stepError}
            </p>
          )}

          {budgetRecommendation && (
            <div role="alert" className="mt-5 space-y-4 rounded-2xl bg-amber-50 px-4 py-4 text-sm text-amber-950">
              <div>
                <p className="font-bold">This trip needs a higher budget</p>
                <p className="mt-1 text-[15px] leading-5 text-amber-900">{stepError}</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded bg-white px-3 py-2.5">
                  <p className="text-[15px] font-bold text-muted">Entered budget / person</p>
                  <p className="mt-1 font-semibold">{formatCurrency(budgetRecommendation.enteredBudgetINR)}</p>
                </div>
                <div className="rounded bg-white px-3 py-2.5">
                  <p className="text-[15px] font-bold text-muted">Estimated minimum / person</p>
                  <p className="mt-1 font-semibold">{formatCurrency(budgetRecommendation.estimatedMinimumRequiredBudgetINR)}</p>
                </div>
                <div className="rounded bg-white px-3 py-2.5">
                  <p className="text-[15px] font-bold text-muted">Recommended budget / person</p>
                  <p className="mt-1 font-semibold">{formatCurrency(budgetRecommendation.recommendedBudgetINR)}</p>
                </div>
              </div>
              <p className="text-[15px] leading-5 text-amber-900">{budgetRecommendation.explanation}</p>
              {budgetRecommendation.breakdownPerPersonINR && (
                <p className="text-[15px] text-amber-900">
                  Estimated total includes {Object.entries(budgetRecommendation.breakdownPerPersonINR)
                    .map(([category, amount]) => `${category}: ${formatCurrency(amount)}`)
                    .join(', ')} per person.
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
                    <p className="text-[15px] text-amber-900">Your budget only changes if you choose this option.</p>
                  </>
                ) : (
                  <p className="text-[15px] font-medium text-amber-950">
                    This estimate is at or above Wanderly’s maximum supported budget. Shorten the trip or choose a less costly destination, then retry.
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="mt-10 flex items-center justify-between gap-4 border-t border-line pt-6">
            {step > 1 ? (
              <Button
                variant="outline"
                onClick={handleBack}
                size="lg" disabled={isSubmitting && step !== 4}
                iconLeft={<ArrowLeft className="h-4 w-4" />}
              >
                Back
              </Button>
            ) : (
              <Button size="lg" variant="ghost" onClick={handleCancel} disabled={isSubmitting}>
                Cancel
              </Button>
            )}

            {step < 4 ? (
              <Button size="lg" onClick={handleNext} disabled={isSubmitting || isInviting} iconRight={<ArrowRight className="h-4 w-4" />}>
                {isSubmitting ? 'Saving...' : 'Continue'}
              </Button>
            ) : (
              <Button
                onClick={() => handleCreateTrip()}
                size="lg"
                disabled={isSubmitting}
                iconRight={<ArrowRight className="h-4 w-4" />}
              >
                {isSubmitting ? 'Creating trip...' : hasGenerationFailed ? 'Retry generation' : 'Create trip'}
              </Button>
            )}
          </div>
        </div>
      </div>
    </AppLayout>
  );
}

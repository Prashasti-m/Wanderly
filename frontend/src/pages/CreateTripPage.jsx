import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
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
} from 'lucide-react';
import AppLayout from '../layouts/AppLayout';
import Button from '../components/Button';
import { POPULAR_DESTINATIONS, TRAVEL_INTERESTS, TRAVEL_VIBES } from '../data/mockData';
import { useTrips } from '../context/TripContext';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatDateRange } from '../utils/formatters';
import { isValidEmail } from '../utils/validators';

const STEPS = [
  { id: 1, title: 'Basic Details', desc: 'Trip info & dates' },
  { id: 2, title: 'Invite Friends', desc: 'Build your crew' },
  { id: 3, title: 'Preferences', desc: 'Budget & travel vibe' },
  { id: 4, title: 'Review & Create', desc: 'Confirm workspace' },
];

export default function CreateTripPage() {
  const [searchParams] = useSearchParams();
  const initialDest = searchParams.get('destination') || '';
  const navigate = useNavigate();
  const { createTrip } = useTrips();
  const { showToast } = useToast();

  const [step, setStep] = useState(1);
  const [emailInput, setEmailInput] = useState('');
  const [stepError, setStepError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [formData, setFormData] = useState({
    name: initialDest ? `${initialDest.split(',')[0]} Group Escape` : '',
    destination: initialDest,
    startDate: '2027-05-14',
    endDate: '2027-05-19',
    memberCount: 4,
    invitedEmails: [],
    budgetPerPerson: 1500,
    vibe: 'Food and Culture',
    interests: ['Street Food', 'Photography', 'Local Markets'],
  });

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
      if (!formData.startDate || !formData.endDate) {
        setStepError('Please select both starting and ending dates.');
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
      if (Number(formData.budgetPerPerson) < 50) {
        setStepError('Budget per person should be at least $50.');
        return false;
      }
    }
    setStepError('');
    return true;
  };

  const handleNext = () => {
    if (!validateCurrentStep()) return;
    setStep((prev) => Math.min(4, prev + 1));
  };

  const handleBack = () => {
    setStepError('');
    setStep((prev) => Math.max(1, prev - 1));
  };

  const handleAddEmail = () => {
    const trimmed = emailInput.trim().toLowerCase();
    if (!trimmed) return;
    if (!isValidEmail(trimmed)) {
      setStepError('Please enter a valid friend email address.');
      return;
    }
    if (formData.invitedEmails.includes(trimmed)) {
      setStepError('That friend has already been added.');
      return;
    }
    setFormData((prev) => ({
      ...prev,
      invitedEmails: [...prev.invitedEmails, trimmed],
    }));
    setEmailInput('');
    setStepError('');
  };

  const handleRemoveEmail = (email) => {
    setFormData((prev) => ({
      ...prev,
      invitedEmails: prev.invitedEmails.filter((e) => e !== email),
    }));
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

  const handleCreateTrip = async () => {
    if (isSubmitting) return;
    setStepError('');
    setIsSubmitting(true);
    try {
      const created = await createTrip(formData);
      showToast(`"${created.name}" created and saved!`);
      navigate(`/trips/${created.id}`);
    } catch (error) {
      const message = error.message || 'Unable to create trip. Please try again.';
      setStepError(message);
      showToast(message, 'error');
    } finally {
      setIsSubmitting(false);
    }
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
                    isCurrent ? 'bg-[#087E83]/10' : ''
                  }`}
                >
                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                      isCompleted
                        ? 'bg-[#087E83] text-white'
                        : isCurrent
                        ? 'bg-[#087E83] text-white ring-4 ring-[#087E83]/15'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {isCompleted ? <Check className="h-4 w-4" /> : s.id}
                  </div>
                  <div className="min-w-0">
                    <p
                      className={`truncate text-xs font-bold ${
                        isCurrent || isCompleted ? 'text-[#172B4D]' : 'text-slate-400'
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
                <h2 className="font-display text-xl font-bold text-[#172B4D]">
                  Step 1: Basic Trip Details
                </h2>
                <p className="text-sm text-slate-500">
                  Name your adventure, pick your destination, and lock in rough dates.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#172B4D] mb-1.5">
                  Trip Name
                </label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => {
                    setFormData({ ...formData, name: e.target.value });
                    setStepError('');
                  }}
                  placeholder="e.g., Summer Euro Rail Reunion"
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm focus:border-[#087E83] focus:outline-none focus:ring-2 focus:ring-[#087E83]/15"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#172B4D] mb-1.5">
                  Destination
                </label>
                <div className="relative">
                  <MapPin className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#087E83]" />
                  <input
                    type="text"
                    value={formData.destination}
                    onChange={(e) => {
                      setFormData({ ...formData, destination: e.target.value });
                      setStepError('');
                    }}
                    placeholder="City or Country (e.g., Kyoto & Osaka, Japan)"
                    className="w-full rounded-xl border border-slate-200 py-3 pl-10 pr-4 text-sm focus:border-[#087E83] focus:outline-none focus:ring-2 focus:ring-[#087E83]/15"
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
                        className="rounded-lg bg-[#F8FAFC] border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-[#42526E] hover:border-[#087E83]/40 hover:text-[#087E83]"
                      >
                        {d.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-[#172B4D] mb-1.5">
                    Starting Date
                  </label>
                  <input
                    type="date"
                    value={formData.startDate}
                    onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#087E83] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#172B4D] mb-1.5">
                    Ending Date
                  </label>
                  <input
                    type="date"
                    value={formData.endDate}
                    onChange={(e) => setFormData({ ...formData, endDate: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#087E83] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#172B4D] mb-1.5">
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
                      className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-3.5 text-sm focus:border-[#087E83] focus:outline-none"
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
                <h2 className="font-display text-xl font-bold text-[#172B4D]">
                  Step 2: Invite Your Travel Crew
                </h2>
                <p className="text-sm text-slate-500">
                  Add friends by email so they can share budgets and vote on places. You can also
                  invite more later.
                </p>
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
                    placeholder="friend@example.com"
                    className="w-full rounded-xl border border-slate-200 py-3 pl-10 pr-4 text-sm focus:border-[#087E83] focus:outline-none"
                  />
                </div>
                <Button
                  type="button"
                  onClick={handleAddEmail}
                  iconLeft={<Plus className="h-4 w-4" />}
                >
                  Add Friend
                </Button>
              </div>

              <div className="rounded-2xl border border-slate-100 bg-[#F8FAFC] p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Invited Members ({formData.invitedEmails.length})
                </p>
                {formData.invitedEmails.length === 0 ? (
                  <p className="mt-3 text-xs text-slate-500">
                    No friends added yet. Enter an email above or skip to continue as solo organizer.
                  </p>
                ) : (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {formData.invitedEmails.map((email) => (
                      <span
                        key={email}
                        className="inline-flex items-center gap-2 rounded-full border border-[#087E83]/25 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#172B4D]"
                      >
                        {email}
                        <button
                          type="button"
                          onClick={() => handleRemoveEmail(email)}
                          className="rounded-full p-0.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          aria-label={`Remove ${email}`}
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Step 3: Preferences */}
          {step === 3 && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-xl font-bold text-[#172B4D]">
                  Step 3: Budget &amp; Travel Preferences
                </h2>
                <p className="text-sm text-slate-500">
                  Help Wanderly tailor itinerary pacing and cost recommendations.
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-semibold text-[#172B4D]">
                    Target Budget Per Person
                  </label>
                  <span className="font-display text-lg font-extrabold text-[#087E83]">
                    {formatCurrency(formData.budgetPerPerson)}
                  </span>
                </div>
                <input
                  type="range"
                  min="200"
                  max="5000"
                  step="50"
                  value={formData.budgetPerPerson}
                  onChange={(e) =>
                    setFormData({ ...formData, budgetPerPerson: Number(e.target.value) })
                  }
                  className="w-full accent-[#087E83]"
                />
                <div className="mt-2 flex flex-wrap gap-2">
                  {[600, 1200, 1800, 2500, 3500].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setFormData({ ...formData, budgetPerPerson: preset })}
                      className={`rounded-xl px-3 py-1.5 text-xs font-semibold border transition-colors ${
                        formData.budgetPerPerson === preset
                          ? 'border-[#087E83] bg-[#087E83]/10 text-[#087E83]'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {formatCurrency(preset)}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#172B4D] mb-2">
                  Preferred Travel Vibe
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {TRAVEL_VIBES.map((vibe) => (
                    <button
                      key={vibe}
                      type="button"
                      onClick={() => setFormData({ ...formData, vibe })}
                      className={`rounded-2xl border px-3.5 py-2.5 text-xs font-semibold text-left transition-all ${
                        formData.vibe === vibe
                          ? 'border-[#087E83] bg-[#087E83] text-white shadow-sm'
                          : 'border-slate-200 bg-[#F8FAFC] text-[#172B4D] hover:border-[#087E83]/40'
                      }`}
                    >
                      {vibe}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#172B4D] mb-2">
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
                            ? 'border-[#087E83] bg-[#087E83]/10 text-[#087E83] font-semibold'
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
                <h2 className="font-display text-xl font-bold text-[#172B4D]">
                  Step 4: Review &amp; Launch Trip
                </h2>
                <p className="text-sm text-slate-500">
                  Everything looks great! Creating your trip will generate a starter AI itinerary
                  and packing list.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 rounded-3xl border border-slate-100 bg-[#F8FAFC] p-5">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Trip Name
                  </p>
                  <p className="mt-1 font-display text-base font-bold text-[#172B4D]">
                    {formData.name}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Destination
                  </p>
                  <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-[#087E83]">
                    <MapPin className="h-4 w-4" />
                    {formData.destination}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Travel Dates
                  </p>
                  <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-medium text-[#172B4D]">
                    <Calendar className="h-4 w-4 text-slate-400" />
                    {formatDateRange(formData.startDate, formData.endDate)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Budget &amp; Vibe
                  </p>
                  <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-[#172B4D]">
                    <Wallet className="h-4 w-4 text-[#FFAA5C]" />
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
                          className="rounded-lg bg-white border border-slate-200 px-2.5 py-1 text-xs font-medium text-[#42526E]"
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

          {stepError && (
            <p className="mt-4 rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-600">
              {stepError}
            </p>
          )}

          {/* Footer Controls */}
          <div className="mt-8 flex items-center justify-between border-t border-slate-100 pt-5">
            {step > 1 ? (
              <Button
                variant="outline"
                onClick={handleBack}
                disabled={isSubmitting}
                iconLeft={<ArrowLeft className="h-4 w-4" />}
              >
                Back
              </Button>
            ) : (
              <Button variant="ghost" onClick={() => navigate('/dashboard')} disabled={isSubmitting}>
                Cancel
              </Button>
            )}

            {step < 4 ? (
              <Button onClick={handleNext} iconRight={<ArrowRight className="h-4 w-4" />}>
                Continue
              </Button>
            ) : (
              <Button
                onClick={handleCreateTrip}
                variant="primary"
                disabled={isSubmitting}
                iconLeft={<Sparkles className="h-4 w-4" />}
              >
                {isSubmitting ? 'Creating Trip...' : 'Create Trip Workspace'}
              </Button>
            )}
          </div>
        </div>
      </div>
    </AppLayout>
  );
}

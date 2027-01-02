import React, { useEffect, useState } from 'react';
import { Loader2, Sparkles, AlertTriangle } from 'lucide-react';
import Modal from '../../components/Modal';
import Button from '../../components/Button';
import BudgetSelector, { MAX_BUDGET } from '../../components/BudgetSelector';
import PlaceAutocompleteInput from '../../components/PlaceAutocompleteInput';
import { getUtcTodayIsoDate } from '../../utils/formatters';

export default function EditTripModal({
  isOpen,
  onClose,
  trip,
  onSave,
  onAfterRegenerate,
}) {
  const acceptedCount = Math.max(1, trip?.members?.length || 1);
  const creatorMember = (trip?.members || []).find(
    (member) => String(member.userId || member.id) === String(trip?.createdBy)
  );
  const initialBudget = trip?.budgetPerPerson ?? creatorMember?.budget ?? '';

  const [form, setForm] = useState({
    name: '',
    destination: '',
    startingLocation: '',
    startDate: '',
    endDate: '',
    expectedMembers: 1,
    budgetPerPerson: '',
    description: '',
  });
  const [reopenConfirmed, setReopenConfirmed] = useState(false);
  const [savingMode, setSavingMode] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen || !trip) return;
    const ownerMember = (trip.members || []).find(
      (member) => String(member.userId || member.id) === String(trip.createdBy)
    );
    setForm({
      name: trip.name || '',
      destination: trip.destination || '',
      startingLocation: trip.startingLocation || '',
      startDate: trip.startDate || '',
      endDate: trip.endDate || '',
      expectedMembers: Math.max(acceptedCount, Number(trip.expectedMembers) || acceptedCount),
      budgetPerPerson: String(trip.budgetPerPerson ?? ownerMember?.budget ?? ''),
      description: trip.description || '',
    });
    setReopenConfirmed(false);
    setError('');
  }, [isOpen, trip, acceptedCount]);

  if (!trip) return null;

  const itineraryAffectingChanged =
    form.destination.trim() !== (trip.destination || '') ||
    form.startingLocation.trim() !== (trip.startingLocation || '') ||
    form.startDate !== (trip.startDate || '') ||
    form.endDate !== (trip.endDate || '') ||
    Number(form.budgetPerPerson) !== Number(initialBudget || 0);

  const isFinalized = trip.itineraryMeta?.status === 'Finalized';
  const hasItinerary = Array.isArray(trip.itinerary) && trip.itinerary.length > 0;
  const requiresReopen = isFinalized && itineraryAffectingChanged;

  const validateForm = () => {
    const cleanName = form.name.trim();
    const cleanDestination = form.destination.trim();
    const cleanStart = form.startingLocation.trim();
    const members = Number(form.expectedMembers);
    const budget = Number(form.budgetPerPerson);

    if (!cleanName || cleanName.length > 120) {
      return 'Trip name is required and must be 120 characters or fewer.';
    }
    if (!cleanDestination || cleanDestination.length > 120) {
      return 'Destination is required and must be 120 characters or fewer.';
    }
    if (!cleanStart || cleanStart.length > 120) {
      return 'Starting location is required and must be 120 characters or fewer.';
    }
    if (!form.startDate || !form.endDate) {
      return 'Start and end dates are required.';
    }
    if (form.startDate < getUtcTodayIsoDate() && form.startDate !== trip.startDate) {
      return 'Starting date cannot be in the past.';
    }
    if (form.endDate < form.startDate) {
      return 'End date cannot be earlier than start date.';
    }
    if (!Number.isInteger(members) || members < acceptedCount || members > 30) {
      return `Number of travellers must be between ${acceptedCount} (accepted members) and 30.`;
    }
    if (!Number.isSafeInteger(budget) || budget <= 0 || budget > MAX_BUDGET) {
      return 'Enter a whole-rupee per-person budget between ₹1 and ₹10,00,000.';
    }
    if (form.description.trim().length > 1000) {
      return 'Trip description cannot exceed 1000 characters.';
    }
    if (requiresReopen && !reopenConfirmed) {
      return 'Confirm reopening the finalized itinerary to save itinerary-affecting changes.';
    }
    return '';
  };

  const handleSubmit = async (regenerate) => {
    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }
    setError('');
    setSavingMode(regenerate ? 'regenerate' : 'save');
    try {
      const result = await onSave({
        name: form.name.trim(),
        destination: form.destination.trim(),
        startingLocation: form.startingLocation.trim(),
        startDate: form.startDate,
        endDate: form.endDate,
        expectedMembers: Number(form.expectedMembers),
        budgetPerPerson: Number(form.budgetPerPerson),
        description: form.description.trim(),
        reopenFinalized: requiresReopen && reopenConfirmed,
        regenerate,
        expectedUpdatedAt: trip.updatedAt || undefined,
      });
      if (regenerate && result?.regenerated && onAfterRegenerate) {
        onAfterRegenerate();
      }
      onClose();
    } catch (submitError) {
      setError(submitError.message || 'Unable to save trip updates.');
    } finally {
      setSavingMode('');
    }
  };

  const busy = Boolean(savingMode);

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => !busy && onClose()}
      title="Edit Trip Details"
      subtitle="Update destination, travel dates, group size, budget, or trip notes."
      size="lg"
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="edit-trip-name" className="mb-1 block text-xs font-semibold text-[#172B45]">
              Trip Name
            </label>
            <input
              id="edit-trip-name"
              type="text"
              maxLength={120}
              value={form.name}
              onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#397FC5] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="edit-trip-destination" className="mb-1 block text-xs font-semibold text-[#172B45]">
              Destination
            </label>
            <PlaceAutocompleteInput
              id="edit-trip-destination"
              maxLength={120}
              value={form.destination}
              onChange={(nextDest) => setForm((prev) => ({ ...prev, destination: nextDest }))}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#397FC5] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="edit-trip-starting" className="mb-1 block text-xs font-semibold text-[#172B45]">
              Starting Location
            </label>
            <PlaceAutocompleteInput
              id="edit-trip-starting"
              maxLength={120}
              value={form.startingLocation}
              onChange={(nextOrigin) => setForm((prev) => ({ ...prev, startingLocation: nextOrigin }))}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#397FC5] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="edit-trip-start" className="mb-1 block text-xs font-semibold text-[#172B45]">
              Start Date
            </label>
            <input
              id="edit-trip-start"
              type="date"
              min={getUtcTodayIsoDate()}
              value={form.startDate}
              onChange={(e) => setForm((prev) => ({
                ...prev,
                startDate: e.target.value,
                endDate: prev.endDate < e.target.value ? e.target.value : prev.endDate,
              }))}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#397FC5] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="edit-trip-end" className="mb-1 block text-xs font-semibold text-[#172B45]">
              End Date
            </label>
            <input
              id="edit-trip-end"
              type="date"
              min={form.startDate || undefined}
              value={form.endDate}
              onChange={(e) => setForm((prev) => ({ ...prev, endDate: e.target.value }))}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#397FC5] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="edit-trip-members" className="mb-1 block text-xs font-semibold text-[#172B45]">
              Number of Travellers
            </label>
            <input
              id="edit-trip-members"
              type="number"
              min={acceptedCount}
              max={30}
              value={form.expectedMembers}
              onChange={(e) => setForm((prev) => ({ ...prev, expectedMembers: e.target.value }))}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#397FC5] focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Minimum {acceptedCount} (accepted trip members are never removed).
            </p>
          </div>

          <div>
            <BudgetSelector
              id="edit-trip-budget"
              label="Organizer / Default Budget per Person"
              value={form.budgetPerPerson}
              onChange={(value) => setForm((prev) => ({ ...prev, budgetPerPerson: value }))}
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="edit-trip-description" className="mb-1 block text-xs font-semibold text-[#172B45]">
              Trip Description & Notes
            </label>
            <textarea
              id="edit-trip-description"
              rows={3}
              maxLength={1000}
              placeholder="Share key goals, must-see spots, pace, or group notes..."
              value={form.description}
              onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#397FC5] focus:outline-none"
            />
          </div>
        </div>

        {hasItinerary && itineraryAffectingChanged && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-900">
            <p className="font-semibold">Itinerary-affecting changes detected</p>
            <p className="mt-1">
              Changing destination, starting location, dates, or budget invalidates existing approvals so members can review the updated plan. You can save now or save and immediately regenerate the AI itinerary.
            </p>
          </div>
        )}

        {requiresReopen && (
          <label className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-900">
            <input
              type="checkbox"
              checked={reopenConfirmed}
              onChange={(e) => setReopenConfirmed(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-rose-300 text-[#397FC5] focus:ring-[#397FC5]"
            />
            <span>
              <strong className="inline-flex items-center gap-1"><AlertTriangle className="h-3.5 w-3.5" /> Reopen finalized itinerary:</strong>{' '}
              Preserve the finalized itinerary in version history and clear current approvals so these edits can be applied.
            </span>
          </label>
        )}

        {error && (
          <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </p>
        )}

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant={hasItinerary && itineraryAffectingChanged ? 'outline' : 'primary'}
            disabled={busy}
            onClick={() => handleSubmit(false)}
          >
            {savingMode === 'save' ? 'Saving...' : 'Save Changes'}
          </Button>
          {(hasItinerary || itineraryAffectingChanged) && (
            <Button
              disabled={busy}
              onClick={() => handleSubmit(true)}
              iconLeft={savingMode === 'regenerate' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            >
              {savingMode === 'regenerate' ? 'Saving & Regenerating...' : 'Save & Regenerate Itinerary'}
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}

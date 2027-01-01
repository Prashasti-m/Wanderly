import React, { useEffect, useState } from 'react';
import { Copy, Calendar } from 'lucide-react';
import Modal from '../../components/Modal';
import DateField from '../../components/DateField';
import Button from '../../components/Button';
import { getTripDurationDays, getUtcTodayIsoDate } from '../../utils/formatters';

function addDaysToIso(isoDate, days) {
  const [year, month, day] = isoDate.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
}

export default function DuplicateTripModal({
  isOpen,
  onClose,
  trip,
  onConfirm,
}) {
  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen || !trip) return;
    const today = getUtcTodayIsoDate();
    const duration = getTripDurationDays(trip.startDate, trip.endDate);
    setName(`${trip.name} (Copy)`);
    setStartDate(today);
    setEndDate(addDaysToIso(today, Math.max(0, duration - 1)));
    setError('');
  }, [isOpen, trip]);

  if (!trip) return null;

  const durationDays = startDate && endDate && endDate >= startDate
    ? getTripDurationDays(startDate, endDate)
    : 0;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Enter a name for the new trip.');
      return;
    }
    if (!startDate || !endDate) {
      setError('Select both start and end dates.');
      return;
    }
    if (endDate < startDate) {
      setError('End date cannot be earlier than start date.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      await onConfirm({
        name: name.trim(),
        startDate,
        endDate,
      });
    } catch (submitError) {
      setError(submitError.message || 'Unable to duplicate this trip.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => !submitting && onClose()}
      title="Duplicate / Plan Again"
      subtitle={`Create a fresh Draft trip based on ${trip.destination}`}
      size="sm"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="rounded border border-action/15 bg-paper p-3.5 text-xs leading-relaxed text-muted">
          Copies the destination, your preferences, and itinerary schedule into a separate <strong>Draft</strong> trip. Old expenses, members, and invitations are <strong>not</strong> copied, and the original completed trip stays unchanged.
        </div>

        <div>
          <label className="field-label">
            New trip name
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError('');
            }}
            maxLength={120}
            className="field"
          />
        </div>

        <div>
          <p className="field-label">Dates</p>
          <DateField
            compact
            start={startDate}
            end={endDate}
            min={getUtcTodayIsoDate()}
            onChange={(start, end) => {
              setStartDate(start);
              setEndDate(end);
              setError('');
            }}
          />
        </div>

        {durationDays > 0 && (
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-muted">
            <Calendar className="h-3.5 w-3.5 text-action" />
            {durationDays} {durationDays === 1 ? 'day' : 'days'} selected
          </p>
        )}

        {error && <p role="alert" className="text-xs text-rose-600">{error}</p>}

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" disabled={submitting} onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={submitting}
            iconLeft={<Copy className="h-4 w-4" />}
          >
            {submitting ? 'Creating draft...' : 'Create draft trip'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Loader from '../components/Loader';
import AppLayout from '../layouts/AppLayout';
import Button from '../components/Button';
import MemberPreferencesForm from '../features/preferences/MemberPreferencesForm';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useTrips } from '../context/TripContext';
import { formatDateRange } from '../utils/formatters';

export default function TripPreferencesPage() {
  const { tripId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();
  const { getTripById, fetchTripById, submitMemberPreferences } = useTrips();
  const trip = getTripById(tripId);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let active = true;
    fetchTripById(tripId)
      .catch((error) => {
        if (active) setLoadError(error.message || 'Unable to load this trip.');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => { active = false; };
  }, [fetchTripById, tripId]);

  const currentMember = trip?.members?.find(
    (member) => String(member.userId || member.id) === String(user?.id)
  );
  const initialPreferences = useMemo(() => currentMember ? ({
    submitted: currentMember.preferencesSubmitted === true,
    budget: currentMember.budget,
    travelVibe: currentMember.vibe,
    interests: currentMember.interests || [],
    foodPreferences: currentMember.foodPreferences || [],
    accommodationPreferences: currentMember.accommodationPreferences || [],
    activityPreferences: currentMember.activityPreferences || [],
  }) : null, [currentMember]);

  const handleSubmit = async (preferences) => {
    setIsSaving(true);
    try {
      await submitMemberPreferences(tripId, preferences);
      showToast('Your preferences were saved. Welcome to the trip!');
      navigate(`/trips/${tripId}`, { replace: true });
    } catch (error) {
      showToast(error.message || 'Unable to save your preferences.', 'error');
      throw error;
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <AppLayout title="Your trip preferences">
        <Loader title="Fetching your answers" />
      </AppLayout>
    );
  }

  if (!trip || !currentMember) {
    return (
      <AppLayout title="Trip preferences">
        <div className="panel p-7 text-center">
          <p role="alert" className="text-sm text-slate-600">{loadError || 'You are not a member of this trip.'}</p>
          <Link to="/dashboard" className="mt-5 inline-block"><Button variant="outline">Back to dashboard</Button></Link>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout title="Your trip preferences" subtitle={`${trip.name}, ${trip.destination}`}>
      <div className="mx-auto max-w-3xl space-y-3 sm:space-y-5">
        <Link
          to={`/trips/${tripId}`}
          className="inline-flex min-h-11 items-center gap-2 text-[15px] font-semibold text-action hover:text-navy"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to trip
        </Link>

        <p className="max-w-2xl text-[15px] leading-relaxed text-ink sm:text-lg sm:leading-relaxed">
          Tell the group how you like to travel. The plan takes everyone&apos;s budget and interests into account.{' '}
          <span className="tnum text-muted">{formatDateRange(trip.startDate, trip.endDate)}.</span>
        </p>

        <MemberPreferencesForm
          initialPreferences={initialPreferences}
          onSubmit={handleSubmit}
          isSaving={isSaving}
          title="Your individual preferences"
          description="Set your own budget, travel vibe, and interests. You can update them later."
          submitLabel="Save preferences & open trip"
          budgetLabel="Your individual budget"
        />
      </div>
    </AppLayout>
  );
}

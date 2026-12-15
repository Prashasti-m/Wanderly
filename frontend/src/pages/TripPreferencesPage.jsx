import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Calendar, MapPin } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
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
      <AppLayout title="Your Trip Preferences">
        <div className="flex justify-center rounded-3xl border border-slate-100 bg-white py-16 shadow-soft">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#087E83] border-t-transparent" />
        </div>
      </AppLayout>
    );
  }

  if (!trip || !currentMember) {
    return (
      <AppLayout title="Trip Preferences">
        <div className="rounded-3xl border border-slate-100 bg-white p-7 text-center shadow-soft">
          <p role="alert" className="text-sm text-slate-600">{loadError || 'You are not a member of this trip.'}</p>
          <Link to="/dashboard" className="mt-5 inline-block"><Button variant="outline">Back to Dashboard</Button></Link>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout title="Your Trip Preferences" subtitle={`${trip.name} · ${trip.destination}`}>
      <div className="mx-auto max-w-3xl space-y-5">
        <Link
          to={`/trips/${tripId}`}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#087E83] hover:text-[#066367]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to trip
        </Link>

        <div className="rounded-3xl bg-gradient-to-br from-[#087E83] to-[#066367] p-6 text-white shadow-card sm:p-8">
          <h1 className="font-display text-2xl font-extrabold sm:text-3xl">Welcome to Wanderly! Let&apos;s understand how you like to travel.</h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/85">
            Your preferences will help us create an itinerary that considers everyone&apos;s budget and interests.
          </p>
          <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-xs text-white/85">
            <span className="inline-flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 text-[#FFAA5C]" />{trip.destination}</span>
            <span className="inline-flex items-center gap-1.5"><Calendar className="h-3.5 w-3.5 text-[#65B9D2]" />{formatDateRange(trip.startDate, trip.endDate)}</span>
          </div>
        </div>

        <MemberPreferencesForm
          initialPreferences={initialPreferences}
          onSubmit={handleSubmit}
          isSaving={isSaving}
          title="Your Individual Preferences"
          description="Set your own budget, travel vibe, and interests. You can update them later."
          submitLabel="Save Preferences & Open Trip"
          budgetLabel="Your Individual Budget"
        />
      </div>
    </AppLayout>
  );
}

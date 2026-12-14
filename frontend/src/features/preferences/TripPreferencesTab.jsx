import React, { useState } from 'react';
import { CheckCircle2, Clock3, Sparkles } from 'lucide-react';
import MemberAvatar from '../../components/MemberAvatar';
import MemberPreferencesForm from './MemberPreferencesForm';
import { useAuth } from '../../context/AuthContext';
import { useTrips } from '../../context/TripContext';
import { useToast } from '../../context/ToastContext';
import { formatCurrency } from '../../utils/formatters';
import { getGroupPreferences } from '../../utils/preferences';

export default function TripPreferencesTab({ trip }) {
  const { user } = useAuth();
  const { submitMemberPreferences } = useTrips();
  const { showToast } = useToast();
  const [isSaving, setIsSaving] = useState(false);
  const groupPreferences = getGroupPreferences(trip);
  const currentMember = (trip.members || []).find(
    (member) => String(member.userId || member.id) === String(user?.id)
  );
  const handleSave = async (preferences) => {
    setIsSaving(true);
    try {
      await submitMemberPreferences(trip.id, preferences);
      showToast('Your individual preferences were saved!');
    } catch (error) {
      showToast(error.message || 'Unable to save your preferences.', 'error');
      throw error;
    } finally {
      setIsSaving(false);
    }
  };

  const initialPreferences = currentMember ? {
    submitted: currentMember.preferencesSubmitted === true,
    budget: currentMember.budget,
    travelVibe: currentMember.vibe,
    interests: currentMember.interests || [],
  } : null;

  return (
    <div className="grid gap-6 xl:grid-cols-12">
      <section className="space-y-5 xl:col-span-7">
        <div className="rounded-3xl border border-slate-100 bg-white p-5 shadow-soft sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[#172B4D]">Group Preferences</h2>
              <p className="mt-1 text-xs text-slate-500">
                {groupPreferences.submittedCount} submitted · {groupPreferences.pendingCount} pending · each budget belongs to that member.
              </p>
            </div>
            <div className="rounded-2xl bg-[#087E83]/10 px-4 py-2.5 text-right">
              <p className="text-[10px] font-bold uppercase tracking-wide text-[#087E83]">Combined Submitted Budgets</p>
              <p className="font-display text-lg font-extrabold text-[#172B4D]">{formatCurrency(groupPreferences.totalGroupBudget)}</p>
            </div>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {groupPreferences.members.map((member) => (
              <article key={member.userId} className="rounded-2xl border border-slate-100 bg-[#F8FAFC] p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <MemberAvatar name={member.name} color={member.avatarColor} size="md" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#172B4D]">{member.name}</p>
                      <p className="text-xs text-slate-500">
                        {String(member.userId) === String(user?.id) ? 'Your preferences' : 'Individual preferences'}
                      </p>
                    </div>
                  </div>
                  <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold ${
                    member.submitted ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                  }`}>
                    {member.submitted ? <CheckCircle2 className="h-3 w-3" /> : <Clock3 className="h-3 w-3" />}
                    {member.submitted ? 'Submitted' : 'Pending'}
                  </span>
                </div>
                {member.submitted ? (
                  <>
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-slate-500">Individual budget</span>
                      <span className="font-display text-sm font-bold text-[#087E83]">{formatCurrency(member.budget)}</span>
                    </div>
                    <p className="mt-2 text-xs text-slate-600"><span className="font-semibold text-[#172B4D]">Vibe:</span> {member.travelVibe}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {member.interests.map((interest) => (
                        <span key={interest} className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-medium text-[#42526E]">{interest}</span>
                      ))}
                    </div>
                  </>
                ) : (
                  <p className="mt-4 text-xs text-slate-500">Waiting for this member to add their own budget and travel preferences.</p>
                )}
              </article>
            ))}
          </div>
        </div>

        <div className="flex items-start gap-3 rounded-2xl border border-[#087E83]/10 bg-[#087E83]/5 p-4 text-xs leading-relaxed text-[#42526E]">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#087E83]" />
          The itinerary uses preferences submitted by accepted members. The creator can review who is included and regenerate it for the group at any time; pending invitees are excluded until they accept.
        </div>
      </section>

      <section className="xl:col-span-5">
        {currentMember ? (
          <MemberPreferencesForm
            initialPreferences={initialPreferences}
            onSubmit={handleSave}
            isSaving={isSaving}
            title="Your Budget & Travel Preferences"
            description="These are your individual preferences. You can update them any time."
            submitLabel="Save My Preferences"
            budgetLabel="Your Individual Budget"
          />
        ) : (
          <div className="rounded-3xl border border-slate-100 bg-white p-6 text-sm text-slate-500 shadow-soft">
            Your member profile is still loading. Refresh the trip to update your preferences.
          </div>
        )}
      </section>
    </div>
  );
}

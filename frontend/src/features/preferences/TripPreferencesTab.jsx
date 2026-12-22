import React, { useState } from 'react';
import { CheckCircle2, Clock3, Pencil, Sparkles } from 'lucide-react';
import Button from '../../components/Button';
import MemberAvatar from '../../components/MemberAvatar';
import Modal from '../../components/Modal';
import MemberPreferencesForm from './MemberPreferencesForm';
import { useAuth } from '../../context/AuthContext';
import { useTrips } from '../../context/TripContext';
import { useToast } from '../../context/ToastContext';
import { formatCurrency } from '../../utils/formatters';
import { getGroupPreferences } from '../../utils/preferences';

export default function TripPreferencesTab({ trip, readOnly = false, onSwitchToItinerary }) {
  const { user } = useAuth();
  const { submitMemberPreferences } = useTrips();
  const { showToast } = useToast();
  const isReadOnly = readOnly || trip.status === 'Completed';
  const [isSaving, setIsSaving] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const groupPreferences = getGroupPreferences(trip);
  const isOrganizer = String(
    typeof trip.createdBy === 'object' ? trip.createdBy?.id || trip.createdBy?._id : trip.createdBy
  ) === String(user?.id);
  const currentMember = (trip.members || []).find(
    (member) => String(member.userId || member.id) === String(user?.id)
  );
  const handleSave = async (preferences) => {
    setIsSaving(true);
    try {
      await submitMemberPreferences(trip.id, preferences);
      showToast('Your individual preferences were saved!');
      setEditModalOpen(false);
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
    foodPreferences: currentMember.foodPreferences || [],
    accommodationPreferences: currentMember.accommodationPreferences || [],
    activityPreferences: currentMember.activityPreferences || [],
  } : null;

  return (
    <div className="grid gap-6 xl:grid-cols-12">
      <section className="space-y-5 xl:col-span-7">
        <div className="rounded-3xl border border-slate-100 bg-white p-5 shadow-soft sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[#172B45]">Group Preferences</h2>
              <p className="mt-1 text-xs text-slate-500">
                {groupPreferences.submittedCount} submitted · {groupPreferences.pendingCount} pending · each budget belongs to that member.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {currentMember && !isReadOnly && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  iconLeft={<Pencil className="h-3.5 w-3.5" />}
                  onClick={() => setEditModalOpen(true)}
                >
                  {currentMember.preferencesSubmitted ? 'Edit My Preferences' : 'Add My Preferences'}
                </Button>
              )}
              <div className="rounded-2xl bg-[#397FC5]/10 px-4 py-2.5 text-right">
                <p className="text-[10px] font-bold uppercase tracking-wide text-[#397FC5]">Combined Submitted Budgets</p>
                <p className="font-display text-lg font-extrabold text-[#172B45]">{formatCurrency(groupPreferences.totalGroupBudget)}</p>
              </div>
            </div>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {groupPreferences.members.map((member) => {
              const isCurrentUser = String(member.userId) === String(user?.id);
              return (
              <article key={member.userId} className="rounded-2xl border border-slate-100 bg-[#F5F9FE] p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <MemberAvatar name={member.name} color={member.avatarColor} size="md" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#172B45]">{member.name}</p>
                      <p className="text-xs text-slate-500">
                        {isCurrentUser ? 'Your preferences' : 'Individual preferences'}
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
                      <span className="font-display text-sm font-bold text-[#397FC5]">{formatCurrency(member.budget)}</span>
                    </div>
                    <p className="mt-2 text-xs text-slate-600"><span className="font-semibold text-[#172B45]">Travel style:</span> {member.travelVibe}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {member.interests.map((interest) => (
                        <span key={interest} className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-medium text-[#64748B]">{interest}</span>
                      ))}
                    </div>
                    {member.foodPreferences?.length > 0 && (
                      <p className="mt-2 text-[11px] text-slate-600">
                        <span className="font-semibold text-[#172B45]">Food:</span> {member.foodPreferences.join(', ')}
                      </p>
                    )}
                    {member.accommodationPreferences?.length > 0 && (
                      <p className="mt-1 text-[11px] text-slate-600">
                        <span className="font-semibold text-[#172B45]">Stay:</span> {member.accommodationPreferences.join(', ')}
                      </p>
                    )}
                    {member.activityPreferences?.length > 0 && (
                      <p className="mt-1 text-[11px] text-slate-600">
                        <span className="font-semibold text-[#172B45]">Activities:</span> {member.activityPreferences.join(', ')}
                      </p>
                    )}
                  </>
                ) : (
                  <p className="mt-4 text-xs text-slate-500">Waiting for this member to add their own budget and travel preferences.</p>
                )}
                {isCurrentUser && !isReadOnly && (
                  <div className="mt-4 border-t border-slate-200/70 pt-3">
                    <button
                      type="button"
                      onClick={() => setEditModalOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#397FC5]/30 bg-white px-3 py-1.5 text-xs font-semibold text-[#397FC5] hover:bg-[#397FC5] hover:text-white transition-colors"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      {member.submitted ? 'Edit Preferences' : 'Add Preferences'}
                    </button>
                  </div>
                )}
              </article>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-3 rounded-2xl border border-[#397FC5]/10 bg-[#397FC5]/5 p-4 text-xs leading-relaxed text-[#64748B] sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#397FC5]" />
            <span>
              The itinerary uses preferences submitted by accepted members. The creator can review who is included and regenerate it for the group at any time; pending invitees are excluded until they accept.
            </span>
          </div>
          {isOrganizer && !isReadOnly && onSwitchToItinerary && (trip.itinerary?.length > 0) && (
            <button
              type="button"
              onClick={onSwitchToItinerary}
              className="shrink-0 rounded-xl bg-[#397FC5] px-3 py-2 text-xs font-semibold text-white hover:bg-[#123B63]"
            >
              Review &amp; Regenerate Itinerary
            </button>
          )}
        </div>
      </section>

      <section className="xl:col-span-5">
        {isReadOnly ? (
          <div className="rounded-3xl border border-slate-200/80 bg-slate-50 p-6 text-sm text-slate-600 shadow-soft">
            <h3 className="font-display text-base font-bold text-[#172B4D]">Preferences Locked</h3>
            <p className="mt-2 text-xs leading-relaxed">
              This trip is completed. Individual budgets and travel preferences are preserved in read-only mode.
            </p>
          </div>
        ) : currentMember ? (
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

      {currentMember && !isReadOnly && (
        <Modal
          isOpen={editModalOpen}
          onClose={() => !isSaving && setEditModalOpen(false)}
          title="Edit Your Travel Preferences"
          subtitle="Update your budget, travel style, interests, food, stay, and activity preferences."
          size="lg"
        >
          <MemberPreferencesForm
            initialPreferences={initialPreferences}
            onSubmit={handleSave}
            onCancel={() => setEditModalOpen(false)}
            isSaving={isSaving}
            showHeader={false}
            submitLabel="Save Preferences"
            budgetLabel="Your Individual Budget"
            budgetInputId="member-budget-modal"
            className="space-y-5"
          />
        </Modal>
      )}
    </div>
  );
}

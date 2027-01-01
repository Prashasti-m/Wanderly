import React, { useMemo, useState } from 'react';
import { ArrowRight, Pencil } from 'lucide-react';
import Button from '../../components/Button';
import MemberAvatar from '../../components/MemberAvatar';
import SectionHead from '../../components/SectionHead';
import MemberPreferencesForm from './MemberPreferencesForm';
import { useAuth } from '../../context/AuthContext';
import { useTrips } from '../../context/TripContext';
import { useToast } from '../../context/ToastContext';
import { formatCurrency } from '../../utils/formatters';
import { getGroupPreferences } from '../../utils/preferences';
import { firstName } from '../../utils/tripInsights';

/** Everyone's number on one scale, with the line the plan has to stay under. */
function BudgetScale({ members, userId }) {
  const submitted = members.filter((member) => member.submitted);
  const top = Math.max(1, ...submitted.map((member) => member.budget));
  const limit = Math.min(...submitted.map((member) => member.budget));

  return (
    <section className="rounded-3xl bg-navy p-5 text-white shadow-card sm:p-9">
      <div className="grid gap-x-10 gap-y-3 lg:grid-cols-12 lg:items-end">
        <div className="lg:col-span-7">
          <h3 className="text-lg font-medium text-pale">{submitted.length ? 'The plan has to fit' : 'No budgets yet'}</h3>
          {submitted.length > 0 && (
            <p className="tnum mt-1 text-[2.25rem] sm:text-[clamp(3rem,8vw,6rem)] font-bold leading-[0.92] tracking-[-0.05em]">
              {formatCurrency(limit)}
              <span className="ml-3 text-lg font-medium tracking-normal text-pale sm:text-xl">each</span>
            </p>
          )}
        </div>
        <p className="max-w-[44ch] text-base leading-relaxed text-pale lg:col-span-5">
          {submitted.length
            ? 'That is the lowest number anyone entered, so nobody has to ask for a cheaper trip.'
            : 'The first number anyone enters becomes the limit. The plan always fits the lowest one.'}
        </p>
      </div>

      <ul className="mt-8 space-y-3.5">
        {members.map((member) => (
          <li key={member.userId} className="grid grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-x-3.5 sm:grid-cols-[2.25rem_9rem_minmax(0,1fr)_6rem]">
            <MemberAvatar name={member.name} color={member.avatarColor} size="sm" className="!ring-white/30" />
            <span className="truncate text-base font-medium">{String(member.userId) === String(userId) ? 'You' : firstName(member.name)}</span>
            <span aria-hidden="true" className="relative order-last col-span-3 mt-2 block h-9 overflow-hidden rounded-lg bg-white/10 sm:order-none sm:col-span-1 sm:mt-0">
              {member.submitted && (
                <>
                  <span className="bar-grow absolute inset-y-0 left-0 rounded-lg bg-blue" style={{ width: `${(member.budget / top) * 100}%` }} />
                  <span className="bar-grow absolute inset-y-0 left-0 rounded-lg bg-sky" style={{ width: `${(limit / top) * 100}%` }} />
                </>
              )}
            </span>
            <span className={`tnum text-right ${member.submitted ? 'text-lg font-bold tracking-[-0.02em]' : 'text-[15px] text-pale'}`}>
              {member.submitted ? formatCurrency(member.budget) : 'Waiting'}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

const KINDS = [
  ['interests', 'To do'],
  ['foodPreferences', 'To eat'],
  ['accommodationPreferences', 'To sleep'],
  ['activityPreferences', 'To see'],
];

/** What people picked, the most wanted first, with the faces behind each one. */
function SharedTastes({ members }) {
  const tastes = useMemo(() => {
    const found = new Map();
    const add = (label, kind, member) => {
      const key = label.trim().toLowerCase();
      if (!key) return;
      const entry = found.get(key) || { label: label.trim(), kind, people: [] };
      if (!entry.people.includes(member)) entry.people.push(member);
      found.set(key, entry);
    };
    members.filter((member) => member.submitted).forEach((member) => {
      String(member.travelVibe || '').split(',').forEach((vibe) => add(vibe, 'Style', member));
      KINDS.forEach(([field, kind]) => (member[field] || []).forEach((item) => add(item, kind, member)));
    });
    return [...found.values()].sort((a, b) => b.people.length - a.people.length);
  }, [members]);

  if (!tastes.length) return null;
  const most = tastes[0].people.length;

  return (
    <section>
      <h3 className="text-[1.375rem] sm:text-[1.75rem] font-bold leading-tight tracking-[-0.03em]">What this group is after</h3>
      <ul className="mt-5 grid gap-3 sm:grid-cols-2">
        {tastes.map((taste) => (
          <li
            key={taste.label}
            className={`flex items-center justify-between gap-4 rounded-2xl px-5 py-3.5 ${taste.people.length === most && most > 1 ? 'bg-pale' : 'bg-white shadow-card'}`}
          >
            <span className="min-w-0">
              <span className="block truncate text-base font-semibold leading-tight">{taste.label}</span>
              <span className="text-sm text-muted">{taste.kind}</span>
            </span>
            <span className="flex shrink-0 -space-x-0.5">
              {taste.people.map((person) => (
                <MemberAvatar key={person.userId} name={person.name} color={person.avatarColor} size="sm" />
              ))}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function MyChoices({ member, onEdit }) {
  const rows = [
    ['How you travel', member.vibe],
    ['To do', (member.interests || []).join(', ')],
    ['To eat', (member.foodPreferences || []).join(', ')],
    ['To sleep', (member.accommodationPreferences || []).join(', ')],
    ['To see', (member.activityPreferences || []).join(', ')],
  ];
  return (
    <section className="panel p-5 sm:p-8">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-[1.375rem] sm:text-[1.75rem] font-bold leading-tight tracking-[-0.03em]">Your choices</h3>
          <p className="tnum mt-1 text-base text-muted">Up to {formatCurrency(member.budget)}</p>
        </div>
        {onEdit && (
          <Button variant="outline" iconLeft={<Pencil className="h-4 w-4" />} onClick={onEdit}>
            Edit my preferences
          </Button>
        )}
      </div>
      <dl className="mt-5">
        {rows.map(([term, detail]) => (
          <div key={term} className="grid grid-cols-[7.5rem_1fr] gap-4 border-t border-line py-3.5 text-base">
            <dt className="text-muted">{term}</dt>
            <dd className={detail ? 'font-medium' : 'text-muted'}>{detail || 'Anything'}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export default function TripPreferencesTab({ trip, readOnly = false, onSwitchToItinerary }) {
  const { user } = useAuth();
  const { submitMemberPreferences } = useTrips();
  const { showToast } = useToast();
  const isReadOnly = readOnly || trip.status === 'Completed';
  const [isSaving, setIsSaving] = useState(false);
  const groupPreferences = getGroupPreferences(trip);
  const isOrganizer = String(
    typeof trip.createdBy === 'object' ? trip.createdBy?.id || trip.createdBy?._id : trip.createdBy
  ) === String(user?.id);
  const currentMember = (trip.members || []).find(
    (member) => String(member.userId || member.id) === String(user?.id)
  );
  const submitted = currentMember?.preferencesSubmitted === true;
  const [editing, setEditing] = useState(false);

  const handleSave = async (preferences) => {
    setIsSaving(true);
    try {
      await submitMemberPreferences(trip.id, preferences);
      showToast('Your preferences are saved.');
      setEditing(false);
    } catch (error) {
      showToast(error.message || 'Unable to save your preferences.', 'error');
      throw error;
    } finally {
      setIsSaving(false);
    }
  };

  const initialPreferences = currentMember ? {
    submitted,
    budget: currentMember.budget,
    travelVibe: currentMember.vibe,
    interests: currentMember.interests || [],
    foodPreferences: currentMember.foodPreferences || [],
    accommodationPreferences: currentMember.accommodationPreferences || [],
    activityPreferences: currentMember.activityPreferences || [],
  } : null;

  return (
    <div className="space-y-7 sm:space-y-10">
      <SectionHead
        title="What everyone wants"
        description={`${groupPreferences.submittedCount} of ${groupPreferences.members.length} have answered. Together that makes ${formatCurrency(groupPreferences.totalGroupBudget)}.`}
      >
        {isOrganizer && !isReadOnly && onSwitchToItinerary && trip.itinerary?.length > 0 && (
          <Button variant="outline" onClick={onSwitchToItinerary} iconRight={<ArrowRight className="h-4 w-4" />}>
            Update the plan to match
          </Button>
        )}
      </SectionHead>

      <BudgetScale members={groupPreferences.members} userId={user?.id} />

      <div className="grid gap-7 sm:gap-10 lg:grid-cols-2 lg:items-start">
        {!currentMember ? (
          <p className="panel p-6 text-base text-muted">Your member profile is still loading. Refresh the trip to update your preferences.</p>
        ) : !isReadOnly && (editing || !submitted) ? (
          <div className="unfold">
            <MemberPreferencesForm
              initialPreferences={initialPreferences}
              onSubmit={handleSave}
              onCancel={submitted ? () => setEditing(false) : undefined}
              isSaving={isSaving}
              title={submitted ? 'Change your choices' : 'Add yours'}
              description="Only your own answers. You can change them any time."
              submitLabel="Save preferences"
              budgetLabel="What are you happy to spend?"
            />
          </div>
        ) : (
          <MyChoices member={currentMember} onEdit={isReadOnly ? undefined : () => setEditing(true)} />
        )}
        <SharedTastes members={groupPreferences.members} />
      </div>
    </div>
  );
}

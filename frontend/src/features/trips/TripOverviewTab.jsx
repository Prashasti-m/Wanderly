import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Pencil, RotateCw, Trash2, UserPlus } from 'lucide-react';
import Button from '../../components/Button';
import MemberAvatar from '../../components/MemberAvatar';
import Modal from '../../components/Modal';
import SmartImage from '../../components/SmartImage';
import NeedsYou from './NeedsYou';
import StageTrack from './StageTrack';
import TripPhotoStage from './TripPhotoStage';
import { useTrips } from '../../context/TripContext';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import { calculateExpenseSplits } from '../../utils/splitCalculator';
import {
  formatCurrency,
  formatDate,
} from '../../utils/formatters';
import { isValidGmailAddress, normalizeEmail } from '../../utils/validators';
import { getGroupPreferences } from '../../utils/preferences';
import { getTasks } from '../../utils/tripInsights';

export default function TripOverviewTab({
  trip,
  readOnly = false,
  invitationsLoading = false,
  invitationsError = '',
  onSwitchTab,
  onEditTrip,
}) {
  const {
    inviteMemberToTrip,
    removeTripInvitation,
    resendTripInvitation,
  } = useTrips();

  const { user } = useAuth();
  const { showToast } = useToast();

  const isReadOnly = readOnly || trip.status === 'Completed';

  const [inviteOpen, setInviteOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState('');
  const [workingInvitationId, setWorkingInvitationId] = useState('');

  const memberCount = trip.members?.length || 1;
  const groupPreferences = getGroupPreferences(trip);
  const totalGroupBudget = groupPreferences.totalGroupBudget;

  const { totalSpent } = calculateExpenseSplits(
    trip.members,
    trip.expenses
  );


  const packedCount = (trip.packingList || []).filter(
    (i) => i.packed
  ).length;

  const totalPack = (trip.packingList || []).length;

  const tripOwnerId =
    typeof trip.createdBy === 'object'
      ? trip.createdBy?.id || trip.createdBy?._id
      : trip.createdBy;

  const isOrganizer =
    String(tripOwnerId || '') === String(user?.id || '');

  // Send invitation
  const handleInviteSubmit = async (e) => {
    e.preventDefault();

    const cleanEmail = normalizeEmail(email);

    if (!isValidGmailAddress(cleanEmail)) {
      setEmailError(
        'Enter a valid Gmail address ending in @gmail.com.'
      );
      return;
    }

    if (
      trip.members.some(
        (m) => m.email.toLowerCase() === cleanEmail
      ) ||
      trip.invitations?.some(
        (invite) => invite.email.toLowerCase() === cleanEmail
      )
    ) {
      setEmailError(
        'This friend is already a member or has been invited.'
      );
      return;
    }

    setWorkingInvitationId('new');

    try {
      const invitation = await inviteMemberToTrip(
        trip.id,
        cleanEmail
      );

      showToast(
        invitation.deliveryStatus === 'sent'
          ? `Invitation sent to ${cleanEmail}.`
          : `Invitation saved for ${cleanEmail}, but the email could not be delivered.`,
        invitation.deliveryStatus === 'sent'
          ? 'success'
          : 'error'
      );

      setEmail('');
      setEmailError('');
      setInviteOpen(false);
    } catch (error) {
      setEmailError(
        error.message || 'Unable to send this invitation.'
      );
    } finally {
      setWorkingInvitationId('');
    }
  };

  // Remove pending invitation
  const handleRemoveInvitation = async (invitation) => {
    setWorkingInvitationId(invitation.id);

    try {
      await removeTripInvitation(
        trip.id,
        invitation.id
      );

      showToast(
        `Pending invitation to ${invitation.email} removed.`,
        'info'
      );
    } catch (error) {
      showToast(
        error.message || 'Unable to remove this invitation.',
        'error'
      );
    } finally {
      setWorkingInvitationId('');
    }
  };

  // Resend invitation
  const handleResendInvitation = async (invitation) => {
    setWorkingInvitationId(invitation.id);

    try {
      const updated = await resendTripInvitation(
        trip.id,
        invitation.id
      );

      showToast(
        updated.deliveryStatus === 'sent'
          ? `Invitation resent to ${invitation.email}.`
          : `The email to ${invitation.email} could not be delivered.`,
        updated.deliveryStatus === 'sent'
          ? 'success'
          : 'error'
      );
    } catch (error) {
      showToast(
        error.message || 'Unable to resend this invitation.',
        'error'
      );
    } finally {
      setWorkingInvitationId('');
    }
  };

  const tasks = getTasks(trip, user);
  const spentShare = totalGroupBudget > 0 ? Math.min(100, (totalSpent / totalGroupBudget) * 100) : 0;
  const invitationNote = (invitation) => {
    if (invitation.status === 'Accepted') return 'Joined the trip';
    if (invitation.status === 'Rejected') return 'Said no';
    if (invitation.deliveryStatus === 'failed') return 'The email did not arrive, send it again';
    if (invitation.deliveryStatus === 'queued') return 'The email is on its way';
    if (new Date(invitation.expiresAt) <= new Date()) return 'Expired, send a fresh link';
    return 'Asked, no answer yet';
  };
  const heading = 'text-[1.375rem] sm:text-[clamp(1.75rem,3.4vw,2.5rem)] font-bold leading-[1.05] tracking-[-0.035em]';

  return (
    <div className="space-y-9 sm:space-y-14">
      <div>
        <TripPhotoStage trip={trip} />
        <div className="relative z-10 mx-auto -mt-6 max-w-[64rem] rounded-2xl bg-white p-4 shadow-float sm:px-8 sm:py-6">
          <StageTrack trip={trip} onOpen={onSwitchTab} />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[7fr_5fr]">
        <NeedsYou tasks={tasks} />
        <button
          type="button"
          onClick={() => onSwitchTab('expenses')}
          className="lift group flex flex-col rounded-2xl bg-navy p-5 text-left text-white shadow-card sm:p-8"
        >
          <span className="text-base font-medium text-pale sm:text-lg">Spent by the group</span>
          <span className="tnum mt-1 text-[2rem] sm:text-[clamp(2.75rem,5.4vw,4.25rem)] font-bold leading-none tracking-[-0.045em]">{formatCurrency(totalSpent)}</span>
          <span aria-hidden="true" className="mt-4 block h-3 sm:mt-6 overflow-hidden rounded-full bg-white/15">
            <span className="bar-grow block h-full rounded-full bg-sky" style={{ width: `${spentShare}%` }} />
          </span>
          <span className="tnum mt-3 flex justify-between gap-4 text-base">
            <span>{totalGroupBudget > 0 ? `${Math.round((totalSpent / totalGroupBudget) * 100)}% of the budget` : 'No budgets in yet'}</span>
            <span>{formatCurrency(totalGroupBudget)}</span>
          </span>
          <span className="mt-auto flex items-center gap-2 pt-4 text-[15px] sm:pt-7 font-semibold">
            Open expenses <ArrowRight className="arrow-nudge h-4 w-4" />
          </span>
        </button>
      </div>

      {(trip.itinerary || []).length > 0 && (
        <section>
          <h2 className={heading}>The plan, day by day</h2>
          <ol className="no-scrollbar -mx-4 mt-3 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-6 sm:mt-5 sm:gap-5 sm:pb-10 sm:-mx-6 sm:scroll-px-6 sm:px-6 lg:-mx-10 lg:scroll-px-10 lg:px-10">
            {trip.itinerary.map((day) => {
              const picture = day.activities?.find((stop) => stop.image)?.image;
              return (
                <li key={day.day} className="min-w-[16rem] flex-1 sm:min-w-[18.5rem] snap-start">
                  <Link to={`/trips/${trip.id}?tab=itinerary&day=${day.day}`} className="lift group flex h-full flex-col overflow-hidden rounded-3xl bg-white shadow-card">
                    <span className="relative block h-32 sm:h-48 overflow-hidden">
                      <SmartImage src={picture || trip.coverImage} alt="" className="photo-zoom h-full w-full object-cover" />
                      <span aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(180deg,transparent_30%,rgba(15,33,56,0.78))]" />
                      <span className="absolute bottom-3 left-4 right-4 sm:bottom-4 sm:left-5 sm:right-5 text-white">
                        <span className="tnum block text-[15px]">Day {day.day}, {formatDate(day.date).replace(/,.*$/, '')}</span>
                        <span className="block truncate text-xl font-bold sm:text-2xl tracking-[-0.03em]">{String(day.title || '').replace(/^Day \d+:\s*/, '')}</span>
                      </span>
                    </span>
                    <span className="block flex-1 px-4 py-2.5 sm:px-5 sm:py-4">
                      {(day.activities || []).slice(0, 4).map((stop) => (
                        <span key={stop.id} className="grid grid-cols-[3.5rem_1fr] gap-2 py-1.5 text-[15px] leading-snug">
                          <span className="tnum font-bold text-action">{stop.startTime || stop.slot}</span>
                          <span className="line-clamp-2">{stop.title}</span>
                        </span>
                      ))}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      <div className="grid gap-x-12 gap-y-9 sm:gap-y-14 lg:grid-cols-[7fr_5fr]">
        <section className="min-w-0">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 className={heading}>Who is coming</h2>
            {isOrganizer && !isReadOnly && (
              <Button iconLeft={<UserPlus className="h-4 w-4" />} disabled={invitationsLoading} onClick={() => setInviteOpen(true)}>
                Invite friend
              </Button>
            )}
          </div>
          <ul className="panel mt-3.5 divide-y divide-line px-4 sm:mt-5 sm:px-7">
            {trip.members.map((member) => (
              <li key={member.id} className="grid grid-cols-[3rem_minmax(0,1fr)_auto] items-center gap-3.5 py-2.5 sm:gap-4 sm:py-4">
                <MemberAvatar name={member.name} color={member.avatarColor} size="lg" />
                <div className="min-w-0">
                  <p className="truncate text-base font-semibold leading-tight sm:leading-tight sm:text-lg leading-tight tracking-[-0.015em]">{member.name}</p>
                  <p className="mt-0.5 line-clamp-1 sm:line-clamp-2 text-[15px] leading-snug text-muted">
                    {member.preferencesSubmitted ? [member.vibe, ...(member.interests || [])].filter(Boolean).join(', ') : 'Has not said what they like yet'}
                  </p>
                </div>
                <p className="tnum text-right">
                  {member.preferencesSubmitted ? (
                    <span className="text-base font-bold sm:text-lg tracking-[-0.02em]">{formatCurrency(member.budget)}</span>
                  ) : (
                    <span className="text-[15px] font-semibold text-amber-700">No budget</span>
                  )}
                </p>
              </li>
            ))}
            {isOrganizer && !invitationsLoading && (trip.invitations || []).map((invitation) => (
              <li key={invitation.id} className="grid grid-cols-[3rem_minmax(0,1fr)_auto] items-center gap-3.5 py-2.5 sm:gap-4 sm:py-4">
                <span className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-dashed border-slate-300 text-muted"><UserPlus className="h-5 w-5" /></span>
                <div className="min-w-0">
                  <p className="truncate text-base font-semibold leading-tight">{invitation.email}</p>
                  <p className="mt-0.5 text-[15px] leading-snug text-muted">{invitationNote(invitation)}</p>
                </div>
                {!isReadOnly && invitation.status === 'Pending' && (
                  <div className="flex">
                    {(invitation.deliveryStatus === 'failed' || new Date(invitation.expiresAt) <= new Date()) && (
                      <button
                        type="button"
                        disabled={workingInvitationId === invitation.id}
                        onClick={() => handleResendInvitation(invitation)}
                        className="tap flex h-11 w-11 items-center justify-center rounded-full text-action hover:bg-pale disabled:opacity-50"
                        aria-label={`Resend invitation to ${invitation.email}`}
                        title="Resend invitation"
                      >
                        <RotateCw className="h-4 w-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={workingInvitationId === invitation.id}
                      onClick={() => handleRemoveInvitation(invitation)}
                      className="tap flex h-11 w-11 items-center justify-center rounded-full text-muted hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                      aria-label={`Remove invitation to ${invitation.email}`}
                      title="Remove pending invitation"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
          {isOrganizer && invitationsLoading && <p role="status" className="mt-3 text-[15px] text-muted">Loading invitations</p>}
          {isOrganizer && !invitationsLoading && invitationsError && (
            <p role="alert" className="mt-3 rounded bg-rose-50 px-4 py-3 text-sm text-rose-700">Unable to load invitations. {invitationsError}</p>
          )}
        </section>

        <section className="min-w-0">
          <div className="flex items-end justify-between gap-4">
            <h2 className={heading}>Good to know</h2>
            {onEditTrip && (
              <Button variant="outline" iconLeft={<Pencil className="h-4 w-4" />} onClick={onEditTrip}>Edit trip</Button>
            )}
          </div>
          <dl className="mt-3.5 text-[15px] sm:mt-5 sm:text-base">
            {[
              ['Weather', trip.weatherSummary || 'The forecast appears closer to the date'],
              trip.weatherMeta?.tempMaxC != null && ['Temperature', `${trip.weatherMeta.tempMinC}° to ${trip.weatherMeta.tempMaxC}°, ${trip.weatherMeta.rainProbabilityMax ?? 0}% chance of rain`],
              ['Leaving from', trip.startingLocation || trip.destination],
              ['Travellers', `${memberCount} joined of ${Math.max(memberCount, Number(trip.expectedMembers) || 0)} planned`],
              ['Budgets', `${groupPreferences.submittedCount} of ${memberCount} in, ${formatCurrency(totalGroupBudget)} together`],
              ['Packing', totalPack ? `${packedCount} of ${totalPack} packed` : 'No list yet'],
            ].filter(Boolean).map(([term, detail]) => (
              <div key={term} className="grid grid-cols-[7rem_1fr] gap-4 border-t border-line py-2.5 sm:grid-cols-[8rem_1fr] sm:py-3.5">
                <dt className="text-muted">{term}</dt>
                <dd className="tnum font-medium">{detail}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      {/* Invite friend Modal */}
      <Modal
        isOpen={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Invite a friend"
        subtitle={`Add a group member to ${trip.name}`}
        size="sm"
      >
        <form
          onSubmit={handleInviteSubmit}
          className="space-y-4"
          noValidate
        >
          {user?.isEmailVerified === false && (
            <div className="rounded border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
              Please verify your email in{' '}
              <Link
                to="/settings"
                onClick={() => setInviteOpen(false)}
                className="font-bold underline underline-offset-2"
              >
                Account settings
              </Link>{' '}
              before sending trip invitations.
            </div>
          )}

          <div>
            <label className="field-label">
              Friend’s Email address
            </label>

            <input
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setEmailError('');
              }}
              placeholder="friend@gmail.com"
              className="field"
            />

            <p className="mt-1.5 text-xs text-muted">
              Invitations can only be sent to Gmail addresses.
            </p>

            {emailError && (
              <p className="mt-1.5 text-xs text-rose-600">
                {emailError}
              </p>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="ghost"
              onClick={() => setInviteOpen(false)}
            >
              Cancel
            </Button>

            <Button
              type="submit"
              disabled={workingInvitationId === 'new'}
            >
              {workingInvitationId === 'new'
                ? 'Sending...'
                : 'Send invite'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
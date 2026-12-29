import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Wallet,
  Calendar,
  CloudSun,
  UserPlus,
  Sparkles,
  ThumbsUp,
  Map as MapIcon,
  CheckSquare,
  Receipt,
  RotateCw,
  Trash2,
  Pencil,
} from 'lucide-react';
import BudgetCard from '../../components/BudgetCard';
import MemberAvatar from '../../components/MemberAvatar';
import Button from '../../components/Button';
import Modal from '../../components/Modal';
import { useTrips } from '../../context/TripContext';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import { calculateExpenseSplits } from '../../utils/splitCalculator';
import {
  formatCurrency,
  formatDateRange,
  getTripDurationDays,
} from '../../utils/formatters';
import { isValidGmailAddress, normalizeEmail } from '../../utils/validators';
import { getGroupPreferences } from '../../utils/preferences';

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

  const days = getTripDurationDays(trip.startDate, trip.endDate);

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

  return (
    <div className="space-y-6">

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <BudgetCard
          label="Total Group Budget"
          value={formatCurrency(totalGroupBudget)}
          subtext={`Combined submitted budgets · ${groupPreferences.submittedCount}/${memberCount} submitted`}
          icon={Wallet}
          tone="teal"
        />

        <BudgetCard
          label="Logged Expenses"
          value={formatCurrency(totalSpent)}
          subtext={`${trip.expenses?.length || 0} shared transactions`}
          icon={Receipt}
          tone="amber"
          progress={
            totalGroupBudget > 0
              ? (totalSpent / totalGroupBudget) * 100
              : 0
          }
        />

        <BudgetCard
          label="Trip Duration"
          value={`${days} ${days === 1 ? 'Day' : 'Days'}`}
          subtext={formatDateRange(
            trip.startDate,
            trip.endDate
          )}
          icon={Calendar}
          tone="sky"
        />

        <BudgetCard
          label="Packing Readiness"
          value={
            totalPack > 0
              ? `${Math.round((packedCount / totalPack) * 100)}%`
              : '0%'
          }
          subtext={`${packedCount} of ${totalPack} items packed`}
          icon={CheckSquare}
          tone="navy"
          progress={
            totalPack > 0
              ? (packedCount / totalPack) * 100
              : 0
          }
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">

        {/* Left: Members & Weather */}
        <div className="space-y-6 lg:col-span-2">

          {/* Travel Crew */}
          <div className="rounded-3xl border border-slate-100 bg-white p-6 shadow-soft">

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-[#172B45]">
                  Travel Crew ({memberCount})
                </h3>

                <p className="text-xs text-slate-500">
                  Everyone collaborates on voting, itineraries, and shared costs.
                </p>
              </div>

              {isOrganizer && !isReadOnly && (
                <Button
                  size="sm"
                  variant="secondary"
                  iconLeft={<UserPlus className="h-4 w-4" />}
                  disabled={invitationsLoading}
                  onClick={() => setInviteOpen(true)}
                >
                  Invite Friend
                </Button>
              )}
            </div>

            {/* Members */}
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {trip.members.map((member) => (
                <div
                  key={member.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-[#F5F9FE] p-3.5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <MemberAvatar
                      name={member.name}
                      color={member.avatarColor}
                      size="md"
                    />

                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#172B45]">
                        {member.name}
                      </p>

                      <p className="truncate text-xs text-slate-500">
                        {member.email}
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                        member.preferencesSubmitted
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {member.preferencesSubmitted
                        ? 'Preferences submitted'
                        : 'Preferences pending'}
                    </span>

                    {member.preferencesSubmitted && (
                      <p className="mt-1 text-[11px] font-semibold text-[#397FC5]">
                        {formatCurrency(member.budget)}
                      </p>
                    )}
                  </div>

                  {member.preferencesSubmitted && (
                    <div className="basis-full border-t border-slate-200/70 pt-2.5 text-xs text-slate-600 sm:ml-12">
                      <p>
                        <span className="font-semibold text-[#172B45]">
                          Vibe:
                        </span>{' '}
                        {member.vibe}
                      </p>

                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {[
                          ...(member.interests || []),
                          ...(member.foodPreferences || []),
                          ...(member.accommodationPreferences || []),
                          ...(member.activityPreferences || []),
                        ].map((tag, index) => (
                          <span
                            key={`${tag}-${index}`}
                            className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px]"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Invited Members */}
            {isOrganizer && (
              <div className="mt-6 border-t border-slate-100 pt-5">

                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-bold text-[#172B45]">
                      Invited Members
                    </h4>

                    <p className="mt-0.5 text-xs text-slate-500">
                      Invitation responses for this trip.
                    </p>
                  </div>

                  <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-600">
                    {invitationsLoading
                      ? '...'
                      : invitationsError
                        ? '-'
                        : trip.invitations?.length || 0}
                  </span>
                </div>

                {invitationsLoading ? (
                  <p
                    role="status"
                    className="mt-3 rounded-xl bg-[#F5F9FE] px-3.5 py-3 text-xs text-slate-500"
                  >
                    Loading invitations...
                  </p>
                ) : invitationsError ? (
                  <p
                    role="alert"
                    className="mt-3 rounded-xl bg-rose-50 px-3.5 py-3 text-xs text-rose-700"
                  >
                    Unable to load invitations. {invitationsError}
                  </p>
                ) : trip.invitations?.length ? (
                  <div className="mt-3 space-y-2">
                    {trip.invitations.map((invitation) => (
                      <div
                        key={invitation.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 bg-[#F5F9FE] px-3.5 py-3"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[#172B45]">
                            {invitation.email}
                          </p>

                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {invitation.status === 'Accepted'
                              ? 'Joined the trip.'
                              : invitation.status === 'Rejected'
                                ? 'Invitation declined.'
                                : invitation.deliveryStatus === 'failed'
                                  ? 'Email delivery failed. Try sending again.'
                                  : invitation.deliveryStatus === 'queued'
                                    ? 'Invitation email is queued for delivery.'
                                    : new Date(invitation.expiresAt) <= new Date()
                                      ? 'Invitation expired. Send a fresh link.'
                                      : 'Invitation email sent; waiting for a response.'}
                          </p>
                        </div>

                        <div className="flex items-center gap-2">

                          <span
                            className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                              invitation.status === 'Accepted'
                                ? 'bg-emerald-100 text-emerald-700'
                                : invitation.status === 'Rejected'
                                  ? 'bg-rose-100 text-rose-700'
                                  : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {invitation.status}
                          </span>

                          {/* Resend Invitation */}
                          {!isReadOnly &&
                            invitation.status === 'Pending' &&
                            (
                              invitation.deliveryStatus === 'failed' ||
                              new Date(invitation.expiresAt) <= new Date()
                            ) && (
                              <button
                                type="button"
                                disabled={
                                  workingInvitationId === invitation.id
                                }
                                onClick={() =>
                                  handleResendInvitation(invitation)
                                }
                                className="rounded-lg p-2 text-[#087E83] hover:bg-white disabled:opacity-50"
                                aria-label={`Resend invitation to ${invitation.email}`}
                                title="Resend invitation"
                              >
                                <RotateCw className="h-4 w-4" />
                              </button>
                            )}

                          {/* Remove Invitation */}
                          {!isReadOnly &&
                            invitation.status === 'Pending' && (
                              <button
                                type="button"
                                disabled={
                                  workingInvitationId === invitation.id
                                }
                                onClick={() =>
                                  handleRemoveInvitation(invitation)
                                }
                                className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                                aria-label={`Remove invitation to ${invitation.email}`}
                                title="Remove pending invitation"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-3 rounded-xl bg-[#F5F9FE] px-3.5 py-3 text-xs text-slate-500">
                    No invitations yet.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Quick Jump Modules */}
          <div className="rounded-3xl border border-slate-100 bg-white p-6 shadow-soft">

            <h3 className="font-display text-lg font-bold text-[#172B45]">
              Plan Together Faster
            </h3>

            <p className="mt-0.5 text-xs text-slate-500">
              Jump directly into any collaborative workspace module.
            </p>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {[
                {
                  tab: 'itinerary',
                  title: 'AI Day-Wise Itinerary',
                  desc: `${trip.itinerary?.length || 0} days mapped with morning to evening stops`,
                  icon: Sparkles,
                  color: 'text-[#397FC5] bg-[#397FC5]/10',
                },
                {
                  tab: 'voting',
                  title: 'Group Place Voting',
                  desc: `${trip.votingPlaces?.length || 0} spots open for team likes & votes`,
                  icon: ThumbsUp,
                  color: 'text-[#397FC5] bg-[#78B8ED]/15',
                },
                {
                  tab: 'map',
                  title: 'Interactive Route Map',
                  desc: 'Explore verified stops and routes on Google Maps',
                  icon: MapIcon,
                  color: 'text-[#397FC5] bg-[#78B8ED]/20',
                },
                {
                  tab: 'expenses',
                  title: 'Expense Split Ledger',
                  desc: 'Track receipts and see who owes whom',
                  icon: Receipt,
                  color: 'text-[#172B45] bg-slate-100',
                },
              ].map((card) => {
                const Icon = card.icon;

                return (
                  <button
                    key={card.tab}
                    type="button"
                    onClick={() => onSwitchTab(card.tab)}
                    className="flex items-start gap-3.5 rounded-2xl border border-slate-100 bg-[#F5F9FE] p-4 text-left transition-all hover:border-[#397FC5]/30 hover:bg-white hover:shadow-soft"
                  >
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${card.color}`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>

                    <div>
                      <p className="text-sm font-bold text-[#172B45]">
                        {card.title}
                      </p>

                      <p className="mt-0.5 text-xs text-slate-500">
                        {card.desc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Group Preferences & Weather Summary */}
        <div className="space-y-6">

          <div className="rounded-3xl border border-slate-100 bg-white p-6 shadow-soft">

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 text-[#397FC5]">
                <CloudSun className="h-5 w-5" />

                <h3 className="font-display text-base font-bold text-[#172B45]">
                  Destination Snapshot
                </h3>
              </div>

              {onEditTrip && (
                <button
                  type="button"
                  onClick={onEditTrip}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-[#172B45] hover:border-[#397FC5] hover:text-[#397FC5]"
                >
                  <Pencil className="h-3 w-3" />
                  Edit Trip
                </button>
              )}
            </div>

            <div className="mt-3 rounded-2xl bg-[#F8F9F1] px-4 py-3 text-xs font-medium text-[#172B45]">
              <p>
                {trip.weatherSummary ||
                  'Mild seasonal weather · Check forecast closer to departure'}
              </p>

              {trip.weatherMeta?.label && (
                <p className="mt-1 text-[11px] font-semibold text-[#397FC5]">
                  Basis: {trip.weatherMeta.label} (
                  {trip.weatherMeta.attribution || 'Open-Meteo'})
                </p>
              )}
            </div>

            <div className="mt-3 space-y-1.5 text-xs text-slate-600">
              <p>
                <span className="font-semibold text-[#172B45]">
                  Starting from:
                </span>{' '}
                {trip.startingLocation || trip.destination}
              </p>

              <p>
                <span className="font-semibold text-[#172B45]">
                  Planned travellers:
                </span>{' '}
                {trip.expectedMembers || memberCount} ({memberCount} joined)
              </p>

              {trip.description && (
                <p className="pt-1 text-xs leading-relaxed text-slate-600">
                  <span className="font-semibold text-[#172B45]">
                    Trip notes:
                  </span>{' '}
                  {trip.description}
                </p>
              )}
            </div>

            {/* Group Preferences */}
            <div className="mt-5 rounded-2xl border border-[#397FC5]/10 bg-[#F8F9F1] p-4">

              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Group Preferences
              </p>

              <p className="mt-1 font-display text-xl font-extrabold text-[#172B45]">
                {groupPreferences.submittedCount}/{memberCount} completed
              </p>

              <p className="mt-1 text-xs text-slate-600">
                Combined submitted budgets: {formatCurrency(totalGroupBudget)}
              </p>

              {onSwitchTab && (
                <button
                  type="button"
                  onClick={() => onSwitchTab('preferences')}
                  className="mt-3 text-xs font-bold text-[#397FC5] hover:underline"
                >
                  View each member&apos;s preferences
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Invite Friend Modal */}
      <Modal
        isOpen={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Invite a Friend"
        subtitle={`Add a group member to ${trip.name}`}
        size="sm"
      >
        <form
          onSubmit={handleInviteSubmit}
          className="space-y-4"
          noValidate
        >
          {user?.isEmailVerified === false && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
              Please verify your email in{' '}
              <Link
                to="/settings"
                onClick={() => setInviteOpen(false)}
                className="font-bold underline underline-offset-2"
              >
                Account Settings
              </Link>{' '}
              before sending trip invitations.
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#172B45]">
              Friend’s Email Address
            </label>

            <input
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setEmailError('');
              }}
              placeholder="friend@gmail.com"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#397FC5] focus:outline-none focus:ring-2 focus:ring-[#397FC5]/15"
            />

            <p className="mt-1.5 text-[11px] text-slate-500">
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
                : 'Send Invite'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
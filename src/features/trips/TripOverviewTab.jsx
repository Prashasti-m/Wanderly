import React, { useState } from 'react';
import {
  Users,
  Wallet,
  Calendar,
  CloudSun,
  UserPlus,
  Sparkles,
  ThumbsUp,
  Map as MapIcon,
  CheckSquare,
  Receipt,
} from 'lucide-react';
import BudgetCard from '../../components/BudgetCard';
import MemberAvatar from '../../components/MemberAvatar';
import Button from '../../components/Button';
import Modal from '../../components/Modal';
import { useTrips } from '../../context/TripContext';
import { useToast } from '../../context/ToastContext';
import { calculateExpenseSplits } from '../../utils/splitCalculator';
import { formatCurrency, formatDateRange, getTripDurationDays } from '../../utils/formatters';
import { isValidEmail } from '../../utils/validators';

export default function TripOverviewTab({ trip, onSwitchTab }) {
  const { inviteMemberToTrip } = useTrips();
  const { showToast } = useToast();
  const [inviteOpen, setInviteOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState('');

  const memberCount = trip.members?.length || 1;
  const totalGroupBudget = (Number(trip.budgetPerPerson) || 0) * memberCount;
  const { totalSpent } = calculateExpenseSplits(trip.members, trip.expenses);
  const days = getTripDurationDays(trip.startDate, trip.endDate);
  const packedCount = (trip.packingList || []).filter((i) => i.packed).length;
  const totalPack = (trip.packingList || []).length;

  const handleInviteSubmit = (e) => {
    e.preventDefault();
    if (!email.trim() || !isValidEmail(email)) {
      setEmailError('Please enter a valid email address.');
      return;
    }
    if (trip.members.some((m) => m.email.toLowerCase() === email.trim().toLowerCase())) {
      setEmailError('This friend is already part of the trip.');
      return;
    }
    inviteMemberToTrip(trip.id, email);
    showToast(`Invitation sent to ${email.trim()}`);
    setEmail('');
    setEmailError('');
    setInviteOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <BudgetCard
          label="Total Group Budget"
          value={formatCurrency(totalGroupBudget)}
          subtext={`${formatCurrency(trip.budgetPerPerson)} × ${memberCount} travelers`}
          icon={Wallet}
          tone="teal"
        />
        <BudgetCard
          label="Logged Expenses"
          value={formatCurrency(totalSpent)}
          subtext={`${trip.expenses?.length || 0} shared transactions`}
          icon={Receipt}
          tone="amber"
          progress={totalGroupBudget > 0 ? (totalSpent / totalGroupBudget) * 100 : 0}
        />
        <BudgetCard
          label="Trip Duration"
          value={`${days} ${days === 1 ? 'Day' : 'Days'}`}
          subtext={formatDateRange(trip.startDate, trip.endDate)}
          icon={Calendar}
          tone="sky"
        />
        <BudgetCard
          label="Packing Readiness"
          value={totalPack > 0 ? `${Math.round((packedCount / totalPack) * 100)}%` : '0%'}
          subtext={`${packedCount} of ${totalPack} items packed`}
          icon={CheckSquare}
          tone="navy"
          progress={totalPack > 0 ? (packedCount / totalPack) * 100 : 0}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Left: Members & Weather */}
        <div className="space-y-6 lg:col-span-2">
          <div className="rounded-3xl border border-slate-100 bg-white p-6 shadow-soft">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-[#172B4D]">
                  Travel Crew ({memberCount})
                </h3>
                <p className="text-xs text-slate-500">
                  Everyone collaborates on voting, itineraries, and shared costs.
                </p>
              </div>
              <Button
                size="sm"
                variant="secondary"
                iconLeft={<UserPlus className="h-4 w-4" />}
                onClick={() => setInviteOpen(true)}
              >
                Invite Friend
              </Button>
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {trip.members.map((member) => (
                <div
                  key={member.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-[#F8FAFC] p-3.5"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <MemberAvatar name={member.name} color={member.avatarColor} size="md" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#172B4D]">{member.name}</p>
                      <p className="truncate text-xs text-slate-500">{member.email}</p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        member.role === 'Organizer'
                          ? 'bg-[#087E83]/15 text-[#087E83]'
                          : 'bg-white text-slate-600 border border-slate-200'
                      }`}
                    >
                      {member.role}
                    </span>
                    <p className="mt-1 text-[11px] font-medium text-slate-500">
                      Budget: {formatCurrency(member.budget || trip.budgetPerPerson)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Quick Jump Modules */}
          <div className="rounded-3xl border border-slate-100 bg-white p-6 shadow-soft">
            <h3 className="font-display text-lg font-bold text-[#172B4D]">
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
                  color: 'text-[#087E83] bg-[#087E83]/10',
                },
                {
                  tab: 'voting',
                  title: 'Group Place Voting',
                  desc: `${trip.votingPlaces?.length || 0} spots open for team likes & votes`,
                  icon: ThumbsUp,
                  color: 'text-[#49A2BD] bg-[#65B9D2]/15',
                },
                {
                  tab: 'map',
                  title: 'Interactive Route Map',
                  desc: 'Explore pins across OpenStreetMap & Leaflet',
                  icon: MapIcon,
                  color: 'text-[#F08E35] bg-[#FFAA5C]/20',
                },
                {
                  tab: 'expenses',
                  title: 'Expense Split Ledger',
                  desc: 'Track receipts and see who owes whom',
                  icon: Receipt,
                  color: 'text-[#172B4D] bg-slate-100',
                },
              ].map((card) => {
                const Icon = card.icon;
                return (
                  <button
                    key={card.tab}
                    type="button"
                    onClick={() => onSwitchTab(card.tab)}
                    className="flex items-start gap-3.5 rounded-2xl border border-slate-100 bg-[#F8FAFC] p-4 text-left transition-all hover:border-[#087E83]/30 hover:bg-white hover:shadow-soft"
                  >
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${card.color}`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-[#172B4D]">{card.title}</p>
                      <p className="mt-0.5 text-xs text-slate-500">{card.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Trip Vibe & Weather Summary */}
        <div className="space-y-6">
          <div className="rounded-3xl border border-slate-100 bg-white p-6 shadow-soft">
            <div className="flex items-center gap-2.5 text-[#087E83]">
              <CloudSun className="h-5 w-5" />
              <h3 className="font-display text-base font-bold text-[#172B4D]">
                Destination Snapshot
              </h3>
            </div>
            <p className="mt-3 rounded-2xl bg-[#F0F9FC] px-4 py-3 text-xs font-medium text-[#172B4D]">
              {trip.weatherSummary || 'Mild seasonal weather · Check forecast closer to departure'}
            </p>

            <div className="mt-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Primary Group Vibe
              </p>
              <span className="mt-2 inline-flex items-center rounded-full bg-[#087E83]/10 px-3.5 py-1.5 text-xs font-bold text-[#087E83]">
                {trip.vibe}
              </span>
            </div>

            <div className="mt-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Shared Interests
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {(trip.interests || []).map((interest) => (
                  <span
                    key={interest}
                    className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 px-2.5 py-1 text-xs font-medium text-[#42526E]"
                  >
                    {interest}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-3xl bg-gradient-to-br from-[#087E83] to-[#066367] p-6 text-white shadow-soft">
            <div className="flex items-center gap-2 text-[#FFAA5C]">
              <Users className="h-4 w-4" />
              <span className="text-xs font-bold uppercase tracking-wider">Future AI Sync</span>
            </div>
            <h4 className="mt-2 font-display text-lg font-bold">
              CrewAI Multi-Agent Ready
            </h4>
            <p className="mt-1.5 text-xs leading-relaxed text-white/85">
              This workspace structure is ready to connect with FastAPI + CrewAI agents for live
              flight/hotel price checks and personalized daily pacing.
            </p>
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
        <form onSubmit={handleInviteSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#172B4D] mb-1.5">
              Friend’s Email Address
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setEmailError('');
              }}
              placeholder="friend@example.com"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#087E83] focus:outline-none focus:ring-2 focus:ring-[#087E83]/15"
            />
            {emailError && <p className="mt-1.5 text-xs text-rose-600">{emailError}</p>}
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setInviteOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Send Invite</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

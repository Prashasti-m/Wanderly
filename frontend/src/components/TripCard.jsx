import React from 'react';
import { Calendar, MapPin, Users, Wallet, ArrowRight, Receipt, Copy, CheckCircle2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import SmartImage from './SmartImage';
import { MemberAvatarGroup } from './MemberAvatar';
import { formatCurrency, formatDateRange, getTripDurationDays } from '../utils/formatters';
import { getGroupPreferences } from '../utils/preferences';

const STATUS_STYLES = {
  Draft: 'bg-slate-100 text-slate-600 border-slate-200',
  Planning: 'bg-[#FFAA5C]/20 text-[#C96B16] border-[#FFAA5C]/30',
  Confirmed: 'bg-[#087E83]/15 text-[#087E83] border-[#087E83]/25',
  Completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

export default function TripCard({ trip, onDuplicate }) {
  const memberCount = trip.members?.length || trip.expectedMembers || 1;
  const groupPreferences = getGroupPreferences(trip);
  const generationStatus = trip.generation?.status;
  const isGenerating = generationStatus === 'pending' || generationStatus === 'running';
  const generationFailed = generationStatus === 'failed' && !(trip.itinerary?.length > 0);
  const isCompleted = trip.status === 'Completed';
  const durationDays = getTripDurationDays(trip.startDate, trip.endDate);
  const totalExpenses = (trip.expenses || []).reduce(
    (sum, exp) => sum + (Number(exp.amount) || 0),
    0
  );

  if (isCompleted) {
    return (
      <article className="group flex flex-col overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-soft transition-all duration-300 hover:-translate-y-1 hover:shadow-card">
        <Link to={`/trips/${trip.id}`} className="relative h-44 overflow-hidden block">
          <SmartImage
            src={trip.coverImage}
            alt={trip.destination}
            fallbackLabel={trip.destination}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#172B4D]/80 via-[#172B4D]/25 to-transparent" />

          <div className="absolute top-3.5 left-3.5 right-3.5 flex items-center justify-between gap-2">
            <span className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold backdrop-blur-sm bg-white/95 ${STATUS_STYLES.Completed}`}>
              <CheckCircle2 className="h-3.5 w-3.5" />
              Completed
            </span>
            <span className="rounded-full bg-[#172B4D]/75 backdrop-blur-sm px-2.5 py-1 text-[11px] font-medium text-white">
              {durationDays} {durationDays === 1 ? 'day' : 'days'}
            </span>
          </div>

          <div className="absolute bottom-3.5 left-4 right-4 text-white">
            <h3 className="font-display text-lg font-bold leading-snug line-clamp-1">{trip.name}</h3>
            <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-white/90">
              <MapPin className="h-3.5 w-3.5 text-[#FFAA5C] shrink-0" />
              <span className="truncate">{trip.destination}</span>
            </p>
          </div>
        </Link>

        <div className="flex flex-1 flex-col justify-between p-5">
          <div className="space-y-2.5 text-sm text-slate-600">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                <Calendar className="h-4 w-4 text-[#087E83]" />
                {formatDateRange(trip.startDate, trip.endDate)}
              </span>
              <span className="text-[11px] font-semibold text-slate-400">
                {durationDays} {durationDays === 1 ? 'day' : 'days'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                <Receipt className="h-4 w-4 text-[#F08E35]" />
                <strong className="font-semibold text-[#172B4D]">
                  {formatCurrency(totalExpenses)}
                </strong>{' '}
                total spent
              </span>
              <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                <Users className="h-3.5 w-3.5 text-slate-400" />
                {memberCount} {memberCount === 1 ? 'member' : 'members'}
              </span>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3.5">
            {onDuplicate && (
              <button
                type="button"
                onClick={() => onDuplicate(trip)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-1.5 text-xs font-semibold text-[#172B4D] transition-colors hover:border-[#087E83] hover:text-[#087E83]"
              >
                <Copy className="h-3.5 w-3.5" />
                Plan Again
              </button>
            )}
            <Link
              to={`/trips/${trip.id}`}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#087E83] hover:underline ml-auto"
            >
              View Trip Details
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </article>
    );
  }

  return (
    <Link
      to={`/trips/${trip.id}`}
      className="group flex flex-col overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-soft transition-all duration-300 hover:-translate-y-1 hover:shadow-card"
    >
      <div className="relative h-44 overflow-hidden">
        <SmartImage
          src={trip.coverImage}
          alt={trip.destination}
          fallbackLabel={trip.destination}
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#172B4D]/75 via-[#172B4D]/20 to-transparent" />

        <div className="absolute top-3.5 left-3.5 right-3.5 flex items-center justify-between gap-2">
          <span
            className={`rounded-full border px-3 py-1 text-xs font-semibold backdrop-blur-sm bg-white/90 ${
              STATUS_STYLES[trip.status] || STATUS_STYLES.Planning
            }`}
          >
            {isGenerating ? 'Generating itinerary…' : generationFailed ? 'Generation failed – open to retry' : trip.status}
          </span>
          <span className="rounded-full bg-[#172B4D]/70 backdrop-blur-sm px-2.5 py-1 text-[11px] font-medium text-white">
            {groupPreferences.submittedCount}/{memberCount} preferences
          </span>
        </div>

        <div className="absolute bottom-3.5 left-4 right-4 text-white">
          <h3 className="font-display text-lg font-bold leading-snug line-clamp-1">{trip.name}</h3>
          <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-white/90">
            <MapPin className="h-3.5 w-3.5 text-[#FFAA5C] shrink-0" />
            <span className="truncate">{trip.destination}</span>
          </p>
        </div>
      </div>

      <div className="flex flex-1 flex-col justify-between p-5">
        <div className="space-y-2.5 text-sm text-slate-600">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
              <Calendar className="h-4 w-4 text-[#087E83]" />
              {formatDateRange(trip.startDate, trip.endDate)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
              <Wallet className="h-4 w-4 text-[#65B9D2]" />
              <strong className="font-semibold text-[#172B4D]">
                {formatCurrency(groupPreferences.totalGroupBudget)}
              </strong>{' '}
              group budget
            </span>
            <span className="inline-flex items-center gap-1 text-xs text-slate-500">
              <Users className="h-3.5 w-3.5 text-slate-400" />
              {memberCount} {memberCount === 1 ? 'member' : 'members'}
            </span>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3.5">
          <MemberAvatarGroup members={trip.members || []} max={4} size="xs" />
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#087E83] group-hover:translate-x-0.5 transition-transform">
            Open workspace
            <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </div>
      </div>
    </Link>
  );
}
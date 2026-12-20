import React from 'react';
import { Calendar, MapPin, Users, Wallet, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import SmartImage from './SmartImage';
import { MemberAvatarGroup } from './MemberAvatar';
import { formatCurrency, formatDateRange } from '../utils/formatters';
import { getGroupPreferences } from '../utils/preferences';

const STATUS_STYLES = {
  Draft: 'bg-slate-100 text-slate-600 border-slate-200',
  Planning: 'bg-[#FFAA5C]/20 text-[#C96B16] border-[#FFAA5C]/30',
  Confirmed: 'bg-[#087E83]/15 text-[#087E83] border-[#087E83]/25',
  Completed: 'bg-slate-100 text-slate-600 border-slate-200',
};

export default function TripCard({ trip }) {
  const memberCount = trip.members?.length || trip.expectedMembers || 1;
  const groupPreferences = getGroupPreferences(trip);
  const generationStatus = trip.generation?.status;
  const isGenerating = generationStatus === 'pending' || generationStatus === 'running';
  const generationFailed = generationStatus === 'failed' && !(trip.itinerary?.length > 0);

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
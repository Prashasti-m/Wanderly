import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  MapPin,
  Navigation,
  Star,
  Ticket,
} from 'lucide-react';
import SmartImage from '../../components/SmartImage';
import { formatCurrency } from '../../utils/formatters';

function inferCategory(activity) {
  if (activity.category) return activity.category;
  const text = `${activity.title || ''} ${activity.description || ''}`.toLowerCase();
  if (/check-?in|check-?out|hotel|resort|stay|hostel/.test(text)) return 'HOTEL CHECK-IN';
  if (/breakfast/.test(text)) return 'BREAKFAST';
  if (/lunch/.test(text)) return 'LUNCH';
  if (/dinner/.test(text)) return 'DINNER';
  if (/cafe|restaurant|food|dining|eat/.test(text)) return 'DINING';
  if (/market|shop|bazaar|mall|souvenir/.test(text)) return 'SHOPPING';
  if (/trek|kayak|raft|scuba|hike|adventure|surf|paragliding|zip/.test(text)) return 'ADVENTURE';
  if (/train|bus|flight|transfer|airport|station|drive|taxi/.test(text)) return 'TRANSPORT';
  return (activity.slot || 'ACTIVITY').toUpperCase();
}

function formatTravelMinutes(minutes) {
  const val = Number(minutes) || 0;
  if (val < 60) return `${val} min`;
  const hrs = Math.floor(val / 60);
  const rem = val % 60;
  return rem ? `${hrs} hr ${rem} min` : `${hrs} hr`;
}

function formatEntryCost(activity) {
  const cost = Number(activity.cost) || 0;
  if (activity.priceStatus === 'verified' && cost === 0) {
    return 'Free entry';
  }
  if (activity.priceStatus === 'unavailable' && cost === 0) {
    return 'Price unavailable';
  }
  if (cost === 0 && !activity.priceStatus) {
    return 'Free / Unverified';
  }
  return `Est. ${formatCurrency(cost)} / person`;
}

export default function ItineraryActivityCard({
  activity,
  stopNumber,
  isSelected = false,
  onSelect,
}) {
  const [expanded, setExpanded] = useState(false);
  const eyebrowCategory = inferCategory(activity);
  const costText = formatEntryCost(activity);
  const hasScheduleWindow = Boolean(activity.startTime && activity.endTime);
  const timeText = hasScheduleWindow
    ? `${activity.startTime} – ${activity.endTime}`
    : activity.startTime || '';
  const hasValidCoords =
    Array.isArray(activity.coords) &&
    activity.coords.length === 2 &&
    Number.isFinite(Number(activity.coords[0])) &&
    Number.isFinite(Number(activity.coords[1]));
  const hasRating = Number.isFinite(Number(activity.rating)) && Number(activity.rating) > 0;

  return (
    <article
      onClick={() => onSelect?.(activity.id)}
      className={`group rounded-2xl border bg-white p-3 transition-all duration-200 ${
        onSelect ? 'cursor-pointer' : ''
      } ${
        isSelected
          ? 'border-[#147D78] shadow-[0_8px_24px_-12px_rgba(20,125,120,0.42)] ring-1 ring-[#147D78]/25'
          : 'border-[#E5E7EB] shadow-[0_2px_10px_-4px_rgba(15,23,42,0.06)] hover:border-[#147D78]/45 hover:shadow-md'
      }`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        {/* Inset Rounded Photo (Left) */}
        <div className="relative h-36 w-full shrink-0 overflow-hidden rounded-xl bg-slate-100 sm:h-[92px] sm:w-[132px]">
          <SmartImage
            src={activity.image}
            alt={activity.title}
            fallbackLabel={activity.title}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
          {activity.imageAttribution && activity.image && (
            <span className="absolute bottom-1.5 right-1.5 max-w-[90%] truncate rounded bg-black/55 px-1.5 py-0.5 text-[9px] text-white/90">
              {activity.imageLicense || 'Wikimedia'}
            </span>
          )}
        </div>

        {/* Sleek Details (Right) */}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              {/* Eyebrow */}
              <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] font-bold uppercase tracking-wide text-[#6B7280]">
                <span>{eyebrowCategory}</span>
                {timeText && (
                  <>
                    <span>·</span>
                    <span className="font-semibold normal-case text-[#6B7280]">{timeText}</span>
                  </>
                )}
                {activity.aiRecommended && (
                  <>
                    <span>·</span>
                    <span className="normal-case font-semibold text-[#147D78]">AI Recommended</span>
                  </>
                )}
              </p>

              {/* Title */}
              <h5 className="mt-0.5 font-display text-[15px] font-bold leading-snug text-[#1F2937]">
                {activity.title}
              </h5>

              {/* Location */}
              <p className="mt-0.5 truncate text-[11.5px] text-[#6B7280]">
                {activity.address || activity.location}
              </p>
            </div>

            {/* Compact right-side action */}
            <div className="flex shrink-0 items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
              {activity.sourceUrl && (
                <a
                  href={activity.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1F2937] transition-colors hover:border-[#147D78]/40 hover:text-[#147D78]"
                >
                  <span>Source</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
              <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#6B7280] transition-colors hover:border-[#147D78]/40 hover:text-[#147D78]"
              >
                <span>{expanded ? 'Less' : 'Details'}</span>
                {expanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
              </button>
            </div>
          </div>

          {/* Inline Meta Row */}
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#4B5563]">
            {hasRating && (
              <span className="inline-flex items-center gap-1 font-semibold text-[#1F2937]">
                <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                {Number(activity.rating).toFixed(1)}
                {Number(activity.reviewCount) > 0 && (
                  <span className="font-normal text-[#6B7280]">({activity.reviewCount} reviews)</span>
                )}
              </span>
            )}
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3 w-3 text-[#6B7280]" />
              Visit: {activity.duration || 'Recommended stop'}
            </span>
            {activity.travelTimeMinutes > 0 && (
              <span className="inline-flex items-center gap-1">
                <Navigation className="h-3 w-3 text-[#6B7280]" />
                Travel: {formatTravelMinutes(activity.travelTimeMinutes)}
                {activity.travelDistanceKm > 0 ? ` · ${activity.travelDistanceKm} km` : ''}
              </span>
            )}
            <span className="inline-flex items-center gap-1 font-medium text-[#1F2937]">
              <Ticket className="h-3 w-3 text-[#147D78]" />
              {costText}
            </span>
          </div>

          {/* Short Description */}
          {activity.description && (
            <p className="mt-1.5 line-clamp-2 text-[11.5px] leading-relaxed text-[#6B7280]">
              {activity.description}
            </p>
          )}
        </div>
      </div>

      {/* Expandable Details */}
      {expanded && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="mt-3 space-y-1.5 rounded-xl border border-[#E5E7EB] bg-[#F6F8FA] p-3 text-[11px] text-[#6B7280]"
        >
          {activity.openingHours && (
            <p>
              <strong className="text-[#1F2937]">Opening hours:</strong> {activity.openingHours}
            </p>
          )}
          {activity.operatingDays && (
            <p>
              <strong className="text-[#1F2937]">Operating days:</strong> {activity.operatingDays}
            </p>
          )}
          {activity.travelTimeMinutes > 0 && (
            <p className="flex items-start gap-1.5">
              <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-[#147D78]" />
              <span>
                From <strong className="text-[#1F2937]">{activity.travelFrom || 'previous stop'}</strong>:{' '}
                {formatTravelMinutes(activity.travelTimeMinutes)}
                {activity.travelDistanceKm > 0 ? ` (${activity.travelDistanceKm} km)` : ''} ·{' '}
                {activity.travelEstimateSource === 'geographic'
                  ? 'geographic estimate (no live traffic)'
                  : 'OSRM road routing estimate (no live traffic)'}
              </span>
            </p>
          )}
          {activity.priceNote && (
            <p>
              <strong className="text-[#1F2937]">Price note:</strong> {activity.priceNote}
            </p>
          )}
          {hasValidCoords && (
            <p>
              <strong className="text-[#1F2937]">Coordinates:</strong> {Number(activity.coords[0]).toFixed(5)},{' '}
              {Number(activity.coords[1]).toFixed(5)}
            </p>
          )}
          {activity.imageAttribution && (
            <p className="flex flex-wrap items-center gap-2">
              <span>
                <strong className="text-[#1F2937]">Photo:</strong> {activity.imageAttribution}
                {activity.imageLicense ? ` (${activity.imageLicense})` : ''}
              </span>
              {activity.imageSourceUrl && (
                <a
                  href={activity.imageSourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-[#147D78] hover:underline"
                >
                  Image source
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </p>
          )}
        </div>
      )}
    </article>
  );
}

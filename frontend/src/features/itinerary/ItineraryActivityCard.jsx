import React, { useState } from 'react';
import { ChevronDown, ExternalLink, MapPin } from 'lucide-react';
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

export function formatTravelMinutes(minutes) {
  const val = Number(minutes) || 0;
  if (val < 60) return `${val} min`;
  const hrs = Math.floor(val / 60);
  const rem = val % 60;
  return rem ? `${hrs} hr ${rem} min` : `${hrs} hr`;
}

function formatEntryCost(activity) {
  const cost = Number(activity.cost) || 0;
  if (activity.priceStatus === 'verified' && cost === 0) {
    return 'free to enter';
  }
  if (activity.priceStatus === 'unavailable' && cost === 0) {
    return 'no price listed';
  }
  if (cost === 0) {
    return 'no price listed';
  }
  return `about ${formatCurrency(cost)} each`;
}

export default function ItineraryActivityCard({
  activity,
  stopNumber,
  isSelected = false,
  onSelect,
}) {
  const [expanded, setExpanded] = useState(false);
  const costText = formatEntryCost(activity);
  const hasScheduleWindow = Boolean(activity.startTime && activity.endTime);
  const hasValidCoords =
    Array.isArray(activity.coords) &&
    activity.coords.length === 2 &&
    Number.isFinite(Number(activity.coords[0])) &&
    Number.isFinite(Number(activity.coords[1]));
  const hasRating = Number.isFinite(Number(activity.rating)) && Number(activity.rating) > 0;

  const facts = [
    hasRating && `${Number(activity.rating).toFixed(1)} stars${Number(activity.reviewCount) > 0 ? ` from ${activity.reviewCount} reviews` : ''}`,
    activity.duration && `Stay ${activity.duration}`,
    costText,
  ].filter(Boolean).join(', ').replace(/^./, (letter) => letter.toUpperCase());

  // On a phone the photograph sits beside the title instead of above it.
  const beside = activity.image ? 'max-sm:pr-24' : '';

  return (
    <article
      onClick={() => onSelect?.(activity.id)}
      className={`group relative overflow-hidden rounded-3xl bg-white shadow-card outline outline-2 -outline-offset-2 transition-[outline-color] duration-200 ${onSelect ? 'cursor-pointer' : ''} ${isSelected ? 'outline-action' : 'outline-transparent hover:outline-sky'}`}
    >
      <div className={activity.image ? 'sm:grid sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]' : ''}>
        {activity.image && (
          <div className="relative overflow-hidden bg-pale max-sm:absolute max-sm:right-4 max-sm:top-4 max-sm:h-20 max-sm:w-20 max-sm:rounded-xl sm:h-auto sm:min-h-[15rem]">
            <SmartImage src={activity.image} alt={activity.title} className="photo-zoom absolute inset-0 h-full w-full object-cover" />
            {activity.imageAttribution && (
              <span className="absolute bottom-2 right-2 max-sm:hidden max-w-[90%] truncate rounded bg-black/60 px-2 py-0.5 text-sm text-white">{activity.imageLicense || 'Wikimedia'}</span>
            )}
          </div>
        )}
        <div className="flex min-w-0 flex-col p-4 sm:p-6">
          <div className={`flex items-start justify-between gap-4 max-sm:items-center max-sm:justify-start max-sm:gap-2.5 ${beside}`}>
            <p className="tnum text-[1.25rem] font-bold leading-none sm:text-[1.75rem] sm:leading-none tracking-[-0.04em] text-action">
              {activity.startTime || activity.slot || `Stop ${stopNumber}`}
              {hasScheduleWindow && <span className="ml-1.5 text-sm font-medium sm:ml-2 sm:text-base tracking-normal text-muted">to {activity.endTime}</span>}
            </p>
            <span aria-label={`Stop ${stopNumber}`} className="tnum flex h-7 w-7 shrink-0 max-sm:order-first sm:h-8 sm:w-8 items-center justify-center rounded-full bg-pale text-[15px] font-bold text-navy">{stopNumber}</span>
          </div>
          <h5 className={`mt-2 text-lg font-bold leading-tight tracking-[-0.025em] text-ink sm:mt-3 sm:text-2xl ${beside}`}>{activity.title}</h5>
          <p className={`mt-0.5 text-[15px] leading-snug text-muted sm:mt-1 sm:leading-[inherit] ${beside}`}>
            {[activity.category || inferCategory(activity).toLowerCase().replace(/^./, (letter) => letter.toUpperCase()), activity.address || activity.location].filter(Boolean).join(', ')}
          </p>
          {activity.description && <p className="mt-2 line-clamp-2 text-[15px] leading-snug sm:mt-3 sm:line-clamp-3 sm:text-base sm:leading-relaxed">{activity.description}</p>}
          <div className="mt-auto flex flex-wrap items-center justify-between gap-x-4 pt-1 max-sm:-mb-2 sm:pt-3" onClick={(event) => event.stopPropagation()}>
            <p className="tnum text-[15px] font-medium">{facts}</p>
            <button type="button" aria-expanded={expanded} onClick={() => setExpanded((prev) => !prev)} className="tap -mr-2 inline-flex max-sm:ml-auto min-h-11 items-center gap-1.5 rounded px-2 text-[15px] font-semibold text-action hover:bg-pale">
              {expanded ? 'Less' : 'Details'}
              <ChevronDown className={`h-4 w-4 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`} />
            </button>
          </div>
        </div>
      </div>

      {/* Expandable Details */}
      {expanded && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="unfold cursor-auto space-y-2 bg-wash p-5 text-[15px] text-ink sm:px-6"
        >
          {activity.sourceUrl && (
            <a href={activity.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-action hover:underline">
              Where this comes from <ExternalLink className="h-4 w-4" />
            </a>
          )}
          {activity.openingHours && (
            <p>
              <strong className="text-ink">Opening hours:</strong> {activity.openingHours}
            </p>
          )}
          {activity.operatingDays && (
            <p>
              <strong className="text-ink">Operating days:</strong> {activity.operatingDays}
            </p>
          )}
          {activity.travelTimeMinutes > 0 && (
            <p className="flex items-start gap-1.5">
              <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-action" />
              <span>
                From <strong className="text-ink">{activity.travelFrom || 'previous stop'}</strong>:{' '}
                {formatTravelMinutes(activity.travelTimeMinutes)}
                {activity.travelDistanceKm > 0 ? ` (${activity.travelDistanceKm} km)` : ''},{' '}
                {activity.travelEstimateSource === 'geographic'
                  ? 'geographic estimate (no live traffic)'
                  : 'OSRM road routing estimate (no live traffic)'}
              </span>
            </p>
          )}
          {activity.priceNote && (
            <p>
              <strong className="text-ink">Price note:</strong> {activity.priceNote}
            </p>
          )}
          {hasValidCoords && (
            <p>
              <strong className="text-ink">Coordinates:</strong> {Number(activity.coords[0]).toFixed(5)},{' '}
              {Number(activity.coords[1]).toFixed(5)}
            </p>
          )}
          {activity.imageAttribution && (
            <p className="flex flex-wrap items-center gap-2">
              <span>
                <strong className="text-ink">Photo:</strong> {activity.imageAttribution}
                {activity.imageLicense ? ` (${activity.imageLicense})` : ''}
              </span>
              {activity.imageSourceUrl && (
                <a
                  href={activity.imageSourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-action hover:underline"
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

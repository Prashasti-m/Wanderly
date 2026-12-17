import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  MapPin,
  Moon,
  Navigation,
  Sparkles,
  Sun,
  Sunset,
  Ticket,
} from 'lucide-react';
import SmartImage from '../../components/SmartImage';
import { formatCurrency } from '../../utils/formatters';

const SLOT_CONFIG = {
  Morning: { icon: Sun, badge: 'bg-[#FFAA5C]/20 text-[#C96B16]' },
  Afternoon: { icon: Sunset, badge: 'bg-[#65B9D2]/20 text-[#087E83]' },
  Evening: { icon: Moon, badge: 'bg-[#172B4D]/10 text-[#172B4D]' },
};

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
    return { primary: 'Free entry', hint: activity.priceNote || 'OpenStreetMap verified' };
  }
  if (activity.priceStatus === 'unavailable' && cost === 0) {
    return { primary: 'Price unavailable', hint: activity.priceNote || 'Check venue directly' };
  }
  if (cost === 0 && !activity.priceStatus) {
    return { primary: 'Free / Price unavailable', hint: 'Not verified' };
  }
  return {
    primary: `Est. ${formatCurrency(cost)}`,
    hint: '/ person',
  };
}

export default function ItineraryActivityCard({ activity, stopNumber }) {
  const [expanded, setExpanded] = useState(false);
  const slotCfg = SLOT_CONFIG[activity.slot] || SLOT_CONFIG.Morning;
  const SlotIcon = slotCfg.icon;
  const costDisplay = formatEntryCost(activity);
  const hasScheduleWindow = Boolean(activity.startTime && activity.endTime);
  const openingHoursText = activity.openingHours || 'Hours not verified';
  const hasValidCoords =
    Array.isArray(activity.coords) &&
    activity.coords.length === 2 &&
    Number.isFinite(Number(activity.coords[0])) &&
    Number.isFinite(Number(activity.coords[1]));

  return (
    <article className="group flex flex-col overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-soft transition-all hover:shadow-card sm:flex-row">
      {/* Attraction Photograph */}
      <div className="relative h-52 w-full shrink-0 overflow-hidden sm:h-auto sm:w-64 md:w-72">
        <SmartImage
          src={activity.image}
          alt={activity.title}
          fallbackLabel={activity.title}
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
        {Number.isFinite(stopNumber) && (
          <span className="absolute top-3 left-3 inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#172B4D]/85 text-xs font-bold text-white ring-2 ring-white/80 backdrop-blur-sm">
            {stopNumber}
          </span>
        )}
        {activity.imageAttribution && activity.image && (
          <span className="absolute bottom-2 right-2 max-w-[85%] truncate rounded-lg bg-[#172B4D]/75 px-2 py-0.5 text-[10px] text-white/90 backdrop-blur-sm">
            {activity.imageLicense || 'Wikimedia Commons'}
          </span>
        )}
      </div>

      {/* Main Details */}
      <div className="flex min-w-0 flex-1 flex-col justify-between p-5">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${slotCfg.badge}`}
              >
                <SlotIcon className="h-3.5 w-3.5" />
                {activity.slot}
              </span>
              {hasScheduleWindow && (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-[#172B4D]">
                  <Clock className="h-3 w-3 text-[#087E83]" />
                  {activity.startTime} – {activity.endTime}
                </span>
              )}
            </div>
            {activity.aiRecommended && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#087E83]/10 px-2.5 py-1 text-[11px] font-semibold text-[#087E83]">
                <Sparkles className="h-3 w-3" />
                AI Recommended
              </span>
            )}
          </div>

          <h5 className="mt-3 font-display text-lg font-bold leading-snug text-[#172B4D]">
            {activity.title}
          </h5>

          <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-[#087E83]" />
            <span className="truncate">{activity.address || activity.location}</span>
          </p>

          {activity.description && (
            <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
              {activity.description}
            </p>
          )}

          {/* Key Schedule & Routing Strip */}
          <div className="mt-4 grid gap-2 rounded-2xl bg-[#F8FAFC] p-3 text-xs sm:grid-cols-3">
            <div className="min-w-0">
              <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                Opening Hours
              </span>
              <span className="mt-0.5 block truncate font-medium text-[#172B4D]" title={openingHoursText}>
                {openingHoursText}
              </span>
            </div>
            <div className="min-w-0">
              <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                Visit Duration
              </span>
              <span className="mt-0.5 block font-medium text-[#172B4D]">
                {activity.duration || 'Recommended stop'}
              </span>
            </div>
            <div className="min-w-0">
              <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                Travel from Previous
              </span>
              <span className="mt-0.5 block truncate font-medium text-[#172B4D]">
                {activity.travelTimeMinutes > 0
                  ? `${formatTravelMinutes(activity.travelTimeMinutes)}${
                      activity.travelDistanceKm > 0 ? ` · ${activity.travelDistanceKm} km` : ''
                    }`
                  : 'First / local stop'}
              </span>
            </div>
          </div>
        </div>

        {/* Footer Cost & Expandable Details */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3.5">
          <div className="flex items-center gap-2">
            <Ticket className="h-4 w-4 text-[#087E83]" />
            <span className="font-display text-sm font-bold text-[#172B4D]">
              {costDisplay.primary}
            </span>
            <span className="text-xs text-slate-400">{costDisplay.hint}</span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {activity.sourceUrl && (
              <a
                href={activity.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#087E83] hover:underline"
              >
                OSM Source
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:border-[#087E83]/40 hover:text-[#087E83]"
            >
              <span>{expanded ? 'Less details' : 'More details'}</span>
              {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        {expanded && (
          <div className="mt-3 space-y-2 rounded-2xl border border-slate-100 bg-[#F8FAFC] p-3.5 text-xs text-slate-600">
            {activity.travelTimeMinutes > 0 && (
              <p className="flex items-start gap-2">
                <Navigation className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#087E83]" />
                <span>
                  From <strong>{activity.travelFrom || 'previous stop'}</strong>:{' '}
                  {formatTravelMinutes(activity.travelTimeMinutes)}
                  {activity.travelDistanceKm > 0 ? ` (${activity.travelDistanceKm} km)` : ''} ·{' '}
                  {activity.travelEstimateSource === 'geographic'
                    ? 'geographic estimate (no live traffic)'
                    : 'OSRM road routing estimate (no live traffic)'}
                </span>
              </p>
            )}
            {activity.operatingDays && (
              <p>
                <strong>Operating days:</strong> {activity.operatingDays}
              </p>
            )}
            {activity.priceNote && (
              <p>
                <strong>Price note:</strong> {activity.priceNote}
              </p>
            )}
            {hasValidCoords && (
              <p>
                <strong>Coordinates:</strong> {Number(activity.coords[0]).toFixed(5)},{' '}
                {Number(activity.coords[1]).toFixed(5)}
              </p>
            )}
            {activity.imageAttribution && (
              <p className="flex flex-wrap items-center gap-2">
                <span>
                  <strong>Photo:</strong> {activity.imageAttribution}
                  {activity.imageLicense ? ` (${activity.imageLicense})` : ''}
                </span>
                {activity.imageSourceUrl && (
                  <a
                    href={activity.imageSourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-[#087E83] hover:underline"
                  >
                    Image source
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </p>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

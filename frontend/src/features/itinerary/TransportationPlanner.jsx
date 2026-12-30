import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  ArrowRight,
  BusFront,
  CarFront,
  Check,
  ChevronDown,
  ChevronUp,
  CircleAlert,
  Clock3,
  ExternalLink,
  Footprints,
  Fuel,
  Loader2,
  MapPinned,
  Navigation,
  Plane,
  RefreshCw,
  Route as RouteIcon,
  Settings2,
  TrainFront,
  Wallet,
  Zap,
} from 'lucide-react';
import { tripService } from '../../services/tripService';
import { useTrips } from '../../context/TripContext';
import { formatCurrency } from '../../utils/formatters';

const FUEL_PRESETS = {
  petrol: { label: 'Petrol', mileage: 16, priceINR: 105, unit: 'L' },
  diesel: { label: 'Diesel', mileage: 20, priceINR: 94, unit: 'L' },
  cng: { label: 'CNG', mileage: 24, priceINR: 85, unit: 'kg' },
  ev: { label: 'Electric (EV)', mileage: 6.5, priceINR: 10, unit: 'kWh' },
};

const BADGE_STYLES = {
  Fastest: 'border border-amber-200/70 bg-amber-50 text-amber-700',
  Cheapest: 'border border-sky-200/70 bg-sky-50 text-sky-700',
  'Best Value': 'border border-[#0866E9]/20 bg-[#0866E9]/10 text-[#0866E9]',
};

function getRouteKey(trip) {
  const days = [...(trip.itinerary || [])].sort((a, b) => Number(a.day) - Number(b.day));
  const first = days[0]?.activities?.[0];
  const lastDay = days[days.length - 1];
  const last = lastDay?.activities?.[lastDay.activities.length - 1];
  return [
    trip.id,
    trip.startingLocation,
    trip.destination,
    trip.startDate,
    trip.endDate,
    first?.sourceId || first?.id,
    last?.sourceId || last?.id,
    trip.members?.length || 1,
    trip.itineraryMeta?.perPersonBudget || trip.budgetPerPerson,
    trip.itineraryMeta?.version || 0,
  ].join('|');
}

function planMatchesTrip(plan, trip) {
  if (!plan?.generatedAt) return false;
  const days = [...(trip.itinerary || [])].sort((a, b) => Number(a.day) - Number(b.day));
  const first = days[0]?.activities?.[0];
  const lastDay = days[days.length - 1];
  const last = lastDay?.activities?.[lastDay.activities.length - 1];
  return (
    plan.origin === trip.startingLocation &&
    plan.destination === trip.destination &&
    plan.startDate === trip.startDate &&
    plan.endDate === trip.endDate &&
    plan.firstPlaceId === (first?.sourceId || first?.id || '') &&
    plan.lastPlaceId === (last?.sourceId || last?.id || '') &&
    Number(plan.itineraryVersion) === Number(trip.itineraryMeta?.version || 0) &&
    Number(plan.travelerCount) === (trip.members?.length || 1) &&
    Number(plan.perPersonBudgetINR) === Number(trip.itineraryMeta?.perPersonBudget || trip.budgetPerPerson || 0)
  );
}

function formatDuration(minutes) {
  if (minutes === null || minutes === undefined || minutes === '') return 'Duration unavailable';
  const value = Number(minutes);
  if (!Number.isFinite(value)) return 'Duration unavailable';
  const hours = Math.floor(value / 60);
  const rest = value % 60;
  if (!hours) return `${rest} min`;
  return rest ? `${hours} hr ${rest} min` : `${hours} hr`;
}

function formatDurationLong(minutes) {
  if (minutes === null || minutes === undefined || minutes === '') return '';
  const value = Number(minutes);
  if (!Number.isFinite(value)) return '';
  const hours = Math.floor(value / 60);
  const rest = value % 60;
  const hourLabel = hours === 1 ? '1 hour' : `${hours} hours`;
  const minLabel = rest === 1 ? '1 minute' : `${rest} minutes`;
  if (!hours) return minLabel;
  return rest ? `${hourLabel} ${minLabel}` : hourLabel;
}

function formatTimestamp(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function hasAmount(value) {
  return value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value));
}

function optionDistanceKm(option) {
  if (hasAmount(option?.distanceKm)) {
    return Number(Number(option.distanceKm).toFixed(1));
  }
  const legs = Array.isArray(option?.legs) ? option.legs : [];
  const total = legs.reduce(
    (sum, leg) => (hasAmount(leg?.distanceKm) ? sum + Number(leg.distanceKm) : sum),
    0
  );
  return total > 0 ? Number(total.toFixed(1)) : null;
}

function formatTransferLabel(transferCount) {
  const count = Number(transferCount) || 0;
  if (count === 0) return 'Direct';
  return `${count} transfer${count === 1 ? '' : 's'}`;
}

function formatSourceMoney(amount, currency) {
  const value = Number(amount);
  if (!Number.isFinite(value)) return '';
  if (!/^[A-Z]{3}$/.test(String(currency || '').toUpperCase())) {
    return `${Math.round(value).toLocaleString()} (currency unavailable)`;
  }
  try {
    return new Intl.NumberFormat('en', {
      style: 'currency',
      currency: String(currency).toUpperCase(),
      maximumFractionDigits: 0,
    }).format(value);
  } catch {
    return `${currency || ''} ${Math.round(value).toLocaleString()}`.trim();
  }
}

function manualRouteLinks(origin, destination, travelMode = 'transit') {
  const maps = new URL('https://www.google.com/maps/dir/');
  maps.searchParams.set('api', '1');
  maps.searchParams.set('origin', origin || '');
  maps.searchParams.set('destination', destination || '');
  maps.searchParams.set('travelmode', travelMode);
  return { maps: maps.toString() };
}

function stationSearchUrl(fuelType, location) {
  const maps = new URL('https://www.google.com/maps/search/');
  maps.searchParams.set('api', '1');
  maps.searchParams.set(
    'query',
    `${fuelType === 'ev' ? 'EV charging stations' : 'fuel stations'} near ${location}`
  );
  return maps.toString();
}

function IconForMode({ mode }) {
  const key = String(mode || '').toLowerCase();
  const Icon = key.includes('flight') || key.includes('air')
    ? Plane
    : key.includes('train') || key.includes('rail') || key.includes('subway') || key.includes('metro')
    ? TrainFront
    : key.includes('bus')
    ? BusFront
    : key.includes('walk')
    ? Footprints
    : CarFront;
  return <Icon className="h-4 w-4" />;
}

function optionPrice(option, distanceKm) {
  if (option.mode === 'walking') {
    return {
      label: 'Free',
      badge: 'Actual',
      badgeClass: 'bg-emerald-50 text-emerald-700',
      hint: '',
      isUnavailable: false,
    };
  }
  if (hasAmount(option.fareRangeMinINR) && hasAmount(option.fareRangeMaxINR)) {
    const range =
      option.fareRangeMinINR === option.fareRangeMaxINR
        ? formatCurrency(option.fareRangeMinINR)
        : `${formatCurrency(option.fareRangeMinINR)} – ${formatCurrency(option.fareRangeMaxINR)}`;
    return {
      label: `${range} / person`,
      badge: option.fareStatus === 'estimated' ? 'Estimated' : 'Provider',
      badgeClass: 'bg-amber-50 text-amber-700',
      hint:
        option.fareStatus === 'estimated'
          ? 'Estimated fare range based on route distance and travel time. Please confirm before travelling.'
          : '',
      isUnavailable: false,
    };
  }
  if (hasAmount(option.farePerPersonINR)) {
    const isEst = option.fareStatus === 'estimated';
    const isActual = option.fareStatus === 'provider' || option.fareStatus === 'live_quote';
    return {
      label: `${formatCurrency(option.farePerPersonINR)} / person`,
      badge: isEst ? 'Estimated' : isActual ? 'Actual' : 'Partial',
      badgeClass: isEst
        ? 'bg-amber-50 text-amber-700'
        : isActual
        ? 'bg-emerald-50 text-emerald-700'
        : 'bg-sky-50 text-sky-700',
      hint: isEst
        ? option.vehicleCostDetails?.assumptionsNote ||
          'Estimated fare based on road distance and fuel configuration.'
        : '',
      isUnavailable: false,
    };
  }
  if (hasAmount(option.flightFarePerPersonINR)) {
    return {
      label: `${formatCurrency(option.flightFarePerPersonINR)} / person`,
      badge: 'Partial fare',
      badgeClass: 'bg-sky-50 text-sky-700',
      hint: 'Includes the main ticket only — local transfer fares are unavailable.',
      isUnavailable: true,
    };
  }
  if (hasAmount(option.fareAmount)) {
    return {
      label: `${formatSourceMoney(option.fareAmount, option.fareCurrency)} / person`,
      badge: option.fareStatus === 'partial' ? 'Partial fare' : 'Provider currency',
      badgeClass: 'bg-sky-50 text-sky-700',
      hint:
        option.fareStatus === 'partial'
          ? 'Covers the main ticket only; station transfer fares are not included.'
          : 'Shown in the provider currency because INR conversion is unavailable.',
      isUnavailable: true,
    };
  }

  const durationText = formatDurationLong(option.durationMinutes);
  let unavailableHint = 'Ticket fare is currently unavailable. Please verify before booking.';
  if (distanceKm !== null && durationText) {
    unavailableHint = `Route spans ${distanceKm} km (~${durationText}). Ticket fare is currently unavailable.`;
  } else if (durationText) {
    unavailableHint = `Estimated travel time is ${durationText}. Ticket fare is currently unavailable.`;
  }

  return {
    label: 'Fare unavailable',
    badge: 'Unavailable',
    badgeClass: 'bg-slate-100 text-slate-600',
    hint: unavailableHint,
    isUnavailable: true,
  };
}

function optionGroupPrice(option) {
  if (option.mode === 'walking') return 'Free';
  if (hasAmount(option.groupFareRangeMinINR) && hasAmount(option.groupFareRangeMaxINR)) {
    return option.groupFareRangeMinINR === option.groupFareRangeMaxINR
      ? formatCurrency(option.groupFareRangeMinINR)
      : `${formatCurrency(option.groupFareRangeMinINR)} – ${formatCurrency(option.groupFareRangeMaxINR)}`;
  }
  if (hasAmount(option.groupFareINR)) return formatCurrency(option.groupFareINR);
  if (hasAmount(option.groupFareAmount)) return formatSourceMoney(option.groupFareAmount, option.fareCurrency);
  return 'Unavailable';
}

function humanizeLegFare(leg, option) {
  if (hasAmount(leg.farePerPersonINR)) {
    return `${formatCurrency(leg.farePerPersonINR)}/p · ${leg.fareStatus === 'estimated' ? 'estimated' : 'ticket fare'}`;
  }
  if (option.mode === 'walking' || String(leg.mode).toLowerCase().includes('walking')) {
    return 'Free · walking segment';
  }
  const src = String(leg.fareSource || '').trim();
  if (!src || /osrm|gtfs|railcore|railpull|reclaim|google routes|provider|static dataset/i.test(src)) {
    return 'Fare unavailable';
  }
  return src;
}

function humanizeSourceLabel(option) {
  const raw = String(option?.dataFreshness || option?.source || '').trim();
  if (!raw) return '';
  if (/railcore/i.test(raw)) return 'Live train schedule';
  if (/railpull|gtfs\/ntes/i.test(raw)) return 'Scheduled train timetable';
  if (/reclaim|gtfs/i.test(raw)) {
    return /live/i.test(raw) ? 'Live bus schedule' : 'Scheduled bus timetable';
  }
  if (/osrm|google routes/i.test(raw)) {
    return /toll/i.test(raw) ? 'Estimated driving route & tolls' : 'Estimated driving route';
  }
  return raw;
}

function humanizeErrorMessage(err) {
  const msg = String(err?.message || '').trim();
  if (!msg) return 'Transport options are currently unavailable. Please try again later.';
  if (/railcore|osrm|gtfs|reclaim|loko|google routes|api key|http \d|timeout|timed out|failed|unavailable|network/i.test(msg)) {
    return 'Transport options are currently unavailable. Please try again later.';
  }
  return msg;
}

function humanizePlanNote(note) {
  const text = String(note || '').trim();
  if (!text) return '';
  if (/100 days|currently unavailable for these travel dates/i.test(text)) {
    return 'Live schedules are currently unavailable for these travel dates.';
  }
  if (/up to 9 (passengers|travelers)/i.test(text)) {
    return 'Online flight quotes support groups of up to 9 travelers at once.';
  }
  // Suppress technical diagnostics, API-key messages, and redundant empty-mode notes shown in empty states
  if (
    /GOOGLE_MAPS_API_KEY|RAILCORE_API_KEY|DUFFEL|Loko API|OSRM|GTFS|Google Routes|RailCore|station code|Matched rail hubs|No suitable train options|No suitable bus options|Unable to find nearby railway stations|No direct or connecting|No scheduled trains|Only your selected outbound and return/i.test(
      text
    )
  ) {
    return '';
  }
  return text;
}

/**
 * Assigns Cheapest / Fastest / Best Value only when >= 2 options provide verified/comparable metrics.
 */
function qualityLabels(options, option) {
  const labels = [];
  const priced = options.filter((entry) => hasAmount(entry.farePerPersonINR));
  if (priced.length >= 2) {
    const cheapest = [...priced].sort((a, b) => Number(a.farePerPersonINR) - Number(b.farePerPersonINR))[0];
    if (option === cheapest) labels.push('Cheapest');
  }

  const timed = options.filter((entry) => hasAmount(entry.durationMinutes));
  if (timed.length >= 2) {
    const fastest = [...timed].sort((a, b) => Number(a.durationMinutes) - Number(b.durationMinutes))[0];
    if (option === fastest) labels.push('Fastest');
  }

  const comparable = options.filter(
    (entry) => hasAmount(entry.farePerPersonINR) && hasAmount(entry.durationMinutes)
  );
  if (comparable.length >= 2) {
    const minCost = Math.min(...comparable.map((entry) => Number(entry.farePerPersonINR)));
    const maxCost = Math.max(...comparable.map((entry) => Number(entry.farePerPersonINR)));
    const minTime = Math.min(...comparable.map((entry) => Number(entry.durationMinutes)));
    const maxTime = Math.max(...comparable.map((entry) => Number(entry.durationMinutes)));
    const score = (entry) => {
      const costScore = maxCost === minCost ? 0 : (Number(entry.farePerPersonINR) - minCost) / (maxCost - minCost);
      const timeScore = maxTime === minTime ? 0 : (Number(entry.durationMinutes) - minTime) / (maxTime - minTime);
      return costScore * 0.6 + timeScore * 0.4;
    };
    const best = [...comparable].sort((a, b) => score(a) - score(b))[0];
    if (option === best) labels.push('Best Value');
  }
  return labels;
}

function RouteGeometryPreview({ points }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current || !Array.isArray(points) || points.length < 2) return undefined;
    const valid = points.filter(
      (p) => Array.isArray(p) && p.length >= 2 && Number.isFinite(Number(p[0])) && Number.isFinite(Number(p[1]))
    );
    if (valid.length < 2) return undefined;

    if (!mapRef.current) {
      mapRef.current = L.map(containerRef.current, {
        zoomControl: false,
        attributionControl: false,
        scrollWheelZoom: false,
        dragging: false,
      });
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 16 }).addTo(mapRef.current);
    }

    const map = mapRef.current;
    const poly = L.polyline(valid, { color: '#0866E9', weight: 4, opacity: 0.88 }).addTo(map);
    map.fitBounds(poly.getBounds(), { padding: [14, 14] });

    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [points]);

  if (!Array.isArray(points) || points.length < 2) return null;
  return (
    <div className="mt-2.5 overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
      <div ref={containerRef} className="h-32 w-full" aria-label="Driving route map preview" />
    </div>
  );
}

function matchesModeFilter(option, filterKey) {
  if (filterKey === 'all') return true;
  if (filterKey === 'car') return option.mode === 'car' || option.mode === 'taxi';
  return option.mode === filterKey;
}

function JourneyOption({
  direction,
  option,
  options,
  selected,
  onSelect,
  selecting,
  budgetFits,
}) {
  const [expanded, setExpanded] = useState(false);
  const totalKm = optionDistanceKm(option);
  const price = optionPrice(option, totalKm);
  const badges = qualityLabels(options, option);
  const vc = option.vehicleCostDetails;

  return (
    <article
      className={`rounded-2xl border bg-white p-3.5 transition ${
        selected ? 'border-[#0866E9] ring-2 ring-[#0866E9]/15 shadow-sm' : 'border-slate-200 hover:border-slate-300'
      }`}
    >
      <div className="flex flex-col gap-2.5">
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#0866E9]/10 text-[#0866E9]">
                <IconForMode mode={option.mode} />
              </span>
              <h4 className="text-sm font-bold leading-snug text-[#102A50]">
                {option.modeLabel || option.mode}
              </h4>
              {selected && (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                  <Check className="h-3 w-3" /> Selected
                </span>
              )}
            </div>

            {option.operator && (
              <p className="mt-1 truncate text-xs font-semibold text-[#0866E9]">{option.operator}</p>
            )}

            <p className="mt-1 break-words text-xs font-medium text-[#42526E]">
              {option.departureStation || option.departurePoint}{' '}
              <ArrowRight className="mx-1 inline h-3 w-3 text-slate-400" />{' '}
              {option.arrivalStation || option.arrivalPoint}
            </p>
          </div>

          <div className="shrink-0 text-right">
            <p className="text-sm font-extrabold text-[#102A50]">{price.label}</p>
            <p className="text-[11px] font-medium text-slate-500">Group: {optionGroupPrice(option)}</p>
            <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${price.badgeClass}`}>
              {price.badge}
            </span>
          </div>
        </div>

        {(badges.length > 0 || (option.highways && option.highways.length > 0)) && (
          <div className="flex flex-wrap items-center gap-1.5">
            {badges.map((badge) => (
              <span
                key={badge}
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  BADGE_STYLES[badge] || 'bg-amber-50 text-amber-700'
                }`}
              >
                {badge}
              </span>
            ))}
            {(option.highways || []).slice(0, 3).map((hw) => (
              <span key={hw} className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                {hw}
              </span>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
          {(option.departureAt || option.arrivalAt) && (
            <span className="font-semibold text-[#102A50]">
              {option.departureAt || '--:--'} → {option.arrivalAt || '--:--'}
            </span>
          )}
          <span className="inline-flex items-center gap-1">
            <Clock3 className="h-3 w-3 text-slate-400" /> {formatDuration(option.durationMinutes)}
          </span>
          {totalKm !== null && (
            <span className="inline-flex items-center gap-1">
              <Navigation className="h-3 w-3 text-[#0866E9]" /> {totalKm} km
            </span>
          )}
          <span>{formatTransferLabel(option.transferCount)}</span>
          {budgetFits !== null && (
            <span className={`font-semibold ${budgetFits ? 'text-emerald-700' : 'text-rose-600'}`}>
              {budgetFits ? 'Fits budget' : 'Over budget'}
            </span>
          )}
        </div>

        {vc && vc.tollStatus === 'unavailable' && (
          <p className="text-[11px] font-medium text-amber-700">
            Fuel est. {formatCurrency(vc.fuelCostINR)} ({vc.fuelRequired} {vc.fuelUnit}) · Toll charges not available
          </p>
        )}

        {option.mode === 'train' && (hasAmount(option.ticketFarePerPersonINR) || option.transferCostPerPersonINR > 0 || option.fareClasses?.length > 0) && (
          <div className="space-y-1.5 rounded-xl bg-slate-50/90 px-2.5 py-2 text-[11px] text-slate-600">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {hasAmount(option.ticketFarePerPersonINR) && (
                <span>
                  <span className="font-semibold text-[#102A50]">Train ticket:</span> {formatCurrency(option.ticketFarePerPersonINR)}/p
                </span>
              )}
              {option.transferCostPerPersonINR > 0 && (
                <span>
                  <span className="font-semibold text-[#102A50]">Station road transfer ({option.transferDistanceKm} km):</span>{' '}
                  +{formatCurrency(option.transferCostPerPersonINR)}/p
                  {option.transferVehicleCostINR > 0 ? ` (₹${option.transferVehicleCostINR} shared)` : ''}
                </span>
              )}
            </div>
            {option.fareClasses?.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {option.fareClasses.slice(0, 5).map((fc, idx) => {
                  const classFare = fc.fareINR ?? fc.fare;
                  const classAvail = fc.status || fc.availabilityText || fc.availability;
                  return (
                    <span
                      key={`${fc.classCode || 'cls'}-${idx}`}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-[#102A50]"
                    >
                      <span>{fc.classCode || 'Class'}</span>
                      <span className="text-[#0866E9]">
                        {hasAmount(classFare) ? formatCurrency(classFare) : 'N/A'}
                      </span>
                      {classAvail && <span className="text-slate-400">· {classAvail}</span>}
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {option.mode === 'bus' && (option.serviceCategory || option.intermediateStopsCount != null || option.transferLocations?.length > 0 || option.waitMinutes > 0 || option.transferCostPerPersonINR > 0) && (
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-slate-50/90 px-2.5 py-2 text-[11px] text-slate-600">
            {option.serviceCategory && (
              <span className="rounded-md bg-white px-2 py-0.5 font-semibold text-[#102A50] ring-1 ring-slate-200">
                {option.serviceCategory}
              </span>
            )}
            {option.intermediateStopsCount != null && (
              <span className="rounded-md bg-white px-2 py-0.5 ring-1 ring-slate-200">
                {option.intermediateStopsCount} stops
              </span>
            )}
            {option.transferLocations?.length > 0 && (
              <span className="rounded-md bg-white px-2 py-0.5 ring-1 ring-slate-200">
                Transfer: {option.transferLocations.join(', ')}
              </span>
            )}
            {option.waitMinutes > 0 && (
              <span className="rounded-md bg-amber-50 px-2 py-0.5 font-medium text-amber-800 ring-1 ring-amber-200">
                {option.waitMinutes}m wait
              </span>
            )}
            {option.transferCostPerPersonINR > 0 && (
              <span className="rounded-md bg-white px-2 py-0.5 ring-1 ring-slate-200">
                Last-mile ({option.transferDistanceKm} km): +{formatCurrency(option.transferCostPerPersonINR)}/p
              </span>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
          <div className="min-w-0">
            <p className="truncate text-[10px] font-medium text-slate-500">
              {humanizeSourceLabel(option)}
              {option.lastUpdatedAt ? ` · ${formatTimestamp(option.lastUpdatedAt)}` : ''}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0866E9] hover:underline"
            >
              {expanded ? (
                <>
                  Hide details <ChevronUp className="h-3.5 w-3.5" />
                </>
              ) : (
                <>
                  Journey details <ChevronDown className="h-3.5 w-3.5" />
                </>
              )}
            </button>
            <button
              type="button"
              disabled={selecting}
              onClick={() => onSelect(direction, option.id)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                selected
                  ? 'bg-[#0866E9] text-white'
                  : 'border border-slate-200 bg-slate-50 text-[#102A50] hover:border-[#0866E9] hover:bg-[#0866E9]/5'
              } disabled:opacity-50`}
            >
              {selecting ? 'Saving...' : selected ? 'Selected' : 'Select'}
            </button>
          </div>
        </div>
      </div>

      {expanded && (
        <div className="mt-3 space-y-2.5 border-t border-slate-100 pt-3 text-xs text-slate-600">
          {price.hint && <p className="text-[11px] leading-relaxed text-slate-600">{price.hint}</p>}

          {vc && (
            <div className="space-y-1 rounded-xl border border-slate-200 bg-slate-50/80 p-2.5 text-[11px]">
              <p className="flex items-center gap-1.5 font-bold text-[#102A50]">
                <Fuel className="h-3.5 w-3.5 text-[#0866E9]" /> Vehicle Cost Breakdown ({vc.passengers} sharing)
              </p>
              <div className="grid grid-cols-2 gap-x-3 gap-y-0.5">
                <span>Fuel required ({vc.fuelLabel}):</span>
                <span className="text-right font-semibold text-[#102A50]">
                  {vc.fuelRequired} {vc.fuelUnit}
                </span>
                <span>Fuel cost (@ ₹{vc.fuelPriceINR}/{vc.fuelUnit}):</span>
                <span className="text-right font-semibold text-[#102A50]">{formatCurrency(vc.fuelCostINR)}</span>
                <span>Toll charges:</span>
                <span className="text-right font-semibold text-[#102A50]">
                  {vc.tollChargesINR !== null && vc.tollChargesINR !== undefined
                    ? formatCurrency(vc.tollChargesINR)
                    : 'Toll charges not available'}
                </span>
                {vc.otherCostsINR > 0 && (
                  <>
                    <span>Other travel costs:</span>
                    <span className="text-right font-semibold text-[#102A50]">
                      {formatCurrency(vc.otherCostsINR)}
                    </span>
                  </>
                )}
                <span className="border-t border-slate-200 pt-1 font-bold text-[#102A50]">Total vehicle cost:</span>
                <span className="border-t border-slate-200 pt-1 text-right font-bold text-[#102A50]">
                  {formatCurrency(vc.totalVehicleCostINR)}
                </span>
                <span className="font-bold text-[#0866E9]">Per-person share:</span>
                <span className="text-right font-bold text-[#0866E9]">{formatCurrency(vc.perPersonCostINR)}</span>
              </div>
            </div>
          )}

          {(option.legs || []).length > 0 && (
            <div className="space-y-1.5">
              {option.legs.map((leg, index) => (
                <div
                  key={`${option.id}-leg-${index}`}
                  className="flex items-start justify-between gap-2 rounded-xl bg-slate-50 px-2.5 py-2"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[#102A50]">
                      {index + 1}. {leg.mode} {leg.operator ? `· ${leg.operator}` : ''}
                    </p>
                    <p className="break-words text-[11px] text-slate-500">
                      {leg.departurePoint} → {leg.arrivalPoint}
                    </p>
                    {(leg.departureAt || leg.arrivalAt) && (
                      <p className="text-[11px] font-medium text-[#42526E]">
                        {leg.departureAt || '--:--'} – {leg.arrivalAt || '--:--'}
                      </p>
                    )}
                    <p className="text-[10px] text-slate-500">{humanizeLegFare(leg, option)}</p>
                  </div>
                  <div className="shrink-0 text-right text-[11px] text-slate-600">
                    <p>{formatDuration(leg.durationMinutes)}</p>
                    {hasAmount(leg.distanceKm) && <p>{leg.distanceKm} km</p>}
                  </div>
                </div>
              ))}
            </div>
          )}

          <RouteGeometryPreview points={option.routeGeometry} />

          <div className="flex flex-wrap items-center gap-4">
            {option.bookingUrl && (
              <a
                href={option.bookingUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-[#0866E9] hover:underline"
              >
                Open provider / map <ExternalLink className="h-3 w-3" />
              </a>
            )}
            {option.sourceUrl && (
              <a
                href={option.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-slate-500 hover:underline"
              >
                Source <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        </div>
      )}
    </article>
  );
}

export default function TransportationPlanner({ trip, readOnly = false }) {
  const { updateTrip } = useTrips();
  const isReadOnly = readOnly || trip.status === 'Completed';
  const [loading, setLoading] = useState(false);
  const [savingSelection, setSavingSelection] = useState(false);
  const [savingVehicle, setSavingVehicle] = useState(false);
  const [showVehicleCalc, setShowVehicleCalc] = useState(false);
  const [error, setError] = useState('');
  const [activeDirection, setActiveDirection] = useState('outbound');
  const [modeFilter, setModeFilter] = useState('all');

  const routeKey = useMemo(() => getRouteKey(trip), [trip]);
  const plan = trip.transportationPlan;
  const isReady = Boolean(trip.itinerary?.length && trip.startingLocation?.trim() && planMatchesTrip(plan, trip));

  const [vehicleForm, setVehicleForm] = useState(() => ({
    fuelType: plan?.vehicleConfig?.fuelType || 'petrol',
    mileage: String(plan?.vehicleConfig?.mileage || FUEL_PRESETS.petrol.mileage),
    fuelPriceINR: String(plan?.vehicleConfig?.fuelPriceINR || FUEL_PRESETS.petrol.priceINR),
    tollChargesINR: plan?.vehicleConfig?.tollChargesINR != null ? String(plan.vehicleConfig.tollChargesINR) : '',
    otherCostsINR: String(plan?.vehicleConfig?.otherCostsINR || 0),
    passengers: String(plan?.vehicleConfig?.passengers || trip.members?.length || 1),
  }));

  useEffect(() => {
    if (!plan?.vehicleConfig) return;
    const cfg = plan.vehicleConfig;
    const preset = FUEL_PRESETS[cfg.fuelType] || FUEL_PRESETS.petrol;
    setVehicleForm({
      fuelType: cfg.fuelType || 'petrol',
      mileage: String(cfg.mileage ?? preset.mileage),
      fuelPriceINR: String(cfg.fuelPriceINR ?? preset.priceINR),
      tollChargesINR: cfg.tollChargesINR !== null && cfg.tollChargesINR !== undefined ? String(cfg.tollChargesINR) : '',
      otherCostsINR: String(cfg.otherCostsINR ?? 0),
      passengers: String(cfg.passengers ?? (trip.members?.length || 1)),
    });
  }, [plan?.vehicleConfig, trip.members?.length]);

  const loadRoutes = async ({ refresh = false } = {}) => {
    if (isReadOnly || !trip.id || !trip.itinerary?.length || !trip.startingLocation?.trim()) return;
    setLoading(true);
    setError('');
    try {
      const result = await tripService.searchTransportation(trip.id, { refresh });
      if (result.trip) updateTrip(trip.id, result.trip);
      else if (result.transportationPlan) updateTrip(trip.id, { transportationPlan: result.transportationPlan });
    } catch (err) {
      setError(humanizeErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isReadOnly || !trip.id || !trip.itinerary?.length || !trip.startingLocation?.trim()) return;
    if (planMatchesTrip(trip.transportationPlan, trip)) return;
    loadRoutes({ refresh: false });
  }, [routeKey, isReadOnly]);

  const handleSelectOption = async (direction, optionId) => {
    if (isReadOnly) return;
    setSavingSelection(true);
    setError('');
    try {
      const result = await tripService.selectTransportationOption(trip.id, direction, optionId);
      if (result.trip) updateTrip(trip.id, result.trip);
      else if (result.transportationPlan) updateTrip(trip.id, { transportationPlan: result.transportationPlan });
    } catch (err) {
      setError(humanizeErrorMessage(err));
    } finally {
      setSavingSelection(false);
    }
  };

  const handleFuelTypeChange = (nextType) => {
    const preset = FUEL_PRESETS[nextType] || FUEL_PRESETS.petrol;
    setVehicleForm((prev) => ({
      ...prev,
      fuelType: nextType,
      mileage: String(preset.mileage),
      fuelPriceINR: String(preset.priceINR),
    }));
  };

  const handleApplyVehicleSettings = async (e) => {
    e.preventDefault();
    if (isReadOnly) return;
    setSavingVehicle(true);
    setError('');
    try {
      const payload = {
        fuelType: vehicleForm.fuelType,
        mileage: Number(vehicleForm.mileage) || FUEL_PRESETS[vehicleForm.fuelType]?.mileage || 16,
        fuelPriceINR: Number(vehicleForm.fuelPriceINR) || 0,
        tollChargesINR: vehicleForm.tollChargesINR === '' ? null : Number(vehicleForm.tollChargesINR),
        otherCostsINR: Number(vehicleForm.otherCostsINR) || 0,
        passengers: Math.max(1, Number(vehicleForm.passengers) || 1),
      };
      const result = await tripService.updateTransportationVehicleSettings(trip.id, payload);
      if (result.trip) updateTrip(trip.id, result.trip);
      else if (result.transportationPlan) updateTrip(trip.id, { transportationPlan: result.transportationPlan });
    } catch (err) {
      setError(humanizeErrorMessage(err));
    } finally {
      setSavingVehicle(false);
    }
  };

  if (!trip.startingLocation?.trim()) {
    return (
      <section className="rounded-3xl border border-amber-200 bg-amber-50/70 p-5 shadow-soft">
        <div className="flex items-start gap-3">
          <MapPinned className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-amber-700">Transportation Planning</p>
            <h3 className="mt-0.5 font-display text-lg font-bold text-[#102A50]">Add a starting location</h3>
            <p className="mt-1 text-xs leading-relaxed text-amber-900">
              Use Edit Trip Details to set the trip starting city so Wanderly can compare trains, buses, and driving routes between your origin and {trip.destination}.
            </p>
          </div>
        </div>
      </section>
    );
  }

  if (!trip.itinerary?.length) {
    return (
      <section className="rounded-3xl border border-slate-100 bg-white p-5 shadow-soft">
        <div className="flex items-center gap-2 text-[#0866E9]">
          <MapPinned className="h-4.5 w-4.5" />
          <p className="text-[10px] font-bold uppercase tracking-[0.16em]">Transportation Planning</p>
        </div>
        <h3 className="mt-1 font-display text-lg font-bold text-[#102A50]">How to Get There</h3>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
          Generate your AI itinerary first so Wanderly can anchor outbound and return journeys to your actual first and last destination stops.
        </p>
      </section>
    );
  }

  const outboundOptions = plan?.outboundOptions || [];
  const returnOptions = plan?.returnOptions || [];
  const activeOptions = activeDirection === 'outbound' ? outboundOptions : returnOptions;
  const activeSelectedId =
    activeDirection === 'outbound' ? plan?.selectedOutboundOptionId : plan?.selectedReturnOptionId;

  const selectedOutbound = outboundOptions.find((o) => o.id === plan?.selectedOutboundOptionId);
  const selectedReturn = returnOptions.find((o) => o.id === plan?.selectedReturnOptionId);
  const budget = plan?.budgetSummary;

  const otherDirectionCost = activeDirection === 'outbound'
    ? (selectedReturn?.budgetImpactIncluded && hasAmount(selectedReturn?.farePerPersonINR) ? Number(selectedReturn.farePerPersonINR) : 0)
    : (selectedOutbound?.budgetImpactIncluded && hasAmount(selectedOutbound?.farePerPersonINR) ? Number(selectedOutbound.farePerPersonINR) : 0);

  const filteredOptions = activeOptions.filter((opt) => matchesModeFilter(opt, modeFilter));
  const modeCounts = {
    all: activeOptions.length,
    train: activeOptions.filter((o) => o.mode === 'train').length,
    bus: activeOptions.filter((o) => o.mode === 'bus').length,
    car: activeOptions.filter((o) => o.mode === 'car' || o.mode === 'taxi').length,
  };

  const friendlyNotes = [...new Set((plan?.notes || []).map(humanizePlanNote).filter(Boolean))].slice(0, 4);
  const selectedActiveOption = activeOptions.find((option) => option.id === activeSelectedId);
  const selectedMode = String(selectedActiveOption?.mode || '').toLowerCase();
  const googleMapsTravelMode = selectedMode === 'car' || selectedMode === 'taxi' ? 'driving' : 'transit';

  const manualLinks = manualRouteLinks(
    activeDirection === 'outbound' ? plan?.origin || trip.startingLocation : plan?.destination || trip.destination,
    activeDirection === 'outbound' ? plan?.destination || trip.destination : plan?.origin || trip.startingLocation,
    googleMapsTravelMode
  );
  const stationTypeLabel = vehicleForm.fuelType === 'ev' ? 'charging stations' : 'fuel stations';
  const stationLocations = [
    { id: 'origin', label: 'Near starting point', location: plan?.origin || trip.startingLocation },
    { id: 'destination', label: 'Near destination', location: plan?.destination || trip.destination },
  ];

  return (
    <section className="space-y-4 rounded-3xl border border-slate-100 bg-white p-4 shadow-soft sm:p-5">
      {/* Panel Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[#0866E9]">
            <RouteIcon className="h-4 w-4" />
            <p className="text-[10px] font-bold uppercase tracking-[0.16em]">Transportation Planning</p>
          </div>
          <h3 className="mt-0.5 font-display text-lg font-bold text-[#102A50]">Train, Bus &amp; Road</h3>
          <p className="text-xs text-slate-500">
            {plan?.origin || trip.startingLocation} <ArrowRight className="mx-1 inline h-3 w-3" /> {plan?.destination || trip.destination}
          </p>
          {plan?.lastUpdatedAt && (
            <p className="mt-0.5 text-[10px] text-slate-400">Updated {formatTimestamp(plan.lastUpdatedAt)}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={manualLinks.maps}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-xl bg-[#0866E9] px-3.5 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#075BD8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0866E9] focus-visible:ring-offset-2"
          >
            <MapPinned className="h-4 w-4" />
            Open in Google Maps
            <ExternalLink className="h-3.5 w-3.5 opacity-80" />
          </a>
          <button
            type="button"
            onClick={() => loadRoutes({ refresh: true })}
            disabled={isReadOnly || loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-[#102A50] hover:bg-slate-50 disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            Refresh
          </button>
        </div>
      </div>

      {/* Clean Selected-Only Budget Summary */}
      {isReady && budget && (
        <div className="space-y-2 rounded-2xl border border-[#0866E9]/20 bg-[#F2F6FC] p-3.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-bold text-[#102A50]">
              <Wallet className="h-3.5 w-3.5 text-[#0866E9]" /> Selected Transport &amp; Trip Budget
            </span>
            <span className="text-[11px] font-semibold text-slate-500">
              Budget: {formatCurrency(budget.budgetCapPerPersonINR)}/p
            </span>
          </div>

          <div className="grid grid-cols-2 gap-1.5 text-[11px]">
            <div className="rounded-xl bg-white px-2.5 py-1.5">
              <p className="text-slate-500">Outbound selected</p>
              <p className="font-bold text-[#102A50]">
                {selectedOutbound
                  ? `${selectedOutbound.mode.toUpperCase()} · ${
                      hasAmount(budget.outboundJourneyPerPersonINR)
                        ? formatCurrency(budget.outboundJourneyPerPersonINR)
                        : 'Unavailable'
                    }`
                  : 'None selected'}
              </p>
            </div>
            <div className="rounded-xl bg-white px-2.5 py-1.5">
              <p className="text-slate-500">Return selected</p>
              <p className="font-bold text-[#102A50]">
                {selectedReturn
                  ? `${selectedReturn.mode.toUpperCase()} · ${
                      hasAmount(budget.returnJourneyPerPersonINR)
                        ? formatCurrency(budget.returnJourneyPerPersonINR)
                        : 'Unavailable'
                    }`
                  : 'None selected'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#0866E9]/15 pt-2 text-[11px]">
            <span>
              Local transport: <strong>{formatCurrency(budget.localTransportPerPersonINR || 0)}/p</strong> · Group transport:{' '}
              <strong>{formatCurrency(budget.groupTransportTotalINR || 0)}</strong>
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-600">
              Est. total: <strong className="text-[#102A50]">{formatCurrency(budget.estimatedTripTotalPerPersonINR)}/p</strong>
            </span>
            <span className={`font-bold ${budget.overBudget ? 'text-rose-600' : 'text-emerald-700'}`}>
              {budget.overBudget
                ? `Over by ${formatCurrency(Math.abs(budget.remainingBudgetPerPersonINR))}/p`
                : `${formatCurrency(budget.remainingBudgetPerPersonINR)}/p remaining`}
            </span>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
          {error}
        </div>
      )}

      {!loading && activeOptions.length > 0 && friendlyNotes.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/75 px-3.5 py-2.5 text-[11px] leading-relaxed text-amber-900">
          <div className="flex items-start gap-2">
            <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <div className="space-y-0.5">
              {friendlyNotes.map((note) => (
                <p key={note}>{note}</p>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Outbound / Return Independent Switcher */}
      <div className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1">
        <button
          type="button"
          onClick={() => setActiveDirection('outbound')}
          className={`rounded-xl px-2.5 py-2 text-left transition ${
            activeDirection === 'outbound' ? 'bg-white shadow-sm' : 'hover:bg-white/60'
          }`}
        >
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#0866E9]">Outbound</p>
          <p className="truncate text-xs font-bold text-[#102A50]">
            {plan?.origin || trip.startingLocation} → {plan?.destination || trip.destination}
          </p>
        </button>
        <button
          type="button"
          onClick={() => setActiveDirection('return')}
          className={`rounded-xl px-2.5 py-2 text-left transition ${
            activeDirection === 'return' ? 'bg-white shadow-sm' : 'hover:bg-white/60'
          }`}
        >
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#0866E9]">Return</p>
          <p className="truncate text-xs font-bold text-[#102A50]">
            {plan?.destination || trip.destination} → {plan?.origin || trip.startingLocation}
          </p>
        </button>
      </div>

      {/* Mode Comparison Filter Tabs + Private Vehicle Settings Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'all', label: `All (${modeCounts.all})` },
            { id: 'train', label: `Train (${modeCounts.train})` },
            { id: 'bus', label: `Bus (${modeCounts.bus})` },
            { id: 'car', label: `Vehicle (${modeCounts.car})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setModeFilter(tab.id)}
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                modeFilter === tab.id
                  ? 'bg-[#0866E9] text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => !isReadOnly && setShowVehicleCalc((v) => !v)}
          disabled={isReadOnly}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#D8E6FA] bg-[#F2F6FC] px-3 py-2 text-[11px] font-semibold text-[#0866E9] transition-colors hover:bg-[#E4EEFC] disabled:opacity-50"
        >
          <Settings2 className="h-3.5 w-3.5" />
          Fuel &amp; EV costs
        </button>
      </div>

      {/* Private Vehicle Fuel / Mileage / Toll Calculator */}
      {showVehicleCalc && (
        <form
          onSubmit={handleApplyVehicleSettings}
          className="space-y-4 rounded-2xl border border-[#D8E6FA] bg-gradient-to-br from-[#F2F6FC] via-white to-white p-4 text-xs sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#0866E9] shadow-sm ring-1 ring-[#D8E6FA]">
                {vehicleForm.fuelType === 'ev' ? <Zap className="h-5 w-5" /> : <Fuel className="h-5 w-5" />}
              </div>
              <div>
                <p className="font-display text-sm font-bold text-[#102A50]">Smart fuel &amp; EV costs</p>
                <p className="mt-0.5 text-[11px] text-slate-500">Estimate road costs, then find nearby stations.</p>
              </div>
            </div>
            <span className="rounded-full bg-white px-3 py-1.5 text-[10px] font-semibold text-[#526780] ring-1 ring-[#E2E8F0]">
              Costs shared per passenger
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className="space-y-1.5">
              <span className="text-[11px] font-semibold text-[#526780]">Vehicle energy type</span>
              <select
                value={vehicleForm.fuelType}
                onChange={(e) => handleFuelTypeChange(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-[#102A50] focus:border-[#0866E9] focus:outline-none focus:ring-2 focus:ring-[#0866E9]/15"
              >
                {Object.entries(FUEL_PRESETS).map(([key, preset]) => (
                  <option key={key} value={key}>{preset.label}</option>
                ))}
              </select>
            </label>
            <label className="space-y-1.5">
              <span className="text-[11px] font-semibold text-[#526780]">Passengers sharing</span>
              <input
                type="number"
                min="1"
                value={vehicleForm.passengers}
                onChange={(e) => setVehicleForm((p) => ({ ...p, passengers: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-[#102A50] focus:border-[#0866E9] focus:outline-none focus:ring-2 focus:ring-[#0866E9]/15"
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-[11px] font-semibold text-[#526780]">
                {vehicleForm.fuelType === 'ev' ? 'Efficiency (km/kWh)' : `Mileage (km/${FUEL_PRESETS[vehicleForm.fuelType]?.unit || 'L'})`}
              </span>
              <input
                type="number"
                step="0.5"
                min="1"
                value={vehicleForm.mileage}
                onChange={(e) => setVehicleForm((p) => ({ ...p, mileage: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-[#102A50] focus:border-[#0866E9] focus:outline-none focus:ring-2 focus:ring-[#0866E9]/15"
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-[11px] font-semibold text-[#526780]">
                {vehicleForm.fuelType === 'ev' ? 'Electricity price (₹/kWh)' : `Fuel price (₹/${FUEL_PRESETS[vehicleForm.fuelType]?.unit || 'L'})`}
              </span>
              <input
                type="number"
                min="0"
                value={vehicleForm.fuelPriceINR}
                onChange={(e) => setVehicleForm((p) => ({ ...p, fuelPriceINR: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-[#102A50] focus:border-[#0866E9] focus:outline-none focus:ring-2 focus:ring-[#0866E9]/15"
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-[11px] font-semibold text-[#526780]">Toll charges (optional ₹)</span>
              <input
                type="number"
                min="0"
                placeholder="Unavailable / Auto"
                value={vehicleForm.tollChargesINR}
                onChange={(e) => setVehicleForm((p) => ({ ...p, tollChargesINR: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-[#102A50] focus:border-[#0866E9] focus:outline-none focus:ring-2 focus:ring-[#0866E9]/15"
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-[11px] font-semibold text-[#526780]">Parking / permit (₹)</span>
              <input
                type="number"
                min="0"
                value={vehicleForm.otherCostsINR}
                onChange={(e) => setVehicleForm((p) => ({ ...p, otherCostsINR: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-[#102A50] focus:border-[#0866E9] focus:outline-none focus:ring-2 focus:ring-[#0866E9]/15"
              />
            </label>
          </div>

          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-3.5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="flex items-center gap-2 font-semibold text-[#102A50]">
                  <MapPinned className="h-4 w-4 text-[#0866E9]" />
                  Find {stationTypeLabel} in Google Maps
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                  Search near either end of your route. Confirm availability and hours with the listing.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {stationLocations.map((station) => (
                  <a
                    key={station.id}
                    href={stationSearchUrl(vehicleForm.fuelType, station.location)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#D8E6FA] bg-[#F2F6FC] px-3 py-2 text-[11px] font-semibold text-[#0866E9] transition-colors hover:bg-[#E4EEFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0866E9]"
                  >
                    {station.label}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-3 border-t border-[#E2E8F0] pt-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[11px] text-slate-500">
              Estimates use driving distance, vehicle efficiency, energy price, tolls, and passenger count.
            </p>
            <button
              type="submit"
              disabled={savingVehicle}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0866E9] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#075BD8] disabled:opacity-50"
            >
              {savingVehicle ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              {savingVehicle ? 'Updating...' : 'Update cost estimate'}
            </button>
          </div>
        </form>
      )}

      {/* Results Area */}
      {loading && !isReady ? (
        <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-[#0866E9]" />
          Searching available train, bus, and driving options...
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredOptions.length === 0 ? (
            <div className="space-y-2 rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-xs text-slate-600">
              <p className="font-semibold text-[#102A50]">
                {activeOptions.length === 0
                  ? 'Transport options are currently unavailable. Please try again later.'
                  : modeFilter === 'train'
                  ? 'No suitable train options found for this journey.'
                  : modeFilter === 'bus'
                  ? 'No suitable bus options found for this route.'
                  : 'No transport options found for this filter.'}
              </p>
              <a
                href={manualLinks.maps}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-[#0866E9] hover:underline"
              >
                Check transit on Google Maps <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          ) : (
            filteredOptions.map((option) => {
              const projectedTotal = budget
                ? budget.baseTripEstimatePerPersonINR +
                  (option.budgetImpactIncluded && hasAmount(option.farePerPersonINR)
                    ? Number(option.farePerPersonINR)
                    : 0) +
                  otherDirectionCost
                : null;
              const budgetFits =
                budget && option.budgetImpactIncluded && projectedTotal !== null
                  ? projectedTotal <= budget.budgetCapPerPersonINR
                  : null;

              return (
                <JourneyOption
                  key={option.id}
                  direction={activeDirection}
                  option={option}
                  options={activeOptions}
                  selected={activeSelectedId === option.id}
                  onSelect={handleSelectOption}
                  selecting={isReadOnly || savingSelection}
                  budgetFits={budgetFits}
                />
              );
            })
          )}
        </div>
      )}
    </section>
  );
}

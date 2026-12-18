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
  const legDistances = (option?.legs || [])
    .map((leg) => leg?.distanceKm)
    .filter((value) => hasAmount(value))
    .map((value) => Number(value));
  if (!legDistances.length) return null;
  const total = legDistances.reduce((sum, km) => sum + km, 0);
  return Number(total.toFixed(1));
}

function formatTransferLabel(transferCount) {
  const count = Number(transferCount) || 0;
  if (count === 0) return 'Direct journey';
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

function manualRouteLinks(origin, destination) {
  const maps = new URL('https://www.google.com/maps/dir/');
  maps.searchParams.set('api', '1');
  maps.searchParams.set('origin', origin || '');
  maps.searchParams.set('destination', destination || '');
  maps.searchParams.set('travelmode', 'transit');
  return { maps: maps.toString() };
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
    return { label: 'Free', hint: '', isUnavailable: false };
  }
  if (hasAmount(option.fareRangeMinINR) && hasAmount(option.fareRangeMaxINR)) {
    const range = option.fareRangeMinINR === option.fareRangeMaxINR
      ? formatCurrency(option.fareRangeMinINR)
      : `${formatCurrency(option.fareRangeMinINR)} – ${formatCurrency(option.fareRangeMaxINR)}`;
    return {
      label: `${range} / person`,
      hint: option.fareStatus === 'estimated'
        ? 'Estimated fare range based on route distance and travel time. Please check the price before travelling.'
        : '',
      isUnavailable: false,
    };
  }
  if (hasAmount(option.farePerPersonINR)) {
    const hint = option.fareStatus === 'estimated'
      ? 'Estimated fare based on route distance and travel time. Please check the price before travelling.'
      : option.fareStatus === 'live_quote'
      ? 'Current ticket quote — prices may change before booking.'
      : '';
    return { label: `${formatCurrency(option.farePerPersonINR)} / person`, hint, isUnavailable: false };
  }
  if (hasAmount(option.flightFarePerPersonINR)) {
    return {
      label: `${formatCurrency(option.flightFarePerPersonINR)} / person`,
      hint: 'Includes the flight ticket only — airport transfer fares are unavailable, and prices may change before booking.',
      isUnavailable: true,
    const range =
      option.fareRangeMinINR === option.fareRangeMaxINR
        ? formatCurrency(option.fareRangeMinINR)
        : `${formatCurrency(option.fareRangeMinINR)} – ${formatCurrency(option.fareRangeMaxINR)}`;
    return {
      label: `${range} / person`,
      badge: option.fareStatus === 'estimated' ? 'Estimated' : 'Provider',
      badgeClass: 'bg-amber-50 text-amber-700',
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
    };
  }
  if (hasAmount(option.fareAmount)) {
    return {
      label: `${formatSourceMoney(option.fareAmount, option.fareCurrency)} / person`,
      hint: option.fareStatus === 'partial'
        ? 'Includes the flight ticket only — airport transfer fares are unavailable.'
        : 'Shown in the original currency because local currency conversion is currently unavailable.',
      isUnavailable: true,
    };
  }

  const durationText = formatDurationLong(option.durationMinutes);
  let unavailableHint = "The fare estimate isn't available right now, so please check the price before travelling.";
  if (distanceKm !== null && durationText) {
    unavailableHint = `We found a route covering ${distanceKm} km, with an estimated travel time of ${durationText}. The fare estimate isn't available right now, so please check the price before travelling.`;
  } else if (durationText) {
    unavailableHint = `We found a route with an estimated travel time of ${durationText}. The fare estimate isn't available right now, so please check the price before travelling.`;
  } else if (distanceKm !== null) {
    unavailableHint = `We found a route covering ${distanceKm} km. The fare estimate isn't available right now, so please check the price before travelling.`;
  }

  return {
    label: 'Fare estimate unavailable',
    hint: unavailableHint,
    isUnavailable: true,
      badge: option.fareStatus === 'partial' ? 'Partial fare' : 'Provider currency',
      badgeClass: 'bg-sky-50 text-sky-700',
    };
  }
  if (option.mode === 'walking') {
    return { label: 'Free', badge: 'Actual', badgeClass: 'bg-emerald-50 text-emerald-700' };
  }
  return {
    label: 'Fare unavailable',
    badge: 'Unavailable',
    badgeClass: 'bg-slate-100 text-slate-600',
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

function optionBudgetCost(option) {
  return option?.budgetImpactIncluded && hasAmount(option.farePerPersonINR)
    ? Number(option.farePerPersonINR)
    : 0;
}

function humanizeLegFare(leg, option) {
  if (leg.source === 'Duffel flight offer') {
    return 'Included in the flight fare shown above.';
  }
  if (hasAmount(leg.fareRangeMinINR) && hasAmount(leg.fareRangeMaxINR)) {
    return `${formatCurrency(leg.fareRangeMinINR)}–${formatCurrency(leg.fareRangeMaxINR)} per person · estimated fare`;
  }
  if (hasAmount(leg.farePerPersonINR)) {
    return `${formatCurrency(leg.farePerPersonINR)} per person · ${leg.fareStatus === 'estimated' ? 'estimated fare' : 'ticket quote'}`;
  }
  if (option.mode === 'walking' || String(leg.mode).toLowerCase() === 'walking') {
    return 'Free · walking segment';
  }
  return "Your travel fare isn't available right now. Please check the price before starting your journey.";
}

function humanizeExpandedFareNote(option) {
  if (option.mode === 'walking') return '';
  if (option.fareStatus === 'partial') {
    return 'The displayed fare covers the flight ticket only. Local airport transfer costs are not included, and ticket prices may change before booking.';
  }
  if (option.fareStatus === 'estimated') {
    return 'Fare ranges are approximate planning guides based on route distance and travel time. Please confirm live prices before travelling.';
  }
  if (option.fareStatus === 'unavailable') {
    return 'Route distance and travel time are provided for planning, while live fare pricing could not be retrieved for this option.';
  }
  if (String(option.fareSource || '').includes('converted to INR')) {
    return 'Converted to INR using an approximate reference exchange rate.';
  }
  return '';
}

function humanizePlanNote(note) {
  const text = String(note || '').trim();
  if (!text) return '';
  if (text.includes('DUFFEL_ACCESS_TOKEN') || text.includes('lookup failed')) return '';
  if (text.includes('GOOGLE_MAPS_API_KEY')) {
    return 'Public transit schedules are unavailable for this trip right now; road routes and map links are shown where available.';
  }
  if (text.includes('100 days')) {
    return 'Public transit timetables are only available for dates within the next 100 days, so schedules for later dates may not appear yet.';
  }
  if (text.includes('International flights are disabled')) {
    return 'Only domestic ground routes are currently shown for this trip.';
  }
  if (text.includes('adult passenger profiles')) {
    return 'Flight quotes are checked using standard adult fares.';
  }
  if (text.includes('Wanderly AI fare ranges')) {
    return 'Estimated fare ranges are approximate planning guides rather than live ticket prices.';
  }
  if (text.includes('Road distance and duration do not include')) {
    return 'Road routes show distance and travel time only; fuel, tolls, and taxi fares may vary.';
  }
  if (text.includes('searchable IATA code')) {
    return 'No nearby commercial airport was found for one of the locations on this route.';
  }
  if (text.includes('up to 9 passengers')) {
    return 'Online flight quotes support groups of up to 9 travelers at once.';
  }
  if (text.includes('No flight offers')) {
    return 'No flights were found between nearby airports for your selected travel dates.';
  }
  if (text.includes('Configure a fare/routing source')) {
    return "We couldn't find a suitable route for these locations. Try checking your addresses or using the map links above.";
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
    if (option === [...comparable].sort((a, b) => score(a) - score(b))[0]) labels.push('Recommended');
    const best = [...comparable].sort((a, b) => score(a) - score(b))[0];
    if (option === best) labels.push('Best Value');
  }
  return labels;
}

const BADGE_STYLES = {
  Fastest: 'border border-amber-200/70 bg-amber-50 text-amber-700',
  Cheapest: 'border border-sky-200/70 bg-sky-50 text-sky-700',
  Recommended: 'border border-[#087E83]/20 bg-[#087E83]/10 text-[#087E83]',
};

function JourneyOption({ direction, option, options, selected, onSelect, selecting, budgetFits }) {
function optionDistanceKm(option) {
  const legs = Array.isArray(option?.legs) ? option.legs : [];
  const total = legs.reduce(
    (sum, leg) => (hasAmount(leg.distanceKm) ? sum + Number(leg.distanceKm) : sum),
    0
  );
  return total > 0 ? Number(total.toFixed(1)) : null;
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
    const poly = L.polyline(valid, { color: '#087E83', weight: 4, opacity: 0.88 }).addTo(map);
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
      <div ref={containerRef} className="h-32 w-full" aria-label="OSRM road route geometry preview" />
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
  const distanceKm = optionDistanceKm(option);
  const price = optionPrice(option, distanceKm);
  const badges = qualityLabels(options, option);
  const expandedNote = humanizeExpandedFareNote(option);

  return (
    <article className={`rounded-2xl border bg-white p-4 sm:p-5 transition ${selected ? 'border-[#087E83] ring-2 ring-[#087E83]/10 shadow-sm' : 'border-slate-200 hover:border-slate-300'}`}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#087E83]/10 text-[#087E83]">
              <IconForMode mode={option.mode} />
            </span>
            <h4 className="font-semibold text-[#172B4D]">{option.modeLabel || option.mode}</h4>
            {badges.map((badge) => (
              <span key={badge} className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${BADGE_STYLES[badge] || 'bg-slate-100 text-slate-700'}`}>
                {badge}
              </span>
            ))}
            {selected && (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200/70 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
                <Check className="h-3 w-3" /> Selected
              </span>
            )}
          </div>

          <p className="mt-3 break-words text-sm font-medium leading-snug text-[#42526E]">
            {option.departurePoint} <ArrowRight className="mx-1 inline h-3.5 w-3.5 text-slate-400" /> {option.arrivalPoint}
          </p>

          {option.operator && (
            <p className="mt-1 text-xs text-slate-500">{option.operator}</p>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500">
            {distanceKm !== null && (
              <span className="inline-flex items-center gap-1.5 font-medium text-[#42526E]">
                <Navigation className="h-3.5 w-3.5 text-[#087E83]" /> {distanceKm.toLocaleString()} km
              </span>
            )}
            <span className="inline-flex items-center gap-1.5">
              <Clock3 className="h-3.5 w-3.5 text-slate-400" /> {formatDuration(option.durationMinutes)}
            </span>
            <span>{formatTransferLabel(option.transferCount)}</span>
          </div>
        </div>

        <div className="sm:w-56 sm:shrink-0 sm:text-right">
          <p className={`font-display font-bold text-[#172B4D] ${price.isUnavailable && !hasAmount(option.flightFarePerPersonINR) && !hasAmount(option.fareAmount) ? 'text-lg' : 'text-xl'}`}>
            {price.label}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Group total: <strong className="text-[#42526E]">{optionGroupPrice(option)}</strong>
          </p>
          {budgetFits === true && (
            <p className="mt-1 text-[11px] font-semibold text-emerald-700">Fits within your trip budget</p>
          )}
          {budgetFits === false && (
            <p className="mt-1 text-[11px] font-semibold text-amber-700">Above your trip budget</p>
          )}
          {budgetFits === null && (
            <p className="mt-1 text-[11px] font-medium text-slate-500">Budget fit unconfirmed</p>
          )}

          <div className="mt-3 flex flex-wrap gap-2 sm:justify-end">
            <button
              type="button"
              onClick={() => setExpanded((open) => !open)}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
            >
              {expanded ? 'Hide details' : 'Journey details'}
  const totalKm = optionDistanceKm(option);
  const vc = option.vehicleCostDetails;

  return (
    <article
      className={`rounded-2xl border bg-white p-3.5 transition ${
        selected ? 'border-[#087E83] ring-2 ring-[#087E83]/15 shadow-sm' : 'border-slate-200 hover:border-slate-300'
      }`}
    >
      <div className="flex flex-col gap-2.5">
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#087E83]/10 text-[#087E83]">
                <IconForMode mode={option.mode} />
              </span>
              <h4 className="text-sm font-bold text-[#172B4D] leading-snug">
                {option.modeLabel || option.mode}
              </h4>
              {selected && (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                  <Check className="h-3 w-3" /> Selected
                </span>
              )}
            </div>

            {option.operator && (
              <p className="mt-1 truncate text-xs font-semibold text-[#087E83]">{option.operator}</p>
            )}

            <p className="mt-1 break-words text-xs font-medium text-[#42526E]">
              {option.departureStation || option.departurePoint}{' '}
              <ArrowRight className="mx-1 inline h-3 w-3 text-slate-400" />{' '}
              {option.arrivalStation || option.arrivalPoint}
            </p>
          </div>

          <div className="shrink-0 text-right">
            <p className="text-sm font-extrabold text-[#172B4D]">{price.label}</p>
            <p className="text-[11px] font-medium text-slate-500">Group: {optionGroupPrice(option)}</p>
            <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${price.badgeClass}`}>
              {price.badge}
            </span>
          </div>
        </div>

        {(badges.length > 0 || (option.highways && option.highways.length > 0)) && (
          <div className="flex flex-wrap items-center gap-1.5">
            {badges.map((badge) => (
              <span key={badge} className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700">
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
            <span className="font-semibold text-[#172B4D]">
              {option.departureAt || '--:--'} → {option.arrivalAt || '--:--'}
            </span>
          )}
          <span className="inline-flex items-center gap-1">
            <Clock3 className="h-3 w-3 text-slate-400" /> {formatDuration(option.durationMinutes)}
          </span>
          {totalKm !== null && <span>{totalKm} km</span>}
          <span>
            {option.transferCount === 0
              ? 'Direct'
              : `${option.transferCount} transfer${option.transferCount === 1 ? '' : 's'}`}
          </span>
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

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
          <div className="min-w-0">
            <p className="truncate text-[10px] font-medium text-slate-500">
              {option.dataFreshness || option.source}
              {option.lastUpdatedAt ? ` · ${formatTimestamp(option.lastUpdatedAt)}` : ''}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#087E83] hover:underline"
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
              className="rounded-lg bg-[#087E83] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#06696D] disabled:cursor-wait disabled:opacity-60"
            >
              {selecting ? 'Saving…' : selected ? 'Selected' : 'Select'}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                selected
                  ? 'bg-[#087E83] text-white'
                  : 'border border-slate-200 bg-slate-50 text-[#172B4D] hover:border-[#087E83] hover:bg-[#087E83]/5'
              } disabled:opacity-50`}
            >
              {selecting ? 'Saving...' : selected ? 'Selected' : 'Select'}
            </button>
          </div>
        </div>
      </div>

      {(price.hint || budgetFits === null) && (
        <div className="mt-3.5 rounded-xl bg-slate-50/90 px-3.5 py-2.5 text-xs leading-relaxed text-slate-600">
          {price.hint && <p>{price.hint}</p>}
          {budgetFits === null && (
            <p className={price.hint ? 'mt-1 text-[11px] text-slate-500' : 'text-[11px] text-slate-500'}>
              We couldn&apos;t confirm whether this journey fits your budget because the fare estimate is unavailable.
            </p>
          )}
        </div>
      )}

      {expanded && (
        <div className="mt-4 border-t border-slate-100 pt-4">
          <ol className="space-y-3">
            {(option.legs || []).map((leg, index) => (
              <li key={`${option.id}-leg-${index}`} className="flex gap-3">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                  <IconForMode mode={leg.mode} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-[#172B4D]">
                      {leg.mode}{leg.operator ? ` · ${leg.operator}` : ''}
                    </p>
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      {hasAmount(leg.distanceKm) && <span>{Number(leg.distanceKm).toLocaleString()} km</span>}
                      {hasAmount(leg.distanceKm) && hasAmount(leg.durationMinutes) && <span>·</span>}
                      {hasAmount(leg.durationMinutes) && <span>{formatDuration(leg.durationMinutes)}</span>}
                    </div>
                  </div>
                  <p className="mt-0.5 break-words text-xs text-slate-500">
                    {leg.departurePoint || 'Start'} <ArrowRight className="mx-1 inline h-3 w-3" /> {leg.arrivalPoint || 'Arrival'}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">{humanizeLegFare(leg, option)}</p>
                  {(leg.departureAt || leg.arrivalAt) && (
                    <p className="mt-1 text-[11px] text-slate-400">
                      Schedule: {leg.departureAt || '—'} → {leg.arrivalAt || '—'}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ol>

          {expandedNote && (
            <p className="mt-4 rounded-xl bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-600">
              {expandedNote}
            </p>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-4">
            {option.bookingUrl && (
              <a
                href={option.bookingUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#087E83] hover:underline"
              >
                Check route or fare <ExternalLink className="h-3 w-3" />
              </a>
            )}
            {option.sourceUrl && (
              <a
                href={option.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs text-slate-500 hover:underline"
              >
                {option.source ? `Source: ${option.source}` : 'Source'} <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        </div>
      )}
    </article>
  );
}

function DirectionSection({ title, direction, options, selectedId, onSelect, selecting, cap, baseSpend, otherSelection }) {
  const selectedOption = options.find((option) => option.id === selectedId);
  const otherKnown = optionBudgetCost(otherSelection);
  const budgetFit = (option) => {
    if (option.mode === 'walking' && option.budgetImpactIncluded) return baseSpend + otherKnown <= cap;
    if (!option.budgetImpactIncluded || !hasAmount(option.farePerPersonINR)) return null;
    return baseSpend + otherKnown + optionBudgetCost(option) <= cap;
  };
  return (
    <section className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#087E83]">{direction === 'outbound' ? 'Getting there' : 'Return journey'}</p>
          <h4 className="mt-1 break-words font-display text-base font-bold text-[#172B4D]">{title}</h4>
        </div>
        {options.length > 0 && <span className="text-xs text-slate-500">{options.length} route{options.length === 1 ? '' : 's'} found</span>}
      </div>
      {options.length ? options.map((option) => (
        <JourneyOption
          key={option.id}
          direction={direction}
          option={option}
          options={options}
          selected={option.id === selectedId}
          onSelect={onSelect}
          selecting={selecting === option.id}
          budgetFits={budgetFit(option)}
        />
      )) : (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-5 text-sm text-slate-600">
          <p>We couldn&apos;t find a suitable route for this journey. Try checking your locations or searching current travel options directly.</p>
          <div className="mt-3 flex flex-wrap gap-3 text-xs font-semibold">
            <a href={manualRouteLinks(title).maps} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[#087E83] hover:underline">Check map routes <ExternalLink className="h-3 w-3" /></a>
            <a href={manualRouteLinks(title).flights} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[#087E83] hover:underline">Search flights <ExternalLink className="h-3 w-3" /></a>
          </div>
        </div>
      )}
      {selectedOption && !selectedOption.budgetImpactIncluded && (
        <p className="flex gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-800">
          <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
          The fare estimate for this route isn&apos;t complete yet, so it hasn&apos;t been added to your trip total.
        </p>
      )}
    </section>
      {expanded && (
        <div className="mt-3 space-y-2.5 border-t border-slate-100 pt-3 text-xs text-slate-600">
          <p className="text-[11px] leading-relaxed text-slate-600">{option.fareSource}</p>

          {vc && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-2.5 space-y-1 text-[11px]">
              <p className="font-bold text-[#172B4D] flex items-center gap-1.5">
                <Fuel className="h-3.5 w-3.5 text-[#087E83]" /> Vehicle Cost Breakdown ({vc.passengers} sharing)
              </p>
              <div className="grid grid-cols-2 gap-x-3 gap-y-0.5">
                <span>Fuel required ({vc.fuelLabel}):</span>
                <span className="text-right font-semibold text-[#172B4D]">{vc.fuelRequired} {vc.fuelUnit}</span>
                <span>Fuel cost (@ ₹{vc.fuelPriceINR}/{vc.fuelUnit}):</span>
                <span className="text-right font-semibold text-[#172B4D]">{formatCurrency(vc.fuelCostINR)}</span>
                <span>Toll charges:</span>
                <span className="text-right font-semibold text-[#172B4D]">
                  {vc.tollChargesINR !== null && vc.tollChargesINR !== undefined
                    ? formatCurrency(vc.tollChargesINR)
                    : 'Toll charges not available'}
                </span>
                {vc.otherCostsINR > 0 && (
                  <>
                    <span>Other travel costs:</span>
                    <span className="text-right font-semibold text-[#172B4D]">{formatCurrency(vc.otherCostsINR)}</span>
                  </>
                )}
                <span className="border-t border-slate-200 pt-1 font-bold text-[#172B4D]">Total vehicle cost:</span>
                <span className="border-t border-slate-200 pt-1 text-right font-bold text-[#172B4D]">
                  {formatCurrency(vc.totalVehicleCostINR)}
                </span>
                <span className="font-bold text-[#087E83]">Per-person share:</span>
                <span className="text-right font-bold text-[#087E83]">{formatCurrency(vc.perPersonCostINR)}</span>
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
                    <p className="font-semibold text-[#172B4D]">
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
                    {leg.fareSource && <p className="text-[10px] text-slate-500">{leg.fareSource}</p>}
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

          {option.bookingUrl && (
            <a
              href={option.bookingUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-[#087E83] hover:underline"
            >
              Open provider / map <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
      )}
    </article>
  );
}

export default function TransportationPlanner({ trip }) {
  const { updateTrip } = useTrips();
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
    if (!trip.id || !trip.itinerary?.length || !trip.startingLocation?.trim()) return;
    setLoading(true);
    setError('');
    tripService.searchTransportation(trip.id)
      .then((result) => {
        if (!active) return;
        setPlan(result.transportationPlan);
        if (result.trip) updateTrip(trip.id, result.trip);
      })
      .catch((requestError) => { if (active) setError(requestError.message || 'Unable to find transportation routes right now.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [trip.id, routeKey]);

  const runSearch = async (refresh = false) => {
    setError('');
    if (refresh) setRefreshing(true);
    else setLoading(true);
    try {
      const result = await tripService.searchTransportation(trip.id, { refresh });
      if (result.trip) updateTrip(trip.id, result.trip);
    } catch (requestError) {
      setError(requestError.message || 'Unable to find transportation routes right now.');
      else if (result.transportationPlan) updateTrip(trip.id, { transportationPlan: result.transportationPlan });
    } catch (err) {
      setError(err.message || 'Unable to load transportation options.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!trip.id || !trip.itinerary?.length || !trip.startingLocation?.trim()) return;
    if (planMatchesTrip(trip.transportationPlan, trip)) return;
    loadRoutes({ refresh: false });
  }, [routeKey]);

  const handleSelectOption = async (direction, optionId) => {
    setSavingSelection(true);
    setError('');
    try {
      const result = await tripService.selectTransportationOption(trip.id, direction, optionId);
      if (result.trip) updateTrip(trip.id, result.trip);
    } catch (requestError) {
      setError(requestError.message || 'Unable to save your route selection.');
      else if (result.transportationPlan) updateTrip(trip.id, { transportationPlan: result.transportationPlan });
    } catch (err) {
      setError(err.message || 'Unable to save selected transportation option.');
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
      setError(err.message || 'Unable to recalculate private vehicle cost.');
    } finally {
      setSavingVehicle(false);
    }
  };

  if (!trip.startingLocation?.trim()) {
    return (
      <section className="rounded-3xl border border-slate-100 bg-slate-50 p-5 shadow-soft">
        <div className="flex items-center gap-3 text-[#172B4D]">
          <Loader2 className="h-5 w-5 animate-spin text-[#087E83]" />
          <div>
            <h3 className="font-display text-lg font-bold">How to Get There</h3>
            <p className="text-xs text-slate-500">Finding the best travel routes to your first stop and back…</p>
          </div>
        </div>
      <section className="rounded-3xl border border-amber-200 bg-amber-50/70 p-5 shadow-soft">
        <div className="flex items-start gap-3">
          <MapPinned className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-amber-700">Transportation Planning</p>
            <h3 className="mt-0.5 font-display text-lg font-bold text-[#172B4D]">Add a starting location</h3>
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
        <div className="flex items-center gap-2 text-[#087E83]">
          <MapPinned className="h-4.5 w-4.5" />
          <p className="text-[10px] font-bold uppercase tracking-[0.16em]">Transportation Planning</p>
        </div>
        <h3 className="mt-1 font-display text-lg font-bold text-[#172B4D]">How to Get There</h3>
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

  const manualLinks = manualRouteLinks(
    activeDirection === 'outbound' ? plan?.origin || trip.startingLocation : plan?.destination || trip.destination,
    activeDirection === 'outbound' ? plan?.destination || trip.destination : plan?.origin || trip.startingLocation
  );
  const allOptions = [...outboundOptions, ...returnOptions];
  const affordableAlternatives = allOptions.filter((option) => option.budgetImpactIncluded && baseSpend + optionBudgetCost(option) <= cap);
  const friendlyNotes = [...new Set((plan?.notes || []).map(humanizePlanNote).filter(Boolean))].slice(0, 4);

  const directionFareDisplay = (selectedOption, summaryAmount) => {
    if (!selectedOption) return 'Not selected';
    if (selectedOption.mode === 'walking') return 'Free';
    if (hasAmount(summaryAmount)) return formatCurrency(summaryAmount);
    return 'Fare unavailable';
  };

  return (
    <section className="space-y-5 rounded-3xl border border-slate-100 bg-slate-50 p-4 shadow-soft sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-[#087E83]">
            <MapPinned className="h-5 w-5 shrink-0" />
            <p className="text-[10px] font-bold uppercase tracking-[0.16em]">Travel routes &amp; fares</p>
          </div>
          <h3 className="mt-1 font-display text-xl font-bold text-[#172B4D]">How to Get There</h3>
          <p className="mt-1 flex flex-wrap items-center gap-1 break-words text-sm text-slate-600">
            <span>{plan?.origin || trip.startingLocation}</span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0" />
            <span>{plan?.firstLocation || trip.destination}</span>
          </p>
          <p className="mt-1 break-words text-xs text-slate-500">
            Return: {plan?.lastLocation || trip.destination} to {plan?.origin || trip.startingLocation} · {plan?.travelerCount || trip.members?.length || 1} accepted traveler{(plan?.travelerCount || trip.members?.length || 1) === 1 ? '' : 's'}
          </p>
        </div>
        <button
          type="button"
          disabled={refreshing || loading}
          onClick={() => runSearch(true)}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition hover:border-[#087E83]/40 hover:text-[#087E83] disabled:opacity-60"
        >
          {refreshing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
          Refresh routes

  return (
    <section className="space-y-4 rounded-3xl border border-slate-100 bg-white p-4 sm:p-5 shadow-soft">
      {/* Panel Header */}
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[#087E83]">
            <RouteIcon className="h-4 w-4" />
            <p className="text-[10px] font-bold uppercase tracking-[0.16em]">Transportation Planning</p>
          </div>
          <h3 className="mt-0.5 font-display text-lg font-bold text-[#172B4D]">Train, Bus &amp; Road</h3>
          <p className="text-xs text-slate-500">
            {plan?.origin || trip.startingLocation} <ArrowRight className="mx-1 inline h-3 w-3" /> {plan?.destination || trip.destination}
          </p>
          {plan?.lastUpdatedAt && (
            <p className="mt-0.5 text-[10px] text-slate-400">Updated {formatTimestamp(plan.lastUpdatedAt)}</p>
          )}
        </div>

        <button
          type="button"
          onClick={() => loadRoutes({ refresh: true })}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#172B4D] hover:bg-slate-50 disabled:opacity-50"
        >
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
          Refresh
        </button>
      </div>

      {/* Nearby Railway Hubs Notice */}
      {(plan?.nearbyStations?.origin?.length > 0 || plan?.nearbyStations?.destination?.length > 0) && (
        <div className="rounded-2xl border border-slate-200 bg-slate-50/75 px-3 py-2 text-[11px] text-slate-600">
          <span className="font-semibold text-[#172B4D]">Matched rail hubs: </span>
          {[...(plan.nearbyStations.origin || []).slice(0, 1), ...(plan.nearbyStations.destination || []).slice(0, 1)]
            .map((st) => `${st.name} (${st.code}${hasAmount(st.distanceKm) ? `, ${st.distanceKm} km` : ''})`)
            .join(' → ')}
        </div>
      )}

      {friendlyNotes.length > 0 && (
        <div className="space-y-1.5 rounded-2xl border border-slate-200 bg-white px-4 py-3">
          {friendlyNotes.map((note, index) => (
            <p key={`${index}-${note}`} className="flex gap-2 text-[11px] leading-relaxed text-slate-600">
              <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
              {note}
            </p>
          ))}
        </div>
      )}

      <div className="rounded-2xl border border-[#087E83]/15 bg-white p-4 sm:p-5">
        <div className="flex items-center gap-2">
          <Wallet className="h-4 w-4 text-[#087E83]" />
          <h4 className="font-display font-bold text-[#172B4D]">Trip budget per person</h4>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Starting point → first stop</p>
            <p className="mt-1 font-display text-base font-bold text-[#172B4D]">
              {directionFareDisplay(selectedOutbound, budgetSummary.outboundJourneyPerPersonINR)}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Local transport</p>
            <p className="mt-1 font-display text-base font-bold text-[#172B4D]">{formatCurrency(localTransport)}</p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Return journey</p>
            <p className="mt-1 font-display text-base font-bold text-[#172B4D]">
              {directionFareDisplay(selectedReturn, budgetSummary.returnJourneyPerPersonINR)}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Total budget</p>
            <p className="mt-1 font-display text-lg font-bold text-[#172B4D]">{formatCurrency(cap)}</p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Est. trip / transport</p>
            <p className="mt-1 font-display text-base font-bold text-[#087E83]">{formatCurrency(total)}</p>
            <p className="text-[10px] text-slate-400">Transport {formatCurrency(transportTotal)} / person</p>
            <p className={`text-[10px] font-semibold ${remaining < 0 ? 'text-rose-700' : 'text-slate-400'}`}>
              {remaining < 0 ? `Over budget by ${formatCurrency(Math.abs(remaining))}` : `Remaining ${formatCurrency(Math.max(0, remaining))}`}
            </p>
          </div>
        </div>

        {hasSelectedIncomplete && (
          <p className="mt-3 flex gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-800">
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
            At least one selected route has an unavailable or incomplete fare, so it isn&apos;t included in the estimated total above. Your actual remaining budget may be lower.
          </p>
        )}

        {budgetSummary.legacyTransportUnpacked && (
          <p className="mt-3 flex gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-600">
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
            This saved itinerary combines local and round-trip transport into one estimate, so that older figure is excluded here to avoid counting your route twice.
          </p>
        )}

        {remaining < 0 && (
          <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-3 text-xs leading-relaxed text-amber-900">
            <p className="font-semibold">Your selected routes put the trip over your per-person budget by {formatCurrency(Math.abs(remaining))}.</p>
            {affordableAlternatives.length
              ? <p className="mt-1">Compare the options marked &ldquo;Fits within your trip budget&rdquo; to find a lower-cost route.</p>
              : <p className="mt-1">None of the routes with complete fares currently fit within this budget. You can choose another option or adjust your trip budget.</p>}
          </div>
        )}

        {!selectedOutbound && !selectedReturn && (
          <p className="mt-3 text-[11px] text-slate-500">
            Select an outbound and return route to include available fares in your budget summary. Routes without fare estimates are never counted as ₹0.
          </p>
        )}
      </div>

      <p className="text-[10px] leading-relaxed text-slate-400">
        Ticket prices can change before booking. Road routes show estimated distance and travel time, and fares are only included when a verified or estimated price is available. You can select the routes that fit your plans best.
      </p>
      {/* Clean Selected-Only Budget Summary */}
      {isReady && budget && (
        <div className="rounded-2xl border border-[#087E83]/20 bg-[#F4FBFB] p-3.5 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-bold text-[#172B4D]">
              <Wallet className="h-3.5 w-3.5 text-[#087E83]" /> Selected Transport &amp; Trip Budget
            </span>
            <span className="text-[11px] font-semibold text-slate-500">
              Budget: {formatCurrency(budget.budgetCapPerPersonINR)}/p
            </span>
          </div>

          <div className="grid grid-cols-2 gap-1.5 text-[11px]">
            <div className="rounded-xl bg-white px-2.5 py-1.5">
              <p className="text-slate-500">Outbound selected</p>
              <p className="font-bold text-[#172B4D]">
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
              <p className="font-bold text-[#172B4D]">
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

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#087E83]/15 pt-2 text-[11px]">
            <span>
              Local transport: <strong>{formatCurrency(budget.localTransportPerPersonINR || 0)}/p</strong> · Group transport:{' '}
              <strong>{formatCurrency(budget.groupTransportTotalINR || 0)}</strong>
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-600">
              Est. total: <strong className="text-[#172B4D]">{formatCurrency(budget.estimatedTripTotalPerPersonINR)}/p</strong>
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

      {!loading && plan?.notes?.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/75 px-3.5 py-2.5 text-[11px] leading-relaxed text-amber-900">
          <div className="flex items-start gap-2">
            <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <div className="space-y-0.5">
              {plan.notes.map((note) => (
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
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#087E83]">Outbound</p>
          <p className="truncate text-xs font-bold text-[#172B4D]">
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
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#087E83]">Return</p>
          <p className="truncate text-xs font-bold text-[#172B4D]">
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
                  ? 'bg-[#087E83] text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setShowVehicleCalc((v) => !v)}
          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-[#172B4D] hover:bg-slate-50"
        >
          <Settings2 className="h-3.5 w-3.5 text-[#087E83]" />
          Fuel &amp; Tolls
        </button>
      </div>

      {/* Private Vehicle Fuel / Mileage / Toll Calculator */}
      {showVehicleCalc && (
        <form
          onSubmit={handleApplyVehicleSettings}
          className="rounded-2xl border border-slate-200 bg-slate-50/90 p-3.5 space-y-2.5 text-xs"
        >
          <div className="flex items-center justify-between">
            <span className="font-bold text-[#172B4D] flex items-center gap-1.5">
              <Fuel className="h-3.5 w-3.5 text-[#087E83]" /> Private Vehicle Calculator
            </span>
            <span className="text-[10px] text-slate-500">Shared per passenger</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-[10px] font-semibold text-slate-600">Fuel type</span>
              <select
                value={vehicleForm.fuelType}
                onChange={(e) => handleFuelTypeChange(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-[#172B4D]"
              >
                {Object.entries(FUEL_PRESETS).map(([key, preset]) => (
                  <option key={key} value={key}>{preset.label}</option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[10px] font-semibold text-slate-600">Passengers sharing</span>
              <input
                type="number"
                min="1"
                value={vehicleForm.passengers}
                onChange={(e) => setVehicleForm((p) => ({ ...p, passengers: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-[#172B4D]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] font-semibold text-slate-600">
                Mileage (km/{FUEL_PRESETS[vehicleForm.fuelType]?.unit || 'L'})
              </span>
              <input
                type="number"
                step="0.5"
                min="1"
                value={vehicleForm.mileage}
                onChange={(e) => setVehicleForm((p) => ({ ...p, mileage: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-[#172B4D]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] font-semibold text-slate-600">
                Fuel price (₹/{FUEL_PRESETS[vehicleForm.fuelType]?.unit || 'L'})
              </span>
              <input
                type="number"
                min="0"
                value={vehicleForm.fuelPriceINR}
                onChange={(e) => setVehicleForm((p) => ({ ...p, fuelPriceINR: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-[#172B4D]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] font-semibold text-slate-600">Toll charges (optional ₹)</span>
              <input
                type="number"
                min="0"
                placeholder="Unavailable / Auto"
                value={vehicleForm.tollChargesINR}
                onChange={(e) => setVehicleForm((p) => ({ ...p, tollChargesINR: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-[#172B4D]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] font-semibold text-slate-600">Parking / permit (₹)</span>
              <input
                type="number"
                min="0"
                value={vehicleForm.otherCostsINR}
                onChange={(e) => setVehicleForm((p) => ({ ...p, otherCostsINR: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-[#172B4D]"
              />
            </label>
          </div>
          <div className="flex items-center justify-between gap-2 pt-1">
            <p className="text-[10px] text-slate-500">Uses OSRM road distance ÷ mileage × price + tolls.</p>
            <button
              type="submit"
              disabled={savingVehicle}
              className="rounded-xl bg-[#087E83] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#066367] disabled:opacity-50"
            >
              {savingVehicle ? 'Updating...' : 'Recalculate'}
            </button>
          </div>
        </form>
      )}

      {/* Results Area */}
      {loading && !isReady ? (
        <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-[#087E83]" />
          Searching train, bus GTFS, and OSRM road options...
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredOptions.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-xs text-slate-600 space-y-2">
              <p className="font-semibold text-[#172B4D]">
                {modeFilter === 'train'
                  ? 'No direct or nearby train schedules returned for this route.'
                  : modeFilter === 'bus'
                  ? 'No verified GTFS bus schedule available between these stops.'
                  : 'No routes returned for this filter.'}
              </p>
              <a
                href={manualLinks.maps}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-[#087E83] hover:underline"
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
                  selecting={savingSelection}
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

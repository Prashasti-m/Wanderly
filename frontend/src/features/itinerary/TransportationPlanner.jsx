import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  ArrowRight,
  BusFront,
  CarFront,
  Check,
  ChevronDown,
  CircleAlert,
  ExternalLink,
  Footprints,
  Fuel,
  MapPinned,
  Plane,
  RefreshCw,
  Settings2,
  TrainFront,
} from 'lucide-react';
import Button from '../../components/Button';
import Loader from '../../components/Loader';
import EmptyState from '../../components/EmptyState';
import SectionHead from '../../components/SectionHead';
import { tripService } from '../../services/tripService';
import { useTrips } from '../../context/TripContext';
import { formatCurrency, formatDate } from '../../utils/formatters';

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
          (option.mode === 'car'
            ? 'Estimated from the road distance and your fuel settings.'
            : 'An estimate. Check the fare before you book.')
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
  let unavailableHint = "Ticket fare data isn't provided by this feed; please verify before booking.";
  if (distanceKm !== null && durationText) {
    unavailableHint = `Route spans ${distanceKm} km (~${durationText}). Live ticket fare is unavailable from this provider.`;
  } else if (durationText) {
    unavailableHint = `Estimated travel time is ${durationText}. Live ticket fare is unavailable from this provider.`;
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
    return `${formatCurrency(leg.farePerPersonINR)} each, ${leg.fareStatus === 'estimated' ? 'estimated' : 'ticket quote'}`;
  }
  if (option.mode === 'walking' || String(leg.mode).toLowerCase().includes('walking')) {
    return 'Free, on foot';
  }
  return leg.fareSource || 'Fare unavailable from provider feed.';
}

function humanizePlanNote(note) {
  const text = String(note || '').trim();
  if (!text) return '';
  if (text.includes('GOOGLE_MAPS_API_KEY') && !text.includes('RAILCORE')) {
    return 'Google Routes toll/transit lookup is unconfigured; OSRM road routes and Reclaim City GTFS schedules remain active.';
  }
  if (text.includes('100 days')) {
    return 'Some live transit timetables only return schedules within the next 100 days.';
  }
  if (text.includes('up to 9 passengers')) {
    return 'Online flight quotes support groups of up to 9 travelers at once.';
  }
  return text;
}

/**
 * Assigns Cheapest / Fastest / Best value only when >= 2 options provide verified/comparable metrics.
 */
/** "Next day" when a journey that leaves at a clock time runs past midnight. */
function arrivesLater(start, minutes) {
  const time = /^(\d{1,2}):(\d{2})$/.exec(start || '');
  if (!time || !hasAmount(minutes)) return '';
  const days = Math.floor((Number(time[1]) * 60 + Number(time[2]) + Number(minutes)) / 1440);
  return days < 1 ? '' : days === 1 ? 'Next day' : `${days} days later`;
}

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
    if (option === best) labels.push('Best value');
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
    const poly = L.polyline(valid, { color: '#3072B5', weight: 4, opacity: 0.88 }).addTo(map);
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
    <div className="mt-2.5 overflow-hidden rounded border border-line bg-slate-100">
      <div ref={containerRef} className="z-0 h-56 w-full" aria-label="OSRM road route geometry preview" />
    </div>
  );
}

function matchesModeFilter(option, filterKey) {
  if (filterKey === 'all') return true;
  if (filterKey === 'car') return option.mode === 'car' || option.mode === 'taxi';
  return option.mode === filterKey;
}

const Untimed = ({ children }) => <span className="text-lg tracking-[-0.02em] sm:text-2xl">{children}</span>;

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

  const clock = (value) => (value && !/^\d{1,2}:\d{2}/.test(value) ? formatTimestamp(value) : value) || '';
  const from = option.departureStation || option.departurePoint;
  const to = option.arrivalStation || option.arrivalPoint;
  const later = arrivesLater(clock(option.departureAt), option.durationMinutes);
  const facts = [
    formatTransferLabel(option.transferCount),
    totalKm !== null && `${totalKm} km`,
    option.serviceCategory,
    option.intermediateStopsCount != null && `${option.intermediateStopsCount} stops`,
    option.transferLocations?.length > 0 && `change at ${option.transferLocations.join(', ')}`,
    option.waitMinutes > 0 && `${option.waitMinutes} min wait`,
    (option.highways || []).slice(0, 3).join(', '),
  ].filter(Boolean);

  return (
    <article className={`overflow-hidden rounded-3xl shadow-card transition-colors duration-200 ${selected ? 'bg-pale' : 'bg-white'}`}>
      <div className="relative md:grid md:grid-cols-[minmax(0,1fr)_15rem]">
        <div className="min-w-0 p-4 sm:p-7">
          <h4 className="flex flex-wrap items-center gap-x-3 gap-y-1 text-lg font-bold tracking-[-0.02em]">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-navy sm:h-10 sm:w-10 text-white"><IconForMode mode={option.mode} /></span>
            {option.modeLabel || option.mode}
            {option.operator && <span className="text-base font-normal tracking-normal text-muted">{option.operator}</span>}
          </h4>

          <div className="mt-4 grid grid-cols-[auto_minmax(2rem,1fr)_auto] items-center gap-3 sm:mt-6 sm:gap-5">
            <span className="tnum text-[1.5rem] sm:text-[clamp(1.75rem,4.4vw,3rem)] font-bold leading-none tracking-[-0.045em]">{clock(option.departureAt) || <Untimed>Any time</Untimed>}</span>
            <span className="min-w-0 text-center">
              <span className="tnum text-[15px] font-medium">{formatDuration(option.durationMinutes)}</span>
              <span aria-hidden="true" className="mt-1.5 flex items-center text-action">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full border-2 border-action" />
                <span className="h-0.5 flex-1 bg-action" />
                {Array.from({ length: Math.min(3, Number(option.transferCount) || 0) }, (_, index) => (
                  <React.Fragment key={index}>
                    <span className="h-2 w-2 shrink-0 rounded-full bg-action" />
                    <span className="h-0.5 flex-1 bg-action" />
                  </React.Fragment>
                ))}
                <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-action" />
              </span>
            </span>
            <span className="tnum text-right text-[1.5rem] sm:text-[clamp(1.75rem,4.4vw,3rem)] font-bold leading-none tracking-[-0.045em]">{clock(option.arrivalAt) || <Untimed>To the door</Untimed>}</span>
          </div>
          <div className="mt-2.5 flex justify-between gap-6 text-[15px] leading-snug text-muted">
            <span className="[overflow-wrap:anywhere]">{from}</span>
            <span className="text-right [overflow-wrap:anywhere]">{later && <span className="block font-semibold text-ink">{later}</span>}{to}</span>
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-5 sm:mt-5">
            <p className="text-[15px]">{facts.join(', ')}</p>
            <button type="button" aria-expanded={expanded} onClick={() => setExpanded((prev) => !prev)} className="tap -mr-2 inline-flex max-sm:ml-auto min-h-11 items-center gap-1.5 rounded px-2 text-[15px] font-semibold text-action">
              Journey details
              <ChevronDown className={`h-4 w-4 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`} />
            </button>
          </div>
        </div>

        {/* The stub, torn off along the dots. */}
        <span aria-hidden="true" className="absolute right-[15rem] top-0 hidden h-6 w-6 -translate-y-1/2 translate-x-1/2 rounded-full bg-paper md:block" />
        <span aria-hidden="true" className="absolute bottom-0 right-[15rem] hidden h-6 w-6 translate-x-1/2 translate-y-1/2 rounded-full bg-paper md:block" />
        <div className="flex flex-wrap items-end justify-between gap-4 border-t-2 border-dashed border-slate-300 p-4 sm:p-6 md:flex-col md:items-stretch md:border-l-2 md:border-t-0">
          <div className="max-md:min-w-0 max-md:flex-1">
            {badges.length > 0 && <p className="mb-1 text-[15px] font-semibold text-action">{badges.join(', ')}</p>}
            <p className="tnum text-[1.375rem] sm:text-[1.75rem] font-bold leading-tight tracking-[-0.035em]">{price.label.replace(' / person', '')}</p>
            <p className="tnum mt-0.5 text-[15px] text-muted">
              {price.isUnavailable && !hasAmount(option.farePerPersonINR) ? 'Check before you book' : `each${price.badge === 'Estimated' ? ', estimated' : ''}`}</p>
            <p className="tnum text-[15px] text-muted">{!price.isUnavailable && `${optionGroupPrice(option)} for all`}
            </p>
            {budgetFits === false && <p className="mt-1.5 text-[15px] font-semibold text-rose-700">Takes you over budget</p>}
          </div>
          <Button variant={selected ? 'primary' : 'outline'} disabled={selecting} aria-pressed={selected} onClick={() => onSelect(direction, option.id)} iconLeft={selected ? <Check className="h-4 w-4" /> : undefined}>
            {selected ? 'Chosen' : 'Choose this'}
          </Button>
        </div>
      </div>

      {expanded && (
        <div className="unfold space-y-4 border-t border-slate-300/70 p-5 text-[15px] text-ink sm:px-7">
          {price.hint && <p className="max-w-[70ch] leading-relaxed">{price.hint}</p>}
          {(hasAmount(option.ticketFarePerPersonINR) || option.transferCostPerPersonINR > 0) && (
            <p className="tnum">
              {[
                hasAmount(option.ticketFarePerPersonINR) && `Ticket ${formatCurrency(option.ticketFarePerPersonINR)} each`,
                option.transferCostPerPersonINR > 0 && `road transfer${option.transferDistanceKm ? ` of ${option.transferDistanceKm} km` : ''} ${formatCurrency(option.transferCostPerPersonINR)} each`,
              ].filter(Boolean).join(', ')}
            </p>
          )}
          {option.fareClasses?.length > 0 && (
            <ul className="tnum grid gap-x-8 sm:grid-cols-2">
              {option.fareClasses.slice(0, 6).map((fare, index) => {
                const amount = fare.fareINR ?? fare.fare;
                return (
                  <li key={`${fare.classCode || 'class'}-${index}`} className="flex justify-between gap-4 border-t border-slate-300/70 py-2.5">
                    <span>{fare.classCode || 'Class'} <span className="text-muted">{fare.status || fare.availabilityText || fare.availability || ''}</span></span>
                    <strong>{hasAmount(amount) ? formatCurrency(amount) : 'No price'}</strong>
                  </li>
                );
              })}
            </ul>
          )}

          {vc && (
            <div className="tnum max-w-xl space-y-2">
              <p className="flex items-center gap-1.5 font-bold text-ink">
                <Fuel className="h-3.5 w-3.5 text-action" /> Vehicle cost breakdown ({vc.passengers} sharing)
              </p>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
                <span>Fuel required ({vc.fuelLabel}):</span>
                <span className="text-right font-semibold text-ink">
                  {vc.fuelRequired} {vc.fuelUnit}
                </span>
                <span>Fuel cost (@ ₹{vc.fuelPriceINR}/{vc.fuelUnit}):</span>
                <span className="text-right font-semibold text-ink">{formatCurrency(vc.fuelCostINR)}</span>
                <span>Toll charges:</span>
                <span className="text-right font-semibold text-ink">
                  {vc.tollChargesINR !== null && vc.tollChargesINR !== undefined
                    ? formatCurrency(vc.tollChargesINR)
                    : 'Toll charges not available'}
                </span>
                {vc.otherCostsINR > 0 && (
                  <>
                    <span>Other travel costs:</span>
                    <span className="text-right font-semibold text-ink">
                      {formatCurrency(vc.otherCostsINR)}
                    </span>
                  </>
                )}
                <span className="border-t border-line pt-1 font-bold text-ink">Total vehicle cost:</span>
                <span className="border-t border-line pt-1 text-right font-bold text-ink">
                  {formatCurrency(vc.totalVehicleCostINR)}
                </span>
                <span className="font-bold text-action">Per-person share:</span>
                <span className="text-right font-bold text-action">{formatCurrency(vc.perPersonCostINR)}</span>
              </div>
            </div>
          )}

          {(option.legs || []).length > 0 && (
            <div className="space-y-1.5">
              {option.legs.map((leg, index) => (
                <div
                  key={`${option.id}-leg-${index}`}
                  className="flex items-start justify-between gap-4 border-t border-slate-300/70 py-3"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-ink">
                      {leg.mode}{leg.operator ? `, ${leg.operator}` : ''}
                    </p>
                    <p className="break-words text-muted">
                      {leg.departurePoint} → {leg.arrivalPoint}
                    </p>
                    {(leg.departureAt || leg.arrivalAt) && (
                      <p className="font-medium text-muted">
                        {leg.departureAt || ''} to {leg.arrivalAt || ''}{arrivesLater(leg.departureAt, leg.durationMinutes) && `, ${arrivesLater(leg.departureAt, leg.durationMinutes).toLowerCase()}`}
                      </p>
                    )}
                    <p className="text-muted">{humanizeLegFare(leg, option)}</p>
                  </div>
                  <div className="shrink-0 text-right text-slate-600">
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
                className="inline-flex items-center gap-1 font-semibold text-action hover:underline"
              >
                Open provider / map <ExternalLink className="h-3 w-3" />
              </a>
            )}
            {option.sourceUrl && (
              <a
                href={option.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-muted hover:underline"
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
      setError(err.message || 'Unable to load transportation options.');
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
      setError(err.message || 'Unable to recalculate private vehicle cost.');
    } finally {
      setSavingVehicle(false);
    }
  };

  if (!trip.startingLocation?.trim() || !trip.itinerary?.length) {
    return (
      <EmptyState
        icon={MapPinned}
        title={trip.itinerary?.length ? 'Where are you leaving from?' : 'Make the plan first'}
        description={trip.itinerary?.length
          ? `Add a starting city with Edit, and trains, buses and roads to ${trip.destination} are compared here.`
          : 'Journeys are matched to the first and last stop of the plan.'}
      />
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
    flight: activeOptions.filter((o) => o.mode === 'flight').length,
    train: activeOptions.filter((o) => o.mode === 'train').length,
    bus: activeOptions.filter((o) => o.mode === 'bus').length,
    car: activeOptions.filter((o) => o.mode === 'car' || o.mode === 'taxi').length,
  };

  const friendlyNotes = [...new Set((plan?.notes || []).map(humanizePlanNote).filter(Boolean))].slice(0, 4);

  const manualLinks = manualRouteLinks(
    activeDirection === 'outbound' ? plan?.origin || trip.startingLocation : plan?.destination || trip.destination,
    activeDirection === 'outbound' ? plan?.destination || trip.destination : plan?.origin || trip.startingLocation
  );

  const origin = plan?.origin || trip.startingLocation;
  const destination = plan?.destination || trip.destination;
  const short = (place) => String(place || '').split(',')[0];
  const directions = [
    { id: 'outbound', title: 'Going', date: trip.startDate, from: origin, to: destination, choice: selectedOutbound },
    { id: 'return', title: 'Coming back', date: trip.endDate, from: destination, to: origin, choice: selectedReturn },
  ];
  const spentShare = budget?.budgetCapPerPersonINR > 0 ? Math.min(100, (budget.estimatedTripTotalPerPersonINR / budget.budgetCapPerPersonINR) * 100) : 0;
  const hubs = [...(plan?.nearbyStations?.origin || []).slice(0, 3), ...(plan?.nearbyStations?.destination || []).slice(0, 3)];
  const filters = [
    ['all', 'Everything'], ['flight', 'Flights'], ['train', 'Trains'], ['bus', 'Buses'], ['car', 'By road'],
  ].filter(([id]) => id === 'all' || modeCounts[id] > 0);

  return (
    <section className="space-y-5 sm:space-y-8">
      <SectionHead title="There and back" description={plan?.lastUpdatedAt ? `Choose one way each. Times and fares were checked at ${formatTimestamp(plan.lastUpdatedAt)}.` : 'Choose one way each. The cost goes straight into the trip budget.'}>
        <Button variant="outline" onClick={() => loadRoutes({ refresh: true })} disabled={isReadOnly || loading} iconLeft={<RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />}>
          Check again
        </Button>
      </SectionHead>

      <div role="group" aria-label="Direction" className="grid gap-2.5 sm:gap-4 md:grid-cols-2">
        {directions.map((item) => {
          const active = activeDirection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setActiveDirection(item.id);
                setModeFilter('all');
              }}
              className={`tap flex flex-col rounded-3xl p-4 text-left shadow-card sm:p-7 ${active ? 'bg-navy text-white' : 'bg-white hover:bg-pale'}`}
            >
              <span className={`flex justify-between gap-4 text-[15px] sm:text-base ${active ? 'text-pale' : 'text-muted'}`}>
                <span>{item.title}</span>
                <span className="tnum">{formatDate(item.date)}</span>
              </span>
              <span className="mt-1 flex flex-wrap items-center gap-x-3 sm:mt-2 text-[1.25rem] sm:text-[clamp(1.5rem,2.9vw,2.25rem)] font-bold leading-tight tracking-[-0.035em]">
                {short(item.from)} <ArrowRight className={`h-6 w-6 shrink-0 ${active ? 'text-sky' : 'text-action'}`} /> {short(item.to)}
              </span>
              <span className={`mt-auto flex items-center gap-2.5 pt-2.5 text-[15px] font-medium sm:pt-5 sm:text-base ${item.choice ? '' : active ? 'text-pale' : 'text-muted'}`}>
                {item.choice ? (
                  <>
                    <IconForMode mode={item.choice.mode} />
                    <span className="tnum">{[item.choice.modeLabel || item.choice.mode, hasAmount(item.choice.farePerPersonINR) && `${formatCurrency(item.choice.farePerPersonINR)} each`].filter(Boolean).join(', ')}</span>
                  </>
                ) : 'Not chosen yet'}
              </span>
            </button>
          );
        })}
      </div>

      {isReady && budget && (
        <div>
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
            <p className="tnum text-xl font-bold tracking-[-0.025em]">
              The trip comes to {formatCurrency(budget.estimatedTripTotalPerPersonINR)} each
            </p>
            <p className={`tnum text-base font-semibold ${budget.overBudget ? 'text-rose-700' : 'text-action'}`}>
              {budget.overBudget ? `${formatCurrency(Math.abs(budget.remainingBudgetPerPersonINR))} over the limit` : `${formatCurrency(budget.remainingBudgetPerPersonINR)} left`} of {formatCurrency(budget.budgetCapPerPersonINR)}
            </p>
          </div>
          <div aria-hidden="true" className="mt-3 h-3 overflow-hidden rounded bg-navy/10">
            <span className={`block h-full rounded transition-[width] duration-300 ${budget.overBudget ? 'bg-warning' : 'bg-action'}`} style={{ width: `${spentShare}%` }} />
          </div>
          <p className="tnum mt-2 text-[15px] text-muted">
            Includes {formatCurrency(budget.localTransportPerPersonINR || 0)} each for getting around once you are there.
          </p>
        </div>
      )}

      {error && <p role="alert" className="rounded-2xl bg-rose-50 px-5 py-4 text-[15px] text-rose-800">{error}</p>}

      {!loading && friendlyNotes.length > 0 && (
        <div role="status" className="flex gap-3 rounded-2xl bg-amber-50 px-5 py-4 text-[15px] leading-relaxed text-amber-950">
          <CircleAlert className="mt-1 h-4 w-4 shrink-0" />
          <div className="space-y-1">{friendlyNotes.map((note) => <p key={note}>{note}</p>)}</div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Kind of transport" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          {filters.map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={modeFilter === id}
              onClick={() => setModeFilter(id)}
              className={`tap tnum min-h-11 shrink-0 rounded px-4 text-[15px] font-semibold ${modeFilter === id ? 'bg-action text-white' : 'bg-white text-ink shadow-card hover:bg-pale'}`}
            >
              {label} {modeCounts[id]}
            </button>
          ))}
        </div>
        {modeCounts.car > 0 && !isReadOnly && (
          <Button variant="ghost" aria-expanded={showVehicleCalc} onClick={() => setShowVehicleCalc((value) => !value)} iconLeft={<Settings2 className="h-4 w-4" />}>
            Fuel &amp; tolls
          </Button>
        )}
      </div>

      {/* Private Vehicle Fuel / Mileage / Toll Calculator */}
      {showVehicleCalc && (
        <form
          onSubmit={handleApplyVehicleSettings}
          className="unfold panel p-5 sm:p-7"
        >
          <div className="flex items-center justify-between">
            <span className="text-xl font-bold tracking-[-0.025em]">
              What driving would cost
            </span>
            
          </div>
          <div className="mt-5 grid grid-cols-2 gap-4 lg:grid-cols-3">
            <label className="space-y-1">
              <span className="field-label">Fuel type</span>
              <select
                value={vehicleForm.fuelType}
                onChange={(e) => handleFuelTypeChange(e.target.value)}
                className="field"
              >
                {Object.entries(FUEL_PRESETS).map(([key, preset]) => (
                  <option key={key} value={key}>{preset.label}</option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="field-label">Passengers sharing</span>
              <input
                type="number" inputMode="decimal"
                min="1"
                value={vehicleForm.passengers}
                onChange={(e) => setVehicleForm((p) => ({ ...p, passengers: e.target.value }))}
                className="field"
              />
            </label>
            <label className="space-y-1">
              <span className="field-label">
                Mileage (km/{FUEL_PRESETS[vehicleForm.fuelType]?.unit || 'L'})
              </span>
              <input
                type="number" inputMode="decimal"
                step="0.5"
                min="1"
                value={vehicleForm.mileage}
                onChange={(e) => setVehicleForm((p) => ({ ...p, mileage: e.target.value }))}
                className="field"
              />
            </label>
            <label className="space-y-1">
              <span className="field-label">
                Fuel price (₹/{FUEL_PRESETS[vehicleForm.fuelType]?.unit || 'L'})
              </span>
              <input
                type="number" inputMode="decimal"
                min="0"
                value={vehicleForm.fuelPriceINR}
                onChange={(e) => setVehicleForm((p) => ({ ...p, fuelPriceINR: e.target.value }))}
                className="field"
              />
            </label>
            <label className="space-y-1">
              <span className="field-label">Toll charges (optional ₹)</span>
              <input
                type="number" inputMode="decimal"
                min="0"
                placeholder="Unavailable / Auto"
                value={vehicleForm.tollChargesINR}
                onChange={(e) => setVehicleForm((p) => ({ ...p, tollChargesINR: e.target.value }))}
                className="field"
              />
            </label>
            <label className="space-y-1">
              <span className="field-label">Parking / permit (₹)</span>
              <input
                type="number" inputMode="decimal"
                min="0"
                value={vehicleForm.otherCostsINR}
                onChange={(e) => setVehicleForm((p) => ({ ...p, otherCostsINR: e.target.value }))}
                className="field"
              />
            </label>
          </div>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
            <p className="text-[15px] text-muted">Worked out from the road distance, then shared between everyone in the car.</p>
            <Button type="submit" disabled={savingVehicle}>{savingVehicle ? 'Updating...' : 'Recalculate'}</Button>
          </div>
        </form>
      )}

      {/* Results Area */}
      {loading && !isReady ? (
        <Loader compact title="Looking up trains, buses and roads" className="min-h-64" />
      ) : (
        <div key={activeDirection} className="tab-enter space-y-4 sm:space-y-5">
          {filteredOptions.length === 0 ? (
            <div className="rounded-3xl bg-white p-8 text-base text-muted shadow-card">
              <p className="text-xl font-bold tracking-[-0.025em] text-ink">
                {modeFilter === 'train'
                  ? 'No trains found for this route.'
                  : modeFilter === 'bus'
                  ? 'No buses found between these stops.'
                  : 'No journeys found yet.'}
              </p>
              <a
                href={manualLinks.maps}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-flex min-h-11 items-center gap-1.5 font-semibold text-action hover:underline"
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
      {hubs.length > 0 && (
        <p className="text-sm leading-relaxed text-muted">
          Stations looked at: {hubs.map((station) => `${station.name}${hasAmount(station.distanceKm) ? ` (${station.distanceKm} km away)` : ''}`).join(', ')}.
        </p>
      )}
    </section>
  );
}

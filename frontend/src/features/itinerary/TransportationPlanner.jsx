import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BusFront,
  CarFront,
  Check,
  CircleAlert,
  Clock3,
  ExternalLink,
  Footprints,
  Loader2,
  MapPinned,
  Navigation,
  Plane,
  RefreshCw,
  TrainFront,
  Wallet,
} from 'lucide-react';
import { tripService } from '../../services/tripService';
import { useTrips } from '../../context/TripContext';
import { formatCurrency } from '../../utils/formatters';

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
  return plan.origin === trip.startingLocation &&
    plan.destination === trip.destination &&
    plan.startDate === trip.startDate &&
    plan.endDate === trip.endDate &&
    plan.firstPlaceId === (first?.sourceId || first?.id || '') &&
    plan.lastPlaceId === (last?.sourceId || last?.id || '') &&
    Number(plan.itineraryVersion) === Number(trip.itineraryMeta?.version || 0) &&
    Number(plan.travelerCount) === (trip.members?.length || 1) &&
    Number(plan.perPersonBudgetINR) === Number(trip.itineraryMeta?.perPersonBudget || trip.budgetPerPerson || 0);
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
    return new Intl.NumberFormat('en', { style: 'currency', currency: String(currency).toUpperCase(), maximumFractionDigits: 0 }).format(value);
  } catch {
    return `${currency || ''} ${Math.round(value).toLocaleString()}`.trim();
  }
}

function manualRouteLinks(title) {
  const [origin = '', destination = ''] = String(title || '').split('→').map((value) => value.trim());
  const maps = new URL('https://www.google.com/maps/dir/');
  maps.searchParams.set('api', '1');
  maps.searchParams.set('origin', origin);
  maps.searchParams.set('destination', destination);
  maps.searchParams.set('travelmode', 'transit');
  const flights = new URL('https://www.google.com/travel/flights');
  flights.searchParams.set('q', `Flights from ${origin} to ${destination}`);
  return { maps: maps.toString(), flights: flights.toString() };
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

function qualityLabels(options, option) {
  const labels = [];
  const priced = options.filter((entry) => hasAmount(entry.farePerPersonINR));
  if (priced.length && option === [...priced].sort((a, b) => a.farePerPersonINR - b.farePerPersonINR)[0]) labels.push('Cheapest');
  const timed = options.filter((entry) => hasAmount(entry.durationMinutes));
  if (timed.length && option === [...timed].sort((a, b) => a.durationMinutes - b.durationMinutes)[0]) labels.push('Fastest');
  const comparable = options.filter((entry) => hasAmount(entry.farePerPersonINR) && hasAmount(entry.durationMinutes));
  if (comparable.length) {
    const minCost = Math.min(...comparable.map((entry) => Number(entry.farePerPersonINR)));
    const maxCost = Math.max(...comparable.map((entry) => Number(entry.farePerPersonINR)));
    const minTime = Math.min(...comparable.map((entry) => Number(entry.durationMinutes)));
    const maxTime = Math.max(...comparable.map((entry) => Number(entry.durationMinutes)));
    const score = (entry) => {
      const costScore = maxCost === minCost ? 0 : (entry.farePerPersonINR - minCost) / (maxCost - minCost);
      const timeScore = maxTime === minTime ? 0 : (entry.durationMinutes - minTime) / (maxTime - minTime);
      return costScore * 0.6 + timeScore * 0.4;
    };
    if (option === [...comparable].sort((a, b) => score(a) - score(b))[0]) labels.push('Recommended');
  }
  return labels;
}

const BADGE_STYLES = {
  Fastest: 'border border-amber-200/70 bg-amber-50 text-amber-700',
  Cheapest: 'border border-sky-200/70 bg-sky-50 text-sky-700',
  Recommended: 'border border-[#087E83]/20 bg-[#087E83]/10 text-[#087E83]',
};

function JourneyOption({ direction, option, options, selected, onSelect, selecting, budgetFits }) {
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
            </button>
            <button
              type="button"
              disabled={selecting}
              onClick={() => onSelect(direction, option.id)}
              className="rounded-lg bg-[#087E83] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#06696D] disabled:cursor-wait disabled:opacity-60"
            >
              {selecting ? 'Saving…' : selected ? 'Selected' : 'Select'}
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
  );
}

export default function TransportationPlanner({ trip }) {
  const { updateTrip } = useTrips();
  const initialPlan = trip.transportationPlan || null;
  const [plan, setPlan] = useState(planMatchesTrip(initialPlan, trip) ? initialPlan : null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [selecting, setSelecting] = useState('');
  const [error, setError] = useState('');
  const routeKey = useMemo(() => getRouteKey(trip), [trip]);

  useEffect(() => {
    let active = true;
    if (planMatchesTrip(trip.transportationPlan, trip)) {
      setPlan(trip.transportationPlan);
      setError('');
      return () => { active = false; };
    }
    setPlan(null);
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
      setPlan(result.transportationPlan);
      if (result.trip) updateTrip(trip.id, result.trip);
    } catch (requestError) {
      setError(requestError.message || 'Unable to find transportation routes right now.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleSelect = async (direction, optionId) => {
    setSelecting(optionId);
    setError('');
    try {
      const result = await tripService.selectTransportationOption(trip.id, direction, optionId);
      setPlan(result.transportationPlan);
      if (result.trip) updateTrip(trip.id, result.trip);
    } catch (requestError) {
      setError(requestError.message || 'Unable to save your route selection.');
    } finally {
      setSelecting('');
    }
  };

  if (loading && !plan?.generatedAt) {
    return (
      <section className="rounded-3xl border border-slate-100 bg-slate-50 p-5 shadow-soft">
        <div className="flex items-center gap-3 text-[#172B4D]">
          <Loader2 className="h-5 w-5 animate-spin text-[#087E83]" />
          <div>
            <h3 className="font-display text-lg font-bold">How to Get There</h3>
            <p className="text-xs text-slate-500">Finding the best travel routes to your first stop and back…</p>
          </div>
        </div>
      </section>
    );
  }

  const outboundOptions = plan?.outboundOptions || [];
  const returnOptions = plan?.returnOptions || [];
  const selectedOutbound = outboundOptions.find((option) => option.id === plan?.selectedOutboundOptionId);
  const selectedReturn = returnOptions.find((option) => option.id === plan?.selectedReturnOptionId);
  const budgetSummary = plan?.budgetSummary || {};
  const baseSpend = Number(budgetSummary.baseTripEstimatePerPersonINR ?? trip.itineraryMeta?.totalBudget ?? 0);
  const localTransport = Number(budgetSummary.localTransportPerPersonINR ?? trip.itineraryMeta?.budgetBreakdown?.transport ?? 0);
  const outboundCost = hasAmount(budgetSummary.outboundJourneyPerPersonINR) ? Number(budgetSummary.outboundJourneyPerPersonINR) : optionBudgetCost(selectedOutbound);
  const returnCost = hasAmount(budgetSummary.returnJourneyPerPersonINR) ? Number(budgetSummary.returnJourneyPerPersonINR) : optionBudgetCost(selectedReturn);
  const cap = Number(budgetSummary.budgetCapPerPersonINR || plan?.perPersonBudgetINR || trip.budgetPerPerson || trip.itineraryMeta?.perPersonBudget || 0);
  const total = Number(budgetSummary.estimatedTripTotalPerPersonINR ?? (baseSpend + outboundCost + returnCost));
  const transportTotal = Number(budgetSummary.estimatedTransportPerPersonINR ?? (localTransport + outboundCost + returnCost));
  const remaining = Number(budgetSummary.remainingBudgetPerPersonINR ?? (cap - total));
  const hasSelectedIncomplete = Boolean(
    (selectedOutbound && (budgetSummary.incompleteFareDirections || []).includes('outbound')) ||
    (selectedReturn && (budgetSummary.incompleteFareDirections || []).includes('return'))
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
        </button>
      </div>

      {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">{error}</div>}

      <div className="grid gap-6 xl:grid-cols-2">
        <DirectionSection
          title={`${plan?.origin || trip.startingLocation} → ${plan?.firstLocation || trip.destination}`}
          direction="outbound"
          options={outboundOptions}
          selectedId={plan?.selectedOutboundOptionId}
          onSelect={handleSelect}
          selecting={selecting}
          cap={cap}
          baseSpend={baseSpend}
          otherSelection={selectedReturn}
        />
        <DirectionSection
          title={`${plan?.lastLocation || trip.destination} → ${plan?.origin || trip.startingLocation}`}
          direction="return"
          options={returnOptions}
          selectedId={plan?.selectedReturnOptionId}
          onSelect={handleSelect}
          selecting={selecting}
          cap={cap}
          baseSpend={baseSpend}
          otherSelection={selectedOutbound}
        />
      </div>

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
    </section>
  );
}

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

function hasAmount(value) {
  return value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value));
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

function optionPrice(option) {
  if (hasAmount(option.fareRangeMinINR) && hasAmount(option.fareRangeMaxINR)) {
    const range = option.fareRangeMinINR === option.fareRangeMaxINR
      ? formatCurrency(option.fareRangeMinINR)
      : `${formatCurrency(option.fareRangeMinINR)} – ${formatCurrency(option.fareRangeMaxINR)}`;
    return { label: `${range} / person`, hint: option.fareStatus === 'estimated' ? 'Estimated fare range' : 'Provider fare range' };
  }
  if (hasAmount(option.farePerPersonINR)) {
    const hint = option.fareStatus === 'estimated'
      ? 'Estimated fare'
      : option.fareStatus === 'live_quote'
      ? 'Live provider quote'
      : 'Provider fare';
    return { label: `${formatCurrency(option.farePerPersonINR)} / person`, hint };
  }
  if (hasAmount(option.flightFarePerPersonINR)) {
    return { label: `${formatCurrency(option.flightFarePerPersonINR)} / person`, hint: 'Flight only · transfer fares missing' };
  }
  if (hasAmount(option.fareAmount)) {
    return { label: `${formatSourceMoney(option.fareAmount, option.fareCurrency)} / person`, hint: option.fareStatus === 'partial' ? 'Flight only · transfer fares missing' : 'Provider fare; INR conversion unavailable' };
  }
  if (option.mode === 'walking') return { label: 'Free', hint: 'Walking route' };
  return { label: 'Fare unavailable', hint: option.fareSource || 'This provider has no fare data for the route.' };
}

function optionGroupPrice(option) {
  if (hasAmount(option.groupFareRangeMinINR) && hasAmount(option.groupFareRangeMaxINR)) {
    return option.groupFareRangeMinINR === option.groupFareRangeMaxINR
      ? formatCurrency(option.groupFareRangeMinINR)
      : `${formatCurrency(option.groupFareRangeMinINR)} – ${formatCurrency(option.groupFareRangeMaxINR)}`;
  }
  if (hasAmount(option.groupFareINR)) return formatCurrency(option.groupFareINR);
  if (hasAmount(option.groupFareAmount)) return formatSourceMoney(option.groupFareAmount, option.fareCurrency);
  if (option.mode === 'walking') return 'Free';
  return 'Unavailable';
}

function optionBudgetCost(option) {
  return option?.budgetImpactIncluded && hasAmount(option.farePerPersonINR)
    ? Number(option.farePerPersonINR)
    : 0;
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
    if (option === [...comparable].sort((a, b) => score(a) - score(b))[0]) labels.push('Best value');
  }
  return labels;
}

function JourneyOption({ direction, option, options, selected, onSelect, selecting, budgetFits }) {
  const [expanded, setExpanded] = useState(false);
  const price = optionPrice(option);
  const badges = qualityLabels(options, option);
  return (
    <article className={`rounded-2xl border bg-white p-4 transition ${selected ? 'border-[#087E83] ring-2 ring-[#087E83]/10' : 'border-slate-200'}`}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#087E83]/10 text-[#087E83]"><IconForMode mode={option.mode} /></span>
            <h4 className="font-semibold text-[#172B4D]">{option.modeLabel || option.mode}</h4>
            {badges.map((badge) => <span key={badge} className="rounded-full bg-amber-50 px-2 py-1 text-[10px] font-bold text-amber-700">{badge}</span>)}
            {selected && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-700"><Check className="h-3 w-3" /> Selected</span>}
          </div>
          <p className="mt-3 break-words text-sm font-medium text-[#42526E]">{option.departurePoint} <ArrowRight className="mx-1 inline h-3.5 w-3.5" /> {option.arrivalPoint}</p>
          {option.operator && <p className="mt-1 text-xs text-slate-500">{option.operator}</p>}
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1"><Clock3 className="h-3.5 w-3.5" /> {formatDuration(option.durationMinutes)}</span>
            <span>{Number(option.transferCount) || 0} transfer{Number(option.transferCount) === 1 ? '' : 's'}</span>
          </div>
        </div>
        <div className="sm:w-52 sm:shrink-0 sm:text-right">
          <p className="font-display text-xl font-bold text-[#172B4D]">{price.label}</p>
          <p className="mt-1 break-words text-[11px] leading-relaxed text-slate-500">{price.hint}</p>
          <p className="mt-1 text-[11px] text-slate-500">Group total: <strong className="text-[#42526E]">{optionGroupPrice(option)}</strong></p>
          {budgetFits === true && <p className="mt-1 text-[11px] font-semibold text-emerald-700">Recommended for your budget</p>}
          {budgetFits === false && <p className="mt-1 text-[11px] font-semibold text-amber-700">Over the trip budget</p>}
          {budgetFits === null && <p className="mt-1 text-[11px] text-slate-500">Budget fit unknown until fares are complete</p>}
          <div className="mt-3 flex flex-wrap gap-2 sm:justify-end">
            <button type="button" onClick={() => setExpanded((open) => !open)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50">
              {expanded ? 'Hide journey' : 'Journey details'}
            </button>
            <button type="button" disabled={selecting} onClick={() => onSelect(direction, option.id)} className="rounded-lg bg-[#087E83] px-3 py-2 text-xs font-semibold text-white hover:bg-[#06696D] disabled:cursor-wait disabled:opacity-60">
              {selecting ? 'Saving…' : selected ? 'Selected' : 'Select'}
            </button>
          </div>
        </div>
      </div>
      {expanded && (
        <div className="mt-4 border-t border-slate-100 pt-4">
          <ol className="space-y-3">
            {(option.legs || []).map((leg, index) => (
              <li key={`${option.id}-leg-${index}`} className="flex gap-3">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600"><IconForMode mode={leg.mode} /></span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-[#172B4D]">{leg.mode}{leg.operator ? ` · ${leg.operator}` : ''}</p>
          {hasAmount(leg.durationMinutes) && <span className="text-xs text-slate-500">{formatDuration(leg.durationMinutes)}</span>}
                  </div>
                  <p className="mt-0.5 break-words text-xs text-slate-500">{leg.departurePoint || 'Start'} <ArrowRight className="mx-1 inline h-3 w-3" /> {leg.arrivalPoint || 'Arrival'}</p>
                  {hasAmount(leg.distanceKm) && <p className="mt-1 text-[11px] text-slate-400">{Number(leg.distanceKm).toLocaleString()} km · route distance</p>}
                  <p className="mt-1 text-[11px] text-slate-500">
                    {leg.source === 'Duffel flight offer'
                      ? 'Included in the airline offer above; the provider does not itemize this segment price.'
                      : hasAmount(leg.fareRangeMinINR) && hasAmount(leg.fareRangeMaxINR)
                      ? `${formatCurrency(leg.fareRangeMinINR)}–${formatCurrency(leg.fareRangeMaxINR)} per person · estimated`
                      : hasAmount(leg.farePerPersonINR)
                      ? `${formatCurrency(leg.farePerPersonINR)} per person · ${leg.fareStatus === 'estimated' ? 'estimated' : 'provider quote'}`
                      : 'Fare not supplied by this route source.'}
                  </p>
                  {leg.fareSource && <p className="mt-0.5 text-[10px] text-slate-400">Fare source: {leg.fareSource}</p>}
                  {(leg.departureAt || leg.arrivalAt) && <p className="mt-1 text-[11px] text-slate-400">Provider schedule: {leg.departureAt || '—'} → {leg.arrivalAt || '—'}</p>}
                </div>
              </li>
            ))}
          </ol>
          {option.fareSource && <p className="mt-4 rounded-xl bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-600">{option.fareSource}</p>}
          <div className="mt-3 flex flex-wrap items-center gap-3">
            {option.bookingUrl && <a href={option.bookingUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-[#087E83] hover:underline">Check route or fare <ExternalLink className="h-3 w-3" /></a>}
            {option.sourceUrl && <a href={option.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-slate-500 hover:underline">Source <ExternalLink className="h-3 w-3" /></a>}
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
          <p>No connected provider returned a route for this leg. Search current options directly; Wanderly has not assumed a transport mode.</p>
          <div className="mt-3 flex flex-wrap gap-3 text-xs font-semibold">
            <a href={manualRouteLinks(title).maps} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[#087E83] hover:underline">Check current map routes <ExternalLink className="h-3 w-3" /></a>
            <a href={manualRouteLinks(title).flights} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[#087E83] hover:underline">Search flights <ExternalLink className="h-3 w-3" /></a>
          </div>
        </div>
      )}
      {selectedOption && !selectedOption.budgetImpactIncluded && (
        <p className="flex gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-800"><CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />This selection has a route or ticket price, but at least one transfer fare is missing. The trip total does not include this incomplete amount.</p>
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
      .catch((requestError) => { if (active) setError(requestError.message || 'Unable to search transportation options.'); })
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
      setError(requestError.message || 'Unable to search transportation options.');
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
      setError(requestError.message || 'Unable to save this transportation choice.');
    } finally {
      setSelecting('');
    }
  };

  if (loading && !plan?.generatedAt) {
    return (
      <section className="rounded-3xl border border-slate-100 bg-slate-50 p-5 shadow-soft">
        <div className="flex items-center gap-3 text-[#172B4D]"><Loader2 className="h-5 w-5 animate-spin text-[#087E83]" /><div><h3 className="font-display text-lg font-bold">How to Get There</h3><p className="text-xs text-slate-500">Checking routes to the first itinerary stop and back…</p></div></div>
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

  return (
    <section className="space-y-5 rounded-3xl border border-slate-100 bg-slate-50 p-4 shadow-soft sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-[#087E83]"><MapPinned className="h-5 w-5" /><p className="text-[10px] font-bold uppercase tracking-[0.16em]">Transportation planning</p></div>
          <h3 className="mt-1 font-display text-xl font-bold text-[#172B4D]">How to Get There</h3>
          <p className="mt-1 flex flex-wrap items-center gap-1 text-sm text-slate-600"><span>{plan?.origin || trip.startingLocation}</span><ArrowRight className="h-3.5 w-3.5" /><span>{plan?.firstLocation || trip.destination}</span></p>
          <p className="mt-1 text-xs text-slate-500">Return: {plan?.lastLocation || trip.destination} to {plan?.origin || trip.startingLocation} · {plan?.travelerCount || trip.members?.length || 1} accepted traveler{(plan?.travelerCount || trip.members?.length || 1) === 1 ? '' : 's'}</p>
        </div>
        <button type="button" disabled={refreshing || loading} onClick={() => runSearch(true)} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:border-[#087E83]/40 hover:text-[#087E83] disabled:opacity-60">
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

      {(plan?.notes || []).length > 0 && (
        <div className="space-y-1 rounded-2xl border border-slate-200 bg-white px-4 py-3">
          {(plan.notes || []).slice(0, 4).map((note, index) => <p key={`${index}-${note}`} className="flex gap-2 text-[11px] leading-relaxed text-slate-600"><CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />{note}</p>)}
        </div>
      )}

      <div className="rounded-2xl border border-[#087E83]/15 bg-white p-4 sm:p-5">
        <div className="flex items-center gap-2"><Wallet className="h-4 w-4 text-[#087E83]" /><h4 className="font-display font-bold text-[#172B4D]">Trip budget per person</h4></div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <div><p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Starting point → first stop</p><p className="mt-1 font-display text-base font-bold text-[#172B4D]">{selectedOutbound ? hasAmount(budgetSummary.outboundJourneyPerPersonINR) ? formatCurrency(budgetSummary.outboundJourneyPerPersonINR) : 'Fare incomplete' : 'Not selected'}</p></div>
          <div><p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Local transport</p><p className="mt-1 font-display text-base font-bold text-[#172B4D]">{formatCurrency(localTransport)}</p></div>
          <div><p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Return journey</p><p className="mt-1 font-display text-base font-bold text-[#172B4D]">{selectedReturn ? hasAmount(budgetSummary.returnJourneyPerPersonINR) ? formatCurrency(budgetSummary.returnJourneyPerPersonINR) : 'Fare incomplete' : 'Not selected'}</p></div>
          <div><p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Total budget</p><p className="mt-1 font-display text-lg font-bold text-[#172B4D]">{formatCurrency(cap)}</p></div>
          <div><p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Est. trip / transport</p><p className="mt-1 font-display text-base font-bold text-[#087E83]">{formatCurrency(total)}</p><p className="text-[10px] text-slate-400">Transport {formatCurrency(transportTotal)} / person</p><p className={`text-[10px] font-semibold ${remaining < 0 ? 'text-rose-700' : 'text-slate-400'}`}>Remaining {formatCurrency(Math.max(0, remaining))}</p></div>
        </div>
        {hasSelectedIncomplete && <p className="mt-3 flex gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-800"><CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />A selected route has unpriced transfers or missing fare conversion. Those missing costs are excluded from the total, so the remaining budget may be overstated.</p>}
        {budgetSummary.legacyTransportUnpacked && <p className="mt-3 flex gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-600"><CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />This saved itinerary combines local and round-trip transport in one estimate. That old amount is excluded here to avoid double-counting the selected journey; its local transport share is unknown.</p>}
        {remaining < 0 && (
          <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-3 text-xs leading-relaxed text-amber-900">
            <p className="font-semibold">Your selected route is above the per-person budget by {formatCurrency(Math.abs(remaining))}.</p>
            {affordableAlternatives.length
              ? <p className="mt-1">Compare the options marked “Within remaining budget” and select a lower-cost route.</p>
              : <p className="mt-1">No fully priced route currently fits this estimate. Review lower-cost options or increase the budget yourself; Wanderly has not changed your budget.</p>}
          </div>
        )}
        {!selectedOutbound && !selectedReturn && <p className="mt-3 text-[11px] text-slate-500">Choose an outbound and return option to include available route fares. Missing fares are never treated as zero.</p>}
      </div>

      <p className="text-[10px] leading-relaxed text-slate-400">Flight prices are provider offers and can change before booking. Google transit fares appear only when Google returns fare data; any separately estimated ranges are labelled. OSRM/OpenStreetMap routes provide road distance and duration, not ticket or vehicle costs. No route is selected automatically.</p>
    </section>
  );
}

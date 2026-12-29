const crypto = require('crypto');
const { geocodeLocation, estimateDrivingRoute } = require('./itineraryResearchService');
const { searchTrainOptions } = require('./transport/trainProvider');
const { searchBusOptions } = require('./transport/busProvider');
const {
  searchRoadOptions,
  calculatePrivateVehicleCost,
  defaultFuelConfig,
} = require('./transport/roadProvider');

const TRANSIT_MAX_LOOKAHEAD_DAYS = 100;
const AIRPORT_SEARCH_RADIUS_METERS = 300000;
const MAX_AIRPORT_DISTANCE_KM = 300;
const rateCache = new Map();

function internationalFlightsEnabled() {
  return process.env.TRANSPORT_ENABLE_INTERNATIONAL_FLIGHTS?.trim().toLowerCase() === 'true';
}

class TransportationError extends Error {
  constructor(message, statusCode = 503) {
    super(message);
    this.statusCode = statusCode;
    this.code = 'TRANSPORTATION_ERROR';
  }
}

function finiteNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const result = Number(value);
  return Number.isFinite(result) ? result : null;
}

function perPersonBudgetCap(trip) {
  const itineraryBudget = finiteNumber(trip.itineraryMeta?.perPersonBudget);
  const tripBudget = finiteNumber(trip.budgetPerPerson);
  return Math.max(0, itineraryBudget > 0 ? itineraryBudget : tripBudget || 0);
}

function routeDateIsAvailable(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) return false;
  const days = (Date.parse(`${date}T00:00:00Z`) - Date.now()) / 86400000;
  return days >= -7 && days <= TRANSIT_MAX_LOOKAHEAD_DAYS;
}

function haversineKm(from, to) {
  const radians = (value) => (value * Math.PI) / 180;
  const latDelta = radians(to.lat - from.lat);
  const lonDelta = radians(to.lon - from.lon);
  const a =
    Math.sin(latDelta / 2) ** 2 +
    Math.cos(radians(from.lat)) * Math.cos(radians(to.lat)) * Math.sin(lonDelta / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function parseDurationMinutes(value) {
  if (typeof value === 'number') return Math.max(0, Math.ceil(value / 60));
  const seconds = String(value || '').match(/^(\d+(?:\.\d+)?)s$/);
  if (seconds) return Math.max(0, Math.ceil(Number(seconds[1]) / 60));
  const iso = String(value || '').match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/i);
  if (!iso) return null;
  return Math.ceil(Number(iso[1] || 0) * 60 + Number(iso[2] || 0) + Number(iso[3] || 0) / 60);
}

async function fetchJson(url, options = {}, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    const body = await response.text();
    let payload;
    try {
      payload = JSON.parse(body);
    } catch {
      payload = null;
    }
    if (!response.ok) {
      const error = new Error(`External transportation provider returned HTTP ${response.status}.`);
      error.statusCode = response.status;
      throw error;
    }
    return payload;
  } catch (error) {
    if (error.name === 'AbortError') {
      throw new TransportationError('Transportation provider timed out. Try again shortly.', 504);
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

async function currencyRateToINR(currency) {
  const code = String(currency || '').toUpperCase();
  if (!/^[A-Z]{3}$/.test(code)) return null;
  if (code === 'INR') return { rate: 1, date: '' };
  const cached = rateCache.get(code);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  try {
    const response = await fetchJson(`https://api.frankfurter.dev/v2/rate/${encodeURIComponent(code)}/INR`);
    const rate = finiteNumber(response?.rate);
    if (!rate || rate <= 0) return null;
    const value = { rate, date: String(response.date || '') };
    rateCache.set(code, { value, expiresAt: Date.now() + 6 * 60 * 60 * 1000 });
    return value;
  } catch {
    return null;
  }
}

async function convertToINR(amount, currency) {
  const number = finiteNumber(amount);
  if (number === null || number < 0) return null;
  const rate = await currencyRateToINR(currency);
  if (!rate) return null;
  return { amount: Math.round(number * rate.rate), rateDate: rate.date };
}

function directionsUrl(origin, destination, mode = 'transit') {
  const url = new URL('https://www.google.com/maps/dir/');
  url.searchParams.set('api', '1');
  url.searchParams.set('origin', origin);
  url.searchParams.set('destination', destination);
  url.searchParams.set('travelmode', mode);
  return url.toString();
}

function flightSearchUrl(originCode, destinationCode, date) {
  const query = `Flights from ${originCode} to ${destinationCode} on ${date}`;
  return `https://www.google.com/travel/flights?q=${encodeURIComponent(query)}`;
}

function placePoint(activity, fallback) {
  const coords = Array.isArray(activity?.coords) ? activity.coords : [];
  const lat = finiteNumber(coords[0]);
  const lon = finiteNumber(coords[1]);
  return lat !== null && lon !== null ? { lat, lon } : fallback;
}

function activityLabel(activity, destination) {
  return [String(activity?.title || '').trim(), String(activity?.location || '').trim(), String(destination || '').trim()]
    .filter((value, index, list) => value && list.indexOf(value) === index)
    .join(', ');
}

function getItineraryAnchors(trip) {
  const orderedDays = [...(trip.itinerary || [])].sort((a, b) => Number(a.day) - Number(b.day));
  const firstDay = orderedDays[0];
  const lastDay = orderedDays[orderedDays.length - 1];
  const firstActivity = firstDay?.activities?.[0];
  const lastActivity = lastDay?.activities?.[lastDay.activities.length - 1];
  if (!firstActivity || !lastActivity) {
    throw new TransportationError('Generate an itinerary with a first and last stop before planning transportation.', 409);
  }
  const travelerCount = Math.max(1, trip.members?.length || Number(trip.expectedMembers) || 1);
  return {
    origin: String(trip.startingLocation || '').trim(),
    destination: String(trip.destination || '').trim(),
    startDate: String(trip.startDate || ''),
    endDate: String(trip.endDate || ''),
    travelerCount,
    perPersonBudgetINR: perPersonBudgetCap(trip),
    itineraryVersion: Math.max(0, finiteNumber(trip.itineraryMeta?.version) || 0),
    firstActivity,
    lastActivity,
    firstLocation: activityLabel(firstActivity, trip.destination),
    lastLocation: activityLabel(lastActivity, trip.destination),
    firstPlaceId: String(firstActivity.sourceId || firstActivity.id || ''),
    lastPlaceId: String(lastActivity.sourceId || lastActivity.id || ''),
  };
}

function makeLeg({ mode, operator = '', from, to, durationMinutes = null, distanceKm = null, source = '', sourceUrl = '', departureAt = '', arrivalAt = '' }) {
  return {
    mode: String(mode || ''),
    operator: String(operator || ''),
    departurePoint: String(from || ''),
    arrivalPoint: String(to || ''),
    durationMinutes: finiteNumber(durationMinutes),
    distanceKm: finiteNumber(distanceKm),
    fareAmount: null,
    fareCurrency: '',
    farePerPersonINR: null,
    fareStatus: 'unavailable',
    fareSource: '',
    source: String(source || ''),
    sourceUrl: String(sourceUrl || ''),
    departureAt: String(departureAt || ''),
    arrivalAt: String(arrivalAt || ''),
  };
}

function sortOptions(options) {
  return options.sort((a, b) => {
    const aKnown = Number.isFinite(a.farePerPersonINR);
    const bKnown = Number.isFinite(b.farePerPersonINR);
    if (aKnown !== bKnown) return aKnown ? -1 : 1;
    if (aKnown && a.farePerPersonINR !== b.farePerPersonINR) return a.farePerPersonINR - b.farePerPersonINR;
    return (a.durationMinutes ?? Number.MAX_SAFE_INTEGER) - (b.durationMinutes ?? Number.MAX_SAFE_INTEGER);
  });
}

function transitStepLeg(step) {
  const details = step?.transitDetails || {};
  const line = details.transitLine || {};
  const agencies = Array.isArray(line.agencies) ? line.agencies.map((agency) => agency.name).filter(Boolean) : [];
  const routeName = String(line.nameShort || line.name || '').trim();
  const rawMode = String(line.vehicle?.type || step.travelMode || 'transit').toUpperCase();
  const mode =
    rawMode === 'SUBWAY' || rawMode.includes('METRO')
      ? 'metro'
      : ['TRAIN', 'RAIL', 'HEAVY_RAIL', 'COMMUTER_TRAIN'].includes(rawMode)
      ? 'train'
      : rawMode === 'BUS' || rawMode.includes('BUS')
      ? 'bus'
      : rawMode === 'WALK'
      ? 'walking'
      : rawMode.toLowerCase().replaceAll('_', ' ');
  const from = details.stopDetails?.departureStop?.name || '';
  const to = details.stopDetails?.arrivalStop?.name || '';
  const durationMinutes = parseDurationMinutes(step.duration);
  const count = Number(details.stopCount);
  return {
    leg: makeLeg({
      mode,
      operator: agencies[0] || routeName,
      from,
      to,
      durationMinutes,
      source: 'Google Routes API',
      sourceUrl: directionsUrl(from || 'origin', to || 'destination', 'transit'),
      departureAt: details.stopDetails?.departureTime || '',
      arrivalAt: details.stopDetails?.arrivalTime || '',
    }),
    ride: Boolean(details.transitLine),
    stops: Number.isFinite(count) ? count : 0,
    operator: agencies[0] || routeName,
  };
}

async function searchGoogleRoutes(from, to, departureDate, travelMode) {
  const apiKey = process.env.GOOGLE_MAPS_API_KEY?.trim();
  if (!apiKey) return { routes: [], reason: '' };
  if (travelMode === 'TRANSIT' && !routeDateIsAvailable(departureDate)) {
    return { routes: [], reason: `Google Transit schedules are not available for ${departureDate} yet (limit: 100 days ahead).` };
  }
  const body = {
    origin: { location: { latLng: { latitude: from.lat, longitude: from.lon } } },
    destination: { location: { latLng: { latitude: to.lat, longitude: to.lon } } },
    travelMode,
    computeAlternativeRoutes: travelMode === 'TRANSIT' || travelMode === 'DRIVE',
  };
  if (travelMode === 'TRANSIT') {
    body.departureTime = `${departureDate}T12:00:00Z`;
    body.transitPreferences = { routingPreference: 'FEWER_TRANSFERS' };
  }
  try {
    const fieldMask =
      travelMode === 'TRANSIT'
        ? 'routes.duration,routes.distanceMeters,routes.legs.steps.travelMode,routes.legs.steps.duration,routes.legs.steps.transitDetails,routes.travelAdvisory.transitFare'
        : 'routes.duration,routes.distanceMeters';
    const payload = await fetchJson(
      'https://routes.googleapis.com/directions/v2:computeRoutes',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask': fieldMask,
        },
        body: JSON.stringify(body),
      },
      15000
    );
    return { routes: Array.isArray(payload?.routes) ? payload.routes : [], reason: '' };
  } catch (error) {
    console.warn(`[Transportation] Google Routes ${travelMode.toLowerCase()} lookup failed: ${String(error.message || 'failed').slice(0, 160)}`);
    return { routes: [], reason: `Google Routes ${travelMode.toLowerCase()} lookup failed.` };
  }
}

async function optionsFromGoogleTransit(from, to, departureDate, direction, travelerCount, originLabel, destinationLabel) {
  const result = await searchGoogleRoutes(from, to, departureDate, 'TRANSIT');
  const options = [];
  const nowIso = new Date().toISOString();

  for (const route of result.routes.slice(0, 4)) {
    const steps = (route.legs || []).flatMap((leg) => leg.steps || []).map(transitStepLeg);
    const rideLegs = steps.filter((item) => item.ride);
    const rawFare = route.travelAdvisory?.transitFare;
    const fareUnits = finiteNumber(rawFare?.units);
    const fareNanos = finiteNumber(rawFare?.nanos);
    const fareCurrency = String(rawFare?.currencyCode || '').toUpperCase();
    const hasProviderFare = /^[A-Z]{3}$/.test(fareCurrency) && (fareUnits !== null || fareNanos !== null);
    const fareAmount = hasProviderFare ? (fareUnits || 0) + (fareNanos || 0) / 1e9 : null;
    const converted = fareAmount !== null && fareCurrency ? await convertToINR(fareAmount, fareCurrency) : null;
    const perPerson = converted?.amount ?? null;
    const durationMinutes = parseDurationMinutes(route.duration);
    const legs = steps.map((item) => item.leg);
    if (!legs.length) {
      legs.push(makeLeg({ mode: 'transit', from: originLabel, to: destinationLabel, durationMinutes, source: 'Google Routes API' }));
    }

    const rideModes = [...new Set(rideLegs.map((item) => item.leg.mode).filter(Boolean))];
    const primaryMode =
      rideModes.length === 1 && rideModes[0] === 'train'
        ? 'train'
        : rideModes.length === 1 && rideModes[0] === 'bus'
        ? 'bus'
        : rideModes.includes('train') && !rideModes.includes('bus')
        ? 'train'
        : rideModes.includes('bus') && !rideModes.includes('train')
        ? 'bus'
        : 'transit';

    const firstRide = rideLegs[0]?.leg;
    const lastRide = rideLegs[rideLegs.length - 1]?.leg;

    options.push({
      id: `google-transit-${direction}-${crypto.randomUUID()}`,
      mode: primaryMode,
      modeLabel: rideModes.join(' + ') || 'Public transit',
      operator: [...new Set(rideLegs.map((item) => item.operator).filter(Boolean))].join(', '),
      departurePoint: originLabel,
      arrivalPoint: destinationLabel,
      departureAt: firstRide?.departureAt || '',
      arrivalAt: lastRide?.arrivalAt || '',
      durationMinutes,
      transferCount: Math.max(0, rideLegs.length - 1),
      fareAmount,
      fareCurrency,
      groupFareAmount: fareAmount === null ? null : fareAmount * travelerCount,
      farePerPersonINR: perPerson,
      groupFareINR: perPerson === null ? null : perPerson * travelerCount,
      flightFarePerPersonINR: null,
      fareStatus: hasProviderFare ? 'provider' : 'unavailable',
      fareSource: !hasProviderFare
        ? 'Google Routes API returned a route without fare data.'
        : perPerson === null
        ? `Google Routes API returned a fare in ${fareCurrency}; INR conversion unavailable.`
        : `Fare returned by Google Routes API${converted.rateDate ? ` (converted using ${converted.rateDate} rate)` : ''}.`,
      fareIncludesTransfers: hasProviderFare,
      budgetImpactIncluded: perPerson !== null,
      source: 'Google Routes API',
      dataFreshness: 'Google Routes transit timetable',
      lastUpdatedAt: nowIso,
      sourceUrl: 'https://developers.google.com/maps/documentation/routes/transit-route',
      bookingUrl: directionsUrl(originLabel, destinationLabel, 'transit'),
      legs,
    });
  }
  return { options, reason: result.reason };
}

async function getNearbyDuffelAirports(point) {
  const token = process.env.DUFFEL_ACCESS_TOKEN?.trim();
  if (!token) return [];
  const url = new URL('https://api.duffel.com/places/suggestions');
  url.searchParams.set('lat', String(point.lat));
  url.searchParams.set('lng', String(point.lon));
  url.searchParams.set('rad', String(AIRPORT_SEARCH_RADIUS_METERS));
  try {
    const payload = await fetchJson(url, {
      headers: { Authorization: `Bearer ${token}`, 'Duffel-Version': 'v2', Accept: 'application/json' },
    });
    const airports = (payload?.data || [])
      .filter((place) => place.type === 'airport' && /^[A-Z]{3}$/.test(String(place.iata_code || '')) && Number.isFinite(Number(place.latitude)) && Number.isFinite(Number(place.longitude)))
      .map((place) => ({
        code: place.iata_code,
        name: place.name || place.iata_code,
        city: place.city_name || place.name || place.iata_code,
        lat: Number(place.latitude),
        lon: Number(place.longitude),
        distanceKm: haversineKm(point, { lat: Number(place.latitude), lon: Number(place.longitude) }),
      }))
      .filter((airport) => airport.distanceKm <= MAX_AIRPORT_DISTANCE_KM)
      .sort((a, b) => a.distanceKm - b.distanceKm);
    return [...new Map(airports.map((airport) => [airport.code, airport])).values()].slice(0, 2);
  } catch (error) {
    console.warn(`[Transportation] Duffel nearby-airport search failed: ${String(error.message || 'failed').slice(0, 160)}`);
    return [];
  }
}

function airportLabel(airport) {
  return `${airport.name} (${airport.code})`;
}

function flightSegments(offer) {
  return (offer.slices || []).flatMap((slice) => slice.segments || []);
}

async function searchDuffelFlightOffers(originAirport, destinationAirport, date, travelerCount) {
  const token = process.env.DUFFEL_ACCESS_TOKEN?.trim();
  if (!token || travelerCount > 9 || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return [];
  try {
    const payload = await fetchJson(
      'https://api.duffel.com/air/offer_requests?return_offers=true&supplier_timeout=10000',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Duffel-Version': 'v2',
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          data: {
            cabin_class: 'economy',
            max_connections: 2,
            passengers: Array.from({ length: travelerCount }, () => ({ type: 'adult' })),
            slices: [{ origin: originAirport.code, destination: destinationAirport.code, departure_date: date }],
          },
        }),
      },
      20000
    );
    const offers = payload?.data?.offers || payload?.data?.offer_request?.offers || [];
    return Array.isArray(offers) ? offers.slice(0, 8) : [];
  } catch {
    return [];
  }
}

async function flightOfferToOption(offer, originAirport, destinationAirport, origin, endpoint, direction, travelerCount, originLabel, endpointLabel) {
  const amount = finiteNumber(offer.total_amount);
  const currency = String(offer.total_currency || '').toUpperCase();
  const convertedGroup = amount !== null && currency ? await convertToINR(amount, currency) : null;
  const groupFareINR = convertedGroup?.amount ?? null;
  const farePerPersonINR = groupFareINR === null ? null : Math.round(groupFareINR / travelerCount);
  const segments = flightSegments(offer);
  const flightLegs = segments.map((segment) =>
    makeLeg({
      mode: 'Flight',
      operator: segment.operating_carrier?.name || segment.marketing_carrier?.name || '',
      from: `${segment.origin?.name || segment.origin?.iata_code || originAirport.name} (${segment.origin?.iata_code || originAirport.code})`,
      to: `${segment.destination?.name || segment.destination?.iata_code || destinationAirport.name} (${segment.destination?.iata_code || destinationAirport.code})`,
      durationMinutes: parseDurationMinutes(segment.duration),
      source: 'Duffel flight offer',
      sourceUrl: 'https://duffel.com/docs/api/v2/offer-requests',
      departureAt: segment.departing_at || '',
      arrivalAt: segment.arriving_at || '',
    })
  );
  const [accessRoute, egressRoute] = await Promise.all([
    estimateDrivingRoute(origin, originAirport),
    estimateDrivingRoute(destinationAirport, endpoint),
  ]);
  const legs = [];
  if (accessRoute) {
    legs.push(makeLeg({ mode: 'Airport transfer by road', from: originLabel, to: airportLabel(originAirport), durationMinutes: accessRoute.durationMinutes, distanceKm: accessRoute.distanceKm, source: 'OSRM + OpenStreetMap' }));
  }
  legs.push(...flightLegs);
  if (egressRoute) {
    legs.push(makeLeg({ mode: 'Airport transfer by road', from: airportLabel(destinationAirport), to: endpointLabel, durationMinutes: egressRoute.durationMinutes, distanceKm: egressRoute.distanceKm, source: 'OSRM + OpenStreetMap' }));
  }
  const totalDuration =
    parseDurationMinutes(offer.total_duration) ??
    flightLegs.reduce((sum, leg) => sum + (leg.durationMinutes || 0), 0) +
      (accessRoute?.durationMinutes || 0) +
      (egressRoute?.durationMinutes || 0);
  const carrierNames = [...new Set(flightLegs.map((leg) => leg.operator).filter(Boolean))];
  return {
    id: `duffel-${direction}-${crypto.randomUUID()}`,
    mode: 'flight',
    modeLabel: accessRoute && egressRoute ? 'Flight + airport transfers' : 'Flight',
    operator: carrierNames.join(', ') || offer.owner?.name || '',
    departurePoint: originLabel,
    arrivalPoint: endpointLabel,
    durationMinutes: totalDuration || null,
    transferCount: Math.max(0, segments.length - 1) + Number(Boolean(accessRoute)) + Number(Boolean(egressRoute)),
    fareAmount: amount === null ? null : amount / travelerCount,
    fareCurrency: currency,
    groupFareAmount: amount,
    farePerPersonINR: null,
    groupFareINR: null,
    flightFarePerPersonINR: farePerPersonINR,
    fareStatus: 'partial',
    fareSource: 'Duffel airline offer; airport transfer fares excluded.',
    fareIncludesTransfers: false,
    budgetImpactIncluded: false,
    source: 'Duffel flight offers + OSRM',
    dataFreshness: 'Live flight offer',
    lastUpdatedAt: new Date().toISOString(),
    sourceUrl: 'https://duffel.com/docs/api/v2/offer-requests',
    bookingUrl: flightSearchUrl(originAirport.code, destinationAirport.code, ''),
    legs,
  };
}

async function flightOptionsForDirection(originPoint, endpointPoint, departureDate, direction, travelerCount, originLabel, destinationLabel) {
  if (!internationalFlightsEnabled() || !process.env.DUFFEL_ACCESS_TOKEN?.trim()) return { options: [], reason: '' };
  if (travelerCount > 9) return { options: [], reason: 'Duffel flight search supports up to 9 passengers per request.' };
  const [originAirports, destinationAirports] = await Promise.all([
    getNearbyDuffelAirports(originPoint),
    getNearbyDuffelAirports(endpointPoint),
  ]);
  if (!originAirports.length || !destinationAirports.length) return { options: [], reason: '' };
  const searches = [];
  for (const originAirport of originAirports) {
    for (const destinationAirport of destinationAirports) {
      if (originAirport.code === destinationAirport.code) continue;
      searches.push(
        (async () => {
          const offers = await searchDuffelFlightOffers(originAirport, destinationAirport, departureDate, travelerCount);
          return Promise.all(
            offers.slice(0, 3).map((offer) =>
              flightOfferToOption(offer, originAirport, destinationAirport, originPoint, endpointPoint, direction, travelerCount, originLabel, destinationLabel)
            )
          );
        })()
      );
    }
  }
  const options = (await Promise.all(searches)).flat();
  return { options: sortOptions(options).slice(0, 6), reason: '' };
}

async function buildDirectionOptions({
  originPoint,
  endpointPoint,
  date,
  direction,
  travelerCount,
  originLabel,
  destinationLabel,
  vehicleConfig,
}) {
  const [trains, buses, road, googleTransit, flights] = await Promise.all([
    searchTrainOptions({
      originPoint,
      endpointPoint,
      originLabel,
      destinationLabel,
      date,
      direction,
      travelerCount,
    }),
    searchBusOptions({
      originPoint,
      endpointPoint,
      originLabel,
      destinationLabel,
      direction,
      travelerCount,
    }),
    searchRoadOptions({
      from: originPoint,
      to: endpointPoint,
      direction,
      originLabel,
      destinationLabel,
      travelerCount,
      vehicleConfig,
      convertToINR,
    }),
    optionsFromGoogleTransit(originPoint, endpointPoint, date, direction, travelerCount, originLabel, destinationLabel),
    internationalFlightsEnabled() && process.env.DUFFEL_ACCESS_TOKEN?.trim()
      ? flightOptionsForDirection(originPoint, endpointPoint, date, direction, travelerCount, originLabel, destinationLabel)
      : Promise.resolve({ options: [], reason: '' }),
  ]);

  const hasDedicatedTrain = trains.options.length > 0;
  const hasDedicatedBus = buses.options.length > 0;
  const filteredGoogleTransit = googleTransit.options.filter((opt) => {
    if (opt.mode === 'train' && hasDedicatedTrain) return false;
    if (opt.mode === 'bus' && hasDedicatedBus) return false;
    return true;
  });

  return {
    options: sortOptions([
      ...trains.options,
      ...buses.options,
      ...road.options,
      ...filteredGoogleTransit,
      ...flights.options,
    ]),
    nearbyStations: trains.nearbyStations,
    searchedCombinations: trains.searchedCombinations || [],
    reasons: [trains.reason, buses.reason, road.reason, googleTransit.reason, flights.reason].filter(Boolean),
  };
}

function planNeedsRefresh(plan, anchors) {
  return (
    !plan ||
    plan.origin !== anchors.origin ||
    plan.destination !== anchors.destination ||
    plan.firstPlaceId !== anchors.firstPlaceId ||
    plan.lastPlaceId !== anchors.lastPlaceId ||
    plan.startDate !== anchors.startDate ||
    plan.endDate !== anchors.endDate ||
    Number(plan.itineraryVersion) !== anchors.itineraryVersion ||
    Number(plan.travelerCount) !== anchors.travelerCount ||
    Number(plan.perPersonBudgetINR) !== anchors.perPersonBudgetINR
  );
}

function buildSelectedSnapshot(option, originFallback, destinationFallback, travelerCount) {
  if (!option) return {};
  const farePerPerson =
    option.budgetImpactIncluded && finiteNumber(option.farePerPersonINR) !== null
      ? Math.round(Number(option.farePerPersonINR))
      : null;
  const totalCostINR =
    finiteNumber(option.groupFareINR) !== null
      ? Math.round(Number(option.groupFareINR))
      : farePerPerson !== null
      ? farePerPerson * Math.max(1, travelerCount)
      : null;
  const fareType =
    option.fareStatus === 'provider' || option.fareStatus === 'live_quote'
      ? 'actual'
      : option.fareStatus === 'estimated'
      ? 'estimated'
      : 'unavailable';

  return {
    optionId: option.id,
    mode: option.mode,
    modeLabel: option.modeLabel || option.mode,
    provider: option.source || '',
    operator: option.operator || '',
    origin: option.departurePoint || originFallback,
    destination: option.arrivalPoint || destinationFallback,
    route: (option.highways || []).length
      ? option.highways.join(', ')
      : `${option.departureStation || option.departurePoint} → ${option.arrivalStation || option.arrivalPoint}`,
    departureAt: option.departureAt || '',
    arrivalAt: option.arrivalAt || '',
    durationMinutes: finiteNumber(option.durationMinutes),
    farePerPersonINR: farePerPerson,
    totalCostINR,
    fareType,
    selectedAt: new Date(),
  };
}

function calculateBudgetSummary(trip, plan) {
  const travelerCount = Math.max(1, trip.members?.length || Number(trip.expectedMembers) || Number(plan?.travelerCount) || 1);
  const rawTripEstimate = Math.max(0, finiteNumber(trip.itineraryMeta?.totalBudget) || 0);
  const rawTransport = Math.max(0, finiteNumber(trip.itineraryMeta?.budgetBreakdown?.transport) || 0);
  const usesLocalOnlyTransport = trip.itineraryMeta?.transportCostBasis === 'local_only';
  const legacyTransportUnpacked = !usesLocalOnlyTransport && rawTransport > 0;
  const localTransport = usesLocalOnlyTransport ? rawTransport : 0;
  const baseTripEstimate = Math.max(0, rawTripEstimate - (legacyTransportUnpacked ? rawTransport : 0));
  const budgetCap = perPersonBudgetCap(trip);

  const selectedOutbound = (plan?.outboundOptions || []).find((option) => option.id === plan?.selectedOutboundOptionId);
  const selectedReturn = (plan?.returnOptions || []).find((option) => option.id === plan?.selectedReturnOptionId);

  const costFor = (option) => {
    if (!option) return { amount: 0, groupAmount: 0, incomplete: false };
    if (option.mode === 'walking' && option.budgetImpactIncluded) {
      return { amount: 0, groupAmount: 0, incomplete: false };
    }
    if (option.budgetImpactIncluded && finiteNumber(option.farePerPersonINR) !== null) {
      const perPerson = Math.max(0, Number(option.farePerPersonINR));
      const groupAmount =
        finiteNumber(option.groupFareINR) !== null
          ? Math.max(0, Number(option.groupFareINR))
          : perPerson * travelerCount;
      return { amount: perPerson, groupAmount, incomplete: false };
    }
    return { amount: 0, groupAmount: 0, incomplete: true };
  };

  const outbound = costFor(selectedOutbound);
  const inbound = costFor(selectedReturn);
  const estimatedTransport = localTransport + outbound.amount + inbound.amount;
  const groupTransportTotalINR = localTransport * travelerCount + outbound.groupAmount + inbound.groupAmount;
  const total = baseTripEstimate + outbound.amount + inbound.amount;

  return {
    budgetCapPerPersonINR: budgetCap,
    baseTripEstimatePerPersonINR: baseTripEstimate,
    outboundJourneyPerPersonINR: selectedOutbound && outbound.incomplete ? null : outbound.amount,
    localTransportPerPersonINR: localTransport,
    returnJourneyPerPersonINR: selectedReturn && inbound.incomplete ? null : inbound.amount,
    estimatedTransportPerPersonINR: estimatedTransport,
    groupTransportTotalINR,
    estimatedTripTotalPerPersonINR: total,
    remainingBudgetPerPersonINR: budgetCap - total,
    overBudget: total > budgetCap,
    legacyTransportUnpacked,
    incompleteFareDirections: [outbound.incomplete ? 'outbound' : '', inbound.incomplete ? 'return' : ''].filter(Boolean),
  };
}

/**
 * Recalculates Private Vehicle options inside an existing plan using updated vehicle config
 * without re-querying external APIs. Preserves outbound & return selections.
 */
function applyVehicleConfigToPlan(trip, plan, rawVehicleConfig = {}) {
  if (!plan) return plan;
  const travelerCount = Math.max(1, trip.members?.length || Number(trip.expectedMembers) || 1);
  const normalizedCfg = defaultFuelConfig(rawVehicleConfig);
  plan.vehicleConfig = {
    fuelType: normalizedCfg.fuelType,
    mileage: normalizedCfg.mileage,
    fuelPriceINR: normalizedCfg.fuelPriceINR,
    tollChargesINR: normalizedCfg.tollOverrideINR,
    otherCostsINR: normalizedCfg.otherCostsINR,
    passengers: normalizedCfg.passengers,
  };

  const updateList = (options = []) =>
    options.map((option) => {
      if (option.mode !== 'car') {
        if (option.transferVehicleCostINR > 0) {
          const shareCount = Math.max(1, Number(plan.vehicleConfig.passengers) || travelerCount);
          const nextTransferPerPerson = Math.round(option.transferVehicleCostINR / shareCount);
          const hasTicket = option.ticketFarePerPersonINR != null && Number.isFinite(option.ticketFarePerPersonINR);
          const nextFarePerPerson = hasTicket ? option.ticketFarePerPersonINR + nextTransferPerPerson : null;
          const nextGroupFare = hasTicket
            ? option.ticketFarePerPersonINR * travelerCount + option.transferVehicleCostINR
            : null;
          return {
            ...option,
            transferCostPerPersonINR: nextTransferPerPerson,
            farePerPersonINR: nextFarePerPerson,
            fareAmount: nextFarePerPerson,
            groupFareINR: nextGroupFare,
            groupFareAmount: nextGroupFare,
          };
        }
        return option;
      }
      const distanceKm = option.legs?.[0]?.distanceKm;
      const providerTollINR =
        option.vehicleCostDetails?.tollStatus === 'provider'
          ? option.vehicleCostDetails.tollChargesINR
          : null;
      const providerTollSource =
        option.vehicleCostDetails?.tollStatus === 'provider'
          ? option.vehicleCostDetails.tollSourceLabel
          : '';
      const costDetails = calculatePrivateVehicleCost({
        distanceKm,
        passengers: travelerCount,
        providerTollINR,
        providerTollSource,
        vehicleConfig: plan.vehicleConfig,
      });
      if (!costDetails) return option;

      const updatedLegs = (option.legs || []).map((leg, idx) =>
        idx === 0
          ? {
              ...leg,
              fareAmount: costDetails.perPersonCostINR,
              fareCurrency: 'INR',
              groupFareAmount: costDetails.totalVehicleCostINR,
              farePerPersonINR: costDetails.perPersonCostINR,
              fareStatus: 'estimated',
              fareSource: `${costDetails.fuelRequired} ${costDetails.fuelUnit} ${costDetails.fuelLabel} (₹${costDetails.fuelCostINR.toLocaleString('en-IN')}) · ${costDetails.tollSourceLabel}`,
            }
          : leg
      );

      return {
        ...option,
        fareAmount: costDetails.perPersonCostINR,
        fareCurrency: 'INR',
        groupFareAmount: costDetails.totalVehicleCostINR,
        farePerPersonINR: costDetails.perPersonCostINR,
        groupFareINR: costDetails.totalVehicleCostINR,
        fareStatus: 'estimated',
        fareSource: costDetails.assumptionsNote,
        budgetImpactIncluded: true,
        vehicleCostDetails: costDetails,
        lastUpdatedAt: new Date().toISOString(),
        legs: updatedLegs,
      };
    });

  plan.outboundOptions = updateList(plan.outboundOptions);
  plan.returnOptions = updateList(plan.returnOptions);

  const selectedOut = plan.outboundOptions.find((o) => o.id === plan.selectedOutboundOptionId);
  const selectedRet = plan.returnOptions.find((o) => o.id === plan.selectedReturnOptionId);
  if (selectedOut) {
    plan.selectedOutbound = buildSelectedSnapshot(selectedOut, plan.origin, plan.firstLocation, travelerCount);
  }
  if (selectedRet) {
    plan.selectedReturn = buildSelectedSnapshot(selectedRet, plan.lastLocation, plan.origin, travelerCount);
  }
  plan.lastUpdatedAt = new Date();
  plan.budgetSummary = calculateBudgetSummary(trip, plan);
  return plan;
}

async function generateTransportationPlan(trip) {
  const anchors = getItineraryAnchors(trip);
  let originPoint;
  let destinationPoint;
  try {
    [originPoint, destinationPoint] = await Promise.all([
      geocodeLocation(anchors.origin),
      geocodeLocation(anchors.destination),
    ]);
  } catch (error) {
    throw new TransportationError(error.message || 'Could not verify the trip locations.', error.statusCode || 422);
  }
  if (!originPoint.countryCode || !destinationPoint.countryCode) {
    throw new TransportationError('Could not verify that both trip locations are within the supported domestic travel region.', 422);
  }
  if (!internationalFlightsEnabled() && (originPoint.countryCode !== 'in' || destinationPoint.countryCode !== 'in')) {
    throw new TransportationError('Transportation planning currently supports domestic trips within India only.', 422);
  }
  const firstPoint = placePoint(anchors.firstActivity, null);
  const lastPoint = placePoint(anchors.lastActivity, null);
  if (!firstPoint || !lastPoint) {
    throw new TransportationError('The first or last itinerary stop has no verified coordinates. Regenerate the itinerary and retry.', 422);
  }

  originPoint.displayName = originPoint.displayName || anchors.origin;
  const firstLabel = anchors.firstLocation;
  const lastLabel = anchors.lastLocation;
  const existingVehicleCfg = trip.transportationPlan?.vehicleConfig || {};

  const [outbound, returnJourney] = await Promise.all([
    buildDirectionOptions({
      originPoint,
      endpointPoint: firstPoint,
      date: anchors.startDate,
      direction: 'outbound',
      travelerCount: anchors.travelerCount,
      originLabel: anchors.origin,
      destinationLabel: firstLabel,
      vehicleConfig: existingVehicleCfg,
    }),
    buildDirectionOptions({
      originPoint: lastPoint,
      endpointPoint: originPoint,
      date: anchors.endDate,
      direction: 'return',
      travelerCount: anchors.travelerCount,
      originLabel: lastLabel,
      destinationLabel: anchors.origin,
      vehicleConfig: existingVehicleCfg,
    }),
  ]);

  const optionsExist = outbound.options.length + returnJourney.options.length > 0;
  const bothDirections = outbound.options.length > 0 && returnJourney.options.length > 0;
  const notes = [
    ...outbound.reasons,
    ...returnJourney.reasons,
    'Private vehicle estimates use actual OSRM/Google road distances and configurable mileage/fuel prices; unavailable tolls are never silently assumed as ₹0.',
    'Only your selected outbound and return options affect the trip budget.',
  ];

  const previousOut = (trip.transportationPlan?.outboundOptions || []).find(
    (o) => o.id === trip.transportationPlan?.selectedOutboundOptionId
  );
  const previousRet = (trip.transportationPlan?.returnOptions || []).find(
    (o) => o.id === trip.transportationPlan?.selectedReturnOptionId
  );
  const matchPrevious = (prev, candidates) => {
    if (!prev) return null;
    return (
      candidates.find((c) => c.mode === prev.mode && c.operator === prev.operator) ||
      candidates.find((c) => c.mode === prev.mode) ||
      null
    );
  };
  const preservedOut = matchPrevious(previousOut, outbound.options);
  const preservedRet = matchPrevious(previousRet, returnJourney.options);
  const normalizedCfg = defaultFuelConfig(existingVehicleCfg);
  const now = new Date();

  const plan = {
    status: bothDirections ? 'ready' : optionsExist ? 'partial' : 'unavailable',
    origin: anchors.origin,
    destination: anchors.destination,
    firstLocation: firstLabel,
    lastLocation: lastLabel,
    firstPlaceId: anchors.firstPlaceId,
    lastPlaceId: anchors.lastPlaceId,
    itineraryVersion: anchors.itineraryVersion,
    startDate: anchors.startDate,
    endDate: anchors.endDate,
    travelerCount: anchors.travelerCount,
    perPersonBudgetINR: anchors.perPersonBudgetINR,
    usingPrivateVehicle: trip.transportationPlan?.usingPrivateVehicle ?? null,
    vehicleConfig: {
      fuelType: normalizedCfg.fuelType,
      mileage: normalizedCfg.mileage,
      fuelPriceINR: normalizedCfg.fuelPriceINR,
      tollChargesINR: normalizedCfg.tollOverrideINR,
      otherCostsINR: normalizedCfg.otherCostsINR,
      passengers: normalizedCfg.passengers,
    },
    outboundOptions: outbound.options,
    returnOptions: returnJourney.options,
    selectedOutboundOptionId: preservedOut?.id || '',
    selectedReturnOptionId: preservedRet?.id || '',
    selectedOutbound: preservedOut ? buildSelectedSnapshot(preservedOut, anchors.origin, firstLabel, anchors.travelerCount) : {},
    selectedReturn: preservedRet ? buildSelectedSnapshot(preservedRet, lastLabel, anchors.origin, anchors.travelerCount) : {},
    nearbyStations: outbound.nearbyStations || {},
    searchedRailCombinations: outbound.searchedCombinations || [],
    notes: [...new Set(notes.filter(Boolean))],
    generatedAt: now,
    lastUpdatedAt: now,
  };
  plan.budgetSummary = calculateBudgetSummary(trip, plan);
  return plan;
}

module.exports = {
  TransportationError,
  generateTransportationPlan,
  getItineraryAnchors,
  planNeedsRefresh,
  calculateBudgetSummary,
  buildSelectedSnapshot,
  applyVehicleConfigToPlan,
  _testOnly: {
    finiteNumber,
    perPersonBudgetCap,
    routeDateIsAvailable,
    haversineKm,
    parseDurationMinutes,
    transitStepLeg,
    sortOptions,
    flightSearchUrl,
    clearRateCache() {
      rateCache.clear();
    },
  },
};

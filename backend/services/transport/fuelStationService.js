const { geocodeLocation } = require('../itineraryResearchService');

const ROUTES_API_URL = 'https://routes.googleapis.com/directions/v2:computeRoutes';
const PLACES_SEARCH_TEXT_URL = 'https://places.googleapis.com/v1/places:searchText';
const REQUEST_TIMEOUT_MS = 12000;
const MAX_PAGES_PER_CATEGORY = 2;
const MAX_POLYLINE_PREVIEW_POINTS = 180;
const MAX_DISTANCE_FROM_ROUTE_KM = 25;
const EARTH_RADIUS_KM = 6371;

const FULL_PLACES_FIELD_MASK = [
  'places.id',
  'places.displayName',
  'places.formattedAddress',
  'places.location',
  'places.types',
  'places.primaryType',
  'places.rating',
  'places.userRatingCount',
  'places.regularOpeningHours.openNow',
  'places.regularOpeningHours.weekdayDescriptions',
  'places.googleMapsUri',
  'places.fuelOptions',
  'places.evChargeOptions',
  'places.businessStatus',
  'routingSummaries',
  'nextPageToken',
].join(',');

const FALLBACK_PLACES_FIELD_MASK = [
  'places.id',
  'places.displayName',
  'places.formattedAddress',
  'places.location',
  'places.types',
  'places.primaryType',
  'places.rating',
  'places.userRatingCount',
  'places.regularOpeningHours.openNow',
  'places.regularOpeningHours.weekdayDescriptions',
  'places.googleMapsUri',
  'places.businessStatus',
  'nextPageToken',
].join(',');

const CATEGORY_QUERIES = [
  {
    key: 'ev',
    label: 'EV Charging',
    textQuery: 'EV charging station',
    includedType: 'electric_vehicle_charging_station',
  },
  {
    key: 'petrol',
    label: 'Petrol',
    textQuery: 'petrol pump gas station',
    includedType: 'gas_station',
  },
  {
    key: 'diesel',
    label: 'Diesel',
    textQuery: 'diesel fuel station petrol pump',
    includedType: 'gas_station',
  },
  {
    key: 'cng',
    label: 'CNG',
    textQuery: 'CNG station',
    includedType: 'gas_station',
  },
];

const PETROL_FUEL_TYPES = new Set([
  'REGULAR_UNLEADED',
  'MIDGRADE',
  'PREMIUM',
  'SP91',
  'SP92',
  'SP95',
  'SP95_E10',
  'SP98',
  'SP99',
  'SP100',
  'E80',
  'E85',
]);

const DIESEL_FUEL_TYPES = new Set([
  'DIESEL',
  'DIESEL_PLUS',
  'BIO_DIESEL',
  'TRUCK_DIESEL',
]);

const FUEL_TYPE_LABELS = {
  REGULAR_UNLEADED: 'Petrol (Regular)',
  MIDGRADE: 'Petrol (Midgrade)',
  PREMIUM: 'Petrol (Premium)',
  SP91: 'Petrol (SP91)',
  SP92: 'Petrol (SP92)',
  SP95: 'Petrol (SP95)',
  SP95_E10: 'Petrol (E10)',
  SP98: 'Petrol (SP98)',
  SP99: 'Petrol (SP99)',
  SP100: 'Petrol (SP100)',
  E80: 'E80',
  E85: 'E85',
  DIESEL: 'Diesel',
  DIESEL_PLUS: 'Diesel Plus',
  BIO_DIESEL: 'Biodiesel',
  TRUCK_DIESEL: 'Truck Diesel',
  CNG: 'CNG',
  LPG: 'LPG',
  METHANE: 'Methane',
};

const EV_CONNECTOR_LABELS = {
  EV_CONNECTOR_TYPE_TYPE_2: 'Type 2',
  EV_CONNECTOR_TYPE_CCS_COMBO_1: 'CCS1',
  EV_CONNECTOR_TYPE_CCS_COMBO_2: 'CCS2',
  EV_CONNECTOR_TYPE_CHADEMO: 'CHAdeMO',
  EV_CONNECTOR_TYPE_TESLA: 'Tesla',
  EV_CONNECTOR_TYPE_J1772: 'J1772',
  EV_CONNECTOR_TYPE_WALL_OUTLET: 'Wall Outlet',
  EV_CONNECTOR_TYPE_OTHER: 'Other',
};

const CATEGORY_PRIORITY = ['ev', 'cng', 'diesel', 'petrol'];

const inFlightRequests = new Map();

class FuelStationError extends Error {
  constructor(message, statusCode = 503, code = 'FUEL_STATION_ERROR') {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

function getApiKeys() {
  const routesKey = (process.env.GOOGLE_MAPS_API_KEY || '').trim();
  const placesKey = (process.env.GOOGLE_PLACES_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '').trim();
  return { routesKey, placesKey };
}

function finiteNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function parseDurationSeconds(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.max(0, value);
  const match = String(value || '').trim().match(/^(\d+(?:\.\d+)?)s$/);
  if (match) return Math.max(0, Number(match[1]));
  return null;
}

function toRadians(deg) {
  return (deg * Math.PI) / 180;
}

function haversineKm(a, b) {
  const dLat = toRadians(b.lat - a.lat);
  const dLon = toRadians(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(a.lat)) * Math.cos(toRadians(b.lat)) * Math.sin(dLon / 2) ** 2;
  return EARTH_RADIUS_KM * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/**
 * Decodes a Google Encoded Polyline string into an array of [lat, lon] pairs.
 */
function decodeEncodedPolyline(encoded = '') {
  const str = String(encoded || '');
  const points = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < str.length) {
    let shift = 0;
    let result = 0;
    let byte;
    do {
      if (index >= str.length) return points;
      byte = str.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    const deltaLat = result & 1 ? ~(result >> 1) : result >> 1;
    lat += deltaLat;

    shift = 0;
    result = 0;
    do {
      if (index >= str.length) return points;
      byte = str.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    const deltaLng = result & 1 ? ~(result >> 1) : result >> 1;
    lng += deltaLng;

    points.push([lat / 1e5, lng / 1e5]);
  }
  return points;
}

function downsampleLatLngs(points = [], maxPoints = MAX_POLYLINE_PREVIEW_POINTS) {
  if (!Array.isArray(points) || points.length <= maxPoints) return points.slice();
  const step = Math.ceil(points.length / maxPoints);
  const sampled = [];
  for (let i = 0; i < points.length; i += step) {
    sampled.push(points[i]);
  }
  const last = points[points.length - 1];
  const prev = sampled[sampled.length - 1];
  if (!prev || prev[0] !== last[0] || prev[1] !== last[1]) {
    sampled.push(last);
  }
  return sampled;
}

/**
 * Builds cumulative km distances along a decoded polyline.
 */
function buildCumulativeDistances(polyline = []) {
  const cumulative = [0];
  for (let i = 1; i < polyline.length; i += 1) {
    const segKm = haversineKm(
      { lat: polyline[i - 1][0], lon: polyline[i - 1][1] },
      { lat: polyline[i][0], lon: polyline[i][1] }
    );
    cumulative.push(cumulative[i - 1] + segKm);
  }
  return cumulative;
}

/**
 * Computes minimum perpendicular (cross-track) distance in km from a station to the route polyline,
 * plus approximate progress km along the polyline from start.
 */
function computeRouteProximity(point, polyline, cumulativeDistances) {
  if (!Array.isArray(polyline) || polyline.length === 0) {
    return { distanceFromRouteKm: null, routeProgressKm: null, routeProgressRatio: null };
  }
  if (polyline.length === 1) {
    const dist = haversineKm(point, { lat: polyline[0][0], lon: polyline[0][1] });
    return { distanceFromRouteKm: Number(dist.toFixed(2)), routeProgressKm: 0, routeProgressRatio: 0 };
  }

  const totalKm = cumulativeDistances[cumulativeDistances.length - 1] || 0;
  let minDistKm = Infinity;
  let bestProgressKm = 0;

  for (let i = 0; i < polyline.length - 1; i += 1) {
    const aLat = polyline[i][0];
    const aLon = polyline[i][1];
    const bLat = polyline[i + 1][0];
    const bLon = polyline[i + 1][1];

    // Equirectangular local projection scaled by cos(midLat) for accurate highway segment projection.
    const refLatRad = toRadians((aLat + bLat + point.lat) / 3);
    const cosLat = Math.cos(refLatRad);
    const kmPerDegLat = 111.32;
    const kmPerDegLon = 111.32 * cosLat;

    const ax = aLon * kmPerDegLon;
    const ay = aLat * kmPerDegLat;
    const bx = bLon * kmPerDegLon;
    const by = bLat * kmPerDegLat;
    const px = point.lon * kmPerDegLon;
    const py = point.lat * kmPerDegLat;

    const abx = bx - ax;
    const aby = by - ay;
    const abLenSq = abx * abx + aby * aby;
    let t = 0;
    if (abLenSq > 0) {
      t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / abLenSq));
    }

    const projLat = aLat + t * (bLat - aLat);
    const projLon = aLon + t * (bLon - aLon);
    const distKm = haversineKm(point, { lat: projLat, lon: projLon });

    if (distKm < minDistKm) {
      minDistKm = distKm;
      const segKm = (cumulativeDistances[i + 1] ?? cumulativeDistances[i]) - cumulativeDistances[i];
      bestProgressKm = cumulativeDistances[i] + t * segKm;
    }
  }

  return {
    distanceFromRouteKm: Number.isFinite(minDistKm) ? Number(minDistKm.toFixed(2)) : null,
    routeProgressKm: Number.isFinite(bestProgressKm) ? Number(bestProgressKm.toFixed(1)) : null,
    routeProgressRatio: totalKm > 0 ? Number(Math.max(0, Math.min(1, bestProgressKm / totalKm)).toFixed(3)) : 0,
  };
}

function sanitizeUrl(raw = '') {
  try {
    const parsed = new URL(String(raw || '').trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

function buildNavigateUrl({ lat, lon, placeId }) {
  const url = new URL('https://www.google.com/maps/dir/');
  url.searchParams.set('api', '1');
  url.searchParams.set('destination', `${lat},${lon}`);
  if (placeId) url.searchParams.set('destination_place_id', placeId);
  url.searchParams.set('travelmode', 'driving');
  return url.toString();
}

function buildGoogleMapsFallbackUrl({ lat, lon, placeId }) {
  const url = new URL('https://www.google.com/maps/search/');
  url.searchParams.set('api', '1');
  url.searchParams.set('query', `${lat},${lon}`);
  if (placeId) url.searchParams.set('query_place_id', placeId);
  return url.toString();
}

function formatMoneyObject(priceObj) {
  if (!priceObj || !priceObj.currencyCode) return null;
  const units = finiteNumber(priceObj.units) || 0;
  const nanos = finiteNumber(priceObj.nanos) || 0;
  const amount = Number((units + nanos / 1e9).toFixed(2));
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return {
    amount,
    currencyCode: String(priceObj.currencyCode).toUpperCase(),
  };
}

function extractFuelOptions(place) {
  const prices = Array.isArray(place?.fuelOptions?.fuelPrices) ? place.fuelOptions.fuelPrices : [];
  const normalized = [];
  for (const entry of prices) {
    const type = String(entry?.type || '').toUpperCase();
    if (!type || type === 'FUEL_TYPE_UNSPECIFIED') continue;
    normalized.push({
      type,
      label: FUEL_TYPE_LABELS[type] || type.replace(/_/g, ' '),
      price: formatMoneyObject(entry.price),
      updateTime: entry.updateTime ? String(entry.updateTime) : '',
    });
  }
  return normalized;
}

function extractEvChargeOptions(place) {
  const ev = place?.evChargeOptions;
  if (!ev || typeof ev !== 'object') return null;
  const connectors = Array.isArray(ev.connectorAggregation)
    ? ev.connectorAggregation
        .filter(Boolean)
        .map((item) => ({
          type: String(item.type || ''),
          label: EV_CONNECTOR_LABELS[item.type] || String(item.type || '').replace(/^EV_CONNECTOR_TYPE_/, '').replace(/_/g, ' '),
          maxChargeRateKw: finiteNumber(item.maxChargeRateKw),
          count: finiteNumber(item.count),
          availableCount: finiteNumber(item.availableCount),
        }))
    : [];
  const connectorCount = finiteNumber(ev.connectorCount);
  if (connectorCount === null && connectors.length === 0) return null;
  return {
    connectorCount,
    connectors,
  };
}

function extractOpeningHours(place) {
  const hours = place?.regularOpeningHours;
  if (!hours || typeof hours !== 'object') return null;
  const openNow = typeof hours.openNow === 'boolean' ? hours.openNow : null;
  const weekdayDescriptions = Array.isArray(hours.weekdayDescriptions)
    ? hours.weekdayDescriptions.map((line) => String(line)).filter(Boolean).slice(0, 7)
    : [];
  if (openNow === null && weekdayDescriptions.length === 0) return null;
  return { openNow, weekdayDescriptions };
}

/**
 * Computes additional detour distance (km) and travel time (min) strictly from
 * Google Places Search Along Route `routingSummaries` when BOTH legs (origin->place
 * and place->destination) are returned and the base route has valid totals.
 */
function computeDetourFromRoutingSummary(routingSummary, baseRoute) {
  const legs = Array.isArray(routingSummary?.legs) ? routingSummary.legs : [];
  if (legs.length < 2) {
    return { detourDistanceKm: null, detourDurationMinutes: null, detourSource: '' };
  }
  const leg0Dist = finiteNumber(legs[0]?.distanceMeters);
  const leg1Dist = finiteNumber(legs[1]?.distanceMeters);
  const leg0Sec = parseDurationSeconds(legs[0]?.duration);
  const leg1Sec = parseDurationSeconds(legs[1]?.duration);

  const hasDist =
    leg0Dist !== null &&
    leg1Dist !== null &&
    finiteNumber(baseRoute?.distanceMeters) !== null;
  const hasDur =
    leg0Sec !== null &&
    leg1Sec !== null &&
    finiteNumber(baseRoute?.durationSeconds) !== null;

  const detourDistanceKm = hasDist
    ? Number((Math.max(0, leg0Dist + leg1Dist - baseRoute.distanceMeters) / 1000).toFixed(1))
    : null;
  const detourDurationMinutes = hasDur
    ? Math.round(Math.max(0, leg0Sec + leg1Sec - baseRoute.durationSeconds) / 60)
    : null;

  return {
    detourDistanceKm,
    detourDurationMinutes,
    detourSource: hasDist || hasDur ? 'Google Places routing summary' : '',
  };
}

/**
 * Classifies a Google Place conservatively without assuming every petrol pump sells diesel or CNG.
 */
function classifyStation(place, queryKey) {
  const types = new Set(Array.isArray(place?.types) ? place.types.map((t) => String(t).toLowerCase()) : []);
  const primaryType = String(place?.primaryType || '').toLowerCase();
  const name = String(place?.displayName?.text || '');
  const fuelPrices = extractFuelOptions(place);
  const evChargeOptions = extractEvChargeOptions(place);

  const categories = new Set();
  const fuelConfirmation = {};
  const availabilityNotes = [];

  const isEvType =
    primaryType === 'electric_vehicle_charging_station' ||
    types.has('electric_vehicle_charging_station') ||
    Boolean(evChargeOptions);
  if (isEvType) {
    categories.add('ev');
    fuelConfirmation.ev = evChargeOptions ? 'google_ev_options' : 'google_place_type';
  }

  const hasPetrolOption = fuelPrices.some((fp) => PETROL_FUEL_TYPES.has(fp.type));
  const hasDieselOption = fuelPrices.some((fp) => DIESEL_FUEL_TYPES.has(fp.type));
  const hasCngOption = fuelPrices.some((fp) => fp.type === 'CNG');

  const nameMentionsCng = /\bcng\b/i.test(name);
  const nameMentionsDiesel = /\bdiesel\b/i.test(name);
  const nameMentionsPetrol = /\b(petrol|fuel|pump|filling|hpcl|bpcl|iocl|indianoil|indian oil|bharat petroleum|hindustan petroleum|reliance|nayara|essar|shell|jio[\s-]?bp|hp\b|bp\b)\b/i.test(name);
  const nameIsCngOnly = nameMentionsCng && !/\b(petrol|diesel|fuel|hpcl|bpcl|iocl|indianoil|indian oil|bharat petroleum|hindustan petroleum|reliance|nayara|essar|shell|jio[\s-]?bp)\b/i.test(name);

  if (hasPetrolOption) {
    categories.add('petrol');
    fuelConfirmation.petrol = 'google_fuel_options';
  }
  if (hasDieselOption) {
    categories.add('diesel');
    fuelConfirmation.diesel = 'google_fuel_options';
  }
  if (hasCngOption) {
    categories.add('cng');
    fuelConfirmation.cng = 'google_fuel_options';
  }

  // Name-based verification only when Google fuelOptions does not explicitly list it.
  if (!categories.has('cng') && nameMentionsCng) {
    categories.add('cng');
    fuelConfirmation.cng = 'name_indicated';
  }
  if (!categories.has('diesel') && nameMentionsDiesel) {
    categories.add('diesel');
    fuelConfirmation.diesel = 'name_indicated';
  }

  const isGasStation = primaryType === 'gas_station' || types.has('gas_station');
  if (isGasStation && !categories.has('petrol')) {
    if (queryKey === 'petrol' && !nameIsCngOnly) {
      categories.add('petrol');
      fuelConfirmation.petrol = 'gas_station_type';
    } else if (nameMentionsPetrol) {
      categories.add('petrol');
      fuelConfirmation.petrol = 'name_indicated';
    } else if (!nameIsCngOnly && categories.size === 0) {
      categories.add('petrol');
      fuelConfirmation.petrol = 'gas_station_type';
    }
  }

  if (queryKey === 'diesel' && !categories.has('diesel')) {
    availabilityNotes.push('Diesel availability not confirmed by Google Places');
  }
  if (queryKey === 'cng' && !categories.has('cng')) {
    availabilityNotes.push('CNG availability not confirmed by Google Places');
  }

  return {
    categories: CATEGORY_PRIORITY.filter((key) => categories.has(key)),
    fuelConfirmation,
    fuelOptions: fuelPrices,
    evChargeOptions,
    availabilityNotes,
  };
}

function choosePrimaryCategory(categories = []) {
  for (const key of CATEGORY_PRIORITY) {
    if (categories.includes(key)) return key;
  }
  return 'petrol';
}

function sanitizeGoogleErrorMessage(status, fallbackText) {
  if (status === 401 || status === 403) {
    return 'Google Maps/Places API access was denied. Verify that Routes API and Places API (New) are enabled and key restrictions allow server requests.';
  }
  if (status === 429) {
    return 'Google Maps/Places API quota or rate limit was reached. Please try again shortly.';
  }
  return fallbackText;
}

async function fetchJsonWithTimeout(url, options = {}, timeoutMs = REQUEST_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    const text = await response.text();
    let payload = null;
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
    return { ok: response.ok, status: response.status, payload };
  } catch (error) {
    if (error?.name === 'AbortError') {
      return { ok: false, status: 504, payload: null, timedOut: true };
    }
    return { ok: false, status: 503, payload: null, networkError: true };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchGoogleDrivingRoute(origin, destination, routesKey) {
  const result = await fetchJsonWithTimeout(ROUTES_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': routesKey,
      'X-Goog-FieldMask': 'routes.duration,routes.distanceMeters,routes.description,routes.polyline.encodedPolyline',
    },
    body: JSON.stringify({
      origin: { location: { latLng: { latitude: origin.lat, longitude: origin.lon } } },
      destination: { location: { latLng: { latitude: destination.lat, longitude: destination.lon } } },
      travelMode: 'DRIVE',
      polylineEncoding: 'ENCODED_POLYLINE',
    }),
  });

  if (!result.ok) {
    if (result.timedOut) {
      throw new FuelStationError('Google Routes API timed out while calculating the driving route.', 504, 'ROUTES_TIMEOUT');
    }
    const status = result.status === 401 || result.status === 403 ? 502 : result.status === 429 ? 429 : 502;
    throw new FuelStationError(
      sanitizeGoogleErrorMessage(result.status, 'Unable to retrieve the driving route from Google Routes API.'),
      status,
      result.status === 401 || result.status === 403 ? 'GOOGLE_API_DENIED' : 'ROUTES_API_ERROR'
    );
  }

  const route = result.payload?.routes?.[0];
  const encodedPolyline = String(route?.polyline?.encodedPolyline || '').trim();
  if (!encodedPolyline) {
    throw new FuelStationError('No drivable route polyline was returned for these locations.', 422, 'NO_ROUTE_FOUND');
  }

  const distanceMeters = finiteNumber(route.distanceMeters);
  const durationSeconds = parseDurationSeconds(route.duration);
  const decodedPolyline = decodeEncodedPolyline(encodedPolyline);

  return {
    encodedPolyline,
    decodedPolyline,
    previewPolyline: downsampleLatLngs(decodedPolyline, MAX_POLYLINE_PREVIEW_POINTS),
    cumulativeDistances: buildCumulativeDistances(decodedPolyline),
    distanceMeters,
    distanceKm: distanceMeters !== null ? Number((distanceMeters / 1000).toFixed(1)) : null,
    durationSeconds,
    durationMinutes: durationSeconds !== null ? Math.ceil(durationSeconds / 60) : null,
    description: String(route.description || '').trim(),
  };
}

async function searchPlacesAlongRouteForCategory({
  queryConfig,
  origin,
  encodedPolyline,
  placesKey,
}) {
  const collected = [];
  const warnings = [];
  let pageToken = '';
  let useFallbackMask = false;
  let pagesFetched = 0;

  while (pagesFetched < MAX_PAGES_PER_CATEGORY) {
    const body = {
      textQuery: queryConfig.textQuery,
      includedType: queryConfig.includedType,
      strictTypeFiltering: true,
      pageSize: 20,
      searchAlongRouteParameters: {
        polyline: { encodedPolyline },
      },
    };

    if (!useFallbackMask) {
      body.routingParameters = {
        origin: {
          latitude: origin.lat,
          longitude: origin.lon,
        },
        travelMode: 'DRIVE',
      };
    }

    if (pageToken) {
      body.pageToken = pageToken;
    }

    const result = await fetchJsonWithTimeout(PLACES_SEARCH_TEXT_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': placesKey,
        'X-Goog-FieldMask': useFallbackMask ? FALLBACK_PLACES_FIELD_MASK : FULL_PLACES_FIELD_MASK,
      },
      body: JSON.stringify(body),
    });

    if (!result.ok) {
      // Retry once with a minimal compatible field mask if Google rejects routingParameters/optional fields.
      if (!useFallbackMask && result.status === 400 && pagesFetched === 0) {
        useFallbackMask = true;
        warnings.push(`${queryConfig.label}: detour/fuel detail fields were unavailable from Google Places; showing core station results.`);
        continue;
      }

      const errorInfo = {
        category: queryConfig.key,
        label: queryConfig.label,
        status: result.status,
        timedOut: Boolean(result.timedOut),
        message: result.timedOut
          ? `${queryConfig.label} search timed out.`
          : sanitizeGoogleErrorMessage(result.status, `${queryConfig.label} search failed (HTTP ${result.status}).`),
      };
      return { items: collected, warnings, error: errorInfo };
    }

    const places = Array.isArray(result.payload?.places) ? result.payload.places : [];
    const routingSummaries = Array.isArray(result.payload?.routingSummaries) ? result.payload.routingSummaries : [];

    for (let i = 0; i < places.length; i += 1) {
      collected.push({
        place: places[i],
        routingSummary: routingSummaries[i] || null,
        queryKey: queryConfig.key,
      });
    }

    pagesFetched += 1;
    const nextToken = String(result.payload?.nextPageToken || '').trim();
    if (!nextToken || places.length === 0) break;
    pageToken = nextToken;
  }

  return { items: collected, warnings, error: null };
}

function mergeStationRecord(existing, incoming, routeInfo, origin) {
  const { place, routingSummary, queryKey } = incoming;
  const placeId = String(place?.id || '').trim();
  const lat = finiteNumber(place?.location?.latitude);
  const lon = finiteNumber(place?.location?.longitude);
  if (!placeId || lat === null || lon === null) return existing;
  if (place?.businessStatus === 'CLOSED_PERMANENTLY') return existing;

  const classification = classifyStation(place, queryKey);
  const proximity = computeRouteProximity({ lat, lon }, routeInfo.decodedPolyline, routeInfo.cumulativeDistances);
  const detour = computeDetourFromRoutingSummary(routingSummary, routeInfo);
  const openingHours = extractOpeningHours(place);
  const rating = finiteNumber(place?.rating);
  const userRatingCount = finiteNumber(place?.userRatingCount);
  const distanceFromOriginKm = Number(haversineKm(origin, { lat, lon }).toFixed(1));
  const rawMapsUrl = sanitizeUrl(place?.googleMapsUri);

  if (!existing) {
    return {
      id: placeId,
      name: String(place?.displayName?.text || '').trim() || 'Unnamed Station',
      address: String(place?.formattedAddress || '').trim(),
      location: { lat, lon },
      categories: classification.categories,
      primaryCategory: choosePrimaryCategory(classification.categories),
      fuelConfirmation: classification.fuelConfirmation,
      fuelOptions: classification.fuelOptions,
      evChargeOptions: classification.evChargeOptions,
      availabilityNotes: classification.availabilityNotes,
      rating: rating !== null && rating >= 0 && rating <= 5 ? Number(rating.toFixed(1)) : null,
      userRatingCount: userRatingCount !== null && userRatingCount >= 0 ? Math.round(userRatingCount) : null,
      openingHours,
      businessStatus: String(place?.businessStatus || ''),
      distanceFromRouteKm: proximity.distanceFromRouteKm,
      distanceFromOriginKm,
      routeProgressKm: proximity.routeProgressKm,
      routeProgressRatio: proximity.routeProgressRatio,
      detourDistanceKm: detour.detourDistanceKm,
      detourDurationMinutes: detour.detourDurationMinutes,
      detourSource: detour.detourSource,
      navigateUrl: buildNavigateUrl({ lat, lon, placeId }),
      googleMapsUrl: rawMapsUrl || buildGoogleMapsFallbackUrl({ lat, lon, placeId }),
    };
  }

  const mergedCategories = new Set([...existing.categories, ...classification.categories]);
  const categories = CATEGORY_PRIORITY.filter((key) => mergedCategories.has(key));
  const mergedConfirmation = { ...existing.fuelConfirmation, ...classification.fuelConfirmation };

  // Remove any "not confirmed" note if another query confirmed that fuel type.
  const filteredNotes = new Set([...existing.availabilityNotes, ...classification.availabilityNotes]);
  if (mergedCategories.has('diesel')) filteredNotes.delete('Diesel availability not confirmed by Google Places');
  if (mergedCategories.has('cng')) filteredNotes.delete('CNG availability not confirmed by Google Places');

  // Prefer fuelOptions with more entries.
  const fuelOptions =
    classification.fuelOptions.length > existing.fuelOptions.length
      ? classification.fuelOptions
      : existing.fuelOptions;

  return {
    ...existing,
    name: existing.name || String(place?.displayName?.text || '').trim() || 'Unnamed Station',
    address: existing.address || String(place?.formattedAddress || '').trim(),
    categories,
    primaryCategory: choosePrimaryCategory(categories),
    fuelConfirmation: mergedConfirmation,
    fuelOptions,
    evChargeOptions: existing.evChargeOptions || classification.evChargeOptions,
    availabilityNotes: [...filteredNotes],
    rating: existing.rating ?? (rating !== null && rating >= 0 && rating <= 5 ? Number(rating.toFixed(1)) : null),
    userRatingCount: existing.userRatingCount ?? (userRatingCount !== null && userRatingCount >= 0 ? Math.round(userRatingCount) : null),
    openingHours: existing.openingHours || openingHours,
    detourDistanceKm: existing.detourDistanceKm ?? detour.detourDistanceKm,
    detourDurationMinutes: existing.detourDurationMinutes ?? detour.detourDurationMinutes,
    detourSource: existing.detourSource || detour.detourSource,
  };
}

/**
 * Resolves origin/destination coordinates using verified trip anchors when available,
 * falling back to Nominatim geocoding via existing `geocodeLocation`.
 */
async function resolveRouteEndpoints({ originLabel, destinationLabel, originCoords, destinationCoords }) {
  const hasOriginCoords =
    Array.isArray(originCoords) &&
    originCoords.length === 2 &&
    Number.isFinite(Number(originCoords[0])) &&
    Number.isFinite(Number(originCoords[1]));
  const hasDestCoords =
    Array.isArray(destinationCoords) &&
    destinationCoords.length === 2 &&
    Number.isFinite(Number(destinationCoords[0])) &&
    Number.isFinite(Number(destinationCoords[1]));

  try {
    const [origin, destination] = await Promise.all([
      hasOriginCoords
        ? Promise.resolve({ lat: Number(originCoords[0]), lon: Number(originCoords[1]), displayName: originLabel })
        : geocodeLocation(originLabel),
      hasDestCoords
        ? Promise.resolve({ lat: Number(destinationCoords[0]), lon: Number(destinationCoords[1]), displayName: destinationLabel })
        : geocodeLocation(destinationLabel),
    ]);
    return { origin, destination };
  } catch (error) {
    throw new FuelStationError(
      error.message || 'Could not verify the starting location or destination coordinates.',
      error.statusCode || 422,
      'GEOCODE_FAILED'
    );
  }
}

/**
 * Discovers EV charging, Petrol, Diesel, and CNG stations along the actual Google driving route.
 * Zero Google Places content is ever persisted to MongoDB or written to disk.
 */
async function discoverStationsAlongRoute({
  originLabel,
  destinationLabel,
  originCoords = null,
  destinationCoords = null,
  direction = 'outbound',
}) {
  const cleanOrigin = String(originLabel || '').trim();
  const cleanDestination = String(destinationLabel || '').trim();
  if (!cleanOrigin || !cleanDestination) {
    throw new FuelStationError('Both starting location and destination are required.', 400, 'INVALID_LOCATIONS');
  }

  const { routesKey, placesKey } = getApiKeys();
  if (!routesKey || !placesKey) {
    throw new FuelStationError(
      'Google Routes and Places API (New) are not configured on the backend. Set GOOGLE_MAPS_API_KEY (and optionally GOOGLE_PLACES_API_KEY) in backend/.env.',
      503,
      'GOOGLE_API_NOT_CONFIGURED'
    );
  }

  const inFlightKey = `${direction}|${cleanOrigin.toLowerCase()}|${cleanDestination.toLowerCase()}`;
  if (inFlightRequests.has(inFlightKey)) {
    return inFlightRequests.get(inFlightKey);
  }

  const task = (async () => {
    const { origin, destination } = await resolveRouteEndpoints({
      originLabel: cleanOrigin,
      destinationLabel: cleanDestination,
      originCoords,
      destinationCoords,
    });

    const routeInfo = await fetchGoogleDrivingRoute(origin, destination, routesKey);

    const categoryResults = await Promise.all(
      CATEGORY_QUERIES.map((queryConfig) =>
        searchPlacesAlongRouteForCategory({
          queryConfig,
          origin,
          encodedPolyline: routeInfo.encodedPolyline,
          placesKey,
        })
      )
    );

    const warnings = [];
    const errors = [];
    const mergedMap = new Map();

    for (const res of categoryResults) {
      warnings.push(...res.warnings);
      if (res.error) errors.push(res.error);
      for (const item of res.items) {
        const placeId = String(item.place?.id || '').trim();
        if (!placeId) continue;
        const nextRecord = mergeStationRecord(mergedMap.get(placeId), item, routeInfo, origin);
        if (nextRecord) mergedMap.set(placeId, nextRecord);
      }
    }

    // If every single Places category query failed, return a proper API error.
    if (errors.length === CATEGORY_QUERIES.length) {
      const denied = errors.some((e) => e.status === 401 || e.status === 403);
      const rateLimited = errors.some((e) => e.status === 429);
      const timedOut = errors.every((e) => e.timedOut);
      throw new FuelStationError(
        denied
          ? sanitizeGoogleErrorMessage(403, '')
          : rateLimited
          ? sanitizeGoogleErrorMessage(429, '')
          : timedOut
          ? 'Google Places API timed out while searching along the route.'
          : 'Unable to discover stations from Google Places API (New). Please verify the API is enabled.',
        denied ? 502 : rateLimited ? 429 : timedOut ? 504 : 502,
        denied ? 'GOOGLE_API_DENIED' : rateLimited ? 'GOOGLE_RATE_LIMIT' : 'PLACES_API_ERROR'
      );
    }

    for (const err of errors) {
      warnings.push(err.message);
    }

    const allClassifiedStations = [...mergedMap.values()]
      .filter((station) => station.categories.length > 0);

    const nearbyStations = allClassifiedStations.filter(
      (station) =>
        station.distanceFromRouteKm === null ||
        station.distanceFromRouteKm <= MAX_DISTANCE_FROM_ROUTE_KM
    );
    const filteredOutFarCount = allClassifiedStations.length - nearbyStations.length;
    if (filteredOutFarCount > 0) {
      warnings.push(
        `Filtered out ${filteredOutFarCount} far off-route station${filteredOutFarCount === 1 ? '' : 's'} (>${MAX_DISTANCE_FROM_ROUTE_KM} km from the driving route).`
      );
    }

    const stations = nearbyStations.sort((a, b) => {
      const pa = a.routeProgressKm ?? Number.MAX_SAFE_INTEGER;
      const pb = b.routeProgressKm ?? Number.MAX_SAFE_INTEGER;
      if (pa !== pb) return pa - pb;
      return (a.distanceFromRouteKm ?? Number.MAX_SAFE_INTEGER) - (b.distanceFromRouteKm ?? Number.MAX_SAFE_INTEGER);
    });

    const counts = {
      all: stations.length,
      ev: stations.filter((s) => s.categories.includes('ev')).length,
      petrol: stations.filter((s) => s.categories.includes('petrol')).length,
      diesel: stations.filter((s) => s.categories.includes('diesel')).length,
      cng: stations.filter((s) => s.categories.includes('cng')).length,
    };

    const hasDetourData = stations.some(
      (s) => s.detourDistanceKm !== null || s.detourDurationMinutes !== null
    );

    if (stations.length > 0 && counts.diesel === 0) {
      warnings.push('No stations had confirmed Diesel availability from Google Places; check station details before relying on Diesel.');
    }
    if (stations.length > 0 && counts.cng === 0) {
      warnings.push('No CNG stations were confirmed along this route by Google Places.');
    }

    return {
      direction,
      origin: {
        label: cleanOrigin,
        lat: origin.lat,
        lon: origin.lon,
      },
      destination: {
        label: cleanDestination,
        lat: destination.lat,
        lon: destination.lon,
      },
      route: {
        distanceKm: routeInfo.distanceKm,
        durationMinutes: routeInfo.durationMinutes,
        description: routeInfo.description,
        polyline: routeInfo.previewPolyline,
        source: 'Google Routes API',
      },
      stations,
      counts,
      hasDetourData,
      source: 'Google Routes API + Google Places API (New)',
      persisted: false,
      warnings: [...new Set(warnings)],
      fetchedAt: new Date().toISOString(),
    };
  })();

  inFlightRequests.set(inFlightKey, task);
  try {
    return await task;
  } finally {
    inFlightRequests.delete(inFlightKey);
  }
}

module.exports = {
  FuelStationError,
  discoverStationsAlongRoute,
  CATEGORY_QUERIES,
  _testOnly: {
    decodeEncodedPolyline,
    downsampleLatLngs,
    buildCumulativeDistances,
    computeRouteProximity,
    computeDetourFromRoutingSummary,
    classifyStation,
    mergeStationRecord,
    buildNavigateUrl,
    sanitizeGoogleErrorMessage,
    clearInFlight() {
      inFlightRequests.clear();
    },
  },
};

const {
  GoogleMapsError,
  getRoutesApiKey,
  googleMapsFetch,
  getCache,
  setCache,
  withInFlightDedupe,
  isValidCoordinates,
  haversineKm,
} = require('./googleMapsService');

const ROUTES_CACHE_TTL_MS = 15 * 60 * 1000;
const TRANSIT_MAX_LOOKAHEAD_DAYS = 100;

function parseDurationMinutes(value) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.max(0, Math.ceil(value / 60));
  }
  const secondsMatch = String(value || '').trim().match(/^(\d+(?:\.\d+)?)s$/);
  if (secondsMatch) return Math.max(0, Math.ceil(Number(secondsMatch[1]) / 60));
  const isoMatch = String(value || '').trim().match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/i);
  if (!isoMatch) return null;
  return Math.ceil(Number(isoMatch[1] || 0) * 60 + Number(isoMatch[2] || 0) + Number(isoMatch[3] || 0) / 60);
}

/**
 * Decodes a Google Maps encoded polyline string into `[[lat, lon], ...]` pairs,
 * downsampled cleanly for route previews.
 */
function decodePolyline(encoded, maxPoints = 80) {
  if (typeof encoded !== 'string' || !encoded) return [];
  const points = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let result = 0;
    let shift = 0;
    let byte;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < encoded.length);
    const dLat = (result & 1) ? ~(result >> 1) : (result >> 1);
    lat += dLat;

    result = 0;
    shift = 0;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < encoded.length);
    const dLng = (result & 1) ? ~(result >> 1) : (result >> 1);
    lng += dLng;

    points.push([Number((lat / 1e5).toFixed(5)), Number((lng / 1e5).toFixed(5))]);
  }

  if (points.length <= maxPoints) return points;
  const step = Math.ceil(points.length / maxPoints);
  const sampled = [];
  for (let i = 0; i < points.length; i += step) {
    sampled.push(points[i]);
  }
  const last = points[points.length - 1];
  const prev = sampled[sampled.length - 1];
  if (last && (!prev || prev[0] !== last[0] || prev[1] !== last[1])) {
    sampled.push(last);
  }
  return sampled;
}

function extractHighwaysFromGoogleRoute(route) {
  const found = new Set();
  const highways = [];
  const addRoad = (raw) => {
    const clean = String(raw || '').trim();
    if (clean && !found.has(clean)) {
      found.add(clean);
      highways.push(clean);
    }
  };

  if (route?.description) {
    String(route.description)
      .split(/[,/]/)
      .map((part) => part.trim())
      .filter(Boolean)
      .forEach(addRoad);
  }

  const steps = (route?.legs || []).flatMap((leg) => leg.steps || []);
  for (const step of steps) {
    const instr = String(step?.navigationInstruction?.instructions || '');
    const nhMatches = instr.match(/\b(?:NH|SH|AH|NE|ORR|IRR|WEH|EEH)\s*-?\s*\d+[A-Z]?\b/gi) || [];
    nhMatches.forEach(addRoad);
    if (highways.length >= 5) break;
  }

  return highways.slice(0, 5);
}

/**
 * Estimates road distances & durations between itinerary stops using Google Routes Route Matrix API.
 * Falls back transparently to geographic estimates per-pair when unavailable or non-routeable.
 */
async function estimateTravelRoutes(places) {
  const validPlaces = (places || []).filter((p) => p && isValidCoordinates(p.lat, p.lon));
  const map = new Map();
  if (validPlaces.length < 2) return map;

  const limitedPlaces = validPlaces.slice(0, 20);
  const apiKey = getRoutesApiKey();

  const populateGeographicFallback = () => {
    for (const from of limitedPlaces) {
      for (const to of limitedPlaces) {
        if (from.id === to.id) continue;
        const key = `${from.id}|${to.id}`;
        if (!map.has(key)) {
          const km = haversineKm(from, to);
          map.set(key, {
            durationMinutes: Math.max(5, Math.ceil((km * 1.3) / 25 * 60)),
            distanceKm: Number((km * 1.3).toFixed(1)),
            source: 'geographic',
          });
        }
      }
    }
  };

  if (!apiKey) {
    populateGeographicFallback();
    return map;
  }

  const coordKey = limitedPlaces
    .map((p) => `${Number(p.lat).toFixed(4)},${Number(p.lon).toFixed(4)}`)
    .join(';');
  const cacheKey = `routes:matrix:${coordKey}`;
  const cachedHit = getCache(cacheKey);
  if (cachedHit) {
    for (let i = 0; i < limitedPlaces.length; i += 1) {
      for (let j = 0; j < limitedPlaces.length; j += 1) {
        if (i === j) continue;
        const entry = cachedHit.get(`${i}|${j}`);
        if (entry) {
          map.set(`${limitedPlaces[i].id}|${limitedPlaces[j].id}`, entry);
        }
      }
    }
    if (map.size > 0) {
      populateGeographicFallback();
      return map;
    }
  }

  try {
    const payload = await withInFlightDedupe(cacheKey, () =>
      googleMapsFetch('https://routes.googleapis.com/distanceMatrix/v2:computeRouteMatrix', {
        method: 'POST',
        apiKey,
        fieldMask: 'originIndex,destinationIndex,status,condition,distanceMeters,duration',
        serviceLabel: 'Google Routes Matrix',
        statKey: 'routesMatrixRequests',
        timeoutMs: 12000,
        retries: 1,
        body: {
          origins: limitedPlaces.map((p) => ({
            waypoint: { location: { latLng: { latitude: Number(p.lat), longitude: Number(p.lon) } } },
          })),
          destinations: limitedPlaces.map((p) => ({
            waypoint: { location: { latLng: { latitude: Number(p.lat), longitude: Number(p.lon) } } },
          })),
          travelMode: 'DRIVE',
          routingPreference: 'TRAFFIC_UNAWARE',
        },
      })
    );

    const elements = Array.isArray(payload) ? payload : [];
    const indexMatrix = new Map();
    for (const row of elements) {
      const originIdx = Number(row?.originIndex);
      const destIdx = Number(row?.destinationIndex);
      if (!Number.isInteger(originIdx) || !Number.isInteger(destIdx) || originIdx === destIdx) continue;
      if (row.condition !== 'ROUTE_EXISTS') continue;
      const from = limitedPlaces[originIdx];
      const to = limitedPlaces[destIdx];
      if (!from || !to) continue;

      const durationMinutes = parseDurationMinutes(row.duration);
      const distanceMeters = Number(row.distanceMeters);
      if (durationMinutes === null || !Number.isFinite(distanceMeters)) continue;

      const metric = {
        durationMinutes: Math.max(2, durationMinutes),
        distanceKm: Number((distanceMeters / 1000).toFixed(1)),
        source: 'google_routes',
      };
      map.set(`${from.id}|${to.id}`, metric);
      indexMatrix.set(`${originIdx}|${destIdx}`, metric);
    }

    if (indexMatrix.size > 0) {
      setCache(cacheKey, indexMatrix, ROUTES_CACHE_TTL_MS);
    }
  } catch (error) {
    console.warn(`[GoogleRoutes] Matrix lookup unavailable, using geographic fallback: ${String(error.message || 'failed').slice(0, 160)}`);
  }

  populateGeographicFallback();
  return map;
}

/**
 * Fetches detailed Google Routes DRIVE routes between two coordinates (including alternatives,
 * highway descriptions, encoded polyline, and toll estimates when available).
 */
async function computeDrivingRoutes(from, to, { alternatives = true, includeTolls = true, includePolyline = true, convertToINR = null } = {}) {
  if (!from || !to || !isValidCoordinates(from.lat, from.lon) || !isValidCoordinates(to.lat, to.lon)) {
    return { routes: [], reason: 'Valid origin and destination coordinates are required.' };
  }

  const apiKey = getRoutesApiKey();
  if (!apiKey) {
    return {
      routes: [],
      reason: 'Google Routes API key is not configured for road distance & toll calculation.',
    };
  }

  const cacheKey = `routes:drive:${Number(from.lat).toFixed(4)},${Number(from.lon).toFixed(4)}:${Number(to.lat).toFixed(4)},${Number(to.lon).toFixed(4)}:${alternatives ? 1 : 0}:${includeTolls ? 1 : 0}`;
  const cachedHit = getCache(cacheKey);
  if (cachedHit) return cachedHit;

  const fields = [
    'routes.duration',
    'routes.distanceMeters',
    'routes.description',
    'routes.legs.steps.navigationInstruction',
  ];
  if (includeTolls) fields.push('routes.travelAdvisory.tollInfo');
  if (includePolyline) fields.push('routes.polyline.encodedPolyline');

  const body = {
    origin: { location: { latLng: { latitude: Number(from.lat), longitude: Number(from.lon) } } },
    destination: { location: { latLng: { latitude: Number(to.lat), longitude: Number(to.lon) } } },
    travelMode: 'DRIVE',
    computeAlternativeRoutes: Boolean(alternatives),
  };
  if (includeTolls) {
    body.extraComputations = ['TOLLS'];
    body.routeModifiers = { vehicleInfo: { emissionType: 'GASOLINE' } };
  }

  try {
    const payload = await withInFlightDedupe(cacheKey, () =>
      googleMapsFetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
        method: 'POST',
        apiKey,
        fieldMask: fields.join(','),
        serviceLabel: 'Google Routes API',
        statKey: 'routesComputeRequests',
        timeoutMs: 14000,
        retries: 1,
        body,
      })
    );

    const rawRoutes = Array.isArray(payload?.routes) ? payload.routes : [];
    const mapped = [];

    for (const route of rawRoutes.slice(0, 3)) {
      const distanceMeters = Number(route?.distanceMeters);
      const distanceKm = Number.isFinite(distanceMeters) && distanceMeters >= 0
        ? Number((distanceMeters / 1000).toFixed(1))
        : null;
      const durationMinutes = parseDurationMinutes(route?.duration);
      const highways = extractHighwaysFromGoogleRoute(route);
      const geometry = includePolyline && route?.polyline?.encodedPolyline
        ? decodePolyline(route.polyline.encodedPolyline)
        : [];

      const tollPrices = route?.travelAdvisory?.tollInfo?.estimatedPrice;
      let tollINR = null;
      let tollSource = '';
      if (Array.isArray(tollPrices) && tollPrices.length > 0) {
        const inrEntry = tollPrices.find((p) => String(p.currencyCode || '').toUpperCase() === 'INR') || tollPrices[0];
        const rawToll = (Number(inrEntry?.units) || 0) + (Number(inrEntry?.nanos) || 0) / 1e9;
        const curr = String(inrEntry?.currencyCode || '').toUpperCase();
        if (curr === 'INR' && Number.isFinite(rawToll)) {
          tollINR = Math.round(rawToll);
          tollSource = 'Google Routes API toll estimate';
        } else if (curr && convertToINR && Number.isFinite(rawToll)) {
          const conv = await convertToINR(rawToll, curr);
          if (conv?.amount !== null && conv?.amount !== undefined) {
            tollINR = conv.amount;
            tollSource = `Google Routes toll (${curr} converted to INR)`;
          }
        }
      }

      mapped.push({
        distanceKm,
        durationMinutes,
        highways,
        geometry,
        summary: route?.description ? String(route.description).trim() : (highways.length ? `Via ${highways.slice(0, 3).join(', ')}` : ''),
        tollINR,
        tollSource,
        source: 'Google Routes API',
      });
    }

    const result = { routes: mapped, reason: '' };
    if (mapped.length > 0) setCache(cacheKey, result, ROUTES_CACHE_TTL_MS);
    return result;
  } catch (error) {
    console.warn(`[GoogleRoutes] Drive lookup failed: ${String(error.message || 'failed').slice(0, 160)}`);
    return {
      routes: [],
      reason: error instanceof GoogleMapsError ? error.message : 'Road route calculation is temporarily unavailable.',
    };
  }
}

/**
 * Single primary road distance/duration lookup helper (replaces OSRM `estimateDrivingRoute`).
 */
async function estimateDrivingRoute(from, to) {
  const result = await computeDrivingRoutes(from, to, {
    alternatives: false,
    includeTolls: false,
    includePolyline: false,
  });
  const first = result.routes?.[0];
  if (!first || !Number.isFinite(first.distanceKm) || !Number.isFinite(first.durationMinutes)) {
    return null;
  }
  return {
    distanceKm: first.distanceKm,
    durationMinutes: first.durationMinutes,
    source: 'google_routes',
  };
}

function routeDateIsAvailable(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) return false;
  const days = (Date.parse(`${date}T00:00:00Z`) - Date.now()) / 86400000;
  return days >= -7 && days <= TRANSIT_MAX_LOOKAHEAD_DAYS;
}

/**
 * Computes Google Routes API public transit alternatives (`TRANSIT`).
 */
async function computeTransitRoutes(from, to, departureDate) {
  if (!from || !to || !isValidCoordinates(from.lat, from.lon) || !isValidCoordinates(to.lat, to.lon)) {
    return { routes: [], reason: '' };
  }
  const apiKey = getRoutesApiKey();
  if (!apiKey) {
    return { routes: [], reason: '' };
  }
  if (!routeDateIsAvailable(departureDate)) {
    return {
      routes: [],
      reason: 'Live public transit schedules are only available within 100 days of departure.',
    };
  }

  const cacheKey = `routes:transit:${Number(from.lat).toFixed(4)},${Number(from.lon).toFixed(4)}:${Number(to.lat).toFixed(4)},${Number(to.lon).toFixed(4)}:${departureDate}`;
  const cachedHit = getCache(cacheKey);
  if (cachedHit) return cachedHit;

  const body = {
    origin: { location: { latLng: { latitude: Number(from.lat), longitude: Number(from.lon) } } },
    destination: { location: { latLng: { latitude: Number(to.lat), longitude: Number(to.lon) } } },
    travelMode: 'TRANSIT',
    computeAlternativeRoutes: true,
    departureTime: `${departureDate}T09:00:00+05:30`,
    transitPreferences: { routingPreference: 'FEWER_TRANSFERS' },
  };

  try {
    const payload = await withInFlightDedupe(cacheKey, () =>
      googleMapsFetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
        method: 'POST',
        apiKey,
        fieldMask:
          'routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline,routes.legs.steps.travelMode,routes.legs.steps.duration,routes.legs.steps.transitDetails,routes.travelAdvisory.transitFare',
        serviceLabel: 'Google Routes Transit',
        statKey: 'routesComputeRequests',
        timeoutMs: 15000,
        retries: 1,
        body,
      })
    );
    const routes = Array.isArray(payload?.routes) ? payload.routes : [];
    const result = { routes, reason: '' };
    setCache(cacheKey, result, ROUTES_CACHE_TTL_MS);
    return result;
  } catch (error) {
    console.warn(`[GoogleRoutes] Transit lookup failed: ${String(error.message || 'failed').slice(0, 160)}`);
    return { routes: [], reason: 'Public transit schedules are currently unavailable for this route.' };
  }
}

module.exports = {
  parseDurationMinutes,
  decodePolyline,
  extractHighwaysFromGoogleRoute,
  estimateTravelRoutes,
  computeDrivingRoutes,
  estimateDrivingRoute,
  computeTransitRoutes,
  routeDateIsAvailable,
};

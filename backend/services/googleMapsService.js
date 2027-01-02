const DEFAULT_TIMEOUT_MS = 12000;
const MAX_CACHE_ENTRIES = 500;
const responseCache = new Map();
const inFlightRequests = new Map();

const requestStats = {
  placesTextSearchRequests: 0,
  placesNearbyRequests: 0,
  placesDetailsRequests: 0,
  placesPhotoRequests: 0,
  routesComputeRequests: 0,
  routesMatrixRequests: 0,
  cacheHits: 0,
};

class GoogleMapsError extends Error {
  constructor(message, statusCode = 503, code = 'GOOGLE_MAPS_ERROR') {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

function getServerMapsApiKey() {
  return (process.env.GOOGLE_MAPS_API_KEY || '').trim();
}

function getPlacesApiKey() {
  return (process.env.GOOGLE_PLACES_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '').trim();
}

function getRoutesApiKey() {
  return (process.env.GOOGLE_MAPS_API_KEY || process.env.GOOGLE_PLACES_API_KEY || '').trim();
}

function requirePlacesApiKey() {
  const key = getPlacesApiKey();
  if (!key) {
    throw new GoogleMapsError(
      'Google Maps Places service is not configured. Set GOOGLE_MAPS_API_KEY in the backend environment.',
      503,
      'GOOGLE_MAPS_UNCONFIGURED'
    );
  }
  return key;
}

function requireRoutesApiKey() {
  const key = getRoutesApiKey();
  if (!key) {
    throw new GoogleMapsError(
      'Google Routes service is not configured. Set GOOGLE_MAPS_API_KEY in the backend environment.',
      503,
      'GOOGLE_ROUTES_UNCONFIGURED'
    );
  }
  return key;
}

function isValidCoordinates(lat, lon) {
  const numLat = Number(lat);
  const numLon = Number(lon);
  return (
    Number.isFinite(numLat) &&
    Number.isFinite(numLon) &&
    numLat >= -90 &&
    numLat <= 90 &&
    numLon >= -180 &&
    numLon <= 180 &&
    !(numLat === 0 && numLon === 0)
  );
}

function haversineKm(from, to) {
  const radians = (degrees) => (degrees * Math.PI) / 180;
  const dLat = radians(Number(to.lat) - Number(from.lat));
  const dLon = radians(Number(to.lon) - Number(from.lon));
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(Number(from.lat))) *
      Math.cos(radians(Number(to.lat))) *
      Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function normalizeCountryCode(value) {
  const raw = String(value || '').trim().toLowerCase();
  return /^[a-z]{2}$/.test(raw) ? raw : '';
}

function normalizeCountryName(value) {
  return String(value || '').trim().toLowerCase();
}

function getCache(key) {
  const hit = responseCache.get(key);
  if (!hit) return null;
  if (hit.expiresAt <= Date.now()) {
    responseCache.delete(key);
    return null;
  }
  requestStats.cacheHits += 1;
  return hit.value;
}

function setCache(key, value, ttlMs = 30 * 60 * 1000) {
  if (responseCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = responseCache.keys().next().value;
    if (oldestKey !== undefined) responseCache.delete(oldestKey);
  }
  responseCache.set(key, { value, expiresAt: Date.now() + ttlMs });
  return value;
}

async function withInFlightDedupe(key, task) {
  const existing = inFlightRequests.get(key);
  if (existing) return existing;
  const promise = (async () => task())();
  inFlightRequests.set(key, promise);
  try {
    return await promise;
  } finally {
    if (inFlightRequests.get(key) === promise) {
      inFlightRequests.delete(key);
    }
  }
}

function isRetryableStatus(status) {
  return status === 429 || status === 500 || status === 502 || status === 503 || status === 504;
}

function mapGoogleHttpError(status, detail = '', serviceLabel = 'Google Maps') {
  const cleanDetail = String(detail || '').replace(/\s+/g, ' ').slice(0, 220);
  if (status === 429 || /RESOURCE_EXHAUSTED|quota|rate limit/i.test(cleanDetail)) {
    return new GoogleMapsError(
      `${serviceLabel} quota or rate limit exceeded. Please wait a moment and try again.`,
      503,
      'GOOGLE_MAPS_RATE_LIMIT'
    );
  }
  if (status === 401 || status === 403 || /API[_ ]KEY|PERMISSION_DENIED|billing/i.test(cleanDetail)) {
    return new GoogleMapsError(
      `${serviceLabel} authentication or billing check failed. Verify your Google Maps API key and enabled APIs.`,
      502,
      'GOOGLE_MAPS_AUTH_ERROR'
    );
  }
  if (status === 400) {
    return new GoogleMapsError(
      `${serviceLabel} rejected the location query. Please check the destination details.`,
      422,
      'GOOGLE_MAPS_BAD_REQUEST'
    );
  }
  return new GoogleMapsError(
    `${serviceLabel} is temporarily unavailable (HTTP ${status}). Please try again shortly.`,
    503,
    'GOOGLE_MAPS_UNAVAILABLE'
  );
}

/**
 * Executes an HTTP JSON request against Google Maps Platform APIs with timeout & bounded retry.
 * Never logs or exposes API keys in error messages.
 */
async function googleMapsFetch(
  url,
  {
    method = 'POST',
    apiKey,
    fieldMask = '',
    body,
    headers = {},
    timeoutMs = DEFAULT_TIMEOUT_MS,
    retries = 1,
    serviceLabel = 'Google Maps',
    statKey = '',
  } = {}
) {
  if (!apiKey) {
    throw new GoogleMapsError(
      `${serviceLabel} API key is missing in backend configuration.`,
      503,
      'GOOGLE_MAPS_UNCONFIGURED'
    );
  }

  let lastError;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    if (statKey && Object.prototype.hasOwnProperty.call(requestStats, statKey)) {
      requestStats[statKey] += 1;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const requestHeaders = {
        Accept: 'application/json',
        'X-Goog-Api-Key': apiKey,
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(fieldMask ? { 'X-Goog-FieldMask': fieldMask } : {}),
        ...headers,
      };

      const response = await fetch(url, {
        method,
        headers: requestHeaders,
        body: body !== undefined ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
        signal: controller.signal,
      });

      const rawText = await response.text();
      let payload = null;
      try {
        payload = rawText ? JSON.parse(rawText) : null;
      } catch {
        payload = null;
      }

      if (!response.ok) {
        const message = payload?.error?.message || payload?.[0]?.error?.message || '';
        const err = mapGoogleHttpError(response.status, message, serviceLabel);
        err.httpStatus = response.status;
        if (attempt < retries && isRetryableStatus(response.status)) {
          lastError = err;
          await new Promise((resolve) => setTimeout(resolve, 350 * (attempt + 1)));
          continue;
        }
        throw err;
      }

      if (!payload && rawText) {
        throw new GoogleMapsError(`${serviceLabel} returned an unreadable response.`, 502, 'GOOGLE_MAPS_INVALID_JSON');
      }

      return payload;
    } catch (error) {
      if (error instanceof GoogleMapsError) {
        throw error;
      }
      if (error?.name === 'AbortError') {
        lastError = new GoogleMapsError(`${serviceLabel} timed out. Please try again.`, 504, 'GOOGLE_MAPS_TIMEOUT');
        if (attempt < retries) {
          await new Promise((resolve) => setTimeout(resolve, 300 * (attempt + 1)));
          continue;
        }
        throw lastError;
      }
      lastError = new GoogleMapsError(`${serviceLabel} could not be reached. Please try again.`, 503, 'GOOGLE_MAPS_NETWORK');
      if (attempt < retries) {
        await new Promise((resolve) => setTimeout(resolve, 300 * (attempt + 1)));
        continue;
      }
      throw lastError;
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError || new GoogleMapsError(`${serviceLabel} request failed.`, 503);
}

function getRequestStats() {
  return { ...requestStats };
}

function resetGoogleMapsState() {
  responseCache.clear();
  inFlightRequests.clear();
  Object.keys(requestStats).forEach((key) => {
    requestStats[key] = 0;
  });
}

module.exports = {
  GoogleMapsError,
  getServerMapsApiKey,
  getPlacesApiKey,
  getRoutesApiKey,
  requirePlacesApiKey,
  requireRoutesApiKey,
  isValidCoordinates,
  haversineKm,
  normalizeCountryCode,
  normalizeCountryName,
  getCache,
  setCache,
  withInFlightDedupe,
  googleMapsFetch,
  getRequestStats,
  resetGoogleMapsState,
};

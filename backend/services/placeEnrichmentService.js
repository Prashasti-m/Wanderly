/**
 * Optional external enrichment for curated Indian tourist destinations.
 *
 * Provider order (strictly backend-only; zero API keys ever leave the server):
 *   1. Google Places API (New) Text Search (when GOOGLE_PLACES_API_KEY or GOOGLE_MAPS_API_KEY is set)
 *   2. OpenTripMap (when OPENTRIPMAP_API_KEY is set)
 *   3. Geoapify Geocoding fallback (when GEOAPIFY_API_KEY is set)
 *   4. Original curated record from indiaDestinations.js (always preserved)
 *
 * Cost & Google Maps Platform Terms Compliance:
 * - GOOGLE_PLACES_INCLUDE_RATINGS defaults to FALSE (avoids Enterprise SKU billing & prohibited storage).
 * - GOOGLE_PLACES_INCLUDE_PHOTOS defaults to FALSE (avoids Photo SKU billing & prohibited storage).
 * - ONLY `googlePlaceId` (permitted indefinitely by Google Maps Platform Terms) is cached
 *   persistently or persisted into MongoDB.
 * - Google names, formatted addresses, coordinates, ratings, review counts, googleMapsUri,
 *   and photos are NEVER cached persistently or saved to MongoDB — they are used strictly
 *   in-memory during the single request for verification and discarded afterward.
 * - Curated real-world coordinates and addresses from indiaDestinations.js remain intact.
 * - Never overrides popularityScore, mustVisit, categories, city, or destination name.
 */

const GEOAPIFY_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const NO_MATCH_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const ERROR_COOLDOWN_TTL_MS = 5 * 60 * 1000;
const AUTH_ERROR_COOLDOWN_TTL_MS = 60 * 60 * 1000;
const ENRICH_TIMEOUT_MS = 4500;
const ENRICH_MAX_RETRIES = 1;
const ENRICH_RETRY_BASE_MS = 300;
const MAX_ENRICHED_COORD_DRIFT_KM = 25;
const GOOGLE_LOCATION_BIAS_RADIUS_METERS = 30000;

// Permitted indefinite cache for Google Place IDs only (zero prohibited Google Maps Content stored).
const placeIdCache = new Map();
// Transient negative cache (no Google data stored) to avoid repeatedly billing unmatched names.
const noMatchCache = new Map();
// Transient cache for non-Google providers (Geoapify / OpenTripMap).
const fallbackCache = new Map();
// In-flight deduplication prevents concurrent requests from double-billing the same destination.
const enrichmentInFlight = new Map();

// Lifetime request counters (no keys, URLs, or personal data).
const requestStats = {
  googleTextSearchRequests: 0,
  googlePhotoRequests: 0,
  googleCacheHits: 0,
  googleNoMatchCacheHits: 0,
  geoapifyRequests: 0,
  openTripMapRequests: 0,
};

const NOISE_ADDRESS_PATTERN = /\b(high school|school|guesthouse|guest house|homestay|hostel|rooms|lodge|apartment|clinic|hospital)\b/i;

const REJECTED_GOOGLE_TYPES = new Set([
  'hotel',
  'motel',
  'lodging',
  'guest_house',
  'hostel',
  'bed_and_breakfast',
  'resort_hotel',
  'extended_stay_hotel',
  'inn',
  'private_guest_room',
  'real_estate_agency',
  'travel_agency',
  'tour_agency',
  'bank',
  'atm',
  'hospital',
  'clinic',
  'medical_lab',
  'doctor',
  'dentist',
  'pharmacy',
  'school',
  'primary_school',
  'secondary_school',
  'university',
  'gas_station',
  'car_rental',
  'car_repair',
  'car_dealer',
  'supermarket',
  'grocery_store',
  'apartment_building',
  'housing_complex',
  'insurance_agency',
  'lawyer',
  'accounting',
]);

const REJECTED_ATTRACTION_DINING_TYPES = new Set([
  'restaurant',
  'cafe',
  'bar',
  'pub',
  'fast_food_restaurant',
  'bakery',
  'coffee_shop',
  'night_club',
]);

const REJECTED_NON_SHOPPING_STORE_TYPES = new Set([
  'store',
  'shopping_mall',
  'clothing_store',
  'electronics_store',
  'furniture_store',
  'jewelry_store',
  'shoe_store',
]);

const GENERIC_NAME_TOKENS = new Set([
  'the', 'and', 'of', 'in', 'at', 'to', 'for', 'near', 'by', 'on',
  'india', 'state', 'tour', 'trip', 'view', 'viewpoint', 'point',
  'old', 'new', 'great', 'east', 'west', 'north', 'south',
]);

const STATE_NAME_ALIASES = {
  delhi: ['delhi', 'nct of delhi', 'new delhi'],
  odisha: ['odisha', 'orissa'],
  puducherry: ['puducherry', 'pondicherry'],
  'jammu and kashmir': ['jammu and kashmir', 'jammu kashmir'],
  'andaman and nicobar islands': ['andaman and nicobar islands', 'andaman and nicobar'],
  'dadra and nagar haveli and daman and diu': [
    'dadra and nagar haveli and daman and diu',
    'daman and diu',
    'dadra and nagar haveli',
  ],
  uttarakhand: ['uttarakhand', 'uttaranchal'],
};

function haversineKm(lat1, lon1, lat2, lon2) {
  const rad = (deg) => deg * Math.PI / 180;
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function normalizeText(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function primaryPlaceQuery(name = '') {
  return String(name || '')
    .replace(/\([^)]*\)/g, ' ')
    .split(/\s*(?:&|\/|–|-|,)\s*/)[0]
    .replace(/\s+/g, ' ')
    .trim() || String(name || '').trim();
}

function isWithinCuratedBounds(place, lat, lon) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return false;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return false;
  if (!Number.isFinite(Number(place.lat)) || !Number.isFinite(Number(place.lon))) return true;
  return haversineKm(Number(place.lat), Number(place.lon), lat, lon) <= MAX_ENRICHED_COORD_DRIFT_KM;
}

function isShoppingOrMarketPlace(place) {
  const cats = Array.isArray(place.categories) ? place.categories.map((c) => String(c).toLowerCase()) : [];
  if (cats.some((c) => c.includes('shopping'))) return true;
  return /\b(bazaar|bazar|market|plaza|mall|crafts|handloom|shilparamam|village|marg|chowk)\b/i.test(place.name || '');
}

function matchesExpectedCountry(candidate) {
  const components = Array.isArray(candidate.addressComponents) ? candidate.addressComponents : [];
  if (components.length > 0) {
    const country = components.find((c) => Array.isArray(c.types) && c.types.includes('country'));
    if (country) {
      const shortCode = String(country.shortText || '').toUpperCase();
      const longName = normalizeText(country.longText);
      return shortCode === 'IN' || longName === 'india';
    }
  }
  const formatted = normalizeText(candidate.formattedAddress);
  return !formatted || /\bindia\b/.test(formatted);
}

function matchesExpectedState(candidate, expectedRegionName) {
  if (!expectedRegionName) return true;
  const normExpected = normalizeText(expectedRegionName);
  const accepted = STATE_NAME_ALIASES[normExpected] || [normExpected];

  const components = Array.isArray(candidate.addressComponents) ? candidate.addressComponents : [];
  const admin1 = components.find((c) => Array.isArray(c.types) && c.types.includes('administrative_area_level_1'));
  if (admin1) {
    const longNorm = normalizeText(admin1.longText);
    const shortNorm = normalizeText(admin1.shortText);
    return accepted.some((alias) => longNorm === alias || longNorm.includes(alias) || shortNorm === alias);
  }

  const formatted = normalizeText(candidate.formattedAddress);
  if (!formatted) return true;
  return accepted.some((alias) => formatted.includes(alias));
}

function hasRejectedBusinessType(candidate, place) {
  const types = new Set([
    ...(Array.isArray(candidate.types) ? candidate.types : []),
    ...(candidate.primaryType ? [candidate.primaryType] : []),
  ].map((t) => String(t || '').toLowerCase()));

  if (types.size === 0) return false;

  for (const t of types) {
    if (REJECTED_GOOGLE_TYPES.has(t)) return true;
  }

  const isShopping = isShoppingOrMarketPlace(place);
  if (place.kind !== 'food') {
    const primary = String(candidate.primaryType || '').toLowerCase();
    if (REJECTED_ATTRACTION_DINING_TYPES.has(primary)) return true;
    if (!isShopping && REJECTED_NON_SHOPPING_STORE_TYPES.has(primary)) return true;
  }

  return false;
}

function nameMatchScore(placeName, candidateName) {
  const fullNorm = normalizeText(placeName);
  const primaryNorm = normalizeText(primaryPlaceQuery(placeName));
  const candNorm = normalizeText(candidateName);
  if (!candNorm) return 0;
  if (candNorm === fullNorm || candNorm === primaryNorm) return 10;
  if (primaryNorm.length >= 4 && (candNorm.includes(primaryNorm) || primaryNorm.includes(candNorm))) return 8;

  const targetTokens = primaryNorm
    .split(' ')
    .filter((t) => t.length >= 3 && !GENERIC_NAME_TOKENS.has(t));
  const candTokens = new Set(candNorm.split(' ').filter((t) => t.length >= 2));

  if (targetTokens.length === 0) return 0;
  const matched = targetTokens.filter((t) => candTokens.has(t)).length;
  const ratio = matched / targetTokens.length;
  if (matched === 0) return 0;
  if (ratio >= 0.6) return 6 + Math.round(ratio * 2);
  if (matched >= 1 && targetTokens.length <= 2) return 4;
  return 0;
}

/**
 * Selects the single best verified Google Places result for a curated destination.
 * Rejects wrong countries, wrong states, unrelated businesses, and >25km drift.
 */
function selectBestGooglePlaceMatch(candidates, place, expectedRegionName = '') {
  if (!Array.isArray(candidates) || candidates.length === 0) return null;

  let best = null;
  let bestScore = 0;

  for (const candidate of candidates) {
    if (!candidate || typeof candidate !== 'object') continue;
    const lat = Number(candidate.location?.latitude);
    const lon = Number(candidate.location?.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    if (!isWithinCuratedBounds(place, lat, lon)) continue;
    if (!matchesExpectedCountry(candidate)) continue;
    if (!matchesExpectedState(candidate, expectedRegionName)) continue;
    if (hasRejectedBusinessType(candidate, place)) continue;

    const displayName = candidate.displayName?.text || '';
    const match = nameMatchScore(place.name, displayName);
    if (match < 4) continue;

    const distKm = haversineKm(Number(place.lat), Number(place.lon), lat, lon);
    const proximityBonus = Math.max(0, 2 - distKm / 12);
    const score = match + proximityBonus;
    if (score > bestScore) {
      bestScore = score;
      best = { candidate, lat, lon, displayName };
    }
  }

  return best;
}

function getTimedCache(map, key) {
  const hit = map.get(key);
  if (!hit || hit.expiresAt <= Date.now()) {
    if (hit) map.delete(key);
    return null;
  }
  return hit.value;
}

function setTimedCache(map, key, value, ttlMs) {
  map.set(key, { value, expiresAt: Date.now() + ttlMs });
  return value;
}

function isRetryableStatus(status) {
  return status === 429 || status === 500 || status === 502 || status === 503 || status === 504;
}

async function fetchJsonSafe(url, options = {}, { retries = ENRICH_MAX_RETRIES, onAttempt, onFailure } = {}) {
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    if (typeof onAttempt === 'function') onAttempt();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ENRICH_TIMEOUT_MS);
    try {
      const response = await fetch(url, { ...options, signal: controller.signal });
      if (!response.ok) {
        if (attempt < retries && isRetryableStatus(response.status)) {
          await new Promise((resolve) => setTimeout(resolve, ENRICH_RETRY_BASE_MS * (attempt + 1)));
          continue;
        }
        if (typeof onFailure === 'function') onFailure({ status: response.status, kind: 'http' });
        return null;
      }
      return await response.json().catch(() => null);
    } catch (error) {
      if (attempt < retries) {
        await new Promise((resolve) => setTimeout(resolve, ENRICH_RETRY_BASE_MS * (attempt + 1)));
        continue;
      }
      if (typeof onFailure === 'function') {
        onFailure({ status: 0, kind: error?.name === 'AbortError' ? 'timeout' : 'network' });
      }
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

async function resolveGooglePhotoUri(photoName, apiKey) {
  if (!photoName || !/^places\/[^/]+\/photos\/[^/]+$/.test(photoName)) return '';
  const url = `https://places.googleapis.com/v1/${photoName}/media?maxWidthPx=900&skipHttpRedirect=true`;
  const payload = await fetchJsonSafe(
    url,
    { method: 'GET', headers: { 'X-Goog-Api-Key': apiKey } },
    {
      retries: 0,
      onAttempt: () => { requestStats.googlePhotoRequests += 1; },
    }
  );
  const uri = typeof payload?.photoUri === 'string' ? payload.photoUri.trim() : '';
  // Guard: never return a URL that leaks an API key query param.
  if (!uri || !uri.startsWith('https://') || /[?&]key=/i.test(uri)) return '';
  return uri;
}

/**
 * Builds the minimal Google Places API (New) field mask.
 * Ratings and photos default to FALSE to minimize API billing and stay terms-compliant.
 */
function buildGoogleFieldMask({
  includeRatings = process.env.GOOGLE_PLACES_INCLUDE_RATINGS === 'true',
  includePhotos = process.env.GOOGLE_PLACES_INCLUDE_PHOTOS === 'true',
} = {}) {
  const fields = [
    'places.id',
    'places.displayName',
    'places.formattedAddress',
    'places.addressComponents',
    'places.location',
    'places.types',
    'places.primaryType',
  ];
  if (includeRatings) {
    fields.push('places.rating', 'places.userRatingCount');
  }
  if (includePhotos) {
    fields.push('places.photos');
  }
  return fields.join(',');
}

async function verifyViaGooglePlaces(place, apiKey, { regionName = '' } = {}) {
  const includeRatings = process.env.GOOGLE_PLACES_INCLUDE_RATINGS === 'true';
  const includePhotos = process.env.GOOGLE_PLACES_INCLUDE_PHOTOS === 'true';
  const queryName = primaryPlaceQuery(place.name);
  const textQuery = [queryName, place.city, regionName, 'India']
    .filter(Boolean)
    .filter((item, idx, arr) => arr.findIndex((other) => other.toLowerCase() === item.toLowerCase()) === idx)
    .join(', ');

  const body = {
    textQuery,
    regionCode: 'IN',
    maxResultCount: 3,
  };
  if (Number.isFinite(Number(place.lat)) && Number.isFinite(Number(place.lon))) {
    body.locationBias = {
      circle: {
        center: { latitude: Number(place.lat), longitude: Number(place.lon) },
        radius: GOOGLE_LOCATION_BIAS_RADIUS_METERS,
      },
    };
  }

  let failure = null;
  const payload = await fetchJsonSafe(
    'https://places.googleapis.com/v1/places:searchText',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': buildGoogleFieldMask({ includeRatings, includePhotos }),
      },
      body: JSON.stringify(body),
    },
    {
      onAttempt: () => { requestStats.googleTextSearchRequests += 1; },
      onFailure: (info) => { failure = info; },
    }
  );

  if (failure) {
    const ttlMs = failure.status === 400 || failure.status === 401 || failure.status === 403
      ? AUTH_ERROR_COOLDOWN_TTL_MS
      : ERROR_COOLDOWN_TTL_MS;
    return { error: true, ttlMs };
  }

  const match = selectBestGooglePlaceMatch(payload?.places, place, regionName);
  if (!match) return null;

  const { candidate } = match;
  const googlePlaceId = typeof candidate.id === 'string' ? candidate.id.trim() : '';
  if (!googlePlaceId) return null;

  // Persist/cache ONLY the Place ID indefinitely (Google Maps Platform Terms compliant).
  placeIdCache.set(place.id, googlePlaceId);

  // Ephemeral live-only fields (only requested when explicitly opted in via env flags;
  // NEVER cached persistently or saved to MongoDB).
  const transient = {};
  if (includeRatings && Number.isFinite(Number(candidate.rating))) {
    transient.rating = Number(candidate.rating);
  }
  if (includeRatings && Number.isFinite(Number(candidate.userRatingCount))) {
    transient.userRatingCount = Number(candidate.userRatingCount);
  }
  if (includePhotos && candidate.photos?.[0]?.name) {
    const uri = await resolveGooglePhotoUri(candidate.photos[0].name, apiKey);
    if (uri) transient.image = uri;
  }

  return {
    provider: 'google_places',
    googlePlaceId,
    // Keep transient live fields separate so callers never persist prohibited Google content.
    transient,
  };
}

async function enrichViaOpenTripMap(place, apiKey) {
  const searchUrl = new URL('https://api.opentripmap.com/0.1/en/places/autosuggest');
  searchUrl.searchParams.set('name', primaryPlaceQuery(place.name));
  searchUrl.searchParams.set('lon', String(place.lon));
  searchUrl.searchParams.set('lat', String(place.lat));
  searchUrl.searchParams.set('radius', '50000');
  searchUrl.searchParams.set('limit', '1');
  searchUrl.searchParams.set('apikey', apiKey);

  const list = await fetchJsonSafe(searchUrl.toString(), {}, {
    onAttempt: () => { requestStats.openTripMapRequests += 1; },
  });
  const xid = list?.features?.[0]?.properties?.xid;
  if (!xid) return null;

  const detailUrl = new URL(`https://api.opentripmap.com/0.1/en/places/xid/${encodeURIComponent(xid)}`);
  detailUrl.searchParams.set('apikey', apiKey);
  const details = await fetchJsonSafe(detailUrl.toString(), {}, {
    onAttempt: () => { requestStats.openTripMapRequests += 1; },
  });
  if (!details) return null;

  return {
    provider: 'opentripmap',
    image: details.preview?.source || '',
    description: details.wikipedia_extracts?.text
      ? String(details.wikipedia_extracts.text).slice(0, 320)
      : '',
  };
}

async function enrichViaGeoapify(place, apiKey) {
  const url = new URL('https://api.geoapify.com/v1/geocode/search');
  const queryName = primaryPlaceQuery(place.name);
  url.searchParams.set('text', `${queryName}, ${place.location}`);
  url.searchParams.set('filter', 'countrycode:in');
  if (Number.isFinite(Number(place.lat)) && Number.isFinite(Number(place.lon))) {
    url.searchParams.set('bias', `proximity:${Number(place.lon)},${Number(place.lat)}`);
  }
  url.searchParams.set('limit', '1');
  url.searchParams.set('apiKey', apiKey);

  const payload = await fetchJsonSafe(url.toString(), {}, {
    onAttempt: () => { requestStats.geoapifyRequests += 1; },
  });
  const feature = payload?.features?.[0];
  if (!feature?.properties) return null;
  const props = feature.properties;
  const lat = Number.isFinite(Number(props.lat)) ? Number(props.lat) : null;
  const lon = Number.isFinite(Number(props.lon)) ? Number(props.lon) : null;
  if (lat == null || lon == null || !isWithinCuratedBounds(place, lat, lon)) {
    return null;
  }

  const formattedAddress = String(props.formatted || '').trim();
  return {
    provider: 'geoapify',
    address: formattedAddress && !NOISE_ADDRESS_PATTERN.test(formattedAddress) ? formattedAddress : '',
    lat,
    lon,
  };
}

function getConfiguredProviders() {
  return {
    openTripMapKey: (process.env.OPENTRIPMAP_API_KEY || '').trim(),
    geoapifyKey: (process.env.GEOAPIFY_API_KEY || '').trim(),
    googlePlacesKey: (process.env.GOOGLE_PLACES_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '').trim(),
  };
}

async function enrichSinglePlace(place, providers, { regionName = '' } = {}) {
  const cacheKey = `${regionName.toLowerCase()}:${place.id}`;

  // 1. Check permitted indefinite Google Place ID cache (avoids repeated Google billing).
  //    Also return early if caller did not opt in to live ratings/photos.
  const wantLiveGoogleExtras =
    process.env.GOOGLE_PLACES_INCLUDE_RATINGS === 'true' ||
    process.env.GOOGLE_PLACES_INCLUDE_PHOTOS === 'true';
  if (providers.googlePlacesKey && !wantLiveGoogleExtras && placeIdCache.has(place.id)) {
    requestStats.googleCacheHits += 1;
    return {
      ...place,
      googlePlaceId: placeIdCache.get(place.id),
      enrichmentProvider: 'google_places',
    };
  }

  // 2. Check fallback cache (Geoapify / OpenTripMap) when Google isn't configured or previously unmatched.
  const cachedFallback = getTimedCache(fallbackCache, cacheKey);
  const googleRecentlyUnmatched = Boolean(getTimedCache(noMatchCache, cacheKey));
  if (providers.googlePlacesKey && googleRecentlyUnmatched && !wantLiveGoogleExtras) {
    requestStats.googleNoMatchCacheHits += 1;
    return cachedFallback ? { ...place, ...cachedFallback } : place;
  }
  if (!providers.googlePlacesKey && cachedFallback) {
    return { ...place, ...cachedFallback };
  }

  // 3. Deduplicate concurrent calls for the same destination.
  if (enrichmentInFlight.has(cacheKey)) {
    const result = await enrichmentInFlight.get(cacheKey);
    return result ? { ...place, ...result } : place;
  }

  const work = (async () => {
    if (providers.googlePlacesKey && (!googleRecentlyUnmatched || wantLiveGoogleExtras)) {
      const verified = await verifyViaGooglePlaces(place, providers.googlePlacesKey, { regionName });
      if (verified && !verified.error) {
        // Store ONLY googlePlaceId in the returned persistent-safe patch; never overwrite
        // curated coordinates, addresses, names, popularity scores, or mustVisit flags.
        return {
          googlePlaceId: verified.googlePlaceId,
          enrichmentProvider: 'google_places',
          ...(verified.transient?.image ? { liveGoogleImage: verified.transient.image } : {}),
          ...(Number.isFinite(verified.transient?.rating) ? { liveGoogleRating: verified.transient.rating } : {}),
          ...(Number.isFinite(verified.transient?.userRatingCount) ? { liveGoogleReviewCount: verified.transient.userRatingCount } : {}),
        };
      }
      // Transient HTTP/timeout failures get a short cooldown; auth failures get 1h;
      // true unmatched results keep the 6h negative cache to avoid repeat billing.
      const cooldownMs = verified?.error ? verified.ttlMs : NO_MATCH_CACHE_TTL_MS;
      setTimedCache(noMatchCache, cacheKey, true, cooldownMs);
    }

    // Fallback providers (OpenTripMap / Geoapify) keep working when Google is disabled or unmatched.
    let extra = null;
    if (providers.openTripMapKey) {
      extra = await enrichViaOpenTripMap(place, providers.openTripMapKey);
    }
    if (!extra && providers.geoapifyKey) {
      extra = await enrichViaGeoapify(place, providers.geoapifyKey);
    }
    if (!extra) return null;

    const patch = { enrichmentProvider: extra.provider };
    if (extra.image) patch.image = extra.image;
    if (extra.description && !place.description) patch.description = extra.description;
    if (extra.lat != null && extra.lon != null && isWithinCuratedBounds(place, extra.lat, extra.lon)) {
      patch.lat = extra.lat;
      patch.lon = extra.lon;
      if (extra.address) patch.address = extra.address;
    }
    setTimedCache(fallbackCache, cacheKey, patch, GEOAPIFY_CACHE_TTL_MS);
    return patch;
  })();

  enrichmentInFlight.set(cacheKey, work);
  try {
    const patch = await work;
    return patch ? { ...place, ...patch } : place;
  } finally {
    if (enrichmentInFlight.get(cacheKey) === work) {
      enrichmentInFlight.delete(cacheKey);
    }
  }
}

/**
 * Enriches curated places with Google Place ID verification (or OpenTripMap/Geoapify fallback).
 * Logs request counts per batch without exposing API keys, URLs, or personal data.
 */
async function enrichPlacesCollection(places = [], { maxItems = 14, regionName = '' } = {}) {
  const providers = getConfiguredProviders();
  if (!providers.openTripMapKey && !providers.geoapifyKey && !providers.googlePlacesKey) {
    return places;
  }
  if (!Array.isArray(places) || places.length === 0) return places;

  const before = { ...requestStats };
  const head = places.slice(0, maxItems);
  const tail = places.slice(maxItems);
  const enrichedHead = await Promise.all(
    head.map((place) => enrichSinglePlace(place, providers, { regionName }))
  );

  const delta = {
    googleTextSearch: requestStats.googleTextSearchRequests - before.googleTextSearchRequests,
    googlePhoto: requestStats.googlePhotoRequests - before.googlePhotoRequests,
    googleCacheHits: requestStats.googleCacheHits - before.googleCacheHits,
    geoapify: requestStats.geoapifyRequests - before.geoapifyRequests,
    openTripMap: requestStats.openTripMapRequests - before.openTripMapRequests,
  };
  if (delta.googleTextSearch || delta.googlePhoto || delta.googleCacheHits || delta.geoapify || delta.openTripMap) {
    console.info(
      `[Place enrichment] region=${regionName || 'unknown'} googleTextSearch=${delta.googleTextSearch} googlePhoto=${delta.googlePhoto} googleCacheHits=${delta.googleCacheHits} geoapify=${delta.geoapify} openTripMap=${delta.openTripMap}`
    );
  }

  return [...enrichedHead, ...tail];
}

function getEnrichmentStats() {
  return { ...requestStats, cachedPlaceIds: placeIdCache.size };
}

module.exports = {
  enrichPlacesCollection,
  getEnrichmentStats,
  _testOnly: {
    getConfiguredProviders,
    primaryPlaceQuery,
    isWithinCuratedBounds,
    buildGoogleFieldMask,
    selectBestGooglePlaceMatch,
    matchesExpectedCountry,
    matchesExpectedState,
    hasRejectedBusinessType,
    resetCache() {
      placeIdCache.clear();
      noMatchCache.clear();
      fallbackCache.clear();
      enrichmentInFlight.clear();
    },
    resetStats() {
      requestStats.googleTextSearchRequests = 0;
      requestStats.googlePhotoRequests = 0;
      requestStats.googleCacheHits = 0;
      requestStats.googleNoMatchCacheHits = 0;
      requestStats.geoapifyRequests = 0;
      requestStats.openTripMapRequests = 0;
    },
  },
};

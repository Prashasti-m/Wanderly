const { parseOpeningHours } = require('../utils/openingHours');
const {
  resolveIndianStateRegion,
  buildCuratedStateResearch,
} = require('../data/indiaDestinations');
const { enrichPlacesCollection } = require('./placeEnrichmentService');

const CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const researchCache = new Map();
const researchInFlight = new Map();
const geocodeInFlight = new Map();
let lastGeocodeAt = 0;
let overpassQueue = Promise.resolve();
let geocodeQueue = Promise.resolve();

const PRIVATE_COFFEE_OVERPASS = 'https://overpass.private.coffee/api/interpreter';
const OVERPASS_API_DE = 'https://overpass-api.de/api/interpreter';
const REGIONAL_OVERPASS = {
  europe: 'https://ovp.dresel.systems/api/interpreter',
  northAmerica: 'https://ovp.dresel.systems/api-na/interpreter',
  centralAmerica: 'https://ovp.dresel.systems/api-ca/interpreter',
  southAmerica: 'https://ovp.dresel.systems/api-sa/interpreter',
  asia: 'https://ovp.dresel.systems/api-as/interpreter',
  africa: 'https://ovp.dresel.systems/api-af/interpreter',
  oceania: 'https://ovp.dresel.systems/api-oc/interpreter',
};
const FOOD_AMENITY_TAGS = new Set(['restaurant', 'cafe', 'fast_food', 'food_court', 'pub', 'bar']);
const ATTRACTION_TAGS = new Set([
  'attraction', 'museum', 'artwork', 'zoo', 'theme_park', 'viewpoint', 'gallery',
  'monument', 'memorial', 'castle', 'archaeological_site', 'fort', 'ruins', 'palace',
  'park', 'garden', 'nature_reserve', 'beach', 'peak', 'waterfall', 'valley', 'cliff',
  'spring', 'cave_entrance', 'heritage',
]);
const NOMINATIM_ATTRACTION_TYPES = new Set([...ATTRACTION_TAGS, 'national_park']);

class ResearchError extends Error {
  constructor(message, statusCode = 503) {
    super(message);
    this.statusCode = statusCode;
    this.code = 'ITINERARY_RESEARCH_ERROR';
  }
}

function cached(key) {
  const hit = researchCache.get(key);
  if (!hit || hit.expiresAt <= Date.now()) return null;
  return hit.value;
}

function cache(key, value) {
  researchCache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
  return value;
}

function isValidCoordinates(lat, lon) {
  const numeric = (value) => (typeof value === 'number' || (typeof value === 'string' && value.trim() !== '')) && Number.isFinite(Number(value));
  return numeric(lat) && numeric(lon) &&
    Number(lat) >= -90 && Number(lat) <= 90 && Number(lon) >= -180 && Number(lon) <= 180;
}

function distanceKm(from, to) {
  const radians = (degrees) => degrees * Math.PI / 180;
  const dLat = radians(to.lat - from.lat);
  const dLon = radians(to.lon - from.lon);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(radians(from.lat)) * Math.cos(radians(to.lat)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function normalizeCountryCode(value) {
  const code = String(value || '').trim();
  return /^[a-z]{2}$/i.test(code) ? code.toLowerCase() : '';
}

function normalizeCountryName(value) {
  return String(value || '').normalize('NFKC').trim().toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ');
}

function regionalOverpassEndpoint(point) {
  const { lat, lon } = point;
  if (lat >= 35 && lat <= 72 && lon >= -25 && lon <= 45) return REGIONAL_OVERPASS.europe;
  if (lat >= -35 && lat < 35 && lon >= -20 && lon <= 45) return REGIONAL_OVERPASS.africa;
  if (lat >= -60 && lat <= 15 && lon >= -82 && lon <= -30) return REGIONAL_OVERPASS.southAmerica;
  if (lat >= 5 && lat <= 40 && lon >= -120 && lon <= -55) return REGIONAL_OVERPASS.centralAmerica;
  if (lat >= 0 && lat <= 85 && lon >= -180 && lon <= -50) return REGIONAL_OVERPASS.northAmerica;
  if (lat < -10 && lat >= -50 && lon >= 110 && lon <= 180) return REGIONAL_OVERPASS.oceania;
  if (lat >= -10 && lat <= 80 && lon >= 45 && lon <= 180) return REGIONAL_OVERPASS.asia;
  if (lat < 0 && lon > 90 && lon <= 180) return REGIONAL_OVERPASS.oceania;
  return PRIVATE_COFFEE_OVERPASS;
}

async function withOverpassSlot(task) {
  const previous = overpassQueue;
  let release;
  overpassQueue = new Promise((resolve) => { release = resolve; });
  await previous;
  try {
    return await task();
  } finally {
    release();
  }
}

async function withGeocodeSlot(task) {
  const previous = geocodeQueue;
  let release;
  geocodeQueue = new Promise((resolve) => { release = resolve; });
  await previous;
  try {
    const configuredInterval = Number(process.env.OSM_NOMINATIM_MIN_INTERVAL_MS);
    const minIntervalMs = Number.isFinite(configuredInterval) ? Math.max(0, configuredInterval) : 1100;
    const waitMs = Math.max(0, minIntervalMs - (Date.now() - lastGeocodeAt));
    if (waitMs) await new Promise((resolve) => setTimeout(resolve, waitMs));
    lastGeocodeAt = Date.now();
    return await task();
  } finally {
    release();
  }
}

function responseHint(body, contentType = '') {
  const raw = String(body || '');
  const remark = raw.match(/<remark\b[^>]*>([\s\S]*?)<\/remark>/i)?.[1];
  const source = remark || (contentType.includes('json') ? '' : raw.replace(/<[^>]*>/g, ' '));
  return String(source)
    .replace(/&(?:lt|gt|amp|quot|apos);/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 300);
}

async function fetchJson(url, options = {}, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    const body = await response.text();
    const contentType = response.headers.get('content-type') || 'unknown content type';
    let payload;
    try {
      payload = JSON.parse(body);
    } catch {
      payload = null;
    }
    if (!response.ok) {
      const hint = String(payload?.remark || payload?.error?.message || payload?.message || responseHint(body, contentType))
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 300);
      const error = new Error(`External data service returned HTTP ${response.status}${hint ? `: ${hint}` : '.'}`);
      error.statusCode = response.status;
      const retryAfter = response.headers.get('retry-after');
      if (retryAfter) {
        const seconds = Number(retryAfter);
        const dateDelay = Date.parse(retryAfter) - Date.now();
        error.retryAfterMs = Math.max(0, Math.min(5000, Number.isFinite(seconds) ? seconds * 1000 : dateDelay));
      }
      throw error;
    }
    if (!payload) {
      const hint = responseHint(body, contentType);
      const error = new Error(`Expected JSON but received ${contentType} (HTTP ${response.status})${hint ? `: ${hint}` : '.'}`);
      error.statusCode = response.status >= 200 && response.status < 300 ? 502 : response.status;
      error.code = 'INVALID_JSON_RESPONSE';
      throw error;
    }
    return payload;
  } catch (error) {
    if (error.name === 'AbortError') {
      const timeoutError = new Error('External data service timed out.');
      timeoutError.statusCode = 504;
      throw timeoutError;
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

async function geocode(query, required = false, timeoutMs = 15000) {
  const cleanQuery = String(query || '').trim();
  if (!cleanQuery) return null;
  const key = `geocode:${cleanQuery.toLocaleLowerCase()}`;
  const hit = cached(key);
  if (hit) return hit;
  let request = geocodeInFlight.get(key);
  if (!request) {
    request = (async () => {
      const endpoint = (process.env.OSM_NOMINATIM_URL || 'https://nominatim.openstreetmap.org/search').trim();
      const url = new URL(endpoint);
      url.searchParams.set('q', cleanQuery);
      url.searchParams.set('format', 'jsonv2');
      url.searchParams.set('limit', '1');
      url.searchParams.set('addressdetails', '1');
      url.searchParams.set('accept-language', 'en');

      const response = await withGeocodeSlot(() => fetchJson(url, {
        headers: {
          'User-Agent': process.env.OSM_USER_AGENT || 'Wanderly/1.0 (itinerary planning; configure OSM_USER_AGENT)',
          Accept: 'application/json',
        },
      }, timeoutMs));
      const result = response?.[0];
      if (!result || !isValidCoordinates(result.lat, result.lon)) return null;
      return cache(key, {
        lat: Number(result.lat),
        lon: Number(result.lon),
        displayName: result.display_name || cleanQuery,
        countryCode: normalizeCountryCode(result.address?.country_code),
        countryName: String(result.address?.country || '').trim(),
        boundingBox: Array.isArray(result.boundingbox) ? result.boundingbox.map(Number) : [],
        sourceId: result.osm_type && result.osm_id ? `${result.osm_type}/${result.osm_id}` : '',
        sourceUrl: result.osm_type && result.osm_id
          ? `https://www.openstreetmap.org/${result.osm_type}/${result.osm_id}`
          : 'https://www.openstreetmap.org/',
      });
    })();
    geocodeInFlight.set(key, request);
  }

  try {
    const point = await request;
    if (!point && required) throw new ResearchError('OpenStreetMap could not locate the destination. Check the destination and try again.', 422);
    return point;
  } catch (error) {
    if (!required) return null;
    if (error instanceof ResearchError) throw error;
    if (error.statusCode === 429) throw new ResearchError('OpenStreetMap is rate limiting itinerary research. Please wait and retry.', 503);
    throw new ResearchError('Destination research is temporarily unavailable. Please try again later.', 503);
  } finally {
    if (geocodeInFlight.get(key) === request) geocodeInFlight.delete(key);
  }
}

function isNonTouristName(name) {
  return /\b(graveyard|cemetery|crematorium|burial ground)\b/i.test(String(name || ''));
}

function poiFromElement(element) {
  const tags = element.tags || {};
  if (!['node', 'way', 'relation'].includes(element.type) || !Number.isSafeInteger(Number(element.id)) || Number(element.id) <= 0) return null;
  const name = tags['name:en'] || tags.name;
  if (!name || !String(name).trim() || isNonTouristName(name)) return null;
  const lat = Number(element.lat ?? element.center?.lat);
  const lon = Number(element.lon ?? element.center?.lon);
  if (!isValidCoordinates(lat, lon)) return null;

  const amenity = (tags.amenity || '').toLowerCase();
  const isFood = FOOD_AMENITY_TAGS.has(amenity);
  const tourism = (tags.tourism || '').toLowerCase();
  const leisure = (tags.leisure || '').toLowerCase();
  const historic = (tags.historic || '').toLowerCase();
  const natural = (tags.natural || '').toLowerCase();
  const waterway = (tags.waterway || '').toLowerCase();
  const isAttraction = ATTRACTION_TAGS.has(tourism) || ATTRACTION_TAGS.has(leisure) ||
    ATTRACTION_TAGS.has(historic) || ATTRACTION_TAGS.has(natural) || waterway === 'waterfall';
  if (!isFood && !isAttraction) return null;

  const id = `${element.type}/${element.id}`;
  const countryTag = tags['addr:country'] || tags['is_in:country'] || '';
  const location = [
    tags['addr:street'] ? [tags['addr:housenumber'], tags['addr:street']].filter(Boolean).join(' ') : '',
    tags['addr:suburb'] || tags['addr:neighbourhood'],
    tags['addr:city'] || tags['addr:town'] || tags['addr:village'],
  ].filter(Boolean).slice(0, 3).join(', ');
  const fullAddress = String(tags['addr:full'] || location || '').trim();
  const tagValue = isFood ? amenity : (tourism || historic || leisure || natural || waterway || 'attraction');
  const sourceUrl = `https://www.openstreetmap.org/${element.type}/${element.id}`;
  const parsedHours = parseOpeningHours(tags.opening_hours);
  const dietary = [
    tags['diet:vegetarian'] === 'yes' || tags['diet:vegetarian'] === 'only' ? 'vegetarian' : '',
    tags['diet:vegan'] === 'yes' || tags['diet:vegan'] === 'only' ? 'vegan' : '',
    tags['diet:halal'] === 'yes' ? 'halal' : '',
    tags['diet:gluten_free'] === 'yes' ? 'gluten-free' : '',
  ].filter(Boolean);

  return {
    id,
    name: String(name).trim().slice(0, 160),
    kind: isFood ? 'food' : 'attraction',
    category: tagValue.replaceAll('_', ' '),
    location,
    address: fullAddress,
    lat,
    lon,
    countryCode: normalizeCountryCode(
      tags['addr:country_code'] || tags['ISO3166-1:alpha2'] || tags['ISO3166-1'] || tags['is_in:country_code'] || countryTag
    ),
    countryName: normalizeCountryCode(countryTag) ? '' : String(countryTag).trim(),
    sourceUrl,
    description: typeof tags.description === 'string' ? tags.description.slice(0, 300) : '',
    openingHours: parsedHours.label,
    openingHoursRaw: parsedHours.raw,
    openingHoursVerified: parsedHours.verified,
    operatingDays: parsedHours.operatingDays,
    feeTag: typeof tags.fee === 'string' ? tags.fee.trim().toLowerCase() : '',
    chargeTag: typeof tags.charge === 'string' ? tags.charge.trim() : '',
    cuisine: typeof tags.cuisine === 'string' ? tags.cuisine.replace(/;/g, ', ').trim() : '',
    dietary,
    wikipediaTag: typeof tags.wikipedia === 'string' ? tags.wikipedia.trim() : '',
    wikidataTag: typeof tags.wikidata === 'string' ? tags.wikidata.trim() : '',
    commonsTag: typeof tags.wikimedia_commons === 'string' ? tags.wikimedia_commons.trim() : '',
  };
}

function validateCandidate(place, destinationPoint, radiusMeters, countryBoundaryVerified) {
  if (!isValidCoordinates(place.lat, place.lon)) return { ok: false, reason: 'invalid_coordinates' };
  const distance = distanceKm(destinationPoint, place);
  if (distance > radiusMeters / 1000 + 1) return { ok: false, reason: 'outside_destination_radius' };

  if (destinationPoint.countryCode) {
    if (place.countryCode && place.countryCode !== destinationPoint.countryCode) {
      return { ok: false, reason: 'country_code_mismatch' };
    }
    if (!countryBoundaryVerified && place.countryName && destinationPoint.countryName &&
        normalizeCountryName(place.countryName) !== normalizeCountryName(destinationPoint.countryName)) {
      return { ok: false, reason: 'country_name_mismatch' };
    }
    if (!place.countryCode && !place.countryName && !countryBoundaryVerified) {
      return { ok: false, reason: 'country_not_verified' };
    }
  } else if (place.countryName && destinationPoint.countryName &&
      normalizeCountryName(place.countryName) !== normalizeCountryName(destinationPoint.countryName)) {
    return { ok: false, reason: 'country_name_mismatch' };
  }

  return { ok: true, distanceKm: Number(distance.toFixed(2)) };
}

function boundingBoxForRadius(point, radiusMeters) {
  const km = radiusMeters / 1000;
  const dLat = km / 111.32;
  const cosLat = Math.max(0.1, Math.cos(point.lat * Math.PI / 180));
  const dLon = km / (111.32 * cosLat);
  return {
    south: Math.max(-90, point.lat - dLat).toFixed(4),
    west: Math.max(-180, point.lon - dLon).toFixed(4),
    north: Math.min(90, point.lat + dLat).toFixed(4),
    east: Math.min(180, point.lon + dLon).toFixed(4),
  };
}

function overpassQuery(destinationPoint, radiusMeters, useCountryBoundary) {
  const location = `${destinationPoint.lat},${destinationPoint.lon}`;
  const bbox = boundingBoxForRadius(destinationPoint, radiusMeters);
  const countryFilter = useCountryBoundary ? '(area.destinationCountry)' : '';
  const attractions = [
    `[tourism~"attraction|museum|artwork|zoo|theme_park|viewpoint|gallery"][name]`,
    `[historic~"monument|memorial|castle|archaeological_site|fort|ruins|palace|heritage"][name]`,
    `[leisure~"park|garden|nature_reserve"][name]`,
    `[natural~"beach|peak|waterfall|valley|cliff|spring"][name]`,
    `[waterway="waterfall"][name]`,
  ];
  const attractionQueries = attractions.map((filter) =>
    `nw(around:${radiusMeters},${location})${countryFilter}${filter};`
  );
  const foodQuery = `nw(around:${radiusMeters},${location})${countryFilter}[amenity~"restaurant|cafe|fast_food|food_court|pub|bar"][name];`;
  return [
    `[out:json][timeout:${destinationPoint.queryTimeoutSeconds || 12}][bbox:${bbox.south},${bbox.west},${bbox.north},${bbox.east}];`,
    ...(useCountryBoundary ? [`area["ISO3166-1"="${destinationPoint.countryCode.toUpperCase()}"]["admin_level"="2"]->.destinationCountry;`] : []),
    '(', ...attractionQueries, ');',
    'out center tags 120;',
    '(', foodQuery, ');',
    'out center tags 60;',
  ].join('');
}

function isRetryableOverpassError(error) {
  // A rate limit may clear after Retry-After; network/timeout/5xx errors should
  // fail over immediately instead of waiting through repeated calls to one host.
  return Number(error.statusCode) === 429;
}

function retryDelayMs(error, attempt) {
  if (Number.isFinite(error.retryAfterMs)) return error.retryAfterMs;
  const configuredBase = Number(process.env.OSM_OVERPASS_RETRY_BASE_MS);
  const base = Number.isFinite(configuredBase) ? Math.max(0, Math.min(3000, configuredBase)) : 350;
  return Math.min(4000, base * (2 ** attempt) + Math.floor(Math.random() * 100));
}

function poiFromNominatim(result) {
  if (!result || !['node', 'way', 'relation'].includes(result.osm_type)) return null;
  if (!Number.isSafeInteger(Number(result.osm_id)) || Number(result.osm_id) <= 0) return null;
  const name = String(result.name || '').trim();
  if (!name || isNonTouristName(name)) return null;
  if (!isValidCoordinates(result.lat, result.lon)) return null;

  const category = String(result.category || '').toLowerCase();
  const type = String(result.type || '').toLowerCase();
  const isFood = category === 'amenity' && FOOD_AMENITY_TAGS.has(type);
  const isAttraction = ['tourism', 'historic', 'leisure', 'natural', 'boundary'].includes(category) &&
    NOMINATIM_ATTRACTION_TYPES.has(type);
  if (!isFood && !isAttraction) return null;

  const address = result.address || {};
  const location = [
    address.suburb,
    address.neighbourhood || address.city_district,
    address.city || address.town || address.village,
  ].filter(Boolean).slice(0, 2).join(', ');
  const id = `${result.osm_type}/${result.osm_id}`;
  return {
    id,
    name: name.slice(0, 160),
    kind: isFood ? 'food' : 'attraction',
    category: (type || category || 'attraction').replaceAll('_', ' '),
    location,
    address: location,
    lat: Number(result.lat),
    lon: Number(result.lon),
    countryCode: normalizeCountryCode(address.country_code),
    countryName: String(address.country || '').trim(),
    sourceUrl: `https://www.openstreetmap.org/${result.osm_type}/${result.osm_id}`,
    description: '',
    openingHours: 'Hours not verified',
    openingHoursRaw: '',
    openingHoursVerified: false,
    operatingDays: '',
    feeTag: '',
    chargeTag: '',
    cuisine: '',
    dietary: [],
    wikipediaTag: '',
    wikidataTag: '',
    commonsTag: '',
  };
}

async function queryNominatimPois(destinationPoint, radiusMeters, tagQuery) {
  const endpoint = (process.env.OSM_NOMINATIM_URL || 'https://nominatim.openstreetmap.org/search').trim();
  const bbox = boundingBoxForRadius(destinationPoint, radiusMeters);
  const url = new URL(endpoint);
  url.searchParams.set('q', tagQuery);
  url.searchParams.set('viewbox', `${bbox.west},${bbox.north},${bbox.east},${bbox.south}`);
  url.searchParams.set('bounded', '1');
  url.searchParams.set('format', 'jsonv2');
  url.searchParams.set('limit', '25');
  url.searchParams.set('addressdetails', '1');
  url.searchParams.set('accept-language', 'en');

  return withGeocodeSlot(() => fetchJson(url, {
    headers: {
      'User-Agent': process.env.OSM_USER_AGENT || 'Wanderly/1.0 (itinerary planning; configure OSM_USER_AGENT)',
      Accept: 'application/json',
    },
  }));
}

async function getPlacesFromNominatim(destinationPoint, radiusMeters) {
  const attractionQueries = [
    '[tourism=attraction]',
    '[tourism=museum]',
    '[tourism=viewpoint]',
    '[leisure=park]',
    '[historic=monument]',
    '[natural=waterfall]',
    '[natural=beach]',
  ];
  const foodQueries = ['[amenity=restaurant]', '[amenity=cafe]'];

  const attractionsById = new Map();
  const foodById = new Map();
  const rejectionCounts = {};
  let validResponseCount = 0;
  let sawRateLimit = false;
  let fetchedCount = 0;

  const collect = (rows) => {
    if (!Array.isArray(rows)) return;
    validResponseCount += 1;
    fetchedCount += rows.length;
    for (const row of rows) {
      const place = poiFromNominatim(row);
      if (!place) continue;
      const validation = validateCandidate(place, destinationPoint, radiusMeters, false);
      if (!validation.ok) {
        rejectionCounts[validation.reason] = (rejectionCounts[validation.reason] || 0) + 1;
        continue;
      }
      const enriched = {
        ...place,
        distanceFromDestinationKm: validation.distanceKm,
        countryBoundaryVerified: false,
      };
      if (enriched.kind === 'food') foodById.set(enriched.id, enriched);
      else attractionsById.set(enriched.id, enriched);
    }
  };

  for (let index = 0; index < attractionQueries.length; index += 1) {
    if (attractionsById.size >= 15 || (index >= 4 && attractionsById.size >= 6)) break;
    try {
      const rows = await queryNominatimPois(destinationPoint, radiusMeters, attractionQueries[index]);
      collect(rows);
    } catch (error) {
      if (Number(error.statusCode) === 429) sawRateLimit = true;
      console.warn(`[Itinerary research] Nominatim fallback ${attractionQueries[index]} failed (HTTP ${error.statusCode || 'network'}): ${String(error.message || 'failed').slice(0, 180)}`);
    }
  }

  for (const tagQuery of foodQueries) {
    if (foodById.size >= 10) break;
    try {
      const rows = await queryNominatimPois(destinationPoint, radiusMeters, tagQuery);
      collect(rows);
    } catch (error) {
      if (Number(error.statusCode) === 429) sawRateLimit = true;
      console.warn(`[Itinerary research] Nominatim fallback ${tagQuery} failed (HTTP ${error.statusCode || 'network'}): ${String(error.message || 'failed').slice(0, 180)}`);
    }
  }

  const attractions = [...attractionsById.values()].slice(0, 60);
  const food = [...foodById.values()].slice(0, 30);
  console.info(`[Itinerary research] Nominatim fallback destination=${destinationPoint.lat.toFixed(5)},${destinationPoint.lon.toFixed(5)} country=${destinationPoint.countryCode || 'unknown'} fetched=${fetchedCount} attractions=${attractions.length} food=${food.length} rejected=${JSON.stringify(rejectionCounts)}`);
  return {
    attractions,
    food,
    validResponse: validResponseCount > 0 && fetchedCount > 0,
    sawRateLimit,
    rejectionCounts,
  };
}

async function getPlaces(destinationPoint) {
  const configuredRadius = Number(process.env.OSM_SEARCH_RADIUS_METERS);
  const radius = Math.min(35000, Math.max(12000, Number.isFinite(configuredRadius) && configuredRadius > 0 ? configuredRadius : 25000));
  const key = `pois:v2:${destinationPoint.lat.toFixed(4)}:${destinationPoint.lon.toFixed(4)}:${destinationPoint.countryCode || 'unknown'}:${radius}`;
  const hit = cached(key);
  if (hit) return hit;
  if (researchInFlight.has(key)) return researchInFlight.get(key);

  const request = withOverpassSlot(async () => {
    const queuedHit = cached(key);
    if (queuedHit) return queuedHit;

    const configuredPrimary = process.env.OSM_OVERPASS_URL?.trim();
    const primaryEndpoint = configuredPrimary && configuredPrimary.toLowerCase() !== 'auto'
      ? configuredPrimary
      : regionalOverpassEndpoint(destinationPoint);
    const configuredFallbacks = process.env.OSM_OVERPASS_FALLBACK_URLS?.trim();
    const fallbackEndpoints = configuredFallbacks
      ? configuredFallbacks.split(',').map((endpoint) => endpoint.trim()).filter(Boolean)
      : [PRIVATE_COFFEE_OVERPASS, OVERPASS_API_DE];
    const endpoints = [...new Set([primaryEndpoint, ...fallbackEndpoints])];
    const countryBoundaryVerified = Boolean(destinationPoint.countryCode);
    const timeoutValue = Number(process.env.OSM_OVERPASS_REQUEST_TIMEOUT_MS);
    const requestTimeoutMs = Number.isFinite(timeoutValue) ? Math.max(6000, Math.min(20000, timeoutValue)) : 10000;
    const queryTimeoutSeconds = Math.max(8, Math.floor(requestTimeoutMs / 1000) - 3);
    const query = overpassQuery({ ...destinationPoint, queryTimeoutSeconds }, radius, countryBoundaryVerified);
    let lastError = null;
    let validResponse = false;
    let sawRateLimit = false;
    let bestCounts = { attractions: 0, food: 0 };
    let bestRejections = {};
    const retriesValue = Number(process.env.OSM_OVERPASS_RETRIES);
    const maxRetries = Number.isFinite(retriesValue) ? Math.max(0, Math.min(1, retriesValue)) : 1;

    for (const endpoint of endpoints) {
      let host = 'configured endpoint';
      try { host = new URL(endpoint).host; } catch { /* Do not expose configured endpoint values in logs. */ }
      let payload = null;
      for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
        try {
          payload = await fetchJson(endpoint, {
            method: 'POST',
            headers: {
              'User-Agent': process.env.OSM_USER_AGENT || 'Wanderly/1.0 (itinerary planning; configure OSM_USER_AGENT)',
              'Content-Type': 'application/x-www-form-urlencoded',
              Accept: 'application/json',
            },
            body: new URLSearchParams({ data: query }).toString(),
          }, requestTimeoutMs);
          if (payload?.remark) {
            const queryError = new Error(String(payload.remark).replace(/\s+/g, ' ').slice(0, 300));
            queryError.statusCode = /rate|busy|timeout|capacity/i.test(queryError.message) ? 503 : 502;
            throw queryError;
          }
          if (!Array.isArray(payload?.elements)) {
            const responseError = new Error('Overpass returned JSON without an elements list.');
            responseError.statusCode = 502;
            throw responseError;
          }
          break;
        } catch (error) {
          payload = null;
          lastError = error;
          if (Number(error.statusCode) === 429) sawRateLimit = true;
          const retry = attempt < maxRetries && isRetryableOverpassError(error);
          const attemptInfo = retry ? `, retry ${attempt + 1}/${maxRetries + 1}` : ', moving to fallback';
          console.warn(`[Itinerary research] Overpass request failed at ${host} (HTTP ${error.statusCode || 'network'}${attemptInfo}): ${String(error.message || 'request failed').replace(/\s+/g, ' ').slice(0, 220)}`);
          if (!retry || Number(error.statusCode) === 400) break;
          const waitMs = retryDelayMs(error, attempt);
          if (waitMs) await new Promise((resolve) => setTimeout(resolve, waitMs));
        }
      }
      if (!payload) continue;

      validResponse = true;
      const rejectionCounts = {};
      const allPlaces = [];
      for (const element of payload.elements) {
        const place = poiFromElement(element);
        if (!place) {
          if (element?.tags?.name) rejectionCounts.invalid_coordinates_or_category = (rejectionCounts.invalid_coordinates_or_category || 0) + 1;
          continue;
        }
        const validation = validateCandidate(place, destinationPoint, radius, countryBoundaryVerified);
        if (!validation.ok) {
          rejectionCounts[validation.reason] = (rejectionCounts[validation.reason] || 0) + 1;
          continue;
        }
        allPlaces.push({
          ...place,
          distanceFromDestinationKm: validation.distanceKm,
          countryBoundaryVerified,
        });
      }
      const unique = [...new Map(allPlaces.map((place) => [place.id, place])).values()];
      const attractions = unique.filter((place) => place.kind === 'attraction').slice(0, 60);
      const food = unique.filter((place) => place.kind === 'food').slice(0, 30);
      console.info(`[Itinerary research] OSM destination=${destinationPoint.lat.toFixed(5)},${destinationPoint.lon.toFixed(5)} country=${destinationPoint.countryCode || 'unknown'} endpoint=${host} fetched=${payload.elements.length} accepted=${attractions.length + food.length} attractions=${attractions.length} food=${food.length} rejected=${JSON.stringify(rejectionCounts)}`);
      if (attractions.length + food.length > bestCounts.attractions + bestCounts.food) {
        bestCounts = { attractions: attractions.length, food: food.length };
        bestRejections = rejectionCounts;
      }
      if (attractions.length >= 3 && food.length > 0) return cache(key, { attractions, food });

      lastError = new Error(`Only ${attractions.length} verified attractions and ${food.length} verified food venues were returned.`);
      lastError.statusCode = 422;
      console.warn(`[Itinerary research] Verified OSM place count was too low at ${host}; trying the next endpoint.`);
    }

    if (process.env.OSM_NOMINATIM_POI_FALLBACK !== 'false') {
      console.warn('[Itinerary research] Overpass endpoints did not return enough verified places; falling back to bounded Nominatim POI search.');
      const nominatimResult = await getPlacesFromNominatim(destinationPoint, radius);
      if (nominatimResult.attractions.length >= 3 && nominatimResult.food.length >= 1) {
        return cache(key, {
          attractions: nominatimResult.attractions,
          food: nominatimResult.food,
        });
      }
      if (nominatimResult.sawRateLimit) sawRateLimit = true;
      if (nominatimResult.validResponse && (nominatimResult.attractions.length + nominatimResult.food.length) > (bestCounts.attractions + bestCounts.food)) {
        validResponse = true;
        bestCounts = {
          attractions: nominatimResult.attractions.length,
          food: nominatimResult.food.length,
        };
        bestRejections = nominatimResult.rejectionCounts;
      }
    }

    if (validResponse) {
      console.warn(`[Itinerary research] Destination ${destinationPoint.lat.toFixed(5)},${destinationPoint.lon.toFixed(5)} best verified counts=${JSON.stringify(bestCounts)} rejects=${JSON.stringify(bestRejections)}`);
      if (bestCounts.attractions < 3) {
        throw new ResearchError('OpenStreetMap returned too few geographically verified attractions near this destination. Try a more specific destination or another service area.', 422);
      }
      if (bestCounts.food < 1) {
        throw new ResearchError('OpenStreetMap returned no geographically verified food venue near this destination. Try another service area.', 422);
      }
    }
    if (lastError?.statusCode === 400) {
      throw new ResearchError('OpenStreetMap rejected the place query. Check the backend log for the Overpass response details.', 502);
    }
    if (sawRateLimit) {
      throw new ResearchError('OpenStreetMap is rate limiting itinerary research. Please wait a moment and retry.', 503);
    }
    throw new ResearchError('OpenStreetMap place research is temporarily unavailable. Retry shortly; the configured services were tried with automatic retries.', 503);
  });
  researchInFlight.set(key, request);
  try {
    return await request;
  } finally {
    if (researchInFlight.get(key) === request) researchInFlight.delete(key);
  }
}

async function geocodeDestination(destination) {
  const region = resolveIndianStateRegion(destination);
  if (region) {
    return buildCuratedStateResearch(region).destinationPoint;
  }
  const point = await geocode(destination, true);
  if (!isValidCoordinates(point?.lat, point?.lon)) {
    throw new ResearchError('OpenStreetMap could not verify the destination coordinates. Check the destination and try again.', 422);
  }
  return point;
}

async function geocodeLocation(location) {
  const point = await geocode(location, true);
  if (!isValidCoordinates(point?.lat, point?.lon)) {
    throw new ResearchError('OpenStreetMap could not verify the starting location coordinates. Check the starting location and try again.', 422);
  }
  return point;
}

async function fetchDestinationResearch(destination, startingLocation, knownDestinationPoint = null) {
  const region = resolveIndianStateRegion(destination);
  if (region) {
    const curated = buildCuratedStateResearch(region);
    const originPoint = startingLocation ? await geocode(startingLocation) : null;
    const enrichedAttractions = await enrichPlacesCollection(curated.attractions, {
      maxItems: 14,
      regionName: region.regionName,
    });
    console.info(`[Itinerary research] State-wide curated destinations for ${region.regionName} (${region.regionType}): attractions=${enrichedAttractions.length} food=${curated.food.length} cities=${new Set(enrichedAttractions.map((p) => p.city)).size}`);
    return {
      ...curated,
      destinationPoint: knownDestinationPoint?.isStateRegion ? knownDestinationPoint : curated.destinationPoint,
      originPoint,
      attractions: enrichedAttractions,
    };
  }
  const destinationPoint = knownDestinationPoint || await geocodeDestination(destination);
  const originPoint = startingLocation ? await geocode(startingLocation) : null;
  const places = await getPlaces(destinationPoint);
  return { destinationPoint, originPoint, ...places };
}

function haversineMinutes(from, to) {
  const km = distanceKm(from, to);
  return Math.max(5, Math.ceil(km * 1.3 / 22 * 60));
}

async function estimateTravelRoutes(places) {
  const routes = new Map();
  if (!places.length) return routes;
  const unique = [...new Map(places.map((place) => [place.id, place])).values()];
  if (unique.length >= 2) {
    const coordinates = unique.map((place) => `${place.lon},${place.lat}`).join(';');
    const timeoutValue = Number(process.env.OSRM_TIMEOUT_MS);
    const timeoutMs = Number.isFinite(timeoutValue) ? Math.max(3000, Math.min(15000, timeoutValue)) : 9000;
    try {
      const base = (process.env.OSRM_BASE_URL || 'https://router.project-osrm.org').replace(/\/+$/, '');
      const url = `${base}/table/v1/driving/${coordinates}?annotations=duration,distance`;
      const routeTable = await fetchJson(url, {
        headers: { 'User-Agent': process.env.OSM_USER_AGENT || 'Wanderly/1.0 (itinerary planning)' },
      }, timeoutMs);
      if (routeTable.code === 'Ok' && Array.isArray(routeTable.durations)) {
        unique.forEach((from, i) => unique.forEach((to, j) => {
          const seconds = routeTable.durations[i]?.[j];
          const meters = routeTable.distances?.[i]?.[j];
          if (Number.isFinite(seconds)) {
            const fallbackKm = Number((distanceKm(from, to) * 1.3).toFixed(1));
            routes.set(`${from.id}|${to.id}`, {
              durationMinutes: Math.max(0, Math.ceil(seconds / 60)),
              distanceKm: Number.isFinite(meters) ? Number((meters / 1000).toFixed(1)) : fallbackKm,
              source: 'osrm',
            });
          }
        }));
      }
    } catch (error) {
      console.warn(`[Itinerary research] OSRM routing unavailable, using geographic estimates: ${String(error.message || 'failed').slice(0, 160)}`);
    }
  }
  for (const from of unique) {
    for (const to of unique) {
      const key = `${from.id}|${to.id}`;
      if (!routes.has(key)) {
        routes.set(key, from.id === to.id
          ? { durationMinutes: 0, distanceKm: 0, source: 'geographic' }
          : {
              durationMinutes: haversineMinutes(from, to),
              distanceKm: Number((distanceKm(from, to) * 1.3).toFixed(1)),
              source: 'geographic',
            });
      }
    }
  }
  return routes;
}

async function estimateDrivingRoute(from, to) {
  if (!isValidCoordinates(from?.lat, from?.lon) || !isValidCoordinates(to?.lat, to?.lon)) return null;
  const timeoutValue = Number(process.env.OSRM_TIMEOUT_MS);
  const timeoutMs = Number.isFinite(timeoutValue) ? Math.max(3000, Math.min(15000, timeoutValue)) : 9000;
  try {
    const base = (process.env.OSRM_BASE_URL || 'https://router.project-osrm.org').replace(/\/+$/, '');
    const url = `${base}/route/v1/driving/${Number(from.lon)},${Number(from.lat)};${Number(to.lon)},${Number(to.lat)}?overview=false&steps=false`;
    const result = await fetchJson(url, {
      headers: { 'User-Agent': process.env.OSM_USER_AGENT || 'Wanderly/1.0 (transport planning)' },
    }, timeoutMs);
    const route = result.code === 'Ok' ? result.routes?.[0] : null;
    if (!route || !Number.isFinite(route.distance) || !Number.isFinite(route.duration)) return null;
    return {
      distanceKm: Number((route.distance / 1000).toFixed(1)),
      durationMinutes: Math.ceil(route.duration / 60),
      source: 'osrm',
    };
  } catch (error) {
    console.warn(`[Transportation] OSRM driving route unavailable: ${String(error.message || 'failed').slice(0, 160)}`);
    return null;
  }
}

async function estimateTravelTimes(places) {
  const routes = await estimateTravelRoutes(places);
  const times = new Map();
  for (const [key, metric] of routes.entries()) {
    times.set(key, metric.durationMinutes);
  }
  return times;
}

async function verifyActivityLocation({ title = '', location = '', destination = '', centerCoords = [] } = {}) {
  const cleanLocation = String(location || '').trim();
  const cleanTitle = String(title || '').trim();
  const cleanDestination = String(destination || '').trim();
  if (!cleanLocation && !cleanTitle) return null;

  let destinationPoint = cleanDestination ? await geocode(cleanDestination, false, 5000) : null;
  if (!destinationPoint && Array.isArray(centerCoords) && centerCoords.length === 2 && isValidCoordinates(centerCoords[0], centerCoords[1])) {
    destinationPoint = {
      lat: Number(centerCoords[0]),
      lon: Number(centerCoords[1]),
      countryCode: '',
      countryName: '',
    };
  }
  if (!destinationPoint || !isValidCoordinates(destinationPoint.lat, destinationPoint.lon)) {
    return null;
  }

  const isStateDestination = Boolean(resolveIndianStateRegion(cleanDestination));
  const radiusMeters = isStateDestination ? 700000 : 35000;
  const queries = [];
  if (cleanLocation && cleanDestination && !cleanLocation.toLocaleLowerCase().includes(cleanDestination.toLocaleLowerCase())) {
    queries.push(`${cleanLocation}, ${cleanDestination}`);
  }
  if (cleanLocation) {
    queries.push(cleanLocation);
  }
  if (cleanTitle && cleanTitle.toLocaleLowerCase() !== cleanLocation.toLocaleLowerCase()) {
    queries.push(cleanDestination ? `${cleanTitle}, ${cleanDestination}` : cleanTitle);
  }

  for (const query of [...new Set(queries)]) {
    const point = await geocode(query, false, 5000);
    if (!point || !isValidCoordinates(point.lat, point.lon)) continue;
    const validation = validateCandidate(point, destinationPoint, radiusMeters, false);
    if (validation.ok) {
      return {
        coords: [point.lat, point.lon],
        sourceId: point.sourceId || '',
        sourceUrl: point.sourceUrl || '',
      };
    }
  }
  return null;
}

module.exports = {
  ResearchError,
  fetchDestinationResearch,
  geocodeDestination,
  geocodeLocation,
  verifyActivityLocation,
  estimateDrivingRoute,
  estimateTravelRoutes,
  estimateTravelTimes,
  validateCandidate,
  _testOnly: {
    isValidCoordinates,
    distanceKm,
    validateCandidate,
    overpassQuery,
    poiFromNominatim,
    getPlacesFromNominatim,
    resetCache() {
      researchCache.clear();
      researchInFlight.clear();
      geocodeInFlight.clear();
      lastGeocodeAt = 0;
      geocodeQueue = Promise.resolve();
    },
  },
};

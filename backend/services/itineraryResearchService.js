const CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const researchCache = new Map();
let lastGeocodeAt = 0;
let overpassQueue = Promise.resolve();

const PRIVATE_COFFEE_OVERPASS = 'https://overpass.private.coffee/api/interpreter';
const REGIONAL_OVERPASS = {
  europe: 'https://ovp.dresel.systems/api/interpreter',
  northAmerica: 'https://ovp.dresel.systems/api-na/interpreter',
  centralAmerica: 'https://ovp.dresel.systems/api-ca/interpreter',
  southAmerica: 'https://ovp.dresel.systems/api-sa/interpreter',
  asia: 'https://ovp.dresel.systems/api-as/interpreter',
  africa: 'https://ovp.dresel.systems/api-af/interpreter',
  oceania: 'https://ovp.dresel.systems/api-oc/interpreter',
};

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
      throw error;
    }
    if (!payload) {
      const hint = responseHint(body, contentType);
      const error = new Error(`Expected JSON but received ${contentType} (HTTP ${response.status})${hint ? `: ${hint}` : '.'}`);
      error.statusCode = response.status;
      throw error;
    }
    return payload;
  } catch (error) {
    if (error.name === 'AbortError') throw new Error('External data service timed out.');
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

async function geocode(query, required = false) {
  const cleanQuery = String(query || '').trim();
  if (!cleanQuery) return null;
  const key = `geocode:${cleanQuery.toLocaleLowerCase()}`;
  const hit = cached(key);
  if (hit) return hit;

  const endpoint = (process.env.OSM_NOMINATIM_URL || 'https://nominatim.openstreetmap.org/search').trim();
  const url = new URL(endpoint);
  url.searchParams.set('q', cleanQuery);
  url.searchParams.set('format', 'jsonv2');
  url.searchParams.set('limit', '1');

  const waitMs = Math.max(0, 1100 - (Date.now() - lastGeocodeAt));
  if (waitMs) await new Promise((resolve) => setTimeout(resolve, waitMs));
  lastGeocodeAt = Date.now();
  try {
    const response = await fetchJson(url, {
      headers: {
        'User-Agent': process.env.OSM_USER_AGENT || 'Wanderly/1.0 (itinerary planning; configure OSM_USER_AGENT)',
        Accept: 'application/json',
      },
    });
    const result = response?.[0];
    if (!result || !Number.isFinite(Number(result.lat)) || !Number.isFinite(Number(result.lon))) {
      if (required) throw new Error('OpenStreetMap could not locate the destination. Check the destination and try again.');
      return null;
    }
    return cache(key, {
      lat: Number(result.lat),
      lon: Number(result.lon),
      displayName: result.display_name || cleanQuery,
      sourceUrl: result.osm_type && result.osm_id
        ? `https://www.openstreetmap.org/${result.osm_type}/${result.osm_id}`
        : 'https://www.openstreetmap.org/',
    });
  } catch (error) {
    if (required) {
      if (error.statusCode === 429) throw new ResearchError('OpenStreetMap is rate limiting itinerary research. Please wait and retry.', 503);
      if (error.message.includes('could not locate')) throw new ResearchError(error.message, 422);
      throw new ResearchError('Destination research is temporarily unavailable. Please try again later.', 503);
    }
    return null;
  }
}

function poiFromElement(element) {
  const tags = element.tags || {};
  const name = tags['name:en'] || tags.name;
  if (!name || !String(name).trim()) return null;
  const lat = Number(element.lat ?? element.center?.lat);
  const lon = Number(element.lon ?? element.center?.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;

  const amenity = (tags.amenity || '').toLowerCase();
  const isFood = ['restaurant', 'cafe', 'fast_food', 'food_court', 'pub', 'bar'].includes(amenity);
  const tourism = (tags.tourism || '').toLowerCase();
  const leisure = (tags.leisure || '').toLowerCase();
  const historic = (tags.historic || '').toLowerCase();
  const natural = (tags.natural || '').toLowerCase();
  const attractionTags = new Set([
    'attraction', 'museum', 'artwork', 'zoo', 'theme_park', 'viewpoint', 'gallery',
    'monument', 'memorial', 'castle', 'archaeological_site', 'fort', 'ruins', 'palace',
    'park', 'garden', 'nature_reserve', 'beach', 'peak', 'waterfall',
  ]);
  const isAttraction = attractionTags.has(tourism) || attractionTags.has(leisure) ||
    attractionTags.has(historic) || attractionTags.has(natural);
  if (!isFood && !isAttraction) return null;

  const id = `${element.type}/${element.id}`;
  const location = [tags['addr:suburb'], tags['addr:neighbourhood'], tags['addr:city']]
    .filter(Boolean).slice(0, 2).join(', ');
  const tagValue = isFood ? amenity : (tourism || historic || leisure || natural || 'attraction');
  const sourceUrl = `https://www.openstreetmap.org/${element.type}/${element.id}`;
  return {
    id,
    name: String(name).trim().slice(0, 160),
    kind: isFood ? 'food' : 'attraction',
    category: tagValue.replaceAll('_', ' '),
    location,
    lat,
    lon,
    sourceUrl,
    description: typeof tags.description === 'string' ? tags.description.slice(0, 300) : '',
  };
}

async function getPlaces(destinationPoint) {
  const key = `pois:${destinationPoint.lat.toFixed(4)}:${destinationPoint.lon.toFixed(4)}`;
  const hit = cached(key);
  if (hit) return hit;
  return withOverpassSlot(async () => {
    const queuedHit = cached(key);
    if (queuedHit) return queuedHit;

    const configuredPrimary = process.env.OSM_OVERPASS_URL?.trim();
    const primaryEndpoint = configuredPrimary && configuredPrimary.toLowerCase() !== 'auto'
      ? configuredPrimary
      : regionalOverpassEndpoint(destinationPoint);
    const configuredFallbacks = process.env.OSM_OVERPASS_FALLBACK_URLS?.trim();
    const fallbackEndpoints = configuredFallbacks
      ? configuredFallbacks.split(',').map((endpoint) => endpoint.trim()).filter(Boolean)
      : [PRIVATE_COFFEE_OVERPASS];
    const endpoints = [...new Set([primaryEndpoint, ...fallbackEndpoints])];
    const radius = Math.min(30000, Math.max(12000, Number(process.env.OSM_SEARCH_RADIUS_METERS) || 18000));
    const location = `${destinationPoint.lat},${destinationPoint.lon}`;
    const query = [
      '[out:json][timeout:25];',
      '(',
      `nwr(around:${radius},${location})[tourism~"attraction|museum|artwork|zoo|theme_park|viewpoint|gallery"][name];`,
      `nwr(around:${radius},${location})[historic~"monument|memorial|castle|archaeological_site|fort|ruins|palace"][name];`,
      `nwr(around:${radius},${location})[leisure~"park|garden|nature_reserve"][name];`,
      `nwr(around:${radius},${location})[natural~"beach|peak|waterfall"][name];`,
      ')->.attractions;',
      '.attractions out center tags 120;',
      `nwr(around:${radius},${location})[amenity~"restaurant|cafe|fast_food|food_court|pub|bar"][name] -> .food;`,
      '.food out center tags 60;',
    ].join('');
    let lastError = null;
    let validResponse = false;
    let bestCounts = { attractions: 0, food: 0 };

    for (const endpoint of endpoints) {
      let host = 'configured endpoint';
      try { host = new URL(endpoint).host; } catch { /* Do not expose endpoint values in logs. */ }
      try {
        const payload = await fetchJson(endpoint, {
          method: 'POST',
          headers: {
            'User-Agent': process.env.OSM_USER_AGENT || 'Wanderly/1.0 (itinerary planning; configure OSM_USER_AGENT)',
            'Content-Type': 'application/x-www-form-urlencoded',
            Accept: 'application/json',
          },
          body: new URLSearchParams({ data: query }).toString(),
        }, 30000);
        if (payload?.remark) {
          const queryError = new Error(String(payload.remark).slice(0, 300));
          queryError.statusCode = 502;
          throw queryError;
        }
        if (!Array.isArray(payload?.elements)) {
          const responseError = new Error('Overpass returned JSON without an elements list.');
          responseError.statusCode = 502;
          throw responseError;
        }

        validResponse = true;
        const allPlaces = payload.elements.map(poiFromElement).filter(Boolean);
        const unique = [...new Map(allPlaces.map((place) => [place.id, place])).values()];
        const attractions = unique.filter((place) => place.kind === 'attraction').slice(0, 60);
        const food = unique.filter((place) => place.kind === 'food').slice(0, 30);
        if (attractions.length + food.length > bestCounts.attractions + bestCounts.food) {
          bestCounts = { attractions: attractions.length, food: food.length };
        }
        if (attractions.length >= 3 && food.length > 0) return cache(key, { attractions, food });

        lastError = new Error(`Only ${attractions.length} named attractions and ${food.length} named food venues were returned.`);
        lastError.statusCode = 422;
        console.warn(`[Itinerary research] Overpass returned too few named places at ${host}; trying the next endpoint.`);
      } catch (error) {
        lastError = error;
        console.warn(`[Itinerary research] Overpass request failed at ${host} (HTTP ${error.statusCode || 'network'}): ${String(error.message || 'request failed').slice(0, 300)}`);
        if (error.statusCode === 400) break;
      }
    }

    if (validResponse) {
      if (bestCounts.attractions < 3) {
        throw new ResearchError('OpenStreetMap returned too few named attractions near this destination. Try a more specific destination or another service area.', 422);
      }
      if (bestCounts.food < 1) {
        throw new ResearchError('OpenStreetMap returned no named food venue near this destination. Try another service area.', 422);
      }
    }
    if (lastError?.statusCode === 400) {
      throw new ResearchError('OpenStreetMap rejected the place query. Check the backend log for the Overpass response details.', 502);
    }
    throw new ResearchError('OpenStreetMap place research is temporarily unavailable. Please retry later or configure another Overpass service.', 503);
  });
}

async function fetchDestinationResearch(destination, startingLocation) {
  const destinationPoint = await geocode(destination, true);
  const originPoint = startingLocation ? await geocode(startingLocation) : null;
  const places = await getPlaces(destinationPoint);
  return { destinationPoint, originPoint, ...places };
}

function haversineMinutes(from, to) {
  const radians = (degrees) => degrees * Math.PI / 180;
  const earthKm = 6371;
  const dLat = radians(to.lat - from.lat);
  const dLon = radians(to.lon - from.lon);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(radians(from.lat)) * Math.cos(radians(to.lat)) * Math.sin(dLon / 2) ** 2;
  const distanceKm = earthKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.max(5, Math.ceil(distanceKm * 1.3 / 22 * 60));
}

async function estimateTravelTimes(places) {
  const times = new Map();
  if (!places.length) return times;
  const unique = [...new Map(places.map((place) => [place.id, place])).values()];
  const coordinates = unique.map((place) => `${place.lon},${place.lat}`).join(';');
  try {
    const base = (process.env.OSRM_BASE_URL || 'https://router.project-osrm.org').replace(/\/+$/, '');
    const url = `${base}/table/v1/driving/${coordinates}?annotations=duration`;
    const routeTable = await fetchJson(url, {
      headers: { 'User-Agent': process.env.OSM_USER_AGENT || 'Wanderly/1.0 (itinerary planning)' },
    }, 12000);
    if (routeTable.code === 'Ok' && Array.isArray(routeTable.durations)) {
      unique.forEach((from, i) => unique.forEach((to, j) => {
        const seconds = routeTable.durations[i]?.[j];
        if (Number.isFinite(seconds)) times.set(`${from.id}|${to.id}`, Math.max(0, Math.ceil(seconds / 60)));
      }));
    }
  } catch {
    // A geographic estimate is retained if the optional public router is unavailable.
  }
  for (const from of unique) {
    for (const to of unique) {
      const key = `${from.id}|${to.id}`;
      if (!times.has(key)) times.set(key, from.id === to.id ? 0 : haversineMinutes(from, to));
    }
  }
  return times;
}

module.exports = { ResearchError, fetchDestinationResearch, estimateTravelTimes };

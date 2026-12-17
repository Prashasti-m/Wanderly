const { geocodeLocation } = require('../itineraryResearchService');

const LOOKUP_CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const lookupCache = new Map();
const lookupInFlight = new Map();

function getCached(key) {
  const hit = lookupCache.get(key);
  if (!hit || hit.expiresAt <= Date.now()) return null;
  return hit.value;
}

function setCached(key, value) {
  lookupCache.set(key, { value, expiresAt: Date.now() + LOOKUP_CACHE_TTL_MS });
  return value;
}

function haversineKm(from, to) {
  const radians = (deg) => (deg * Math.PI) / 180;
  const dLat = radians(to.lat - from.lat);
  const dLon = radians(to.lon - from.lon);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(from.lat)) * Math.cos(radians(to.lat)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function fetchJsonSafe(url, options = {}, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    if (!response.ok) return null;
    return await response.json().catch(() => null);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function normalizeStationCode(raw) {
  const code = String(raw || '').trim().toUpperCase();
  return /^[A-Z0-9]{1,6}$/.test(code) ? code : '';
}

function citySearchToken(label) {
  return String(label || '')
    .split(',')[0]
    .replace(/\b(district|city|india|state|karnataka|telangana|goa|tamil nadu|maharashtra|kerala)\b/gi, '')
    .trim();
}

/**
 * Searches RailCore stations endpoint if RAILCORE_API_KEY is configured.
 */
async function searchRailCoreStations(query) {
  const apiKey = process.env.RAILCORE_API_KEY?.trim();
  const cleanQuery = citySearchToken(query);
  if (!apiKey || !cleanQuery) return [];

  const cacheKey = `railcore:stations:${cleanQuery.toLowerCase()}`;
  const hit = getCached(cacheKey);
  if (hit) return hit;

  const base = (process.env.RAILCORE_BASE_URL || 'https://ir.railcore.tech/v1').replace(/\/+$/, '');
  const url = new URL(`${base}/stations/search`);
  url.searchParams.set('q', cleanQuery);

  const payload = await fetchJsonSafe(
    url.toString(),
    {
      headers: {
        'X-RailCore-Key': apiKey,
        Accept: 'application/json',
      },
    },
    8000
  );

  const rows = Array.isArray(payload?.data)
    ? payload.data
    : Array.isArray(payload?.stations)
    ? payload.stations
    : Array.isArray(payload)
    ? payload
    : [];

  const stations = rows
    .map((item) => {
      const code = normalizeStationCode(item.code || item.stationCode || item.station_code);
      const name = String(item.name || item.stationName || item.station_name || '').trim();
      const lat = Number(item.lat ?? item.latitude);
      const lon = Number(item.lon ?? item.lng ?? item.longitude);
      if (!code || !name) return null;
      return {
        code,
        name,
        lat: Number.isFinite(lat) ? lat : null,
        lon: Number.isFinite(lon) ? lon : null,
        source: 'RailCore API',
      };
    })
    .filter(Boolean)
    .slice(0, 8);

  return setCached(cacheKey, stations);
}

/**
 * Finds nearby verified railway stations around coordinates using OSM Overpass.
 */
async function findNearbyOsmRailwayStations(point, radiusMeters = 100000) {
  if (!point || !Number.isFinite(point.lat) || !Number.isFinite(point.lon)) return [];
  const cacheKey = `osm:rail:${point.lat.toFixed(3)}:${point.lon.toFixed(3)}:${radiusMeters}`;
  const hit = getCached(cacheKey);
  if (hit) return hit;
  if (lookupInFlight.has(cacheKey)) return lookupInFlight.get(cacheKey);

  const task = (async () => {
    try {
      const query = `[out:json][timeout:10];(node(around:${radiusMeters},${point.lat},${point.lon})["railway"="station"]["name"];way(around:${radiusMeters},${point.lat},${point.lon})["railway"="station"]["name"];);out center tags 40;`;
      const configuredPrimary = process.env.OSM_OVERPASS_URL?.trim();
      const endpoints = [
        ...(configuredPrimary && configuredPrimary.toLowerCase() !== 'auto' ? [configuredPrimary] : []),
        'https://overpass-api.de/api/interpreter',
        'https://overpass.private.coffee/api/interpreter',
      ];

      let elements = [];
      for (const endpoint of [...new Set(endpoints)]) {
        const payload = await fetchJsonSafe(
          endpoint,
          {
            method: 'POST',
            headers: {
              'User-Agent': process.env.OSM_USER_AGENT || 'Wanderly/1.0 (transport station lookup)',
              'Content-Type': 'application/x-www-form-urlencoded',
              Accept: 'application/json',
            },
            body: new URLSearchParams({ data: query }).toString(),
          },
          9000
        );
        if (Array.isArray(payload?.elements) && payload.elements.length) {
          elements = payload.elements;
          break;
        }
      }

      const stations = elements
        .map((el) => {
          const tags = el.tags || {};
          const name = String(tags['name:en'] || tags.name || '').trim();
          const lat = Number(el.lat ?? el.center?.lat);
          const lon = Number(el.lon ?? el.center?.lon);
          if (!name || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
          // Exclude metro/monorail/tram stations when searching intercity railway stations
          const stationType = String(tags.station || '').toLowerCase();
          if (['subway', 'light_rail', 'monorail', 'tram'].includes(stationType) || tags.subway === 'yes') {
            return null;
          }
          const code = normalizeStationCode(tags.ref || tags['railway:ref'] || tags.station_code || tags.uic_ref);
          const dist = Number(haversineKm(point, { lat, lon }).toFixed(1));
          return {
            id: `${el.type}/${el.id}`,
            name,
            code,
            lat,
            lon,
            distanceKm: dist,
            source: 'OpenStreetMap',
            sourceUrl: `https://www.openstreetmap.org/${el.type}/${el.id}`,
          };
        })
        .filter(Boolean)
        .sort((a, b) => {
          // Prefer stations that have an official station code and are close
          const aScore = a.distanceKm - (a.code ? 12 : 0);
          const bScore = b.distanceKm - (b.code ? 12 : 0);
          return aScore - bScore;
        });

      const deduped = [];
      const seenNames = new Set();
      for (const station of stations) {
        const key = station.code || station.name.toLowerCase();
        if (!seenNames.has(key)) {
          seenNames.add(key);
          deduped.push(station);
        }
      }
      return setCached(cacheKey, deduped.slice(0, 6));
    } finally {
      lookupInFlight.delete(cacheKey);
    }
  })();

  lookupInFlight.set(cacheKey, task);
  return task;
}

/**
 * Resolves the best matching railway stations for a location label and its coordinates.
 * Combines RailCore station search (if API key configured) with OSM nearby station lookup.
 */
async function resolveNearbyRailwayStations(locationLabel, point) {
  const [railcoreMatches, osmStations] = await Promise.all([
    searchRailCoreStations(locationLabel),
    findNearbyOsmRailwayStations(point, 120000),
  ]);

  const combined = [];
  const seen = new Set();

  for (const st of railcoreMatches) {
    const key = st.code || st.name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const matchingOsm = osmStations.find(
      (o) => (o.code && o.code === st.code) || o.name.toLowerCase().includes(st.name.toLowerCase())
    );
    const lat = st.lat ?? matchingOsm?.lat ?? null;
    const lon = st.lon ?? matchingOsm?.lon ?? null;
    const distanceKm =
      lat !== null && lon !== null && point ? Number(haversineKm(point, { lat, lon }).toFixed(1)) : null;
    combined.push({
      ...st,
      lat,
      lon,
      distanceKm,
      sourceUrl: matchingOsm?.sourceUrl || '',
    });
  }

  for (const st of osmStations) {
    const key = st.code || st.name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    combined.push(st);
  }

  // If an OSM station has no code yet and RailCore is configured, try enriching code by station name
  if (process.env.RAILCORE_API_KEY?.trim()) {
    for (const st of combined.slice(0, 3)) {
      if (!st.code) {
        const matches = await searchRailCoreStations(st.name);
        if (matches[0]?.code) {
          st.code = matches[0].code;
        }
      }
    }
  }

  return combined.slice(0, 5);
}

/**
 * Queries Reclaim City Transit API for bus systems & nearby stops around coordinates.
 */
async function resolveNearbyBusStops(point) {
  if (!point || !Number.isFinite(point.lat) || !Number.isFinite(point.lon)) {
    return { systems: [], stops: [] };
  }
  const cacheKey = `reclaim:stops:${point.lat.toFixed(3)}:${point.lon.toFixed(3)}`;
  const hit = getCached(cacheKey);
  if (hit) return hit;

  const base = (process.env.RECLAIM_TRANSIT_BASE_URL || 'https://api.reclaim.city/transit/v1').replace(/\/+$/, '');
  const headers = {
    'User-Agent': process.env.OSM_USER_AGENT || 'Wanderly/1.0 (group trip planner)',
    Accept: 'application/json',
  };

  const systemsUrl = new URL(`${base}/systems`);
  systemsUrl.searchParams.set('lat', String(point.lat));
  systemsUrl.searchParams.set('lon', String(point.lon));

  const stopsUrl = new URL(`${base}/stops`);
  stopsUrl.searchParams.set('lat', String(point.lat));
  stopsUrl.searchParams.set('lon', String(point.lon));
  stopsUrl.searchParams.set('limit', '8');

  const [systemsPayload, stopsPayload] = await Promise.all([
    fetchJsonSafe(systemsUrl.toString(), { headers }, 8000),
    fetchJsonSafe(stopsUrl.toString(), { headers }, 8000),
  ]);

  const systems = Array.isArray(systemsPayload?.systems) ? systemsPayload.systems : [];
  const stops = Array.isArray(stopsPayload?.stops)
    ? stopsPayload.stops
    : Array.isArray(stopsPayload?.results)
    ? stopsPayload.results
    : [];

  return setCached(cacheKey, { systems, stops });
}

module.exports = {
  resolveNearbyRailwayStations,
  resolveNearbyBusStops,
  findNearbyOsmRailwayStations,
  searchRailCoreStations,
  haversineKm,
  citySearchToken,
  geocodeLocation,
  _testOnly: {
    resetCache() {
      lookupCache.clear();
      lookupInFlight.clear();
    },
  },
};

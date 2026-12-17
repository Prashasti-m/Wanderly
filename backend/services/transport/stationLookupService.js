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
async function findNearbyOsmRailwayStations(point, radiusMeters = 45000) {
  if (!point || !Number.isFinite(point.lat) || !Number.isFinite(point.lon)) return [];
  const cacheKey = `osm:rail:${point.lat.toFixed(3)}:${point.lon.toFixed(3)}:${radiusMeters}`;
  const hit = getCached(cacheKey);
  if (hit) return hit;
  if (lookupInFlight.has(cacheKey)) return lookupInFlight.get(cacheKey);

  const task = (async () => {
    try {
      const configuredPrimary = process.env.OSM_OVERPASS_URL?.trim();
      const endpoints = [
        ...(configuredPrimary && configuredPrimary.toLowerCase() !== 'auto' ? [configuredPrimary] : []),
        'https://overpass-api.de/api/interpreter',
        'https://overpass.private.coffee/api/interpreter',
      ];

      const runOverpassRadius = async (radius) => {
        const query = `[out:json][timeout:6];node(around:${radius},${point.lat},${point.lon})["railway"="station"]["name"]["subway"!="yes"];out tags 35;`;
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
            7500
          );
          if (Array.isArray(payload?.elements) && payload.elements.length) {
            return payload.elements;
          }
        }
        return [];
      };

      let elements = await runOverpassRadius(radiusMeters);
      if (!elements.length && radiusMeters < 100000) {
        elements = await runOverpassRadius(110000);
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
          if (
            ['subway', 'light_rail', 'monorail', 'tram'].includes(stationType) ||
            tags.subway === 'yes' ||
            /\bmetro\b/i.test(name)
          ) {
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
 * Fallback railway station lookup via Nominatim when Overpass is overloaded or returns empty.
 * Runs a single bounded viewbox query first to avoid hitting Nominatim's 1 req/sec limit.
 */
async function findNominatimRailwayStations(locationLabel, point) {
  const token = citySearchToken(locationLabel);
  if (!token && !point) return [];
  const cacheKey = `nominatim:rail:${point ? `${point.lat.toFixed(2)}:${point.lon.toFixed(2)}` : token.toLowerCase()}`;
  const hit = getCached(cacheKey);
  if (hit) return hit;

  const headers = {
    'User-Agent': process.env.OSM_USER_AGENT || 'Wanderly/1.0 (transport station lookup)',
    Accept: 'application/json',
  };

  const results = [];
  const seen = new Set();
  const pushRow = (row) => {
    const name = String(row.name || row.display_name?.split(',')[0] || '').trim();
    const lat = Number(row.lat);
    const lon = Number(row.lon);
    if (
      !name ||
      /\b(metro|airport|mrts|monorail|tram|bus)\b/i.test(name) ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lon)
    ) {
      return;
    }
    const dist = point ? Number(haversineKm(point, { lat, lon }).toFixed(1)) : null;
    if (dist !== null && dist > 160) return;
    const code = normalizeStationCode(row.extratags?.ref || row.extratags?.['railway:ref']);
    const key = code || name.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    results.push({
      id: `nominatim/${row.osm_id || name}`,
      name,
      code,
      lat,
      lon,
      distanceKm: dist,
      source: 'OSM Nominatim',
      sourceUrl: row.osm_type && row.osm_id ? `https://www.openstreetmap.org/${row.osm_type}/${row.osm_id}` : '',
    });
  };

  if (point && Number.isFinite(point.lat) && Number.isFinite(point.lon)) {
    const delta = 0.45; // ~50 km bounding box
    const url = new URL('https://nominatim.openstreetmap.org/search');
    url.searchParams.set('q', 'railway station');
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('countrycodes', 'in');
    url.searchParams.set('extratags', '1');
    url.searchParams.set(
      'viewbox',
      `${(point.lon - delta).toFixed(4)},${(point.lat + delta).toFixed(4)},${(point.lon + delta).toFixed(4)},${(point.lat - delta).toFixed(4)}`
    );
    url.searchParams.set('bounded', '1');
    url.searchParams.set('limit', '8');
    const payload = await fetchJsonSafe(url.toString(), { headers }, 7000);
    (Array.isArray(payload) ? payload : []).forEach(pushRow);
  }

  // Regional rail gateway fallback for hill stations without rail (e.g. Coorg -> Mysuru Junction) or when viewbox returned nothing
  if (!results.length && token) {
    if (point) await new Promise((r) => setTimeout(r, 1100));
    const q = /coorg|kodagu|madikeri/i.test(locationLabel)
      ? 'Mysuru Junction railway station'
      : `${token} railway station`;
    const url = new URL('https://nominatim.openstreetmap.org/search');
    url.searchParams.set('q', q);
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('countrycodes', 'in');
    url.searchParams.set('extratags', '1');
    url.searchParams.set('limit', '4');
    const payload = await fetchJsonSafe(url.toString(), { headers }, 7000);
    (Array.isArray(payload) ? payload : []).forEach(pushRow);
  }

  results.sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999));
  return setCached(cacheKey, results.slice(0, 5));
}

/**
 * Resolves the best matching railway stations for a location label and its coordinates.
 * Combines RailCore station search (if API key configured) with OSM nearby station lookup.
 */
async function resolveNearbyRailwayStations(locationLabel, point) {
  const [railcoreMatches, primaryOsmStations] = await Promise.all([
    searchRailCoreStations(locationLabel),
    findNearbyOsmRailwayStations(point, 45000),
  ]);

  let osmStations = primaryOsmStations;
  if (!osmStations.length && !railcoreMatches.length) {
    osmStations = await findNominatimRailwayStations(locationLabel, point);
  }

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

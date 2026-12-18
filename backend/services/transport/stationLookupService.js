const { geocodeLocation } = require('../itineraryResearchService');

const LOOKUP_CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const lookupCache = new Map();
const lookupInFlight = new Map();

const COUNTRY_TOKENS = new Set(['india', 'bharat']);
const STATE_ONLY_TOKENS = new Set([
  'telangana',
  'andhra pradesh',
  'karnataka',
  'tamil nadu',
  'kerala',
  'maharashtra',
  'gujarat',
  'rajasthan',
  'uttar pradesh',
  'madhya pradesh',
  'west bengal',
  'odisha',
  'bihar',
  'punjab',
  'haryana',
  'himachal pradesh',
  'uttarakhand',
  'assam',
  'jharkhand',
  'chhattisgarh',
  'jammu and kashmir',
  'ladakh',
  'sikkim',
]);

/**
 * Verified Indian Railways city hubs & regional railhead reference metadata
 * (station codes, names, coordinates). Used purely to resolve multi-station
 * hub combinations and fill missing OSM station codes—never supplies train
 * schedules or fares.
 */
const IR_CITY_RAIL_HUBS = [
  {
    cityAliases: ['hyderabad', 'secunderabad', 'cyberabad'],
    stations: [
      { code: 'SC', name: 'Secunderabad Junction', lat: 17.4344, lon: 78.5013, isMajor: true },
      { code: 'HYB', name: 'Hyderabad Deccan (Nampally)', lat: 17.3921, lon: 78.4667, isMajor: true },
      { code: 'KCG', name: 'Kacheguda', lat: 17.3886, lon: 78.4988, isMajor: true },
      { code: 'LPI', name: 'Lingampalli', lat: 17.4848, lon: 78.3168, isMajor: false },
      { code: 'BMT', name: 'Begumpet', lat: 17.4375, lon: 78.4567, isMajor: false },
      { code: 'CHZ', name: 'Charlapalli', lat: 17.4563, lon: 78.6097, isMajor: true },
    ],
  },
  {
    cityAliases: ['bengaluru', 'bangalore', 'whitefield', 'yelahanka', 'electronic city'],
    stations: [
      { code: 'SBC', name: 'KSR Bengaluru City Junction', lat: 12.9781, lon: 77.5697, isMajor: true },
      { code: 'YPR', name: 'Yesvantpur Junction', lat: 13.0238, lon: 77.5504, isMajor: true },
      { code: 'SMVB', name: 'SMVT Bengaluru', lat: 12.9939, lon: 77.6486, isMajor: true },
      { code: 'BNC', name: 'Bengaluru Cantonment', lat: 12.9936, lon: 77.5983, isMajor: true },
      { code: 'KJM', name: 'Krishnarajapuram', lat: 13.0014, lon: 77.6788, isMajor: false },
      { code: 'WFD', name: 'Whitefield', lat: 12.9964, lon: 77.7611, isMajor: false },
      { code: 'BNCE', name: 'Bengaluru East', lat: 12.9999, lon: 77.6194, isMajor: false },
    ],
  },
  {
    cityAliases: ['chennai', 'madras', 'mylapore', 'adyar', 't nagar', 'guindy'],
    stations: [
      { code: 'MAS', name: 'MGR Chennai Central', lat: 13.0827, lon: 80.2755, isMajor: true },
      { code: 'MS', name: 'Chennai Egmore', lat: 13.0781, lon: 80.2611, isMajor: true },
      { code: 'TBM', name: 'Tambaram', lat: 12.9255, lon: 80.1173, isMajor: true },
      { code: 'PER', name: 'Perambur', lat: 13.1072, lon: 80.2449, isMajor: false },
    ],
  },
  {
    cityAliases: ['goa', 'panaji', 'panjim', 'madgaon', 'margao', 'baga', 'calangute', 'anjuna', 'candolim', 'colva', 'palolem', 'vasco'],
    stations: [
      { code: 'MAO', name: 'Madgaon Junction', lat: 15.2683, lon: 73.9699, isMajor: true },
      { code: 'VSG', name: 'Vasco da Gama', lat: 15.3953, lon: 73.8088, isMajor: true },
      { code: 'THVM', name: 'Thivim', lat: 15.6149, lon: 73.8565, isMajor: false },
      { code: 'KRMI', name: 'Karmali', lat: 15.4906, lon: 73.9228, isMajor: false },
    ],
  },
  {
    cityAliases: ['coorg', 'kodagu', 'madikeri', 'kushalnagar', 'virajpet'],
    stations: [
      { code: 'MYS', name: 'Mysuru Junction', lat: 12.3176, lon: 76.6453, isMajor: true },
      { code: 'HAS', name: 'Hassan Junction', lat: 13.0033, lon: 76.1157, isMajor: false },
      { code: 'MAQ', name: 'Mangaluru Central', lat: 12.8632, lon: 74.8424, isMajor: true },
      { code: 'MAJN', name: 'Mangaluru Junction', lat: 12.8673, lon: 74.8832, isMajor: true },
      { code: 'SBC', name: 'KSR Bengaluru City Junction', lat: 12.9781, lon: 77.5697, isMajor: true },
    ],
  },
  {
    cityAliases: ['mumbai', 'bombay'],
    stations: [
      { code: 'CSMT', name: 'Chhatrapati Shivaji Maharaj Terminus', lat: 18.9398, lon: 72.8355, isMajor: true },
      { code: 'LTT', name: 'Lokmanya Tilak Terminus', lat: 19.0694, lon: 72.8919, isMajor: true },
      { code: 'MMCT', name: 'Mumbai Central', lat: 18.9712, lon: 72.8195, isMajor: true },
      { code: 'BDTS', name: 'Bandra Terminus', lat: 19.0622, lon: 72.8414, isMajor: true },
    ],
  },
  {
    cityAliases: ['delhi', 'new delhi', 'ncr'],
    stations: [
      { code: 'NDLS', name: 'New Delhi', lat: 28.6429, lon: 77.2191, isMajor: true },
      { code: 'NZM', name: 'Hazrat Nizamuddin', lat: 28.5889, lon: 77.2535, isMajor: true },
      { code: 'DLI', name: 'Old Delhi Junction', lat: 28.6619, lon: 77.2279, isMajor: true },
      { code: 'ANVT', name: 'Anand Vihar Terminal', lat: 28.6476, lon: 77.3152, isMajor: true },
    ],
  },
  {
    cityAliases: ['pune'],
    stations: [{ code: 'PUNE', name: 'Pune Junction', lat: 18.5289, lon: 73.8744, isMajor: true }],
  },
  {
    cityAliases: ['vijayawada'],
    stations: [{ code: 'BZA', name: 'Vijayawada Junction', lat: 16.5186, lon: 80.6199, isMajor: true }],
  },
  {
    cityAliases: ['visakhapatnam', 'vizag'],
    stations: [{ code: 'VSKP', name: 'Visakhapatnam Junction', lat: 17.7219, lon: 83.2896, isMajor: true }],
  },
  {
    cityAliases: ['kochi', 'ernakulam'],
    stations: [
      { code: 'ERS', name: 'Ernakulam Junction', lat: 9.9693, lon: 76.2906, isMajor: true },
      { code: 'ERN', name: 'Ernakulam Town', lat: 9.9912, lon: 76.2877, isMajor: false },
    ],
  },
  {
    cityAliases: ['jaipur'],
    stations: [{ code: 'JP', name: 'Jaipur Junction', lat: 26.9196, lon: 75.7879, isMajor: true }],
  },
];

const STATION_NAME_TO_CODE = (() => {
  const map = new Map();
  for (const hub of IR_CITY_RAIL_HUBS) {
    for (const st of hub.stations) {
      map.set(st.name.toLowerCase(), st.code);
      const short = st.name.toLowerCase().replace(/\s+(junction|city junction|central|terminus)\b/g, '').trim();
      if (short && !map.has(short)) map.set(short, st.code);
    }
  }
  // Common alternate spellings from OSM
  map.set('mysore junction', 'MYS');
  map.set('mysore', 'MYS');
  map.set('bengaluru city', 'SBC');
  map.set('ksr bengaluru', 'SBC');
  map.set('bangalore city', 'SBC');
  map.set('chennai central', 'MAS');
  map.set('puratchi thalaivar dr. m.g.r. central', 'MAS');
  map.set('secunderabad', 'SC');
  map.set('hyderabad deccan', 'HYB');
  map.set('nampally', 'HYB');
  map.set('madgaon', 'MAO');
  map.set('margao', 'MAO');
  return map;
})();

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

function inferCodeFromName(name) {
  const norm = String(name || '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!norm) return '';
  if (STATION_NAME_TO_CODE.has(norm)) return STATION_NAME_TO_CODE.get(norm);
  for (const [key, code] of STATION_NAME_TO_CODE.entries()) {
    if (norm.includes(key) && key.length >= 5) return code;
  }
  return '';
}

/**
 * Smarter structured city/destination extractor.
 * Never treats attractions ("Abbey Falls", "Baga Beach") as the city when city/town parts are present.
 * Examples:
 *  - "Baga Beach, Goa" -> { spotName: "Baga Beach", city: "Goa" }
 *  - "Abbey Falls, Madikeri, Coorg" -> { spotName: "Abbey Falls", town: "Madikeri", city: "Coorg" }
 *  - "Whitefield, Bengaluru" -> { area: "Whitefield", city: "Bengaluru" }
 */
function parseLocationContext(label, fallbackDestination = '') {
  const cleanTokens = String(label || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .filter((s) => !COUNTRY_TOKENS.has(s.toLowerCase()));

  const nonState = cleanTokens.filter((s) => !STATE_ONLY_TOKENS.has(s.toLowerCase()));
  const parts = nonState.length ? nonState : cleanTokens;

  let spotName = '';
  let area = '';
  let town = '';
  let city = '';

  if (parts.length === 1) {
    city = parts[0];
  } else if (parts.length === 2) {
    area = parts[0];
    spotName = parts[0];
    city = parts[1];
  } else if (parts.length >= 3) {
    spotName = parts[0];
    area = parts[0];
    town = parts[parts.length - 2];
    city = parts[parts.length - 1];
  }

  if (!city && fallbackDestination) {
    const fb = parseLocationContext(fallbackDestination);
    city = fb.city;
    if (!town) town = fb.town;
  }

  // Regional alias expansion for Coorg / Goa / Bengaluru etc.
  const searchCities = [...new Set([city, town].filter(Boolean))];
  if (/coorg|kodagu/i.test(`${city} ${town} ${label}`) && !searchCities.some((c) => /madikeri/i.test(c))) {
    searchCities.unshift('Madikeri');
  }
  if (/goa/i.test(`${city} ${label}`)) {
    if (!searchCities.some((c) => /panaji|panjim/i.test(c))) searchCities.push('Panaji');
    if (!searchCities.some((c) => /madgaon|margao/i.test(c))) searchCities.push('Madgaon');
  }

  return {
    fullLabel: String(label || '').trim(),
    spotName,
    area,
    town,
    city,
    searchCities,
  };
}

function citySearchToken(label) {
  const parsed = parseLocationContext(label);
  return String(parsed.city || parsed.town || '')
    .replace(/\b(district|city|india|state)\b/gi, '')
    .trim();
}

function findReferenceStationsForLabel(label, point) {
  const haystack = String(label || '').toLowerCase();
  const parsed = parseLocationContext(label);
  const tokens = [parsed.city, parsed.town, parsed.area, haystack].filter(Boolean).map((s) => s.toLowerCase());

  const matches = [];
  for (const group of IR_CITY_RAIL_HUBS) {
    const hit = group.cityAliases.some((alias) => tokens.some((t) => t.includes(alias)));
    if (hit) {
      for (const st of group.stations) {
        const dist = point && Number.isFinite(point.lat) && Number.isFinite(point.lon)
          ? Number(haversineKm(point, { lat: st.lat, lon: st.lon }).toFixed(1))
          : null;
        matches.push({
          ...st,
          distanceKm: dist,
          source: 'IR Hub Directory',
          sourceUrl: '',
        });
      }
    }
  }
  return matches;
}

/**
 * Searches RailCore `/stations/search` using exact RailCore OpenAPI v1 schema:
 * `data.results[]`: `{ station_code, station_name, display_name, city, state, latitude, longitude, is_major, aliases }`.
 */
async function searchRailCoreStations(query, point = null) {
  const apiKey = process.env.RAILCORE_API_KEY?.trim();
  const ctx = parseLocationContext(query);
  const searchTerms = ctx.searchCities.length ? ctx.searchCities : [citySearchToken(query)].filter(Boolean);
  if (!apiKey || !searchTerms.length) return [];

  const cacheKey = `railcore:stations:${searchTerms.join('|').toLowerCase()}`;
  const hit = getCached(cacheKey);
  if (hit) return hit;

  const base = (process.env.RAILCORE_BASE_URL || 'https://ir.railcore.tech/v1').replace(/\/+$/, '');
  const collected = [];
  const seen = new Set();

  for (const term of searchTerms.slice(0, 3)) {
    const url = new URL(`${base}/stations/search`);
    url.searchParams.set('q', term);
    url.searchParams.set('limit', '15');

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

    const rows = Array.isArray(payload?.data?.results)
      ? payload.data.results
      : Array.isArray(payload?.results)
      ? payload.results
      : Array.isArray(payload?.data)
      ? payload.data
      : Array.isArray(payload?.stations)
      ? payload.stations
      : Array.isArray(payload)
      ? payload
      : [];

    for (const item of rows) {
      const code = normalizeStationCode(item.station_code || item.code || item.stationCode);
      const name = String(item.display_name || item.station_name || item.name || item.stationName || '').trim();
      const lat = Number(item.latitude ?? item.lat);
      const lon = Number(item.longitude ?? item.lon ?? item.lng);
      if (!code || !name || seen.has(code)) continue;
      seen.add(code);
      const hasCoords = Number.isFinite(lat) && Number.isFinite(lon);
      const distanceKm = hasCoords && point ? Number(haversineKm(point, { lat, lon }).toFixed(1)) : null;
      collected.push({
        code,
        name,
        bookingName: String(item.station_name || name),
        city: item.city || term,
        isMajor: Boolean(item.is_major),
        aliases: Array.isArray(item.aliases) ? item.aliases : [],
        lat: hasCoords ? lat : null,
        lon: hasCoords ? lon : null,
        distanceKm,
        source: 'RailCore API',
      });
    }
  }

  return setCached(cacheKey, collected.slice(0, 12));
}

/**
 * Fetches single station details (including coordinates) via RailCore `/stations/{code}`.
 */
async function fetchRailCoreStationByCode(stationCode) {
  const code = normalizeStationCode(stationCode);
  const apiKey = process.env.RAILCORE_API_KEY?.trim();
  if (!code || !apiKey) return null;

  const cacheKey = `railcore:station:${code}`;
  const hit = getCached(cacheKey);
  if (hit) return hit;

  const base = (process.env.RAILCORE_BASE_URL || 'https://ir.railcore.tech/v1').replace(/\/+$/, '');
  const payload = await fetchJsonSafe(
    `${base}/stations/${encodeURIComponent(code)}`,
    {
      headers: {
        'X-RailCore-Key': apiKey,
        Accept: 'application/json',
      },
    },
    6000
  );
  const item = payload?.data || payload;
  if (!item || typeof item !== 'object') return null;
  const lat = Number(item.latitude ?? item.lat);
  const lon = Number(item.longitude ?? item.lon);
  const station = {
    code: normalizeStationCode(item.station_code || code),
    name: String(item.display_name || item.station_name || code).trim(),
    lat: Number.isFinite(lat) ? lat : null,
    lon: Number.isFinite(lon) ? lon : null,
    isMajor: Boolean(item.is_major),
  };
  return setCached(cacheKey, station);
}

/**
 * Finds multiple nearby verified railway stations around coordinates using OSM Overpass.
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
        const query = `[out:json][timeout:6];node(around:${radius},${point.lat},${point.lon})["railway"="station"]["name"]["subway"!="yes"];out tags 40;`;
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
          const stationType = String(tags.station || '').toLowerCase();
          if (
            ['subway', 'light_rail', 'monorail', 'tram'].includes(stationType) ||
            tags.subway === 'yes' ||
            /\b(metro|monorail|mrts|mmts)\b/i.test(name)
          ) {
            return null;
          }
          const code =
            normalizeStationCode(tags.ref || tags['railway:ref'] || tags.station_code || tags.uic_ref) ||
            inferCodeFromName(name);
          const dist = Number(haversineKm(point, { lat, lon }).toFixed(1));
          const isMajor = /junction|central|terminus|terminal|jn\b/i.test(name);
          return {
            id: `${el.type}/${el.id}`,
            name,
            code,
            lat,
            lon,
            distanceKm: dist,
            isMajor,
            source: 'OpenStreetMap',
            sourceUrl: `https://www.openstreetmap.org/${el.type}/${el.id}`,
          };
        })
        .filter(Boolean)
        .sort((a, b) => {
          const aScore = a.distanceKm - (a.code ? 14 : 0) - (a.isMajor ? 10 : 0);
          const bScore = b.distanceKm - (b.code ? 14 : 0) - (b.isMajor ? 10 : 0);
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
      return setCached(cacheKey, deduped.slice(0, 8));
    } finally {
      lookupInFlight.delete(cacheKey);
    }
  })();

  lookupInFlight.set(cacheKey, task);
  return task;
}

/**
 * Fallback railway station lookup via Nominatim when Overpass is overloaded or returns empty.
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
    const code =
      normalizeStationCode(row.extratags?.ref || row.extratags?.['railway:ref']) ||
      inferCodeFromName(name);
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
      isMajor: /junction|central|terminus|terminal|jn\b/i.test(name),
      source: 'OSM Nominatim',
      sourceUrl: row.osm_type && row.osm_id ? `https://www.openstreetmap.org/${row.osm_type}/${row.osm_id}` : '',
    });
  };

  if (point && Number.isFinite(point.lat) && Number.isFinite(point.lon)) {
    const delta = 0.45;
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
    url.searchParams.set('limit', '10');
    const payload = await fetchJsonSafe(url.toString(), { headers }, 7000);
    (Array.isArray(payload) ? payload : []).forEach(pushRow);
  }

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
    url.searchParams.set('limit', '5');
    const payload = await fetchJsonSafe(url.toString(), { headers }, 7000);
    (Array.isArray(payload) ? payload : []).forEach(pushRow);
  }

  results.sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999));
  return setCached(cacheKey, results.slice(0, 6));
}

/**
 * Multi-station resolution for a city/destination.
 * Combines live RailCore `/stations/search`, OSM Overpass/Nominatim discovery,
 * and verified Indian Railway hub codes, ranked by accessibility + major junction status.
 */
async function resolveNearbyRailwayStations(locationLabel, point) {
  const ctx = parseLocationContext(locationLabel);
  const railQuery = ctx.city || locationLabel;

  // For hill/coastal regions without direct city railheads (Coorg -> Mysuru/Hassan/Mangaluru/Bengaluru),
  // also search regional gateway railheads via RailCore if configured.
  const railQueries = [railQuery];
  if (/coorg|kodagu|madikeri/i.test(locationLabel)) {
    railQueries.push('Mysuru', 'Mangaluru');
  } else if (/goa|panaji|baga|calangute|colva/i.test(locationLabel)) {
    railQueries.push('Madgaon', 'Thivim', 'Vasco');
  }

  const [railcoreBatches, primaryOsmStations] = await Promise.all([
    Promise.all(railQueries.slice(0, 3).map((q) => searchRailCoreStations(q, point))),
    findNearbyOsmRailwayStations(point, 45000),
  ]);
  const railcoreMatches = railcoreBatches.flat();

  let osmStations = primaryOsmStations;
  if (!osmStations.length && !railcoreMatches.length) {
    osmStations = await findNominatimRailwayStations(locationLabel, point);
  }

  const refStations = findReferenceStationsForLabel(locationLabel, point);
  const byCode = new Map();
  const byName = [];

  const mergeCandidate = (st) => {
    const code = normalizeStationCode(st.code || inferCodeFromName(st.name));
    const entry = { ...st, code };
    if (code) {
      const existing = byCode.get(code);
      if (!existing) {
        byCode.set(code, entry);
      } else {
        byCode.set(code, {
          ...existing,
          ...entry,
          name: existing.source === 'RailCore API' ? existing.name : entry.name || existing.name,
          lat: existing.lat ?? entry.lat ?? null,
          lon: existing.lon ?? entry.lon ?? null,
          distanceKm: existing.distanceKm ?? entry.distanceKm ?? null,
          isMajor: Boolean(existing.isMajor || entry.isMajor),
          sourceUrl: existing.sourceUrl || entry.sourceUrl || '',
        });
      }
    } else {
      if (!byName.some((n) => n.name.toLowerCase() === entry.name.toLowerCase())) {
        byName.push(entry);
      }
    }
  };

  railcoreMatches.forEach(mergeCandidate);
  osmStations.forEach(mergeCandidate);
  refStations.forEach(mergeCandidate);

  // Enrich remaining uncoded stations via RailCore station search (up to 3)
  if (process.env.RAILCORE_API_KEY?.trim()) {
    for (const st of byName.slice(0, 3)) {
      const matches = await searchRailCoreStations(st.name, point);
      if (matches[0]?.code) {
        st.code = matches[0].code;
        mergeCandidate(st);
      }
    }
  }

  const combined = [...byCode.values(), ...byName.filter((s) => !s.code)];

  // Rank stations by geographical accessibility + major junction significance
  // Ensure coded & major hubs always rank ahead of codeless wayside halts
  combined.sort((a, b) => {
    const aDist = a.distanceKm ?? 50;
    const bDist = b.distanceKm ?? 50;
    const aPenalty = aDist - (a.code ? 40 : 0) - (a.isMajor ? 35 : 0);
    const bPenalty = bDist - (b.code ? 40 : 0) - (b.isMajor ? 35 : 0);
    return aPenalty - bPenalty;
  });

  return combined.slice(0, 7);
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
  fetchRailCoreStationByCode,
  parseLocationContext,
  haversineKm,
  citySearchToken,
  geocodeLocation,
  IR_CITY_RAIL_HUBS,
  _testOnly: {
    inferCodeFromName,
    findReferenceStationsForLabel,
    resetCache() {
      lookupCache.clear();
      lookupInFlight.clear();
    },
  },
};

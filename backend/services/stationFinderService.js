const { haversineKm } = require('./transport/stationLookupService');

const MAX_RADIUS_METERS = 25000;
const MIN_RADIUS_METERS = 500;
const DEFAULT_RADIUS_METERS = 5000;
const PROVIDER_TIMEOUT_MS = 9000;

function finiteNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function getGooglePlacesKey() {
  return (
    process.env.GOOGLE_PLACES_API_KEY?.trim() ||
    process.env.GOOGLE_MAPS_API_KEY?.trim() ||
    ''
  );
}

function normalizeStationType(raw) {
  const value = String(raw || 'fuel').trim().toLowerCase();
  if (value === 'ev' || value === 'ev_charging' || value === 'charging' || value === 'electric_vehicle_charging_station') {
    return 'ev';
  }
  return 'fuel';
}

function clampRadius(raw) {
  const num = finiteNumber(raw);
  if (num === null) return DEFAULT_RADIUS_METERS;
  return Math.max(MIN_RADIUS_METERS, Math.min(MAX_RADIUS_METERS, Math.round(num)));
}

function extractFuelTypesFromOsm(tags = {}) {
  const fuels = [];
  const labelMap = {
    'fuel:petrol': 'Petrol',
    'fuel:octane_91': 'Petrol (91)',
    'fuel:octane_95': 'Petrol (95)',
    'fuel:octane_98': 'Petrol (98)',
    'fuel:diesel': 'Diesel',
    'fuel:cng': 'CNG',
    'fuel:lpg': 'LPG',
    'fuel:e10': 'E10',
    'fuel:electricity': 'EV Charging',
  };
  for (const [key, label] of Object.entries(labelMap)) {
    if (String(tags[key] || '').toLowerCase() === 'yes') {
      fuels.push(label);
    }
  }
  return fuels;
}

function extractConnectorsFromOsm(tags = {}) {
  const connectors = [];
  const socketMap = {
    'socket:type2': 'Type 2',
    'socket:type2_combo': 'CCS2',
    'socket:ccs': 'CCS',
    'socket:chademo': 'CHAdeMO',
    'socket:type1': 'Type 1',
    'socket:bharat_dc001': 'Bharat DC-001',
    'socket:bharat_ac001': 'Bharat AC-001',
    'socket:iec60309': 'IEC 60309',
  };
  for (const [key, label] of Object.entries(socketMap)) {
    const val = String(tags[key] || '').trim();
    if (val && val.toLowerCase() !== 'no') {
      connectors.push(val === 'yes' ? label : `${label} (${val})`);
    }
  }
  return connectors;
}

function buildAddressFromOsmTags(tags = {}) {
  const parts = [
    tags['addr:housename'],
    tags['addr:street'],
    tags['addr:suburb'] || tags['addr:neighbourhood'],
    tags['addr:city'] || tags['addr:town'] || tags['addr:village'],
    tags['addr:state'],
    tags['addr:postcode'],
  ]
    .map((p) => String(p || '').trim())
    .filter(Boolean);
  return parts.join(', ');
}

function formatGoogleConnectorType(rawType) {
  const map = {
    EV_CONNECTOR_TYPE_TYPE_1: 'Type 1',
    EV_CONNECTOR_TYPE_TYPE_2: 'Type 2',
    EV_CONNECTOR_TYPE_CCS_COMBO_1: 'CCS1',
    EV_CONNECTOR_TYPE_CCS_COMBO_2: 'CCS2',
    EV_CONNECTOR_TYPE_CHADEMO: 'CHAdeMO',
    EV_CONNECTOR_TYPE_TESLA: 'Tesla / NACS',
    EV_CONNECTOR_TYPE_J1772: 'J1772',
    EV_CONNECTOR_TYPE_GB_T: 'GB/T',
  };
  const key = String(rawType || '').toUpperCase();
  if (map[key]) return map[key];
  return key.replace(/^EV_CONNECTOR_TYPE_/, '').replace(/_/g, ' ').trim();
}

function formatGoogleFuelType(rawType) {
  const map = {
    DIESEL: 'Diesel',
    REGULAR_UNLEADED: 'Petrol',
    MIDGRADE: 'Midgrade Petrol',
    PREMIUM: 'Premium Petrol',
    SP91: 'Petrol (91)',
    SP92: 'Petrol (92)',
    SP95: 'Petrol (95)',
    SP98: 'Petrol (98)',
    SP100: 'Petrol (100)',
    LPG: 'LPG',
    CNG: 'CNG',
    E80: 'E80',
    E85: 'E85',
    BIO_DIESEL: 'Biodiesel',
    METHANE: 'Methane',
  };
  const key = String(rawType || '').toUpperCase();
  return map[key] || key.replace(/_/g, ' ').trim();
}

function mapGooglePlaceToStation(place, origin, stationType) {
  const lat = finiteNumber(place?.location?.latitude);
  const lng = finiteNumber(place?.location?.longitude);
  if (lat === null || lng === null) return null;

  const name = String(place?.displayName?.text || '').trim();
  if (!name) return null;

  const distKm = Number(haversineKm(origin, { lat, lon: lng }).toFixed(2));
  const address = String(place?.formattedAddress || '').trim();
  const openNow =
    typeof place?.currentOpeningHours?.openNow === 'boolean'
      ? place.currentOpeningHours.openNow
      : typeof place?.regularOpeningHours?.openNow === 'boolean'
      ? place.regularOpeningHours.openNow
      : null;

  const fuelOptions = Array.isArray(place?.fuelOptions?.fuelPrices)
    ? place.fuelOptions.fuelPrices
    : [];
  const fuelTypes = [...new Set(fuelOptions.map((f) => formatGoogleFuelType(f?.type)).filter(Boolean))];
  const fuelPrices = fuelOptions
    .map((f) => {
      const units = finiteNumber(f?.price?.units);
      const nanos = finiteNumber(f?.price?.nanos) || 0;
      const currencyCode = String(f?.price?.currencyCode || '').trim();
      if (units === null) return null;
      return {
        type: formatGoogleFuelType(f?.type),
        price: Number((units + nanos / 1e9).toFixed(2)),
        currency: currencyCode || 'INR',
      };
    })
    .filter(Boolean);

  const connectorAgg = Array.isArray(place?.evChargeOptions?.connectorAggregation)
    ? place.evChargeOptions.connectorAggregation
    : [];
  const connectors = connectorAgg
    .map((agg) => {
      const label = formatGoogleConnectorType(agg?.type);
      if (!label) return null;
      const kw = finiteNumber(agg?.maxChargeRateKw);
      const count = finiteNumber(agg?.count);
      const parts = [label];
      if (kw !== null) parts.push(`${Math.round(kw)} kW`);
      if (count !== null && count > 0) parts.push(`×${count}`);
      return parts.join(' · ');
    })
    .filter(Boolean);

  const chargingPoints = finiteNumber(place?.evChargeOptions?.connectorCount);
  const availablePoints = connectorAgg.reduce((sum, agg) => {
    const avail = finiteNumber(agg?.availableCount);
    return avail !== null ? sum + avail : sum;
  }, 0);
  const hasAvailability = connectorAgg.some((agg) => finiteNumber(agg?.availableCount) !== null);

  return {
    id: String(place.id || `g-${lat}-${lng}`),
    name,
    type: stationType,
    lat,
    lng,
    distanceKm: distKm,
    address,
    openNow,
    openingHours: '',
    operator: '',
    fuelTypes: stationType === 'fuel' ? fuelTypes : [],
    fuelPrices: stationType === 'fuel' ? fuelPrices : [],
    connectors: stationType === 'ev' ? connectors : [],
    connectorCount: stationType === 'ev' ? chargingPoints : null,
    availableConnectors: stationType === 'ev' && hasAvailability ? availablePoints : null,
    mapsUri: String(place?.googleMapsUri || '').trim(),
    source: 'Google Places',
  };
}

async function fetchFromGooglePlaces({ lat, lng, stationType, radiusMeters }) {
  const apiKey = getGooglePlacesKey();
  if (!apiKey) return { stations: [], error: 'unconfigured' };

  const includedType =
    stationType === 'ev' ? 'electric_vehicle_charging_station' : 'gas_station';

  const baseFields = [
    'places.id',
    'places.displayName',
    'places.formattedAddress',
    'places.location',
    'places.types',
    'places.currentOpeningHours.openNow',
    'places.googleMapsUri',
  ];
  const extraFields =
    stationType === 'ev'
      ? ['places.evChargeOptions']
      : ['places.fuelOptions'];

  const runSearch = async (fields) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), PROVIDER_TIMEOUT_MS);
    try {
      const response = await fetch('https://places.googleapis.com/v1/places:searchNearby', {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask': fields.join(','),
        },
        body: JSON.stringify({
          includedTypes: [includedType],
          maxResultCount: 20,
          rankPreference: 'DISTANCE',
          locationRestriction: {
            circle: {
              center: { latitude: lat, longitude: lng },
              radius: radiusMeters,
            },
          },
        }),
      });
      return { ok: response.ok, status: response.status, payload: await response.json().catch(() => null) };
    } finally {
      clearTimeout(timer);
    }
  };

  try {
    let result = await runSearch([...baseFields, ...extraFields]);
    // Retry without optional fuel/EV options if the project SKU/key rejects extended fields.
    if (!result.ok && (result.status === 400 || result.status === 403)) {
      result = await runSearch(baseFields);
    }
    if (!result.ok) {
      return { stations: [], error: `http_${result.status}` };
    }
    const rawPlaces = Array.isArray(result.payload?.places) ? result.payload.places : [];
    const stations = rawPlaces
      .map((place) => mapGooglePlaceToStation(place, { lat, lon: lng }, stationType))
      .filter(Boolean)
      .sort((a, b) => a.distanceKm - b.distanceKm);
    return { stations, error: null };
  } catch {
    return { stations: [], error: 'network' };
  }
}

async function fetchFromOsmOverpass({ lat, lng, stationType, radiusMeters }) {
  const amenity = stationType === 'ev' ? 'charging_station' : 'fuel';
  const query = `[out:json][timeout:8];(node(around:${radiusMeters},${lat},${lng})["amenity"="${amenity}"];way(around:${radiusMeters},${lat},${lng})["amenity"="${amenity}"];);out center tags 35;`;

  const configuredPrimary = process.env.OSM_OVERPASS_URL?.trim();
  const fallbackList = (process.env.OSM_OVERPASS_FALLBACK_URLS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const endpoints = [
    ...(configuredPrimary && configuredPrimary.toLowerCase() !== 'auto' ? [configuredPrimary] : []),
    ...fallbackList,
    'https://overpass-api.de/api/interpreter',
    'https://overpass.private.coffee/api/interpreter',
  ];

  const uniqueEndpoints = [...new Set(endpoints)];

  for (const endpoint of uniqueEndpoints) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), PROVIDER_TIMEOUT_MS);
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'User-Agent': process.env.OSM_USER_AGENT || 'Wanderly/1.0 (nearby station finder)',
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
        },
        body: new URLSearchParams({ data: query }).toString(),
      });
      if (!response.ok) continue;
      const payload = await response.json().catch(() => null);
      if (!Array.isArray(payload?.elements)) continue;

      const stations = [];
      const seen = new Set();
      for (const el of payload.elements) {
        const elLat = finiteNumber(el.lat ?? el.center?.lat);
        const elLng = finiteNumber(el.lon ?? el.center?.lon);
        if (elLat === null || elLng === null) continue;

        const tags = el.tags || {};
        const name = String(
          tags['name:en'] ||
            tags.name ||
            tags.brand ||
            tags.operator ||
            (stationType === 'ev' ? 'EV Charging Station' : 'Fuel Station')
        ).trim();

        const dedupeKey = `${name.toLowerCase()}-${elLat.toFixed(4)}-${elLng.toFixed(4)}`;
        if (seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);

        const capacityNum = finiteNumber(tags.capacity);
        const distKm = Number(haversineKm({ lat, lon: lng }, { lat: elLat, lon: elLng }).toFixed(2));
        stations.push({
          id: `osm-${el.type}-${el.id}`,
          name,
          type: stationType,
          lat: elLat,
          lng: elLng,
          distanceKm: distKm,
          address: buildAddressFromOsmTags(tags),
          openNow: null,
          openingHours: String(tags.opening_hours || '').trim(),
          operator: String(tags.operator || tags.brand || '').trim(),
          fuelTypes: stationType === 'fuel' ? extractFuelTypesFromOsm(tags) : [],
          fuelPrices: [],
          connectors: stationType === 'ev' ? extractConnectorsFromOsm(tags) : [],
          connectorCount: stationType === 'ev' && capacityNum !== null ? Math.round(capacityNum) : null,
          availableConnectors: null,
          mapsUri: `https://www.google.com/maps/dir/?api=1&destination=${elLat},${elLng}&travelmode=driving`,
          source: 'OpenStreetMap',
        });
      }

      stations.sort((a, b) => a.distanceKm - b.distanceKm);
      return { stations: stations.slice(0, 25), error: null };
    } catch {
      continue;
    } finally {
      clearTimeout(timer);
    }
  }

  return { stations: [], error: 'unavailable' };
}

/**
 * Finds nearby fuel stations or EV charging stations strictly using live providers:
 *   1. Google Places API (New) (when GOOGLE_PLACES_API_KEY or GOOGLE_MAPS_API_KEY is configured)
 *   2. OpenStreetMap Overpass API fallback
 * Never returns fabricated/mock station records.
 */
async function findNearbyStations({ lat, lng, type, radiusMeters }) {
  const stationType = normalizeStationType(type);
  const clampedRadius = clampRadius(radiusMeters);

  const googleResult = await fetchFromGooglePlaces({
    lat,
    lng,
    stationType,
    radiusMeters: clampedRadius,
  });

  if (googleResult.stations.length > 0) {
    return {
      type: stationType,
      radiusMeters: clampedRadius,
      provider: 'Google Places',
      stations: googleResult.stations,
    };
  }

  const osmResult = await fetchFromOsmOverpass({
    lat,
    lng,
    stationType,
    radiusMeters: clampedRadius,
  });

  if (osmResult.stations.length > 0 || !osmResult.error) {
    return {
      type: stationType,
      radiusMeters: clampedRadius,
      provider: 'OpenStreetMap',
      stations: osmResult.stations,
    };
  }

  const error = new Error(
    'Nearby station services are temporarily unavailable. Please try again in a moment.'
  );
  error.statusCode = 502;
  throw error;
}

module.exports = {
  findNearbyStations,
  normalizeStationType,
  clampRadius,
};

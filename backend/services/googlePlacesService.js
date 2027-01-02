const {
  GoogleMapsError,
  requirePlacesApiKey,
  getPlacesApiKey,
  googleMapsFetch,
  withInFlightDedupe,
  getCache,
  setCache,
  isValidCoordinates,
  haversineKm,
  normalizeCountryCode,
} = require('./googleMapsService');
const { parseGoogleOpeningHours } = require('../utils/openingHours');

const GEOCODE_CACHE_TTL_MS = 60 * 60 * 1000;
const PLACES_CACHE_TTL_MS = 30 * 60 * 1000;
const PHOTO_CACHE_TTL_MS = 6 * 60 * 60 * 1000;

const REJECTED_GOOGLE_TYPES = new Set([
  'real_estate_agency',
  'insurance_agency',
  'lawyer',
  'accounting',
  'travel_agency',
  'tour_agency',
  'car_dealer',
  'car_rental',
  'car_repair',
  'moving_company',
  'storage',
  'bank',
  'atm',
  'dentist',
  'doctor',
  'hospital',
  'pharmacy',
  'funeral_home',
  'cemetery',
]);

const FOOD_GOOGLE_TYPES = new Set([
  'restaurant',
  'cafe',
  'bakery',
  'coffee_shop',
  'tea_house',
  'ice_cream_shop',
  'dessert_shop',
  'fast_food_restaurant',
  'vegetarian_restaurant',
  'vegan_restaurant',
  'indian_restaurant',
  'seafood_restaurant',
  'breakfast_restaurant',
  'brunch_restaurant',
  'bistro',
  'bar',
  'pub',
  'food_court',
]);

const ATTRACTION_GOOGLE_TYPES = new Set([
  'tourist_attraction',
  'historical_landmark',
  'cultural_landmark',
  'monument',
  'museum',
  'art_gallery',
  'national_park',
  'state_park',
  'park',
  'garden',
  'botanical_garden',
  'zoo',
  'aquarium',
  'amusement_park',
  'theme_park',
  'water_park',
  'beach',
  'hiking_area',
  'scenic_spot',
  'observation_deck',
  'marina',
  'wildlife_park',
  'wildlife_refuge',
  'hindu_temple',
  'church',
  'mosque',
  'synagogue',
  'place_of_worship',
  'market',
  'shopping_mall',
  'spa',
  'planetarium',
  'performing_arts_theater',
]);

const PRICE_LEVEL_LABELS = {
  PRICE_LEVEL_FREE: 'Free entry',
  PRICE_LEVEL_INEXPENSIVE: 'Budget-friendly tier (approx. estimate — not live menu prices)',
  PRICE_LEVEL_MODERATE: 'Moderate tier (approx. estimate — not live menu prices)',
  PRICE_LEVEL_EXPENSIVE: 'Upscale tier (approx. estimate — not live menu prices)',
  PRICE_LEVEL_VERY_EXPENSIVE: 'Luxury tier (approx. estimate — not live menu prices)',
};

function cleanPlaceId(rawId) {
  const id = String(rawId || '').trim();
  if (!id) return '';
  return id.startsWith('places/') ? id.slice('places/'.length) : id;
}

function addressComponentValue(components, type, useShort = false) {
  if (!Array.isArray(components)) return '';
  const match = components.find((comp) => Array.isArray(comp?.types) && comp.types.includes(type));
  if (!match) return '';
  return String((useShort ? match.shortText : match.longText) || match.longText || match.shortText || '').trim();
}

function buildCompactLocation(formattedAddress, components, fallback = '') {
  const locality =
    addressComponentValue(components, 'sublocality_level_1') ||
    addressComponentValue(components, 'neighborhood') ||
    addressComponentValue(components, 'locality') ||
    addressComponentValue(components, 'administrative_area_level_2');
  const city =
    addressComponentValue(components, 'locality') ||
    addressComponentValue(components, 'administrative_area_level_2');
  const parts = [locality, city].filter((part, idx, arr) => part && arr.indexOf(part) === idx);
  if (parts.length) return parts.join(', ');
  if (formattedAddress) {
    return formattedAddress.split(',').slice(0, 2).map((s) => s.trim()).filter(Boolean).join(', ');
  }
  return fallback;
}

function isNonTouristPlace(name, types = []) {
  if (/\b(graveyard|cemetery|crematorium|burial ground)\b/i.test(String(name || ''))) {
    return true;
  }
  if (!Array.isArray(types) || !types.length) return false;
  const hasGoodType = types.some((t) => ATTRACTION_GOOGLE_TYPES.has(t) || FOOD_GOOGLE_TYPES.has(t));
  if (hasGoodType) return false;
  return types.some((t) => REJECTED_GOOGLE_TYPES.has(t));
}

function deriveCategory(types = [], primaryType = '', kind = 'attraction') {
  const preferred = primaryType || types.find((t) => (kind === 'food' ? FOOD_GOOGLE_TYPES.has(t) : ATTRACTION_GOOGLE_TYPES.has(t))) || types[0] || kind;
  return String(preferred || kind).replaceAll('_', ' ');
}

function normalizeGooglePlace(raw, { kindHint = '', destinationPoint = null } = {}) {
  const placeId = cleanPlaceId(raw?.id || raw?.name);
  const name = String(raw?.displayName?.text || '').trim();
  const lat = Number(raw?.location?.latitude);
  const lon = Number(raw?.location?.longitude);
  if (!placeId || !name || !isValidCoordinates(lat, lon)) return null;

  const types = Array.isArray(raw.types) ? raw.types.map((t) => String(t).toLowerCase()) : [];
  const primaryType = String(raw.primaryType || '').toLowerCase();
  if (isNonTouristPlace(name, types)) return null;

  const hasFoodType = FOOD_GOOGLE_TYPES.has(primaryType) || (!ATTRACTION_GOOGLE_TYPES.has(primaryType) && types.some((t) => FOOD_GOOGLE_TYPES.has(t)));
  const isFood =
    hasFoodType ||
    (kindHint === 'food' && !ATTRACTION_GOOGLE_TYPES.has(primaryType));

  const kind = isFood ? 'food' : 'attraction';
  const components = raw.addressComponents || [];
  const countryCode = normalizeCountryCode(addressComponentValue(components, 'country', true));
  const countryName = addressComponentValue(components, 'country', false);
  const stateName = addressComponentValue(components, 'administrative_area_level_1', false);
  const city =
    addressComponentValue(components, 'locality', false) ||
    addressComponentValue(components, 'administrative_area_level_2', false);

  const formattedAddress = String(raw.formattedAddress || '').trim();
  const location = buildCompactLocation(formattedAddress, components, city);
  const parsedHours = parseGoogleOpeningHours(raw.regularOpeningHours);
  const priceLevel = typeof raw.priceLevel === 'string' ? raw.priceLevel : '';
  const priceLevelLabel = PRICE_LEVEL_LABELS[priceLevel] || '';
  const rating = Number.isFinite(Number(raw.rating)) ? Number(raw.rating) : null;
  const userRatingCount = Number.isFinite(Number(raw.userRatingCount)) ? Number(raw.userRatingCount) : 0;
  const googleMapsUri =
    typeof raw.googleMapsUri === 'string' && raw.googleMapsUri.startsWith('https://')
      ? raw.googleMapsUri
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}&query_place_id=${encodeURIComponent(placeId)}`;

  const description = String(raw.editorialSummary?.text || '').trim().slice(0, 300);
  const firstPhotoName = typeof raw.photos?.[0]?.name === 'string' ? raw.photos[0].name : '';

  const distKm = destinationPoint && isValidCoordinates(destinationPoint.lat, destinationPoint.lon)
    ? Number(haversineKm(destinationPoint, { lat, lon }).toFixed(2))
    : null;

  return {
    id: `gplace_${placeId}`,
    googlePlaceId: placeId,
    name: name.slice(0, 160),
    kind,
    category: deriveCategory(types, primaryType, kind),
    types,
    primaryType,
    location: location || city || formattedAddress,
    address: formattedAddress || location,
    city,
    stateName,
    lat,
    lon,
    countryCode,
    countryName,
    rating,
    userRatingCount,
    priceLevel,
    priceLevelLabel,
    description,
    openingHours: parsedHours.label,
    openingHoursRaw: parsedHours.raw,
    openingHoursVerified: parsedHours.verified,
    operatingDays: parsedHours.operatingDays,
    parsedOpeningHours: parsedHours,
    photoName: firstPhotoName,
    source: 'google_places',
    sourceUrl: googleMapsUri,
    googleMapsUri,
    distanceFromDestinationKm: distKm,
  };
}

function destinationFieldMask() {
  return [
    'places.id',
    'places.displayName',
    'places.formattedAddress',
    'places.addressComponents',
    'places.location',
    'places.viewport',
    'places.types',
    'places.primaryType',
    'places.googleMapsUri',
  ].join(',');
}

function searchPlaceFieldMask(includePhotoNames = true) {
  const fields = [
    'places.id',
    'places.displayName',
    'places.formattedAddress',
    'places.addressComponents',
    'places.location',
    'places.types',
    'places.primaryType',
    'places.rating',
    'places.userRatingCount',
    'places.priceLevel',
    'places.regularOpeningHours',
    'places.editorialSummary',
    'places.googleMapsUri',
    'places.businessStatus',
  ];
  if (includePhotoNames) {
    fields.push('places.photos');
  }
  return fields.join(',');
}

function viewportRadiusKm(viewport, center) {
  const low = viewport?.low;
  const high = viewport?.high;
  if (!low || !high || !center) return 25;
  const spanKm = haversineKm(
    { lat: Number(low.latitude), lon: Number(low.longitude) },
    { lat: Number(high.latitude), lon: Number(high.longitude) }
  );
  if (!Number.isFinite(spanKm) || spanKm <= 0) return 25;
  return Math.max(12, Math.min(220, Math.round(spanKm / 2)));
}

/**
 * Resolves a destination or starting-location string into verified coordinates & boundary metadata
 * using Google Places API (New) Text Search.
 */
async function geocodePlace(query, { required = true, biasPoint = null, errorLabel = 'destination' } = {}) {
  const cleanQuery = String(query || '').trim();
  if (!cleanQuery) return null;

  const cacheKey = `gplaces:geocode:${cleanQuery.toLowerCase()}`;
  const cachedHit = getCache(cacheKey);
  if (cachedHit) return cachedHit;

  const apiKey = getPlacesApiKey();
  if (!apiKey) {
    if (required) {
      throw new GoogleMapsError(
        'Google Maps Places service is not configured. Set GOOGLE_MAPS_API_KEY in the backend environment.',
        503,
        'GOOGLE_MAPS_UNCONFIGURED'
      );
    }
    return null;
  }

  try {
    const result = await withInFlightDedupe(cacheKey, async () => {
      const body = { textQuery: cleanQuery, maxResultCount: 1, languageCode: 'en' };
      if (biasPoint && isValidCoordinates(biasPoint.lat, biasPoint.lon)) {
        body.locationBias = {
          circle: {
            center: { latitude: Number(biasPoint.lat), longitude: Number(biasPoint.lon) },
            radius: 35000,
          },
        };
      }
      const payload = await googleMapsFetch('https://places.googleapis.com/v1/places:searchText', {
        method: 'POST',
        apiKey,
        fieldMask: destinationFieldMask(),
        serviceLabel: 'Google Places Geocoding',
        statKey: 'placesTextSearchRequests',
        body,
      });

      const candidate = payload?.places?.[0];
      if (!candidate || !isValidCoordinates(candidate.location?.latitude, candidate.location?.longitude)) {
        return null;
      }

      const lat = Number(candidate.location.latitude);
      const lon = Number(candidate.location.longitude);
      const components = candidate.addressComponents || [];
      const types = Array.isArray(candidate.types) ? candidate.types.map((t) => String(t).toLowerCase()) : [];
      const primaryType = String(candidate.primaryType || '').toLowerCase();
      const countryCode = normalizeCountryCode(addressComponentValue(components, 'country', true));
      const countryName = addressComponentValue(components, 'country', false);
      const stateName = addressComponentValue(components, 'administrative_area_level_1', false);
      const city =
        addressComponentValue(components, 'locality', false) ||
        addressComponentValue(components, 'administrative_area_level_2', false);
      const isRegionWide =
        types.includes('administrative_area_level_1') ||
        primaryType === 'administrative_area_level_1' ||
        viewportRadiusKm(candidate.viewport, { lat, lon }) > 75;

      const googlePlaceId = cleanPlaceId(candidate.id);
      const viewport = candidate.viewport || null;
      const boundingBox = viewport?.low && viewport?.high
        ? [Number(viewport.low.latitude), Number(viewport.high.latitude), Number(viewport.low.longitude), Number(viewport.high.longitude)]
        : [];

      const point = {
        lat,
        lon,
        displayName: String(candidate.displayName?.text || cleanQuery).trim(),
        formattedAddress: String(candidate.formattedAddress || cleanQuery).trim(),
        googlePlaceId,
        placeId: googlePlaceId,
        countryCode,
        countryName,
        stateName,
        city,
        types,
        isRegionWide,
        recommendedRadiusKm: isRegionWide ? Math.min(180, viewportRadiusKm(viewport, { lat, lon })) : 25,
        boundingBox,
        viewport,
        sourceId: `gplace_${googlePlaceId}`,
        sourceUrl:
          candidate.googleMapsUri ||
          `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(cleanQuery)}&query_place_id=${encodeURIComponent(googlePlaceId)}`,
      };
      return setCache(cacheKey, point, GEOCODE_CACHE_TTL_MS);
    });

    if (!result && required) {
      throw new GoogleMapsError(
        `Google Maps could not locate this ${errorLabel}. Check the spelling and try again.`,
        422,
        'GOOGLE_PLACE_NOT_FOUND'
      );
    }
    return result;
  } catch (error) {
    if (!required) return null;
    if (error instanceof GoogleMapsError) throw error;
    throw new GoogleMapsError(`Unable to verify ${errorLabel} via Google Maps.`, 503);
  }
}

async function geocodeDestination(destination, required = true) {
  return geocodePlace(destination, { required, errorLabel: 'destination' });
}

async function geocodeLocation(query, required = false) {
  return geocodePlace(query, { required, errorLabel: 'starting location' });
}

async function textSearchPlaces(textQuery, { destinationPoint, maxResultCount = 20, radiusMeters = 30000, includedType = '' } = {}) {
  const apiKey = requirePlacesApiKey();
  const body = {
    textQuery,
    maxResultCount: Math.max(1, Math.min(20, maxResultCount)),
    languageCode: 'en',
  };
  if (includedType) body.includedType = includedType;
  if (destinationPoint && isValidCoordinates(destinationPoint.lat, destinationPoint.lon)) {
    body.locationBias = {
      circle: {
        center: { latitude: Number(destinationPoint.lat), longitude: Number(destinationPoint.lon) },
        radius: Math.max(1000, Math.min(50000, Number(radiusMeters) || 30000)),
      },
    };
    if (destinationPoint.countryCode) {
      body.regionCode = destinationPoint.countryCode.toUpperCase();
    }
  }

  const payload = await googleMapsFetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    apiKey,
    fieldMask: searchPlaceFieldMask(true),
    serviceLabel: 'Google Places Search',
    statKey: 'placesTextSearchRequests',
    body,
  });

  return Array.isArray(payload?.places) ? payload.places : [];
}

async function nearbySearchPlaces(destinationPoint, { includedTypes, maxResultCount = 20, radiusMeters = 25000, rankPreference = 'POPULARITY' } = {}) {
  if (!destinationPoint || !isValidCoordinates(destinationPoint.lat, destinationPoint.lon)) return [];
  const apiKey = requirePlacesApiKey();
  const body = {
    includedTypes,
    maxResultCount: Math.max(1, Math.min(20, maxResultCount)),
    rankPreference,
    languageCode: 'en',
    locationRestriction: {
      circle: {
        center: { latitude: Number(destinationPoint.lat), longitude: Number(destinationPoint.lon) },
        radius: Math.max(500, Math.min(50000, Number(radiusMeters) || 25000)),
      },
    },
  };

  const payload = await googleMapsFetch('https://places.googleapis.com/v1/places:searchNearby', {
    method: 'POST',
    apiKey,
    fieldMask: searchPlaceFieldMask(true),
    serviceLabel: 'Google Places Nearby',
    statKey: 'placesNearbyRequests',
    body,
  });

  return Array.isArray(payload?.places) ? payload.places : [];
}

function buildInterestTextQueries(destinationLabel, preferences = {}) {
  const joined = [
    preferences.vibe || '',
    ...(preferences.interests || []),
    ...(preferences.activityPreferences || []),
  ]
    .join(' ')
    .toLowerCase();

  const queries = [
    `top tourist attractions landmarks in ${destinationLabel}`,
  ];

  if (/\b(nature|hill|mountain|scenic|waterfall|wildlife|lake|park|eco)\b/.test(joined)) {
    queries.push(`nature scenic viewpoints waterfalls parks in ${destinationLabel}`);
  }
  if (/\b(cultur|heritage|histor|museum|temple|fort|palace|art|architect)\b/.test(joined)) {
    queries.push(`historical forts museums heritage temples in ${destinationLabel}`);
  }
  if (/\b(adventure|trek|hike|outdoor|raft|camp)\b/.test(joined)) {
    queries.push(`outdoor adventure trekking spots in ${destinationLabel}`);
  }
  if (/\b(beach|coast|island|sea)\b/.test(joined)) {
    queries.push(`beaches coastal attractions in ${destinationLabel}`);
  }
  if (/\b(shop|market|bazaar|nightlife)\b/.test(joined)) {
    queries.push(`famous local markets shopping areas in ${destinationLabel}`);
  }
  if (/\b(new|hidden|trending|unique)\b/.test(joined)) {
    queries.push(`newly opened popular attractions experiences in ${destinationLabel}`);
  }

  return [...new Set(queries)].slice(0, 4);
}

function buildFoodQueries(destinationLabel, preferences = {}) {
  const foodPrefs = [...new Set((preferences.foodPreferences || []).filter(Boolean))];
  const queries = [`popular local restaurants and cafes in ${destinationLabel}`];
  if (foodPrefs.length) {
    queries.push(`${foodPrefs.slice(0, 3).join(' ')} restaurants and cafes in ${destinationLabel}`);
  }
  return queries;
}

/**
 * Discovers real attractions and dining places using Google Places API (New).
 * Replaces Overpass, Nominatim POI fallback, Geoapify, OpenTripMap, and curated OSM datasets.
 */
async function discoverDestinationPlaces(destination, startingLocation = '', existingDestinationPoint = null, preferences = {}) {
  const destinationLabel = String(destination || '').trim();
  const originLabel = String(startingLocation || '').trim();

  const [destinationPoint, originPoint] = await Promise.all([
    existingDestinationPoint && isValidCoordinates(existingDestinationPoint.lat, existingDestinationPoint.lon)
      ? Promise.resolve(existingDestinationPoint)
      : geocodeDestination(destinationLabel, true),
    originLabel && originLabel.toLowerCase() !== destinationLabel.toLowerCase()
      ? geocodeLocation(originLabel, false)
      : Promise.resolve(null),
  ]);

  const prefSig = [
    preferences.vibe || '',
    (preferences.interests || []).slice(0, 4).join(','),
    (preferences.foodPreferences || []).slice(0, 3).join(','),
  ]
    .join('|')
    .toLowerCase();

  const cacheKey = `gplaces:research:${destinationPoint.googlePlaceId || destinationLabel.toLowerCase()}:${prefSig}`;
  const cachedHit = getCache(cacheKey);
  if (cachedHit) {
    return { ...cachedHit, originPoint: originPoint || cachedHit.originPoint };
  }

  return withInFlightDedupe(cacheKey, async () => {
    const searchRadiusMeters = Math.min(50000, Math.round((destinationPoint.recommendedRadiusKm || 25) * 1000));
    const attractionQueries = buildInterestTextQueries(destinationLabel, preferences);
    const foodQueries = buildFoodQueries(destinationLabel, preferences);

    const searchTasks = [
      nearbySearchPlaces(destinationPoint, {
        includedTypes: ['tourist_attraction', 'historical_landmark', 'museum', 'park', 'national_park', 'art_gallery'],
        radiusMeters: searchRadiusMeters,
        maxResultCount: 20,
      }).catch(() => []),
      nearbySearchPlaces(destinationPoint, {
        includedTypes: ['restaurant', 'cafe', 'bakery', 'coffee_shop'],
        radiusMeters: Math.min(25000, searchRadiusMeters),
        maxResultCount: 20,
      }).catch(() => []),
      ...attractionQueries.map((q) =>
        textSearchPlaces(q, { destinationPoint, radiusMeters: searchRadiusMeters, maxResultCount: 20 }).catch(() => [])
      ),
      ...foodQueries.map((q) =>
        textSearchPlaces(q, { destinationPoint, radiusMeters: Math.min(25000, searchRadiusMeters), maxResultCount: 15 }).catch(() => [])
      ),
    ];

    const batches = await Promise.all(searchTasks);
    const attractionsById = new Map();
    const foodById = new Map();

    const maxAllowedKm = destinationPoint.isRegionWide ? 240 : Math.max(38, (destinationPoint.recommendedRadiusKm || 25) + 15);

    const ingest = (rawPlaces, explicitKind = '') => {
      for (const raw of rawPlaces || []) {
        if (raw?.businessStatus === 'CLOSED_PERMANENTLY') continue;
        const normalized = normalizeGooglePlace(raw, { kindHint: explicitKind, destinationPoint });
        if (!normalized) continue;
        if (
          destinationPoint.countryCode &&
          normalized.countryCode &&
          normalized.countryCode !== destinationPoint.countryCode
        ) {
          continue;
        }
        if (
          Number.isFinite(normalized.distanceFromDestinationKm) &&
          normalized.distanceFromDestinationKm > maxAllowedKm
        ) {
          continue;
        }
        if (normalized.kind === 'food') {
          if (!foodById.has(normalized.id)) foodById.set(normalized.id, normalized);
        } else if (!attractionsById.has(normalized.id)) {
          attractionsById.set(normalized.id, normalized);
        }
      }
    };

    ingest(batches[0], 'attraction');
    ingest(batches[1], 'food');
    batches.slice(2, 2 + attractionQueries.length).forEach((batch) => ingest(batch, 'attraction'));
    batches.slice(2 + attractionQueries.length).forEach((batch) => ingest(batch, 'food'));

    const attractions = [...attractionsById.values()];
    const food = [...foodById.values()];

    if (attractions.length < 1) {
      throw new GoogleMapsError(
        `Google Maps found no verified tourist attractions near ${destinationLabel}. Try a broader city or region name.`,
        422,
        'GOOGLE_NO_ATTRACTIONS'
      );
    }

    const result = {
      scope: destinationPoint.isRegionWide ? 'region_wide' : 'city',
      regionName: destinationPoint.stateName || destinationPoint.displayName || destinationLabel,
      destinationPoint,
      originPoint,
      attractions,
      food,
      sourceProvider: 'google_places',
    };

    return setCache(cacheKey, result, PLACES_CACHE_TTL_MS);
  });
}

/**
 * Fetches Google Place Details selectively when additional hours/summary/photos are needed.
 */
async function fetchPlaceDetails(placeId, fields = 'id,displayName,formattedAddress,location,rating,userRatingCount,priceLevel,regularOpeningHours,editorialSummary,googleMapsUri,photos') {
  const cleanId = cleanPlaceId(placeId);
  if (!cleanId) return null;

  const cacheKey = `gplaces:detail:${cleanId}:${fields}`;
  const cachedHit = getCache(cacheKey);
  if (cachedHit) return cachedHit;

  const apiKey = getPlacesApiKey();
  if (!apiKey) return null;

  try {
    const payload = await googleMapsFetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(cleanId)}`, {
      method: 'GET',
      apiKey,
      fieldMask: fields,
      serviceLabel: 'Google Place Details',
      statKey: 'placesDetailsRequests',
    });
    const normalized = normalizeGooglePlace(payload);
    if (normalized) setCache(cacheKey, normalized, PLACES_CACHE_TTL_MS);
    return normalized;
  } catch (error) {
    console.warn(`[GooglePlaces] Place details failed for ${cleanId}: ${String(error.message || 'failed').slice(0, 120)}`);
    return null;
  }
}

/**
 * Resolves a safe Google Place Photo CDN URL using `skipHttpRedirect=true` without exposing API keys.
 */
async function resolveGooglePhotoUri(photoName) {
  if (!photoName || !/^places\/[^/]+\/photos\/[^/]+$/.test(String(photoName).trim())) {
    return '';
  }
  const cacheKey = `gplaces:photo:${photoName}`;
  const cachedHit = getCache(cacheKey);
  if (cachedHit !== null) return cachedHit;

  const apiKey = getPlacesApiKey();
  if (!apiKey) return '';

  try {
    const payload = await googleMapsFetch(
      `https://places.googleapis.com/v1/${photoName}/media?maxWidthPx=900&skipHttpRedirect=true`,
      {
        method: 'GET',
        apiKey,
        serviceLabel: 'Google Place Photos',
        statKey: 'placesPhotoRequests',
        timeoutMs: 6000,
        retries: 0,
      }
    );
    const uri = typeof payload?.photoUri === 'string' ? payload.photoUri.trim() : '';
    if (!uri || !uri.startsWith('https://') || /[?&]key=/i.test(uri)) {
      return '';
    }
    return setCache(cacheKey, uri, PHOTO_CACHE_TTL_MS);
  } catch {
    return '';
  }
}

/**
 * Verifies a manually entered itinerary activity against Google Places API (New).
 */
async function verifyActivityLocation({ title, location, destination, centerCoords }) {
  const apiKey = getPlacesApiKey();
  if (!apiKey) return null;

  const query = [title, location, destination]
    .map((v) => String(v || '').trim())
    .filter(Boolean)
    .filter((v, idx, arr) => arr.indexOf(v) === idx)
    .join(', ');
  if (!query) return null;

  const hasCenter = Array.isArray(centerCoords) && centerCoords.length === 2 && isValidCoordinates(centerCoords[0], centerCoords[1]);
  const centerPoint = hasCenter ? { lat: Number(centerCoords[0]), lon: Number(centerCoords[1]) } : null;

  try {
    const rawPlaces = await textSearchPlaces(query, {
      destinationPoint: centerPoint,
      radiusMeters: 40000,
      maxResultCount: 3,
    });

    for (const raw of rawPlaces) {
      const normalized = normalizeGooglePlace(raw, { kindHint: 'attraction', destinationPoint: centerPoint });
      if (!normalized) continue;
      if (centerPoint && Number.isFinite(normalized.distanceFromDestinationKm) && normalized.distanceFromDestinationKm > 60) {
        continue;
      }
      return {
        coords: [normalized.lat, normalized.lon],
        googlePlaceId: normalized.googlePlaceId,
        sourceId: normalized.id,
        sourceUrl: normalized.googleMapsUri,
        googleMapsUri: normalized.googleMapsUri,
        address: normalized.address || normalized.location,
        rating: normalized.rating,
        userRatingCount: normalized.userRatingCount,
        openingHours: normalized.openingHours,
      };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Finds railway stations around coordinates using Google Places API (New),
 * replacing legacy Overpass and Nominatim station searches.
 */
async function searchNearbyStations(locationLabel, point = null, { type = 'train_station', radiusMeters = 45000 } = {}) {
  const apiKey = getPlacesApiKey();
  if (!apiKey) return [];

  const cleanLabel = String(locationLabel || '').trim();
  const cacheKey = `gplaces:stations:${type}:${cleanLabel.toLowerCase()}:${point ? `${Number(point.lat).toFixed(2)},${Number(point.lon).toFixed(2)}` : 'none'}`;
  const cachedHit = getCache(cacheKey);
  if (cachedHit) return cachedHit;

  try {
    const tasks = [];
    if (point && isValidCoordinates(point.lat, point.lon)) {
      tasks.push(
        nearbySearchPlaces(point, {
          includedTypes: [type],
          radiusMeters: Math.min(50000, radiusMeters),
          maxResultCount: 10,
          rankPreference: 'DISTANCE',
        }).catch(() => [])
      );
    }
    if (cleanLabel) {
      tasks.push(
        textSearchPlaces(`railway stations in ${cleanLabel}`, {
          destinationPoint: point,
          radiusMeters: Math.min(50000, radiusMeters),
          maxResultCount: 10,
        }).catch(() => [])
      );
    }

    const batches = await Promise.all(tasks);
    const seen = new Map();
    for (const raw of batches.flat()) {
      const placeId = cleanPlaceId(raw?.id);
      const name = String(raw?.displayName?.text || '').trim();
      const lat = Number(raw?.location?.latitude);
      const lon = Number(raw?.location?.longitude);
      if (!placeId || !name || !isValidCoordinates(lat, lon)) continue;
      if (seen.has(placeId)) continue;
      const distKm = point && isValidCoordinates(point.lat, point.lon)
        ? Number(haversineKm(point, { lat, lon }).toFixed(1))
        : null;
      seen.set(placeId, {
        id: `gplace_${placeId}`,
        googlePlaceId: placeId,
        name,
        lat,
        lon,
        distanceKm: distKm,
        source: 'Google Places API',
        sourceUrl: raw.googleMapsUri || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}&query_place_id=${encodeURIComponent(placeId)}`,
      });
    }

    const list = [...seen.values()].sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999));
    return setCache(cacheKey, list, PLACES_CACHE_TTL_MS);
  } catch {
    return [];
  }
}

module.exports = {
  geocodePlace,
  geocodeDestination,
  geocodeLocation,
  discoverDestinationPlaces,
  fetchPlaceDetails,
  resolveGooglePhotoUri,
  verifyActivityLocation,
  searchNearbyStations,
  normalizeGooglePlace,
  cleanPlaceId,
  PRICE_LEVEL_LABELS,
  REJECTED_GOOGLE_TYPES,
};

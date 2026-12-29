const test = require('node:test');
const assert = require('node:assert/strict');
const {
  GoogleMapsError,
  getRequestStats,
  resetGoogleMapsState,
  haversineKm,
} = require('../services/googleMapsService');
const {
  geocodeDestination,
  discoverDestinationPlaces,
  verifyActivityLocation,
  resolveGooglePhotoUri,
  searchNearbyStations,
} = require('../services/googlePlacesService');
const {
  estimateTravelRoutes,
  computeDrivingRoutes,
  computeTransitRoutes,
  decodePolyline,
} = require('../services/googleRoutesService');
const {
  isPlaceWithinDestination,
  scorePlaceForGroup,
  findVerifiedReplacement,
} = require('../services/itineraryLocationValidator');
const { parseGoogleOpeningHours, isOpenOnDate } = require('../utils/openingHours');

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function makeGooglePlace({
  id,
  name,
  lat,
  lon,
  primaryType = 'tourist_attraction',
  types = ['tourist_attraction'],
  rating = 4.5,
  userRatingCount = 1200,
  priceLevel = '',
  countryCode = 'IN',
  countryName = 'India',
  city = 'Madikeri',
  open247 = true,
}) {
  return {
    id,
    displayName: { text: name },
    formattedAddress: `${name}, ${city}, ${countryName}`,
    addressComponents: [
      { longText: city, shortText: city, types: ['locality'] },
      { longText: 'Karnataka', shortText: 'KA', types: ['administrative_area_level_1'] },
      { longText: countryName, shortText: countryCode, types: ['country'] },
    ],
    location: { latitude: lat, longitude: lon },
    types,
    primaryType,
    rating,
    userRatingCount,
    ...(priceLevel ? { priceLevel } : {}),
    regularOpeningHours: open247
      ? {
          weekdayDescriptions: ['Monday: Open 24 hours'],
          periods: [{ open: { day: 0, hour: 0, minute: 0 } }],
        }
      : {
          weekdayDescriptions: ['Monday: Closed', 'Tuesday: 9:00 AM – 5:30 PM'],
          periods: [
            { open: { day: 2, hour: 9, minute: 0 }, close: { day: 2, hour: 17, minute: 30 } },
          ],
        },
    googleMapsUri: `https://maps.google.com/?cid=${id}`,
    photos: [{ name: `places/${id}/photos/photo-1` }],
    businessStatus: 'OPERATIONAL',
  };
}

test('Google Maps Platform services: Places discovery, validation, Routes Drive & Transit, and error handling', async (t) => {
  const realFetch = global.fetch;
  const savedKey = process.env.GOOGLE_MAPS_API_KEY;

  try {
    await t.test('parses Google regularOpeningHours and detects closed weekdays', () => {
      const parsed = parseGoogleOpeningHours({
        weekdayDescriptions: ['Monday: Closed', 'Tuesday: 9:00 AM – 5:30 PM'],
        periods: [
          { open: { day: 2, hour: 9, minute: 0 }, close: { day: 2, hour: 17, minute: 30 } },
        ],
      });
      assert.equal(parsed.verified, true);
      assert.equal(isOpenOnDate(parsed, '2027-06-14'), false); // Monday
      assert.equal(isOpenOnDate(parsed, '2027-06-15'), true);  // Tuesday
    });

    await t.test('throws structured GoogleMapsError when GOOGLE_MAPS_API_KEY is missing', async () => {
      resetGoogleMapsState();
      delete process.env.GOOGLE_MAPS_API_KEY;
      await assert.rejects(
        () => geocodeDestination('Coorg, India', true),
        (err) => err instanceof GoogleMapsError && err.code === 'GOOGLE_MAPS_UNCONFIGURED' && err.statusCode === 503
      );
    });

    await t.test('handles HTTP 429 quota exceeded and 403 billing errors without leaking keys', async () => {
      resetGoogleMapsState();
      process.env.GOOGLE_MAPS_API_KEY = 'secret-test-key-never-leak';
      global.fetch = async () => jsonResponse({ error: { message: 'Quota exceeded for Places' } }, 429);
      await assert.rejects(
        () => geocodeDestination('Coorg', true),
        (err) => err instanceof GoogleMapsError && err.code === 'GOOGLE_MAPS_RATE_LIMIT' && !err.message.includes('secret-test-key')
      );

      resetGoogleMapsState();
      global.fetch = async () => jsonResponse({ error: { message: 'PERMISSION_DENIED: billing disabled' } }, 403);
      await assert.rejects(
        () => geocodeDestination('Goa', true),
        (err) => err instanceof GoogleMapsError && err.code === 'GOOGLE_MAPS_AUTH_ERROR' && err.statusCode === 502
      );
    });

    await t.test('discovers attractions & dining from Google Places (New), deduplicates, filters distance/country drift, and resolves photos', async () => {
      resetGoogleMapsState();
      process.env.GOOGLE_MAPS_API_KEY = 'test-places-key';

      global.fetch = async (input, init = {}) => {
        const url = new URL(String(input));
        assert.equal(init.headers['X-Goog-Api-Key'], 'test-places-key');
        if (url.pathname.endsWith('/v1/places:searchText')) {
          const body = JSON.parse(init.body);
          if (body.textQuery === 'Coorg, India') {
            return jsonResponse({
              places: [{
                id: 'ChIJCoorgCenter',
                displayName: { text: 'Coorg' },
                formattedAddress: 'Kodagu, Karnataka, India',
                addressComponents: [
                  { longText: 'Kodagu', shortText: 'Kodagu', types: ['administrative_area_level_2'] },
                  { longText: 'Karnataka', shortText: 'KA', types: ['administrative_area_level_1'] },
                  { longText: 'India', shortText: 'IN', types: ['country'] },
                ],
                location: { latitude: 12.3375, longitude: 75.8069 },
                viewport: { low: { latitude: 12.2, longitude: 75.6 }, high: { latitude: 12.55, longitude: 75.95 } },
                types: ['administrative_area_level_2'],
                primaryType: 'administrative_area_level_2',
                googleMapsUri: 'https://maps.google.com/?cid=coorg',
              }],
            });
          }
          if (/restaurants/i.test(body.textQuery)) {
            return jsonResponse({
              places: [
                makeGooglePlace({
                  id: 'rest-1',
                  name: 'Coorg Spice Kitchen',
                  lat: 12.42,
                  lon: 75.74,
                  primaryType: 'restaurant',
                  types: ['restaurant'],
                  priceLevel: 'PRICE_LEVEL_INEXPENSIVE',
                }),
              ],
            });
          }
          return jsonResponse({
            places: [
              makeGooglePlace({ id: 'attr-1', name: 'Abbey Falls', lat: 12.458, lon: 75.716 }),
              makeGooglePlace({ id: 'attr-bad-country', name: 'Paris Tower', lat: 12.41, lon: 75.72, countryCode: 'FR', countryName: 'France' }),
              makeGooglePlace({ id: 'attr-too-far', name: 'Distant Fort', lat: 15.0, lon: 75.72 }),
              makeGooglePlace({ id: 'attr-closed-mon', name: 'Madikeri Fort Museum', lat: 12.421, lon: 75.738, primaryType: 'museum', types: ['museum'], open247: false }),
            ],
          });
        }
        if (url.pathname.endsWith('/v1/places:searchNearby')) {
          const body = JSON.parse(init.body);
          if (body.includedTypes.includes('restaurant')) {
            return jsonResponse({ places: [] });
          }
          if (body.includedTypes.includes('train_station')) {
            return jsonResponse({
              places: [makeGooglePlace({ id: 'st-1', name: 'Mysuru Junction', lat: 12.31, lon: 76.64, primaryType: 'train_station', types: ['train_station'], city: 'Mysuru' })],
            });
          }
          return jsonResponse({
            places: [makeGooglePlace({ id: 'attr-2', name: 'Raja Seat', lat: 12.415, lon: 75.736, rating: 4.8, userRatingCount: 8200 })],
          });
        }
        if (url.pathname.includes('/media')) {
          return jsonResponse({ photoUri: 'https://lh3.googleusercontent.com/place-photo-123' });
        }
        throw new Error(`Unexpected URL ${url.pathname}`);
      };

      const research = await discoverDestinationPlaces('Coorg, India', '', null, {
        vibe: 'Nature',
        interests: ['Waterfalls', 'Viewpoints'],
        foodPreferences: ['South Indian'],
      });

      assert.equal(research.destinationPoint.googlePlaceId, 'ChIJCoorgCenter');
      assert.ok(research.attractions.some((p) => p.name === 'Abbey Falls'));
      assert.ok(research.attractions.some((p) => p.name === 'Raja Seat'));
      assert.equal(research.attractions.some((p) => p.name === 'Paris Tower'), false);
      assert.equal(research.attractions.some((p) => p.name === 'Distant Fort'), false);
      assert.equal(research.food.length, 1);
      assert.match(research.food[0].priceLevelLabel, /not live menu prices/i);

      // Location validator & replacement pick an open candidate when another is closed Monday
      const monClosed = research.attractions.find((p) => p.name === 'Madikeri Fort Museum');
      const replacement = findVerifiedReplacement(research.attractions, new Set([monClosed.id]), '2027-06-14', research.destinationPoint);
      assert.ok(replacement && replacement.id !== monClosed.id);
      assert.equal(isPlaceWithinDestination(replacement, research.destinationPoint).ok, true);
      assert.ok(scorePlaceForGroup(research.attractions[0], [{ travelVibe: 'Nature', interests: ['Waterfalls'] }]) > 0);

      // Photo resolution never returns query API keys
      const photoUrl = await resolveGooglePhotoUri('places/attr-1/photos/photo-1');
      assert.equal(photoUrl, 'https://lh3.googleusercontent.com/place-photo-123');

      // Single activity verification & railway station lookup
      const verifiedAct = await verifyActivityLocation({
        title: 'Abbey Falls',
        location: 'Madikeri',
        destination: 'Coorg, India',
        centerCoords: [12.3375, 75.8069],
      });
      assert.equal(verifiedAct.googlePlaceId, 'attr-1');

      const stations = await searchNearbyStations('Coorg', research.destinationPoint);
      assert.ok(stations.length >= 1);

      // Second call uses cache cleanly
      const statsBefore = getRequestStats();
      await discoverDestinationPlaces('Coorg, India', '', null, {
        vibe: 'Nature',
        interests: ['Waterfalls', 'Viewpoints'],
        foodPreferences: ['South Indian'],
      });
      const statsAfter = getRequestStats();
      assert.ok(statsAfter.cacheHits > statsBefore.cacheHits);
    });

    await t.test('computes Google Routes v2 matrix, driving routes with tolls/polylines, and honest transit routes without fake fares', async () => {
      resetGoogleMapsState();
      process.env.GOOGLE_MAPS_API_KEY = 'test-routes-key';

      global.fetch = async (input) => {
        const url = new URL(String(input));
        if (url.pathname.endsWith('computeRouteMatrix')) {
          return jsonResponse([
            { originIndex: 0, destinationIndex: 1, condition: 'ROUTE_EXISTS', distanceMeters: 7400, duration: '960s' },
          ]);
        }
        if (url.pathname.endsWith('computeRoutes')) {
          return jsonResponse({
            routes: [
              {
                distanceMeters: 265400,
                duration: '19800s',
                description: 'NH75 & NH275',
                polyline: { encodedPolyline: '_p~iF~ps|U_ulLnnqC_mqNvxq`@' },
                travelAdvisory: {
                  tollInfo: { estimatedPrice: [{ currencyCode: 'INR', units: '320' }] },
                },
                legs: [
                  {
                    steps: [
                      {
                        travelMode: 'TRANSIT',
                        duration: '19800s',
                        navigationInstruction: { instructions: 'Take NH275 toward Madikeri' },
                        transitDetails: {
                          transitLine: {
                            name: 'KSRTC Airavat',
                            agencies: [{ name: 'KSRTC Karnataka' }],
                            vehicle: { type: 'BUS' },
                          },
                          stopDetails: {
                            departureStop: { name: 'Bengaluru Majestic' },
                            arrivalStop: { name: 'Madikeri Bus Stand' },
                            departureTime: '06:30 AM',
                            arrivalTime: '12:00 PM',
                          },
                          stopCount: 4,
                        },
                      },
                    ],
                  },
                ],
              },
            ],
          });
        }
        throw new Error(`Unexpected URL ${url.pathname}`);
      };

      const matrix = await estimateTravelRoutes([
        { id: 'a', lat: 12.3375, lon: 75.8069 },
        { id: 'b', lat: 12.4582, lon: 75.7168 },
      ]);
      assert.deepEqual(matrix.get('a|b'), { durationMinutes: 16, distanceKm: 7.4, source: 'google_routes' });

      const drive = await computeDrivingRoutes(
        { lat: 12.9716, lon: 77.5946 },
        { lat: 12.3375, lon: 75.8069 }
      );
      assert.equal(drive.routes.length, 1);
      assert.equal(drive.routes[0].distanceKm, 265.4);
      assert.equal(drive.routes[0].tollINR, 320);
      assert.ok(drive.routes[0].geometry.length >= 2);
      assert.ok(decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@').length === 3);

      const dateSoon = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
      const transit = await computeTransitRoutes(
        { lat: 12.9716, lon: 77.5946 },
        { lat: 12.3375, lon: 75.8069 },
        dateSoon
      );
      assert.equal(transit.routes.length, 1);
      assert.equal(transit.routes[0].travelAdvisory.transitFare, undefined);
      assert.ok(haversineKm({ lat: 12.97, lon: 77.59 }, { lat: 12.33, lon: 75.8 }) > 100);
    });
  } finally {
    global.fetch = realFetch;
    if (savedKey === undefined) delete process.env.GOOGLE_MAPS_API_KEY;
    else process.env.GOOGLE_MAPS_API_KEY = savedKey;
    resetGoogleMapsState();
  }
});

const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const Trip = require('../models/Trip');
const {
  GoogleMapsError,
  isValidCoordinates,
  resetGoogleMapsState,
} = require('../services/googleMapsService');
const {
  discoverDestinationPlaces,
  verifyActivityLocation,
} = require('../services/googlePlacesService');

const destinationFixtures = {
  Coorg: { lat: 12.3375, lon: 75.8069, countryCode: 'IN', country: 'India' },
  Panaji: { lat: 15.4909, lon: 73.8278, countryCode: 'IN', country: 'India' },
  Hyderabad: { lat: 17.385, lon: 78.4867, countryCode: 'IN', country: 'India' },
  Paris: { lat: 48.8566, lon: 2.3522, countryCode: 'FR', country: 'France' },
};

function makeGooglePlaces(point, mismatchCountryCode) {
  const mk = (id, name, lat, lon, primaryType, countryCode = point.countryCode, countryName = point.country) => ({
    id,
    displayName: { text: name },
    formattedAddress: `${name}, ${countryName}`,
    addressComponents: [
      { longText: 'Center', shortText: 'Center', types: ['locality'] },
      { longText: countryName, shortText: countryCode, types: ['country'] },
    ],
    location: { latitude: lat, longitude: lon },
    types: [primaryType],
    primaryType,
    rating: 4.4,
    userRatingCount: 500,
    googleMapsUri: `https://maps.google.com/?cid=${id}`,
    businessStatus: 'OPERATIONAL',
  });

  return [
    mk('gp101', 'Local Museum', point.lat + 0.005, point.lon, 'museum'),
    mk('gp102', 'Local Monument', point.lat - 0.004, point.lon, 'historical_landmark'),
    mk('gp103', 'Local Park', point.lat, point.lon + 0.006, 'park'),
    mk('gp104', 'Local Restaurant', point.lat + 0.001, point.lon + 0.001, 'restaurant'),
    mk('gp105', 'Far Away Attraction', point.lat + 1, point.lon, 'tourist_attraction'),
    mk('gp106', 'Wrong Country Attraction', point.lat + 0.002, point.lon, 'tourist_attraction', mismatchCountryCode, mismatchCountryCode === 'FR' ? 'France' : 'India'),
    mk('gp107', 'Invalid Coordinates', 91, 200, 'tourist_attraction'),
  ];
}

function jsonResponse(payload, status = 200, headers = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

test('Google destination research, coordinate safety, rate limits, and request deduplication', async (t) => {
  const realFetch = global.fetch;
  const savedKey = process.env.GOOGLE_MAPS_API_KEY;
  process.env.GOOGLE_MAPS_API_KEY = 'test-places-key';

  try {
    await t.test('validates real destination context for Coorg, Goa, Hyderabad, and Paris', async () => {
      resetGoogleMapsState();
      global.fetch = async (input, options = {}) => {
        const url = new URL(String(input));
        const body = JSON.parse(options.body || '{}');
        if (url.pathname.endsWith('/v1/places:searchText')) {
          const text = String(body.textQuery || '');
          const matchedKey = Object.keys(destinationFixtures).find((k) => text === k);
          if (matchedKey) {
            const fixture = destinationFixtures[matchedKey];
            return jsonResponse({
              places: [{
                id: `center_${matchedKey}`,
                displayName: { text: matchedKey },
                formattedAddress: `${matchedKey}, ${fixture.country}`,
                addressComponents: [{ longText: fixture.country, shortText: fixture.countryCode, types: ['country'] }],
                location: { latitude: fixture.lat, longitude: fixture.lon },
                types: ['locality'],
                primaryType: 'locality',
              }],
            });
          }
          const biasCenter = body.locationBias?.circle?.center;
          const region = String(body.regionCode || 'IN').toUpperCase();
          const fixture = biasCenter
            ? { lat: Number(biasCenter.latitude), lon: Number(biasCenter.longitude), countryCode: region, country: region === 'FR' ? 'France' : 'India' }
            : (Object.values(destinationFixtures).find((f) => f.countryCode === region) || destinationFixtures.Hyderabad);
          return jsonResponse({ places: makeGooglePlaces(fixture, region === 'FR' ? 'IN' : 'FR') });
        }
        return jsonResponse({ places: [] });
      };

      for (const [destination, fixture] of Object.entries(destinationFixtures)) {
        const research = await discoverDestinationPlaces(destination, '');
        assert.equal(research.destinationPoint.countryCode, fixture.countryCode.toLowerCase());
        assert.equal(research.attractions.length, 3, `${destination} attraction count`);
        assert.equal(research.food.length, 1, `${destination} food count`);
        for (const place of [...research.attractions, ...research.food]) {
          assert.ok(isValidCoordinates(place.lat, place.lon));
          assert.ok(place.distanceFromDestinationKm <= 40);
          assert.notEqual(place.name, 'Wrong Country Attraction');
          assert.notEqual(place.name, 'Far Away Attraction');
        }
      }
    });

    await t.test('rejects invalid coordinates and ignores stale Paris pins on other trips', async () => {
      assert.equal(isValidCoordinates(91, 181), false);
      assert.equal(isValidCoordinates(Number.NaN, 75), false);
      assert.equal(isValidCoordinates(null, 0), false);
      assert.equal(isValidCoordinates(12.3, 75.8), true);
      const { getTripMapLocations, isValidCoordinatePair } = await import('../../frontend/src/features/maps/tripMapLocations.js');
      const trip = {
        destination: 'Coorg',
        centerDestination: 'Coorg',
        centerCoords: [12.3375, 75.8069],
        itinerary: [{
          day: 1,
          activities: [
            { id: 'local', title: 'Local stop', coords: [12.34, 75.81] },
            { id: 'paris', title: 'Stale Paris stop', coords: [48.8566, 2.3522] },
            { id: 'invalid', title: 'Invalid stop', coords: [999, 999] },
          ],
        }],
        votingPlaces: [{ id: 'sample-paris', name: 'Sample pin', coords: [48.8666, 2.3642] }],
      };
      const result = getTripMapLocations(trip);
      assert.deepEqual(result.locations.map((location) => location.id), ['local']);
      assert.deepEqual(result.center, trip.centerCoords);
      assert.equal(isValidCoordinatePair([91, 10]), false);
      assert.equal(isValidCoordinatePair([null, 75]), false);
      assert.equal(isValidCoordinatePair([12, 75]), true);

      const invalidTrip = new Trip({
        createdBy: new mongoose.Types.ObjectId(),
        name: 'Coordinate validation',
        destination: 'Coorg',
        startDate: '2027-01-01',
        endDate: '2027-01-01',
        centerCoords: [91, 181],
      });
      await assert.rejects(
        invalidTrip.validate(),
        (error) => Boolean(error.errors?.centerCoords),
        'database model should reject out-of-range trip centers'
      );
    });

    await t.test('returns a clear quota/rate-limit error when Google Places returns 429', async () => {
      resetGoogleMapsState();
      global.fetch = async () => jsonResponse({ error: { message: 'Quota exceeded' } }, 429);
      await assert.rejects(
        discoverDestinationPlaces('Paris', ''),
        (error) => error instanceof GoogleMapsError && error.statusCode === 503 && /rate limit|quota/i.test(error.message)
      );
    });

    await t.test('deduplicates simultaneous Google Places destination discovery requests', async () => {
      resetGoogleMapsState();
      let searchCalls = 0;
      global.fetch = async (input, options = {}) => {
        const url = new URL(String(input));
        const body = JSON.parse(options.body || '{}');
        if (url.pathname.endsWith('/v1/places:searchText') && body.textQuery === 'Concurrent Coorg') {
          return jsonResponse({
            places: [{
              id: 'center_cc',
              displayName: { text: 'Concurrent Coorg' },
              addressComponents: [{ longText: 'India', shortText: 'IN', types: ['country'] }],
              location: { latitude: 12.3375, longitude: 75.8069 },
              types: ['locality'],
            }],
          });
        }
        if (url.pathname.endsWith('/v1/places:searchNearby')) {
          searchCalls += 1;
          await new Promise((resolve) => setTimeout(resolve, 10));
          return jsonResponse({ places: makeGooglePlaces(destinationFixtures.Coorg, 'FR') });
        }
        return jsonResponse({ places: [] });
      };
      const results = await Promise.all([
        discoverDestinationPlaces('Concurrent Coorg', ''),
        discoverDestinationPlaces('Concurrent Coorg', ''),
      ]);
      assert.equal(results[0].attractions.length, 3);
      assert.equal(results[1].attractions.length, 3);
      assert.equal(searchCalls, 2); // once for attractions nearby + once for food nearby, shared across both callers
    });

    await t.test('uses cluster fallback when saved center mismatches stored multi-day itinerary and verifies manual activity locations safely', async () => {
      const { getTripMapLocations } = await import('../../frontend/src/features/maps/tripMapLocations.js');
      const mismatchedTrip = {
        destination: 'Delhi',
        centerDestination: 'Delhi',
        centerCoords: [28.6664535, 77.2169781],
        itineraryMeta: { needsRegeneration: true, staleReason: 'Destination changed' },
        itinerary: [
          {
            day: 1,
            activities: [
              { id: 'd1-a1', slot: 'Morning', title: 'Raja Dinkar Kelkar Museum', coords: [18.5107, 73.8544] },
              { id: 'd1-a2', slot: 'Afternoon', title: 'Lal Mahal', coords: [18.5187, 73.8566] },
            ],
          },
          {
            day: 2,
            activities: [
              { id: 'd2-a1', slot: 'Morning', title: 'Aga Khan Palace', coords: [18.5523, 73.9016] },
              { id: 'd2-manual-unverified', slot: 'Evening', title: 'Hotel Lobby', coords: [] },
            ],
          },
        ],
        votingPlaces: [{ id: 'vote-1', name: 'Sample', coords: [48.8566, 2.3522] }],
      };
      const rescued = getTripMapLocations(mismatchedTrip);
      assert.deepEqual(rescued.locations.map((loc) => loc.id), ['d1-a1', 'd1-a2', 'd2-a1']);
      assert.equal(rescued.fallbackMode, 'stale_itinerary_cluster');

      resetGoogleMapsState();
      global.fetch = async (input, options = {}) => {
        const body = JSON.parse(options.body || '{}');
        const q = String(body.textQuery || '');
        if (/Charminar Walk/i.test(q)) {
          return jsonResponse({
            places: [{
              id: 'ChIJCharminar555',
              displayName: { text: 'Charminar' },
              formattedAddress: 'Charminar, Hyderabad, India',
              addressComponents: [{ longText: 'India', shortText: 'IN', types: ['country'] }],
              location: { latitude: 17.3616, longitude: 78.4747 },
              types: ['historical_landmark'],
              primaryType: 'historical_landmark',
              googleMapsUri: 'https://maps.google.com/?cid=555',
            }],
          });
        }
        if (/Eiffel Tower/i.test(q)) {
          return jsonResponse({
            places: [{
              id: 'ChIJEiffel999',
              displayName: { text: 'Eiffel Tower' },
              addressComponents: [{ longText: 'France', shortText: 'FR', types: ['country'] }],
              location: { latitude: 48.8584, longitude: 2.2945 },
              types: ['tourist_attraction'],
              primaryType: 'tourist_attraction',
            }],
          });
        }
        return jsonResponse({ places: [] });
      };

      const verified = await verifyActivityLocation({
        title: 'Charminar Walk',
        location: 'Charminar',
        destination: 'Hyderabad',
        centerCoords: [17.385, 78.4867],
      });
      assert.equal(verified.sourceId, 'gplace_ChIJCharminar555');
      assert.equal(verified.googlePlaceId, 'ChIJCharminar555');
      assert.deepEqual(verified.coords, [17.3616, 78.4747]);

      const rejectedDistance = await verifyActivityLocation({
        title: 'Eiffel Tower',
        location: 'Eiffel Tower',
        destination: 'Hyderabad',
        centerCoords: [17.385, 78.4867],
      });
      assert.equal(rejectedDistance, null);
    });
  } finally {
    global.fetch = realFetch;
    if (savedKey === undefined) delete process.env.GOOGLE_MAPS_API_KEY;
    else process.env.GOOGLE_MAPS_API_KEY = savedKey;
    resetGoogleMapsState();
  }
});

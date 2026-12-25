const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const Trip = require('../models/Trip');
const {
  ResearchError,
  fetchDestinationResearch,
  verifyActivityLocation,
  _testOnly: researchInternals,
} = require('../services/itineraryResearchService');

const destinationFixtures = {
  Coorg: { lat: 12.3375, lon: 75.8069, countryCode: 'in', country: 'India' },
  Panaji: { lat: 15.4909, lon: 73.8278, countryCode: 'in', country: 'India' },
  Hyderabad: { lat: 17.385, lon: 78.4867, countryCode: 'in', country: 'India' },
  Paris: { lat: 48.8566, lon: 2.3522, countryCode: 'fr', country: 'France' },
};

function makeElements(point, mismatchCountryCode) {
  return [
    { type: 'node', id: 101, lat: point.lat + 0.005, lon: point.lon, tags: { tourism: 'attraction', name: 'Local Museum' } },
    { type: 'way', id: 102, center: { lat: point.lat - 0.004, lon: point.lon }, tags: { historic: 'monument', name: 'Local Monument' } },
    { type: 'node', id: 103, lat: point.lat, lon: point.lon + 0.006, tags: { leisure: 'park', name: 'Local Park' } },
    { type: 'node', id: 104, lat: point.lat + 0.001, lon: point.lon + 0.001, tags: { amenity: 'restaurant', name: 'Local Restaurant' } },
    { type: 'node', id: 105, lat: point.lat + 1, lon: point.lon, tags: { tourism: 'attraction', name: 'Far Away Attraction' } },
    { type: 'node', id: 106, lat: point.lat + 0.002, lon: point.lon, tags: { tourism: 'attraction', name: 'Wrong Country Attraction', 'addr:country_code': mismatchCountryCode } },
    { type: 'node', id: 107, lat: 91, lon: 200, tags: { tourism: 'attraction', name: 'Invalid Coordinates' } },
  ];
}

function jsonResponse(payload, status = 200, headers = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

test('destination research, coordinate safety, and Overpass recovery', async (t) => {
  const envKeys = [
    'OSM_NOMINATIM_URL', 'OSM_OVERPASS_URL', 'OSM_OVERPASS_FALLBACK_URLS',
    'OSM_OVERPASS_RETRIES', 'OSM_OVERPASS_RETRY_BASE_MS', 'OSM_OVERPASS_REQUEST_TIMEOUT_MS',
    'OSM_NOMINATIM_MIN_INTERVAL_MS', 'OSM_SEARCH_RADIUS_METERS',
  ];
  const savedEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
  const realFetch = global.fetch;
  process.env.OSM_NOMINATIM_URL = 'https://nominatim.test/search';
  process.env.OSM_OVERPASS_URL = 'https://regional.test/api/interpreter';
  process.env.OSM_OVERPASS_FALLBACK_URLS = 'https://fallback.test/api/interpreter';
  process.env.OSM_OVERPASS_RETRIES = '0';
  process.env.OSM_OVERPASS_RETRY_BASE_MS = '0';
  process.env.OSM_OVERPASS_REQUEST_TIMEOUT_MS = '15000';
  process.env.OSM_NOMINATIM_MIN_INTERVAL_MS = '0';
  process.env.OSM_SEARCH_RADIUS_METERS = '18000';

  try {
    await t.test('validates real destination context for Coorg, Goa, Hyderabad, and Paris', async () => {
      researchInternals.resetCache();
      const queriedCountryCodes = [];
      global.fetch = async (input, options = {}) => {
        const url = new URL(input);
        if (url.hostname === 'nominatim.test') {
          const fixture = destinationFixtures[url.searchParams.get('q')];
          assert.equal(url.searchParams.get('addressdetails'), '1');
          return jsonResponse([{
            lat: fixture.lat,
            lon: fixture.lon,
            display_name: `${url.searchParams.get('q')}, ${fixture.country}`,
            address: { country_code: fixture.countryCode, country: fixture.country },
          }]);
        }
        const query = new URLSearchParams(options.body).get('data');
        const country = query.match(/ISO3166-1"="([A-Z]{2})/)?.[1];
        queriedCountryCodes.push(country);
        const fixture = Object.values(destinationFixtures).find((point) => point.countryCode.toUpperCase() === country);
        const requested = query.match(/around:\d+,(-?[\d.]+),(-?[\d.]+)/);
        const point = requested ? { lat: Number(requested[1]), lon: Number(requested[2]) } : fixture;
        return jsonResponse({ elements: makeElements(point, country === 'FR' ? 'IN' : 'FR') });
      };

      for (const [destination, fixture] of Object.entries(destinationFixtures)) {
        const research = await fetchDestinationResearch(destination, '');
        assert.equal(research.destinationPoint.countryCode, fixture.countryCode);
        assert.equal(research.attractions.length, 3, `${destination} attraction count`);
        assert.equal(research.food.length, 1, `${destination} food count`);
        for (const place of [...research.attractions, ...research.food]) {
          assert.ok(researchInternals.isValidCoordinates(place.lat, place.lon));
          assert.ok(place.distanceFromDestinationKm <= 19);
          assert.notEqual(place.name, 'Wrong Country Attraction');
          assert.notEqual(place.name, 'Far Away Attraction');
        }
      }
      assert.deepEqual(queriedCountryCodes, ['IN', 'IN', 'IN', 'FR']);
    });

    await t.test('rejects invalid coordinates and ignores stale Paris pins on other trips', async () => {
      assert.equal(researchInternals.isValidCoordinates(91, 181), false);
      assert.equal(researchInternals.isValidCoordinates(Number.NaN, 75), false);
      assert.equal(researchInternals.isValidCoordinates(null, 0), false);
      assert.equal(researchInternals.isValidCoordinates(12.3, 75.8), true);
      const { getTripMapLocations, isValidCoordinatePair } = await import('../../frontend/src/features/maps/tripMapLocations.js');
      const trip = {
        destination: 'Coorg',
        centerDestination: 'Coorg',
        centerCoords: [12.3375, 75.8069],
        itinerary: [{ day: 1, activities: [
          { id: 'local', title: 'Local stop', coords: [12.34, 75.81] },
          { id: 'paris', title: 'Stale Paris stop', coords: [48.8566, 2.3522] },
          { id: 'invalid', title: 'Invalid stop', coords: [999, 999] },
        ] }],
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

    await t.test('fails over immediately when an Overpass endpoint returns XML instead of JSON', async () => {
      researchInternals.resetCache();
      process.env.OSM_OVERPASS_RETRIES = '1';
      const requestCounts = { primary: 0, fallback: 0 };
      global.fetch = async (input, options = {}) => {
        const url = new URL(input);
        if (url.hostname === 'nominatim.test') {
          const fixture = destinationFixtures.Paris;
          return jsonResponse([{ lat: fixture.lat, lon: fixture.lon, address: { country_code: 'fr', country: 'France' } }]);
        }
        if (url.hostname === 'regional.test') {
          requestCounts.primary += 1;
          return new Response('<?xml version="1.0"?><osm><remark>temporarily unavailable</remark></osm>', {
            status: 200,
            headers: { 'content-type': 'application/xml' },
          });
        }
        requestCounts.fallback += 1;
        const query = new URLSearchParams(options.body).get('data');
        const requested = query.match(/around:\d+,(-?[\d.]+),(-?[\d.]+)/);
        return jsonResponse({ elements: makeElements({ lat: Number(requested[1]), lon: Number(requested[2]) }, 'IN') });
      };
      const result = await fetchDestinationResearch('Paris', '');
      assert.equal(result.attractions.length, 3);
      assert.deepEqual(requestCounts, { primary: 1, fallback: 1 });
    });

    await t.test('fails over immediately after an Overpass HTTP 403', async () => {
      researchInternals.resetCache();
      process.env.OSM_OVERPASS_RETRIES = '1';
      const requestCounts = { primary: 0, fallback: 0 };
      global.fetch = async (input, options = {}) => {
        const url = new URL(input);
        if (url.hostname === 'nominatim.test') {
          return jsonResponse([{ lat: 48.8566, lon: 2.3522, address: { country_code: 'fr', country: 'France' } }]);
        }
        if (url.hostname === 'regional.test') {
          requestCounts.primary += 1;
          return jsonResponse({ error: 'forbidden' }, 403);
        }
        requestCounts.fallback += 1;
        const query = new URLSearchParams(options.body).get('data');
        const requested = query.match(/around:\d+,(-?[\d.]+),(-?[\d.]+)/);
        return jsonResponse({ elements: makeElements({ lat: Number(requested[1]), lon: Number(requested[2]) }, 'IN') });
      };
      const result = await fetchDestinationResearch('Paris', '');
      assert.equal(result.attractions.length, 3);
      assert.deepEqual(requestCounts, { primary: 1, fallback: 1 });
    });

    await t.test('returns a clear rate-limit error when all Overpass services reject requests', async () => {
      researchInternals.resetCache();
      process.env.OSM_OVERPASS_RETRIES = '1';
      const requestCounts = { primary: 0, fallback: 0 };
      global.fetch = async (input) => {
        const url = new URL(input);
        if (url.hostname === 'nominatim.test') {
          return jsonResponse([{ lat: 48.8566, lon: 2.3522, address: { country_code: 'fr', country: 'France' } }]);
        }
        requestCounts[url.hostname === 'regional.test' ? 'primary' : 'fallback'] += 1;
        return jsonResponse({ error: 'rate limit reached' }, 429, { 'retry-after': '0' });
      };
      await assert.rejects(
        fetchDestinationResearch('Paris', ''),
        (error) => error instanceof ResearchError && error.statusCode === 503 && /rate limiting/i.test(error.message)
      );
      assert.deepEqual(requestCounts, { primary: 2, fallback: 2 });
    });

    await t.test('deduplicates simultaneous Overpass requests for the same geocoded destination', async () => {
      researchInternals.resetCache();
      process.env.OSM_OVERPASS_RETRIES = '0';
      let overpassCount = 0;
      global.fetch = async (input, options = {}) => {
        const url = new URL(input);
        if (url.hostname === 'nominatim.test') {
          return jsonResponse([{ lat: 12.3375, lon: 75.8069, address: { country_code: 'in', country: 'India' } }]);
        }
        overpassCount += 1;
        await new Promise((resolve) => setTimeout(resolve, 10));
        const query = new URLSearchParams(options.body).get('data');
        const requested = query.match(/around:\d+,(-?[\d.]+),(-?[\d.]+)/);
        return jsonResponse({ elements: makeElements({ lat: Number(requested[1]), lon: Number(requested[2]) }, 'FR') });
      };
      const results = await Promise.all([
        fetchDestinationResearch('Concurrent Coorg', ''),
        fetchDestinationResearch('Concurrent Coorg', ''),
      ]);
      assert.equal(results[0].attractions.length, 3);
      assert.equal(results[1].attractions.length, 3);
      assert.equal(overpassCount, 1);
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

      researchInternals.resetCache();
      global.fetch = async (input) => {
        const url = new URL(input);
        const q = url.searchParams.get('q');
        if (q === 'Hyderabad') {
          return jsonResponse([{ lat: '17.385', lon: '78.4867', osm_type: 'relation', osm_id: 1, address: { country_code: 'in', country: 'India' } }]);
        }
        if (q === 'Charminar, Hyderabad') {
          return jsonResponse([{ lat: '17.3616', lon: '78.4747', osm_type: 'node', osm_id: 555, address: { country_code: 'in', country: 'India' } }]);
        }
        if (q === 'Eiffel Tower, Hyderabad') {
          return jsonResponse([{ lat: '48.8584', lon: '2.2945', osm_type: 'way', osm_id: 999, address: { country_code: 'fr', country: 'France' } }]);
        }
        return jsonResponse([]);
      };

      const verified = await verifyActivityLocation({
        title: 'Charminar Walk',
        location: 'Charminar',
        destination: 'Hyderabad',
        centerCoords: [17.385, 78.4867],
      });
      assert.deepEqual(verified, {
        coords: [17.3616, 78.4747],
        sourceId: 'node/555',
        sourceUrl: 'https://www.openstreetmap.org/node/555',
      });

      const rejectedCountry = await verifyActivityLocation({
        title: 'Eiffel Tower',
        location: 'Eiffel Tower',
        destination: 'Hyderabad',
        centerCoords: [17.385, 78.4867],
      });
      assert.equal(rejectedCountry, null);
    });
  } finally {
    global.fetch = realFetch;
    for (const key of envKeys) {
      if (savedEnv[key] === undefined) delete process.env[key];
      else process.env[key] = savedEnv[key];
    }
    researchInternals.resetCache();
  }
});

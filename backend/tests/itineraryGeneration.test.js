const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const Trip = require('../models/Trip');
const {
  ItineraryError,
  generateAndSaveItinerary,
  _testOnly: itineraryInternals,
} = require('../services/itineraryService');
const {
  fetchDestinationResearch,
  estimateTravelRoutes,
  _testOnly: researchInternals,
} = require('../services/itineraryResearchService');
const {
  approveItinerary,
  addItineraryActivity,
} = require('../controllers/itineraryController');
const { getTripById } = require('../controllers/tripController');
const Invitation = require('../models/Invitation');

function jsonResponse(payload, status = 200, headers = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

function makeResearchFixture(city = 'Hyderabad') {
  const coords = city === 'Coorg'
    ? { lat: 12.3375, lon: 75.8069 }
    : { lat: 17.385, lon: 78.4867 };
  const destinationPoint = {
    lat: coords.lat,
    lon: coords.lon,
    displayName: `${city}, India`,
    countryCode: 'in',
    countryName: 'India',
    sourceUrl: 'https://www.openstreetmap.org/relation/1',
  };
  const attractions = [
    {
      id: 'node/1001',
      name: `${city} Heritage Museum`,
      kind: 'attraction',
      category: 'museum',
      location: `${city} Center`,
      lat: coords.lat + 0.005,
      lon: coords.lon + 0.002,
      countryCode: 'in',
      countryName: 'India',
      sourceUrl: 'https://www.openstreetmap.org/node/1001',
      countryBoundaryVerified: true,
    },
    {
      id: 'way/1002',
      name: `${city} Central Park`,
      kind: 'attraction',
      category: 'park',
      location: `${city} West`,
      lat: coords.lat - 0.004,
      lon: coords.lon + 0.004,
      countryCode: 'in',
      countryName: 'India',
      sourceUrl: 'https://www.openstreetmap.org/way/1002',
      countryBoundaryVerified: true,
    },
    {
      id: 'node/1003',
      name: `${city} Scenic Viewpoint`,
      kind: 'attraction',
      category: 'viewpoint',
      location: `${city} Hills`,
      lat: coords.lat + 0.002,
      lon: coords.lon - 0.005,
      countryCode: 'in',
      countryName: 'India',
      sourceUrl: 'https://www.openstreetmap.org/node/1003',
      countryBoundaryVerified: true,
    },
  ];
  const food = [
    {
      id: 'node/2001',
      name: `${city} Spice Kitchen`,
      kind: 'food',
      category: 'restaurant',
      location: `${city} Old Town`,
      lat: coords.lat + 0.001,
      lon: coords.lon + 0.001,
      countryCode: 'in',
      countryName: 'India',
      sourceUrl: 'https://www.openstreetmap.org/node/2001',
      countryBoundaryVerified: true,
    },
  ];
  return { destinationPoint, originPoint: null, attractions, food };
}

function validGeminiPlan(date = '2027-03-10') {
  return {
    summary: 'Balanced heritage, nature, and local dining plan.',
    days: [
      {
        dayNumber: 1,
        date,
        title: 'Heritage and Local Flavors',
        activities: [
          {
            placeId: 'node/1001',
            slot: 'Morning',
            description: 'Explore regional exhibits and local craft galleries.',
            visitDurationMinutes: 120,
            estimatedCostPerPersonINR: 150,
          },
          {
            placeId: 'way/1002',
            slot: 'Afternoon',
            description: 'Relaxed walk through shaded gardens and lakeshore.',
            visitDurationMinutes: 90,
            estimatedCostPerPersonINR: 50,
          },
          {
            placeId: 'node/1003',
            slot: 'Evening',
            description: 'Sunset photography and panoramic city views.',
            visitDurationMinutes: 90,
            estimatedCostPerPersonINR: 0,
          },
        ],
        foodRecommendations: [
          { placeId: 'node/2001', recommendation: 'Try regional thali and local street snacks.' },
        ],
        foodCostPerPersonINR: 350,
        accommodationCostPerPersonINR: 250,
        transportCostPerPersonINR: 100,
        miscellaneousCostPerPersonINR: 50,
      },
    ],
  };
}

function mockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

test('itinerary generation, Nominatim fallback, Gemini errors, budget, approvals, and version history', async (t) => {
  const envKeys = [
    'GEMINI_API_KEY', 'GEMINI_MODEL', 'GEMINI_FALLBACK_MODELS', 'GEMINI_RETRIES', 'GEMINI_RETRY_BASE_MS',
    'OSM_NOMINATIM_URL', 'OSM_OVERPASS_URL', 'OSM_OVERPASS_FALLBACK_URLS',
    'OSM_OVERPASS_RETRIES', 'OSM_OVERPASS_RETRY_BASE_MS', 'OSM_OVERPASS_REQUEST_TIMEOUT_MS',
    'OSM_NOMINATIM_MIN_INTERVAL_MS', 'OSM_NOMINATIM_POI_FALLBACK', 'OSRM_BASE_URL',
  ];
  const savedEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
  const realFetch = global.fetch;
  const realTripFindById = Trip.findById;
  const realTripUpdateOne = Trip.updateOne;
  const realInvitationFind = Invitation.find;
  const realReadyStateDescriptor = Object.getOwnPropertyDescriptor(mongoose.connection, 'readyState');

  process.env.GEMINI_API_KEY = 'test-secret-gemini-key';
  process.env.GEMINI_MODEL = 'gemini-3.5-flash-lite';
  process.env.GEMINI_FALLBACK_MODELS = 'gemini-3.5-flash,gemini-3.1-flash-lite';
  process.env.GEMINI_RETRIES = '1';
  process.env.GEMINI_RETRY_BASE_MS = '0';
  process.env.OSM_NOMINATIM_URL = 'https://nominatim.test/search';
  process.env.OSM_OVERPASS_URL = 'https://overpass-primary.test/api/interpreter';
  process.env.OSM_OVERPASS_FALLBACK_URLS = 'https://overpass-fallback.test/api/interpreter';
  process.env.OSM_OVERPASS_RETRIES = '0';
  process.env.OSM_OVERPASS_RETRY_BASE_MS = '0';
  process.env.OSM_NOMINATIM_MIN_INTERVAL_MS = '0';
  process.env.OSM_NOMINATIM_POI_FALLBACK = 'true';
  process.env.OSRM_BASE_URL = 'https://osrm.test';

  try {
    await t.test('D: falls back to bounded Nominatim POI search when all Overpass endpoints fail', async () => {
      researchInternals.resetCache();
      global.fetch = async (input) => {
        const url = new URL(input);
        if (url.hostname === 'nominatim.test') {
          const q = url.searchParams.get('q');
          if (q === 'Hyderabad') {
            return jsonResponse([{
              lat: '17.385',
              lon: '78.4867',
              display_name: 'Hyderabad, India',
              address: { country_code: 'in', country: 'India' },
            }]);
          }
          if (q === '[tourism=attraction]') {
            return jsonResponse([
              { osm_type: 'node', osm_id: 101, name: 'Charminar', category: 'tourism', type: 'attraction', lat: '17.3616', lon: '78.4747', address: { country_code: 'in', country: 'India', city: 'Hyderabad' } },
              { osm_type: 'way', osm_id: 102, name: 'Golconda Fort', category: 'tourism', type: 'attraction', lat: '17.3833', lon: '78.4011', address: { country_code: 'in', country: 'India', city: 'Hyderabad' } },
            ]);
          }
          if (q === '[tourism=museum]') {
            return jsonResponse([
              { osm_type: 'way', osm_id: 103, name: 'Salar Jung Museum', category: 'tourism', type: 'museum', lat: '17.3714', lon: '78.4804', address: { country_code: 'in', country: 'India', city: 'Hyderabad' } },
            ]);
          }
          if (q === '[amenity=restaurant]') {
            return jsonResponse([
              { osm_type: 'node', osm_id: 201, name: 'Paradise Biryani', category: 'amenity', type: 'restaurant', lat: '17.4411', lon: '78.4876', address: { country_code: 'in', country: 'India', city: 'Hyderabad' } },
            ]);
          }
          return jsonResponse([]);
        }
        return jsonResponse({ error: 'gateway timeout' }, 504);
      };

      const research = await fetchDestinationResearch('Hyderabad', '');
      assert.equal(research.attractions.length, 3);
      assert.equal(research.food.length, 1);
      assert.equal(research.attractions[0].sourceUrl, 'https://www.openstreetmap.org/node/101');
      assert.equal(research.food[0].id, 'node/201');
    });

    await t.test('returns travel duration and distance from OSRM and falls back to geographic estimate', async () => {
      const places = makeResearchFixture('Hyderabad').attractions;
      global.fetch = async () => jsonResponse({
        code: 'Ok',
        durations: [[0, 420, 600], [420, 0, 300], [600, 300, 0]],
        distances: [[0, 4800, 7200], [4800, 0, 3100], [7200, 3100, 0]],
      });
      const osrmRoutes = await estimateTravelRoutes(places);
      assert.deepEqual(osrmRoutes.get('node/1001|way/1002'), {
        durationMinutes: 7,
        distanceKm: 4.8,
        source: 'osrm',
      });

      global.fetch = async () => { throw new Error('network down'); };
      const fallbackRoutes = await estimateTravelRoutes(places);
      const leg = fallbackRoutes.get('node/1001|way/1002');
      assert.equal(leg.source, 'geographic');
      assert.ok(leg.durationMinutes >= 5);
      assert.ok(leg.distanceKm > 0);
    });

    await t.test('E: rejects invalid Gemini API key cleanly without exposing the key', async () => {
      global.fetch = async () => jsonResponse({ error: { message: 'API key not valid. Please pass a valid API key.' } }, 400);
      await assert.rejects(
        itineraryInternals.requestGemini('test prompt'),
        (error) => error instanceof ItineraryError && error.statusCode === 502 &&
          /authentication failed/i.test(error.message) && !error.message.includes('test-secret-gemini-key')
      );
    });

    await t.test('F: retries transient Gemini 429 and handles persistent rate-limit and timeout errors', async () => {
      let calls = 0;
      global.fetch = async () => {
        calls += 1;
        if (calls === 1) return jsonResponse({ error: { message: 'Quota exceeded' } }, 429, { 'retry-after': '0' });
        return jsonResponse({ candidates: [{ content: { parts: [{ text: JSON.stringify(validGeminiPlan()) }] } }] });
      };
      const recovered = await itineraryInternals.requestGemini('test prompt');
      assert.equal(recovered.days.length, 1);
      assert.equal(calls, 2);

      global.fetch = async () => jsonResponse({ error: { message: 'Quota exceeded' } }, 429, { 'retry-after': '0' });
      await assert.rejects(
        itineraryInternals.requestGemini('test prompt'),
        (error) => error instanceof ItineraryError && error.statusCode === 429 && /rate limit/i.test(error.message)
      );

      global.fetch = async () => {
        const err = new Error('aborted');
        err.name = 'AbortError';
        throw err;
      };
      await assert.rejects(
        itineraryInternals.requestGemini('test prompt'),
        (error) => error instanceof ItineraryError && error.statusCode === 504 && /took too long/i.test(error.message)
      );

      const controller = new AbortController();
      global.fetch = async (_input, options) => new Promise((_resolve, reject) => {
        options.signal.addEventListener('abort', () => {
          const error = new Error('aborted by caller');
          error.name = 'AbortError';
          reject(error);
        }, { once: true });
      });
      const cancelledRequest = itineraryInternals.requestGemini('test prompt', { signal: controller.signal });
      setTimeout(() => controller.abort(), 0);
      await assert.rejects(
        cancelledRequest,
        (error) => error instanceof ItineraryError && error.statusCode === 499 && error.code === 'GENERATION_CANCELLED'
      );
    });

    await t.test('G: rejects negative costs, unknown places, and over-budget Gemini itineraries', async () => {
      const research = makeResearchFixture('Hyderabad');
      const trip = {
        destination: 'Hyderabad',
        startingLocation: 'Hyderabad',
        startDate: '2027-03-10',
        endDate: '2027-03-10',
      };
      const prefs = { considered: [{ name: 'User', budget: 950 }], perPersonBudget: 950, groupSize: 1 };

      const overBudget = validGeminiPlan();
      overBudget.days[0].foodCostPerPersonINR = 850; // total becomes 1200 > 950 without accommodation
      assert.throws(
        () => itineraryInternals.validateAndNormalize(overBudget, trip, 'group', prefs, research, new Map()),
        (error) => error instanceof ItineraryError && error.statusCode === 422 &&
          error.code === 'TRIP_BUDGET_EXCEEDED' &&
          error.budgetRecommendation.enteredBudgetINR === 950 &&
          error.budgetRecommendation.estimatedMinimumRequiredBudgetINR === 1200 &&
          error.budgetRecommendation.recommendedBudgetINR > 950
      );

      const unevenPlan = validGeminiPlan();
      unevenPlan.days[0].foodCostPerPersonINR = 750; // Day 1 total = 1100 (ignores accommodationCostPerPersonINR)
      unevenPlan.days[0].accommodationCostPerPersonINR = 400;
      unevenPlan.days.push({
        ...JSON.parse(JSON.stringify(unevenPlan.days[0])),
        dayNumber: 2,
        date: '2027-03-11',
        title: 'Low-cost local day',
        foodCostPerPersonINR: 200,
        accommodationCostPerPersonINR: 100,
        transportCostPerPersonINR: 50,
        miscellaneousCostPerPersonINR: 50,
      });
      const twoDayTrip = { ...trip, endDate: '2027-03-11' };
      const unevenResult = itineraryInternals.validateAndNormalize(
        unevenPlan,
        twoDayTrip,
        'group',
        { ...prefs, perPersonBudget: 2000 },
        research,
        new Map()
      );
      assert.ok(unevenResult.days[0].budgetBreakdown.total > 1000);
      assert.equal(unevenResult.budgetBreakdown.accommodation, undefined);
      assert.equal(unevenResult.budgetBreakdown.total, 1600);
      assert.equal(
        unevenResult.days.reduce((sum, day) => sum + day.budgetBreakdown.total, 0),
        unevenResult.budgetBreakdown.total
      );

      const negativeCost = validGeminiPlan();
      negativeCost.days[0].foodCostPerPersonINR = -10;
      assert.throws(
        () => itineraryInternals.validateAndNormalize(negativeCost, trip, 'group', prefs, research, new Map()),
        (error) => error instanceof ItineraryError && error.statusCode === 502 && /invalid food/i.test(error.message)
      );

      const unknownPlace = validGeminiPlan();
      unknownPlace.days[0].activities[0].placeId = 'node/9999999';
      assert.throws(
        () => itineraryInternals.validateAndNormalize(unknownPlace, trip, 'group', prefs, research, new Map()),
        (error) => error instanceof ItineraryError && error.statusCode === 502 && /unknown or duplicate/i.test(error.message)
      );
    });

    await t.test('retries an over-budget itinerary with cheaper generation instructions before saving', async () => {
      const creatorId = new mongoose.Types.ObjectId();
      const tripDoc = new Trip({
        _id: new mongoose.Types.ObjectId(),
        createdBy: creatorId,
        name: 'Budget Escape',
        destination: 'Hyderabad',
        startingLocation: 'Hyderabad',
        startDate: '2027-03-10',
        endDate: '2027-03-10',
        expectedMembers: 1,
        status: 'Draft',
        members: [{
          id: creatorId.toString(),
          userId: creatorId,
          name: 'Traveler',
          email: 'traveler@gmail.com',
          role: 'Organizer',
          budget: 1000,
          vibe: 'Budget Friendly',
          interests: ['Street Food'],
          preferencesSubmitted: true,
        }],
      });
      tripDoc.save = async () => tripDoc;
      Trip.findById = async () => tripDoc;
      Trip.updateOne = async () => ({ acknowledged: true });
      researchInternals.resetCache();
      let geminiCalls = 0;
      let retryPrompt = '';
      global.fetch = async (input, options = {}) => {
        const url = new URL(input);
        if (url.hostname === 'nominatim.test') {
          return jsonResponse([{ lat: '17.385', lon: '78.4867', address: { country_code: 'in', country: 'India' } }]);
        }
        if (url.hostname === 'overpass-primary.test') {
          const fixture = makeResearchFixture('Hyderabad');
          return jsonResponse({
            elements: [
              ...fixture.attractions.map((place) => ({
                type: place.id.split('/')[0], id: Number(place.id.split('/')[1]), lat: place.lat, lon: place.lon,
                tags: { tourism: 'attraction', name: place.name },
              })),
              ...fixture.food.map((place) => ({
                type: 'node', id: Number(place.id.split('/')[1]), lat: place.lat, lon: place.lon,
                tags: { amenity: 'restaurant', name: place.name },
              })),
            ],
          });
        }
        if (url.hostname === 'osrm.test') {
          return jsonResponse({ code: 'Ok', durations: [[0, 300, 300, 300], [300, 0, 300, 300], [300, 300, 0, 300], [300, 300, 300, 0]], distances: [[0, 2000, 2000, 2000], [2000, 0, 2000, 2000], [2000, 2000, 0, 2000], [2000, 2000, 2000, 0]] });
        }
        if (url.hostname === 'generativelanguage.googleapis.com') {
          geminiCalls += 1;
          const prompt = JSON.parse(options.body).contents[0].parts[0].text;
          if (geminiCalls === 2) retryPrompt = prompt;
          const plan = validGeminiPlan();
          if (geminiCalls === 1) plan.days[0].foodCostPerPersonINR = 950;
          return jsonResponse({ candidates: [{ content: { parts: [{ text: JSON.stringify(plan) }] } }] });
        }
        throw new Error(`Unexpected test request: ${url.hostname}`);
      };

      const generated = await generateAndSaveItinerary(tripDoc, { mode: 'preliminary' });
      assert.equal(geminiCalls, 2);
      assert.match(retryPrompt, /prior plan estimated/i);
      assert.equal(generated.trip.itineraryMeta.totalBudget, 700);
      assert.equal(generated.trip.itineraryMeta.budgetBreakdown.accommodation, undefined);
      assert.ok(generated.trip.itineraryMeta.totalBudget <= 1000);
    });

    await t.test('C & H: group regeneration uses submitted preferences only and enforces lowest budget', async () => {
      const creatorId = new mongoose.Types.ObjectId();
      const friendId = new mongoose.Types.ObjectId();
      const trip = {
        createdBy: creatorId,
        status: 'Planning',
        budgetPerPerson: 3000,
        members: [
          { userId: creatorId, id: creatorId.toString(), name: 'Keerthana', budget: 2500, vibe: 'Food and Culture', interests: ['Street Food'], preferencesSubmitted: true },
          { userId: friendId, id: friendId.toString(), name: 'Varshini', preferencesSubmitted: false },
        ],
      };
      const selected = itineraryInternals.selectPreferences(trip, 'group');
      assert.equal(selected.considered.length, 1);
      assert.equal(selected.perPersonBudget, 2500);
      assert.equal(selected.groupSize, 2);

      // When friend submits a lower budget of 950, lowest submitted budget applies
      trip.members[1] = {
        userId: friendId,
        id: friendId.toString(),
        name: 'Varshini',
        budget: 950,
        vibe: 'Nature',
        interests: ['Photography'],
        preferencesSubmitted: true,
      };
      const both = itineraryInternals.selectPreferences(trip, 'group');
      assert.equal(both.considered.length, 2);
      assert.equal(both.perPersonBudget, 950);
    });

    await t.test('I & J: excludes pending invitees from approvals, resets approvals on edit, and keeps 10 versions', async () => {
      Object.defineProperty(mongoose.connection, 'readyState', { configurable: true, value: 1 });
      const creatorId = new mongoose.Types.ObjectId();
      const friendId = new mongoose.Types.ObjectId();
      const tripId = new mongoose.Types.ObjectId();

      const tripDoc = new Trip({
        _id: tripId,
        createdBy: creatorId,
        name: 'Hyderabad Escape',
        destination: 'Hyderabad',
        startingLocation: 'Hyderabad',
        startDate: '2027-03-10',
        endDate: '2027-03-10',
        expectedMembers: 4, // 2 pending invitees not in members
        invitedEmails: ['pending1@gmail.com', 'pending2@gmail.com'],
        members: [
          { id: creatorId.toString(), userId: creatorId, name: 'Keerthana', email: 'k@gmail.com', role: 'Organizer', budget: 1500, vibe: 'Food and Culture', interests: ['Street Food'], preferencesSubmitted: true },
          { id: friendId.toString(), userId: friendId, name: 'Varshini', email: 'v@gmail.com', role: 'Member', budget: 1500, vibe: 'Nature', interests: ['Photography'], preferencesSubmitted: true },
        ],
        itineraryMeta: {
          status: 'Group Personalized',
          perPersonBudget: 1500,
          totalBudget: 950,
          budgetBreakdown: { food: 600, transport: 100, activities: 200, miscellaneous: 50, total: 950 },
          version: 1,
          approvedBy: [],
        },
        itinerary: [{
          day: 1,
          date: '2027-03-10',
          title: 'Day 1: Heritage',
          activities: [{ id: 'a1', slot: 'Morning', title: 'Museum', location: 'Center', cost: 200, visitDurationMinutes: 120 }],
          foodRecommendations: [],
          budgetBreakdown: { food: 600, transport: 100, activities: 200, miscellaneous: 50, total: 950 },
        }],
      });
      tripDoc.save = async () => tripDoc;
      Trip.findById = async () => tripDoc;

      // Creator approves -> 1/2, still not Finalized (pending invitees do not count)
      const res1 = mockRes();
      await approveItinerary({ params: { tripId: tripId.toString() }, user: { _id: creatorId } }, res1, (err) => { throw err; });
      assert.equal(res1.statusCode, 200);
      assert.equal(tripDoc.itineraryMeta.approvedBy.length, 1);
      assert.equal(tripDoc.itineraryMeta.status, 'Group Personalized');

      // Editing itinerary over budget is rejected with 422 without saving
      const resOver = mockRes();
      await addItineraryActivity({
        params: { tripId: tripId.toString() },
        user: { _id: creatorId },
        body: { day: 1, slot: 'Evening', title: 'Luxury Show', location: 'Downtown', cost: 800, visitDurationMinutes: 90 },
      }, resOver, (err) => { throw err; });
      assert.equal(resOver.statusCode, 422);

      // Valid edit resets approvedBy and updates budgetBreakdown
      const resEdit = mockRes();
      await addItineraryActivity({
        params: { tripId: tripId.toString() },
        user: { _id: creatorId },
        body: { day: 1, slot: 'Evening', title: 'Street Walk', location: 'Charminar', cost: 100, visitDurationMinutes: 90 },
      }, resEdit, (err) => { throw err; });
      assert.equal(resEdit.statusCode, 200);
      assert.equal(tripDoc.itineraryMeta.approvedBy.length, 0);
      assert.equal(tripDoc.itineraryMeta.totalBudget, 1050);

      // Both accepted members approve -> Finalized (even though expectedMembers=4 with 2 pending invitees)
      await approveItinerary({ params: { tripId: tripId.toString() }, user: { _id: creatorId } }, mockRes(), (err) => { throw err; });
      await approveItinerary({ params: { tripId: tripId.toString() }, user: { _id: friendId } }, mockRes(), (err) => { throw err; });
      assert.equal(tripDoc.itineraryMeta.status, 'Finalized');

      // Reopen for version-history retention test across 12 generations -> keeps latest 10 prior versions
      Trip.updateOne = async () => ({ acknowledged: true });
      researchInternals.resetCache();
      global.fetch = async (input) => {
        const url = new URL(input);
        if (url.hostname === 'nominatim.test') {
          return jsonResponse([{ lat: '17.385', lon: '78.4867', address: { country_code: 'in', country: 'India' } }]);
        }
        if (url.hostname === 'overpass-primary.test') {
          const fixture = makeResearchFixture('Hyderabad');
          return jsonResponse({
            elements: [
              ...fixture.attractions.map((p, idx) => ({ type: p.id.split('/')[0], id: Number(p.id.split('/')[1]), lat: p.lat, lon: p.lon, tags: { tourism: 'attraction', name: p.name } })),
              ...fixture.food.map((p) => ({ type: 'node', id: Number(p.id.split('/')[1]), lat: p.lat, lon: p.lon, tags: { amenity: 'restaurant', name: p.name } })),
            ],
          });
        }
        if (url.hostname === 'osrm.test') {
          return jsonResponse({ code: 'Ok', durations: [[0, 300, 300, 300], [300, 0, 300, 300], [300, 300, 0, 300], [300, 300, 300, 0]], distances: [[0, 2000, 2000, 2000], [2000, 0, 2000, 2000], [2000, 2000, 0, 2000], [2000, 2000, 2000, 0]] });
        }
        return jsonResponse({ candidates: [{ content: { parts: [{ text: JSON.stringify(validGeminiPlan()) }] } }] });
      };

      tripDoc.itineraryMeta.status = 'Group Personalized';
      tripDoc.itineraryMeta.approvedBy = [];
      tripDoc.itineraryMeta.modifiedAt = null;
      for (let i = 0; i < 11; i += 1) {
        const gen = await generateAndSaveItinerary(tripDoc, { mode: 'group', preserveCurrentVersion: true });
        assert.equal(gen.trip.itinerary.length, 1);
      }
      assert.equal(tripDoc.itineraryVersions.length, 10);
      assert.equal(tripDoc.itineraryMeta.version, 12);
    });

    await t.test('falls back to secondary Gemini model on 503 and keeps centerCoords/itinerary atomic on total failure', async () => {
      Object.defineProperty(mongoose.connection, 'readyState', { configurable: true, value: 1 });
      const modelsAttempted = [];
      global.fetch = async (input) => {
        const url = new URL(input);
        const match = url.pathname.match(/models\/([^:]+):generateContent/);
        if (match) {
          modelsAttempted.push(decodeURIComponent(match[1]));
          if (decodeURIComponent(match[1]) === 'gemini-3.5-flash-lite') {
            return jsonResponse({ error: { message: 'This model is currently experiencing high demand.' } }, 503);
          }
          return jsonResponse({ candidates: [{ content: { parts: [{ text: JSON.stringify(validGeminiPlan()) }] } }] });
        }
        return jsonResponse({});
      };
      const recovered = await itineraryInternals.requestGemini('test 503 fallback');
      assert.equal(recovered.days.length, 1);
      assert.deepEqual(modelsAttempted, ['gemini-3.5-flash-lite', 'gemini-3.5-flash-lite', 'gemini-3.5-flash']);

      // Atomic persistence test: when destination is changed and Gemini returns 503 on all models,
      // centerCoords/centerDestination and existing itinerary MUST NOT be overwritten prematurely.
      const creatorId = new mongoose.Types.ObjectId();
      const collaboratorId = new mongoose.Types.ObjectId();
      const tripId = new mongoose.Types.ObjectId();
      let updateOneCalled = false;
      Trip.updateOne = async () => {
        updateOneCalled = true;
        return { acknowledged: true };
      };
      const existingTrip = new Trip({
        _id: tripId,
        createdBy: creatorId,
        name: 'Shared City Hop',
        destination: 'Delhi',
        startingLocation: 'Hyderabad',
        startDate: '2027-03-10',
        endDate: '2027-03-11',
        status: 'Planning',
        centerDestination: '',
        centerCoords: [],
        members: [
          { id: creatorId.toString(), userId: creatorId, name: 'Organizer', email: 'org@gmail.com', role: 'Organizer', budget: 4000, vibe: 'Food and Culture', interests: ['Street Food'], preferencesSubmitted: true },
          { id: collaboratorId.toString(), userId: collaboratorId, name: 'Collaborator', email: 'collab@gmail.com', role: 'Member', budget: 3500, vibe: 'Nature', interests: ['Photography'], preferencesSubmitted: true },
        ],
        itineraryMeta: { status: 'Group Personalized', version: 1, perPersonBudget: 3500, totalBudget: 950, needsRegeneration: true, staleReason: 'Destination changed', approvedBy: [] },
        itinerary: [
          {
            day: 1, date: '2027-03-10', title: 'Day 1: Old Stop',
            activities: [{ id: 'old-1', slot: 'Morning', title: 'Pune Museum', location: 'Pune', cost: 100, visitDurationMinutes: 90, coords: [18.51, 73.85], sourceId: 'node/1', sourceUrl: 'https://www.openstreetmap.org/node/1' }],
            foodRecommendations: [],
          },
          {
            day: 2, date: '2027-03-11', title: 'Day 2: Old Stop 2',
            activities: [{ id: 'old-2', slot: 'Morning', title: 'Pune Fort', location: 'Pune', cost: 100, visitDurationMinutes: 90, coords: [18.36, 73.75], sourceId: 'node/2', sourceUrl: 'https://www.openstreetmap.org/node/2' }],
            foodRecommendations: [],
          },
        ],
      });
      existingTrip.save = async () => existingTrip;
      Trip.findById = async () => existingTrip;
      Invitation.find = () => ({ sort: async () => [] });
      researchInternals.resetCache();

      global.fetch = async (input) => {
        const url = new URL(input);
        if (url.hostname === 'nominatim.test') {
          const q = url.searchParams.get('q');
          if (q === 'Delhi') {
            return jsonResponse([{ lat: '28.6664', lon: '77.2169', osm_type: 'relation', osm_id: 1, address: { country_code: 'in', country: 'India' } }]);
          }
          if (q === 'Charminar, Delhi' || q === 'Golconda, Delhi') {
            return jsonResponse([]);
          }
          return jsonResponse([{ lat: '28.6139', lon: '77.2090', osm_type: 'node', osm_id: 701, address: { country_code: 'in', country: 'India' } }]);
        }
        if (url.hostname === 'overpass-primary.test') {
          const fx = makeResearchFixture('Delhi');
          return jsonResponse({
            elements: [
              ...fx.attractions.map((p) => ({ type: p.id.split('/')[0], id: Number(p.id.split('/')[1]), lat: 28.66 + (p.lat - 17.385), lon: 77.21 + (p.lon - 78.4867), tags: { tourism: 'attraction', name: p.name } })),
              ...fx.food.map((p) => ({ type: 'node', id: Number(p.id.split('/')[1]), lat: 28.661, lon: 77.217, tags: { amenity: 'restaurant', name: p.name } })),
            ],
          });
        }
        return jsonResponse({ error: { message: 'High demand' } }, 503);
      };

      await assert.rejects(
        generateAndSaveItinerary(existingTrip, { mode: 'group', preserveCurrentVersion: true }),
        (error) => error instanceof ItineraryError && error.statusCode === 503
      );
      assert.equal(updateOneCalled, false);
      assert.deepEqual(Array.from(existingTrip.centerCoords), []);
      assert.equal(existingTrip.centerDestination, '');
      assert.equal(existingTrip.itinerary.length, 2);
      assert.equal(existingTrip.itinerary[0].activities[0].title, 'Pune Museum');

      // Shared organizer & collaborator flow: collaborator adds a verified stop on Day 2 and organizer sees the pin
      global.fetch = async (input) => {
        const url = new URL(input);
        const q = url.searchParams.get('q');
        if (q === 'Delhi') {
          return jsonResponse([{ lat: '28.6664', lon: '77.2169', osm_type: 'relation', osm_id: 1, address: { country_code: 'in', country: 'India' } }]);
        }
        if (q === 'India Gate, Delhi') {
          return jsonResponse([{ lat: '28.6129', lon: '77.2295', osm_type: 'node', osm_id: 888, address: { country_code: 'in', country: 'India' } }]);
        }
        return jsonResponse([]);
      };
      const addRes = mockRes();
      await addItineraryActivity({
        params: { tripId: tripId.toString() },
        user: { _id: collaboratorId },
        body: { day: 2, slot: 'Evening', title: 'India Gate Walk', location: 'India Gate', cost: 0, visitDurationMinutes: 60 },
      }, addRes, (err) => { throw err; });
      assert.equal(addRes.statusCode, 200);

      const orgFetch = mockRes();
      await getTripById({ params: { id: tripId.toString() }, user: { _id: creatorId } }, orgFetch, (err) => { throw err; });
      const collabFetch = mockRes();
      await getTripById({ params: { id: tripId.toString() }, user: { _id: collaboratorId } }, collabFetch, (err) => { throw err; });
      const addedByCollab = orgFetch.body.trip.itinerary[1].activities.find((a) => a.title === 'India Gate Walk');
      assert.deepEqual(addedByCollab.coords, [28.6129, 77.2295]);
      assert.equal(addedByCollab.sourceId, 'node/888');
      assert.equal(orgFetch.body.trip.id, collabFetch.body.trip.id);

      const { getTripMapLocations } = await import('../../frontend/src/features/maps/tripMapLocations.js');
      assert.deepEqual(
        getTripMapLocations(orgFetch.body.trip).locations.map((l) => l.id),
        getTripMapLocations(collabFetch.body.trip).locations.map((l) => l.id)
      );
    });

    await t.test('identifies exact validation failures and retries Gemini up to 2 corrective attempts with verified OSM placeIds', async () => {
      Object.defineProperty(mongoose.connection, 'readyState', { configurable: true, value: 1 });
      const research = makeResearchFixture('Hyderabad');
      const trip = {
        destination: 'Hyderabad',
        startingLocation: 'Hyderabad',
        startDate: '2027-03-10',
        endDate: '2027-03-10',
      };
      const prefs = { considered: [{ name: 'User', budget: 1500 }], perPersonBudget: 1500, groupSize: 1 };

      // 1. Unknown placeId (including food ID misused as attraction)
      const unknownAttr = validGeminiPlan();
      unknownAttr.days[0].activities[0].placeId = 'node/2001';
      assert.throws(
        () => itineraryInternals.validateAndNormalize(unknownAttr, trip, 'group', prefs, research, new Map()),
        (error) => error.statusCode === 502 &&
          error.details?.reason === 'unknown_place_id' &&
          error.details?.dayNumber === 1 &&
          /food venue ID/i.test(error.message)
      );

      // 2. Duplicate placeId on the same day
      const dupPlace = validGeminiPlan();
      dupPlace.days[0].activities[2].placeId = 'node/1001';
      assert.throws(
        () => itineraryInternals.validateAndNormalize(dupPlace, trip, 'group', prefs, research, new Map()),
        (error) => error.statusCode === 502 &&
          error.details?.reason === 'duplicate_place_id' &&
          error.details?.dayNumber === 1 &&
          error.details?.placeId === 'node/1001'
      );

      // 3. Duplicate time slot on the same day
      const dupSlot = validGeminiPlan();
      dupSlot.days[0].activities[1].slot = 'Morning';
      assert.throws(
        () => itineraryInternals.validateAndNormalize(dupSlot, trip, 'group', prefs, research, new Map()),
        (error) => error.statusCode === 502 &&
          error.details?.reason === 'duplicate_time_slot' &&
          error.details?.dayNumber === 1 &&
          error.details?.slot === 'Morning'
      );

      // 4. Failed isVerifiedResearchPlace() (e.g. non-OSM sourceUrl)
      const unverifiedResearch = makeResearchFixture('Hyderabad');
      unverifiedResearch.attractions[0].sourceUrl = 'https://example.com/fake/1001';
      assert.throws(
        () => itineraryInternals.validateAndNormalize(validGeminiPlan(), trip, 'group', prefs, unverifiedResearch, new Map()),
        (error) => error.statusCode === 502 &&
          error.details?.reason === 'unverified_place' &&
          error.details?.placeId === 'node/1001'
      );

      // 5. Successful corrective retry after unknown placeId -> duplicate placeId -> valid plan
      const creatorId = new mongoose.Types.ObjectId();
      const tripDoc = new Trip({
        _id: new mongoose.Types.ObjectId(),
        createdBy: creatorId,
        name: 'Corrective Retry Trip',
        destination: 'Hyderabad',
        startingLocation: 'Hyderabad',
        startDate: '2027-03-10',
        endDate: '2027-03-10',
        expectedMembers: 1,
        status: 'Planning',
        members: [{
          id: creatorId.toString(),
          userId: creatorId,
          name: 'Traveler',
          email: 'traveler@gmail.com',
          role: 'Organizer',
          budget: 1500,
          vibe: 'Food and Culture',
          interests: ['Street Food'],
          preferencesSubmitted: true,
        }],
      });
      let saveCalls = 0;
      tripDoc.save = async () => {
        saveCalls += 1;
        return tripDoc;
      };
      Trip.findById = async () => tripDoc;
      Trip.updateOne = async () => ({ acknowledged: true });
      researchInternals.resetCache();

      const capturedPrompts = [];
      let geminiAttempt = 0;
      global.fetch = async (input, options = {}) => {
        const url = new URL(input);
        if (url.hostname === 'nominatim.test') {
          return jsonResponse([{ lat: '17.385', lon: '78.4867', address: { country_code: 'in', country: 'India' } }]);
        }
        if (url.hostname === 'overpass-primary.test') {
          return jsonResponse({
            elements: [
              ...research.attractions.map((place) => ({
                type: place.id.split('/')[0], id: Number(place.id.split('/')[1]), lat: place.lat, lon: place.lon,
                tags: { tourism: 'attraction', name: place.name },
              })),
              ...research.food.map((place) => ({
                type: 'node', id: Number(place.id.split('/')[1]), lat: place.lat, lon: place.lon,
                tags: { amenity: 'restaurant', name: place.name },
              })),
            ],
          });
        }
        if (url.hostname === 'osrm.test') {
          return jsonResponse({ code: 'Ok', durations: [[0, 300, 300, 300], [300, 0, 300, 300], [300, 300, 0, 300], [300, 300, 300, 0]], distances: [[0, 2000, 2000, 2000], [2000, 0, 2000, 2000], [2000, 2000, 0, 2000], [2000, 2000, 2000, 0]] });
        }
        if (url.hostname === 'generativelanguage.googleapis.com') {
          geminiAttempt += 1;
          const prompt = JSON.parse(options.body).contents[0].parts[0].text;
          capturedPrompts.push(prompt);
          if (geminiAttempt === 1) return jsonResponse({ candidates: [{ content: { parts: [{ text: JSON.stringify(unknownAttr) }] } }] });
          if (geminiAttempt === 2) return jsonResponse({ candidates: [{ content: { parts: [{ text: JSON.stringify(dupPlace) }] } }] });
          return jsonResponse({ candidates: [{ content: { parts: [{ text: JSON.stringify(validGeminiPlan()) }] } }] });
        }
        throw new Error(`Unexpected request: ${url.hostname}`);
      };

      const generated = await generateAndSaveItinerary(tripDoc, { mode: 'preliminary' });
      assert.equal(geminiAttempt, 3);
      assert.equal(saveCalls, 1);
      assert.equal(generated.trip.itinerary.length, 1);
      assert.deepEqual(Array.from(generated.trip.centerCoords), [17.385, 78.4867]);
      assert.equal(generated.trip.centerDestination, 'Hyderabad');
      assert.match(capturedPrompts[1], /unknown attraction placeId \\?"node\/2001\\?"/);
      assert.match(capturedPrompts[1], /node\/1001 \(Hyderabad Heritage Museum\)/);
      assert.match(capturedPrompts[1], /node\/2001 \(Hyderabad Spice Kitchen\)/);
      assert.match(capturedPrompts[2], /duplicate placeId \\?"node\/1001\\?"/);

      // 6. Exhausted corrective retries (max 2 retries => 3 total attempts) preserve existing valid itinerary
      const savedBeforeFailure = JSON.parse(JSON.stringify(tripDoc.itinerary));
      tripDoc.itineraryMeta.version = 1;
      saveCalls = 0;
      let exhaustedCalls = 0;
      global.fetch = async (input) => {
        const url = new URL(input);
        if (url.hostname === 'osrm.test') {
          return jsonResponse({ code: 'Ok', durations: [[0, 300], [300, 0]], distances: [[0, 2000], [2000, 0]] });
        }
        if (url.hostname === 'generativelanguage.googleapis.com') {
          exhaustedCalls += 1;
          return jsonResponse({ candidates: [{ content: { parts: [{ text: JSON.stringify(dupSlot) }] } }] });
        }
        throw new Error(`Unexpected request: ${url.hostname}`);
      };

      await assert.rejects(
        generateAndSaveItinerary(tripDoc, { mode: 'preliminary' }),
        (error) => error.statusCode === 502 && error.details?.reason === 'duplicate_time_slot'
      );
      assert.equal(exhaustedCalls, 3);
      assert.equal(saveCalls, 0);
      assert.equal(tripDoc.itinerary[0].activities[0].title, savedBeforeFailure[0].activities[0].title);
    });
  } finally {
    global.fetch = realFetch;
    Trip.findById = realTripFindById;
    Trip.updateOne = realTripUpdateOne;
    Invitation.find = realInvitationFind;
    if (realReadyStateDescriptor) {
      Object.defineProperty(mongoose.connection, 'readyState', realReadyStateDescriptor);
    }
    for (const key of envKeys) {
      if (savedEnv[key] === undefined) delete process.env[key];
      else process.env[key] = savedEnv[key];
    }
    researchInternals.resetCache();
  }
});

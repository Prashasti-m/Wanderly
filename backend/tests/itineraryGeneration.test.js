const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const Trip = require('../models/Trip');
const {
  ItineraryError,
  generateAndSaveItinerary,
  _testOnly: itineraryInternals,
} = require('../services/itineraryService');
const { resetGoogleMapsState } = require('../services/googleMapsService');
const { discoverDestinationPlaces } = require('../services/googlePlacesService');
const { estimateTravelRoutes } = require('../services/googleRoutesService');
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
    googlePlaceId: `center_${city}`,
    countryCode: 'in',
    countryName: 'India',
    sourceUrl: 'https://maps.google.com/?cid=center',
  };
  const attractions = [
    {
      id: 'gplace_1001',
      googlePlaceId: '1001',
      name: `${city} Heritage Museum`,
      kind: 'attraction',
      category: 'museum',
      location: `${city} Center`,
      lat: coords.lat + 0.005,
      lon: coords.lon + 0.002,
      countryCode: 'in',
      countryName: 'India',
      sourceUrl: 'https://maps.google.com/?cid=1001',
      googleMapsUri: 'https://maps.google.com/?cid=1001',
    },
    {
      id: 'gplace_1002',
      googlePlaceId: '1002',
      name: `${city} Central Park`,
      kind: 'attraction',
      category: 'park',
      location: `${city} West`,
      lat: coords.lat - 0.004,
      lon: coords.lon + 0.004,
      countryCode: 'in',
      countryName: 'India',
      sourceUrl: 'https://maps.google.com/?cid=1002',
      googleMapsUri: 'https://maps.google.com/?cid=1002',
    },
    {
      id: 'gplace_1003',
      googlePlaceId: '1003',
      name: `${city} Scenic Viewpoint`,
      kind: 'attraction',
      category: 'viewpoint',
      location: `${city} Hills`,
      lat: coords.lat + 0.002,
      lon: coords.lon - 0.005,
      countryCode: 'in',
      countryName: 'India',
      sourceUrl: 'https://maps.google.com/?cid=1003',
      googleMapsUri: 'https://maps.google.com/?cid=1003',
    },
  ];
  const food = [
    {
      id: 'gplace_2001',
      googlePlaceId: '2001',
      name: `${city} Spice Kitchen`,
      kind: 'food',
      category: 'restaurant',
      location: `${city} Old Town`,
      lat: coords.lat + 0.001,
      lon: coords.lon + 0.001,
      countryCode: 'in',
      countryName: 'India',
      sourceUrl: 'https://maps.google.com/?cid=2001',
      googleMapsUri: 'https://maps.google.com/?cid=2001',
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
            placeId: 'gplace_1001',
            slot: 'Morning',
            description: 'Explore regional exhibits and local craft galleries.',
            visitDurationMinutes: 120,
            estimatedCostPerPersonINR: 150,
          },
          {
            placeId: 'gplace_1002',
            slot: 'Afternoon',
            description: 'Relaxed walk through shaded gardens and lakeshore.',
            visitDurationMinutes: 90,
            estimatedCostPerPersonINR: 50,
          },
          {
            placeId: 'gplace_1003',
            slot: 'Evening',
            description: 'Sunset photography and panoramic city views.',
            visitDurationMinutes: 90,
            estimatedCostPerPersonINR: 0,
          },
        ],
        foodRecommendations: [
          { placeId: 'gplace_2001', recommendation: 'Try regional thali and local street snacks.' },
        ],
        foodCostPerPersonINR: 600,
        accommodationCostPerPersonINR: 0,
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

test('itinerary generation, Google Places/Routes integration, Gemini errors, budget, approvals, and version history', async (t) => {
  const envKeys = [
    'GEMINI_API_KEY', 'GEMINI_MODEL', 'GEMINI_FALLBACK_MODELS', 'GEMINI_RETRIES', 'GEMINI_RETRY_BASE_MS',
    'GOOGLE_MAPS_API_KEY',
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
  process.env.GOOGLE_MAPS_API_KEY = 'test-gmaps-key';

  function mockGoogleResearchFetch(city = 'Hyderabad', coords = { lat: 17.385, lon: 78.4867 }) {
    const fx = makeResearchFixture(city);
    return async (input, options = {}) => {
      const url = new URL(String(input));
      if (url.hostname === 'places.googleapis.com') {
        const body = JSON.parse(options.body || '{}');
        if (url.pathname.endsWith('/v1/places:searchText') && body.textQuery === city) {
          return jsonResponse({
            places: [{
              id: `center_${city}`,
              displayName: { text: city },
              addressComponents: [{ longText: 'India', shortText: 'IN', types: ['country'] }],
              location: { latitude: coords.lat, longitude: coords.lon },
              types: ['locality'],
            }],
          });
        }
        if (url.pathname.endsWith('/v1/places:searchNearby')) {
          if (body.includedTypes.includes('restaurant')) {
            return jsonResponse({
              places: fx.food.map((p) => ({
                id: p.googlePlaceId, displayName: { text: p.name }, formattedAddress: p.location,
                addressComponents: [{ longText: 'India', shortText: 'IN', types: ['country'] }],
                location: { latitude: p.lat, longitude: p.lon }, types: ['restaurant'], primaryType: 'restaurant',
                googleMapsUri: p.googleMapsUri,
              })),
            });
          }
          return jsonResponse({
            places: fx.attractions.map((p) => ({
              id: p.googlePlaceId, displayName: { text: p.name }, formattedAddress: p.location,
              addressComponents: [{ longText: 'India', shortText: 'IN', types: ['country'] }],
              location: { latitude: p.lat, longitude: p.lon }, types: [p.category], primaryType: p.category,
              googleMapsUri: p.googleMapsUri,
            })),
          });
        }
        return jsonResponse({ places: [] });
      }
      if (url.hostname === 'routes.googleapis.com') {
        const rows = [];
        for (let i = 0; i < 4; i += 1) {
          for (let j = 0; j < 4; j += 1) {
            if (i !== j) rows.push({ originIndex: i, destinationIndex: j, condition: 'ROUTE_EXISTS', distanceMeters: 4800, duration: '420s' });
          }
        }
        return jsonResponse(rows);
      }
      return null;
    };
  }

  try {
    await t.test('D: discovers places from Google Places (New) for Hyderabad', async () => {
      resetGoogleMapsState();
      const baseHandler = mockGoogleResearchFetch('Hyderabad');
      global.fetch = async (input, opts) => {
        const res = await baseHandler(input, opts);
        if (res) return res;
        return jsonResponse({ error: 'unexpected host' }, 504);
      };

      const research = await discoverDestinationPlaces('Hyderabad', '');
      assert.equal(research.attractions.length, 3);
      assert.equal(research.food.length, 1);
      assert.equal(research.attractions[0].sourceUrl, 'https://maps.google.com/?cid=1001');
      assert.equal(research.food[0].id, 'gplace_2001');
    });

    await t.test('returns travel duration and distance from Google Routes Matrix and falls back to geographic estimate', async () => {
      resetGoogleMapsState();
      const places = makeResearchFixture('Hyderabad').attractions;
      global.fetch = async () => jsonResponse([
        { originIndex: 0, destinationIndex: 1, condition: 'ROUTE_EXISTS', distanceMeters: 4800, duration: '420s' },
        { originIndex: 0, destinationIndex: 2, condition: 'ROUTE_EXISTS', distanceMeters: 7200, duration: '600s' },
        { originIndex: 1, destinationIndex: 2, condition: 'ROUTE_EXISTS', distanceMeters: 3100, duration: '300s' },
      ]);
      const googleRoutes = await estimateTravelRoutes(places);
      assert.deepEqual(googleRoutes.get('gplace_1001|gplace_1002'), {
        durationMinutes: 7,
        distanceKm: 4.8,
        source: 'google_routes',
      });

      resetGoogleMapsState();
      global.fetch = async () => { throw new Error('network down'); };
      const fallbackRoutes = await estimateTravelRoutes(places);
      const leg = fallbackRoutes.get('gplace_1001|gplace_1002');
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
      overBudget.days[0].foodCostPerPersonINR = 850; // total becomes 1200 > 950 (accommodation is ignored/excluded)
      assert.throws(
        () => itineraryInternals.validateAndNormalize(overBudget, trip, 'group', prefs, research, new Map()),
        (error) => error instanceof ItineraryError && error.statusCode === 422 &&
          error.code === 'TRIP_BUDGET_EXCEEDED' &&
          error.budgetRecommendation.enteredBudgetINR === 950 &&
          error.budgetRecommendation.estimatedMinimumRequiredBudgetINR === 1200 &&
          error.budgetRecommendation.recommendedBudgetINR > 950
      );

      const unevenPlan = validGeminiPlan();
      unevenPlan.days[0].foodCostPerPersonINR = 1000;
      unevenPlan.days.push({
        ...JSON.parse(JSON.stringify(unevenPlan.days[0])),
        dayNumber: 2,
        date: '2027-03-11',
        title: 'Low-cost local day',
        foodCostPerPersonINR: 50,
        accommodationCostPerPersonINR: 0,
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
      assert.equal(unevenResult.budgetBreakdown.total, 1700);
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
      unknownPlace.days[0].activities[0].placeId = 'gplace_9999999';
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
      resetGoogleMapsState();
      let geminiCalls = 0;
      let retryPrompt = '';
      const baseHandler = mockGoogleResearchFetch('Hyderabad');
      global.fetch = async (input, options = {}) => {
        const res = await baseHandler(input, options);
        if (res) return res;
        const url = new URL(String(input));
        if (url.hostname === 'generativelanguage.googleapis.com') {
          geminiCalls += 1;
          const prompt = JSON.parse(options.body).contents[0].parts[0].text;
          if (geminiCalls === 2) retryPrompt = prompt;
          const plan = validGeminiPlan();
          if (geminiCalls === 1) plan.days[0].foodCostPerPersonINR = 1400;
          return jsonResponse({ candidates: [{ content: { parts: [{ text: JSON.stringify(plan) }] } }] });
        }
        throw new Error(`Unexpected test request: ${url.hostname}`);
      };

      const generated = await generateAndSaveItinerary(tripDoc, { mode: 'preliminary' });
      assert.equal(geminiCalls, 2);
      assert.match(retryPrompt, /prior plan estimated/i);
      assert.equal(generated.trip.itineraryMeta.totalBudget, 950);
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
          budgetBreakdown: { accommodation: 250, food: 350, transport: 100, activities: 200, miscellaneous: 50, total: 950 },
          version: 1,
          approvedBy: [],
        },
        itinerary: [{
          day: 1,
          date: '2027-03-10',
          title: 'Day 1: Heritage',
          activities: [{ id: 'a1', slot: 'Morning', title: 'Museum', location: 'Center', cost: 200, visitDurationMinutes: 120 }],
          foodRecommendations: [],
          budgetBreakdown: { accommodation: 250, food: 350, transport: 100, activities: 200, miscellaneous: 50, total: 950 },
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
      resetGoogleMapsState();
      const baseHandler2 = mockGoogleResearchFetch('Hyderabad');
      global.fetch = async (input, options = {}) => {
        const res = await baseHandler2(input, options);
        if (res) return res;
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
      resetGoogleMapsState();

      global.fetch = async (input, options = {}) => {
        const url = new URL(String(input));
        if (url.hostname === 'places.googleapis.com') {
          const body = JSON.parse(options.body || '{}');
          if (url.pathname.endsWith('/v1/places:searchText') && body.textQuery === 'Delhi') {
            return jsonResponse({
              places: [{
                id: 'center_Delhi',
                displayName: { text: 'Delhi' },
                addressComponents: [{ longText: 'India', shortText: 'IN', types: ['country'] }],
                location: { latitude: 28.6664, longitude: 77.2169 },
                types: ['locality'],
              }],
            });
          }
          if (url.pathname.endsWith('/v1/places:searchNearby')) {
            const fx = makeResearchFixture('Delhi');
            if (body.includedTypes.includes('restaurant')) {
              return jsonResponse({
                places: fx.food.map((p) => ({
                  id: p.googlePlaceId, displayName: { text: p.name }, formattedAddress: 'Delhi',
                  addressComponents: [{ longText: 'India', shortText: 'IN', types: ['country'] }],
                  location: { latitude: 28.661, longitude: 77.217 }, types: ['restaurant'], primaryType: 'restaurant',
                  googleMapsUri: p.googleMapsUri,
                })),
              });
            }
            return jsonResponse({
              places: fx.attractions.map((p) => ({
                id: p.googlePlaceId, displayName: { text: p.name }, formattedAddress: 'Delhi',
                addressComponents: [{ longText: 'India', shortText: 'IN', types: ['country'] }],
                location: { latitude: 28.66 + (p.lat - fx.destinationPoint.lat), longitude: 77.21 + (p.lon - fx.destinationPoint.lon) },
                types: [p.category], primaryType: p.category, googleMapsUri: p.googleMapsUri,
              })),
            });
          }
          return jsonResponse({ places: [] });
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
      global.fetch = async (_input, options = {}) => {
        const body = JSON.parse(options.body || '{}');
        if (/India Gate/i.test(String(body.textQuery || ''))) {
          return jsonResponse({
            places: [{
              id: '888',
              displayName: { text: 'India Gate' },
              formattedAddress: 'India Gate, New Delhi, India',
              addressComponents: [{ longText: 'India', shortText: 'IN', types: ['country'] }],
              location: { latitude: 28.6129, longitude: 77.2295 },
              types: ['historical_landmark'],
              primaryType: 'historical_landmark',
              googleMapsUri: 'https://maps.google.com/?cid=888',
            }],
          });
        }
        return jsonResponse({ places: [] });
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
      assert.equal(addedByCollab.sourceId, 'gplace_888');
      assert.equal(addedByCollab.googlePlaceId, '888');
      assert.equal(orgFetch.body.trip.id, collabFetch.body.trip.id);

      const { getTripMapLocations } = await import('../../frontend/src/features/maps/tripMapLocations.js');
      assert.deepEqual(
        getTripMapLocations(orgFetch.body.trip).locations.map((l) => l.id),
        getTripMapLocations(collabFetch.body.trip).locations.map((l) => l.id)
      );
    });

    await t.test('identifies exact validation failures and retries Gemini up to 2 corrective attempts with verified Google Place IDs', async () => {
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
      unknownAttr.days[0].activities[0].placeId = 'gplace_2001';
      assert.throws(
        () => itineraryInternals.validateAndNormalize(unknownAttr, trip, 'group', prefs, research, new Map()),
        (error) => error.statusCode === 502 &&
          error.details?.reason === 'unknown_place_id' &&
          error.details?.dayNumber === 1 &&
          /food venue ID/i.test(error.message)
      );

      // 2. Duplicate placeId on the same day
      const dupPlace = validGeminiPlan();
      dupPlace.days[0].activities[2].placeId = 'gplace_1001';
      assert.throws(
        () => itineraryInternals.validateAndNormalize(dupPlace, trip, 'group', prefs, research, new Map()),
        (error) => error.statusCode === 502 &&
          error.details?.reason === 'duplicate_place_id' &&
          error.details?.dayNumber === 1 &&
          error.details?.placeId === 'gplace_1001'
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

      // 4. Failed isVerifiedResearchPlace() (e.g. non-Google sourceUrl)
      const unverifiedResearch = makeResearchFixture('Hyderabad');
      unverifiedResearch.attractions[0].sourceUrl = 'http://insecure.example.com/fake/1001';
      unverifiedResearch.attractions[0].googleMapsUri = 'http://insecure.example.com/fake/1001';
      assert.throws(
        () => itineraryInternals.validateAndNormalize(validGeminiPlan(), trip, 'group', prefs, unverifiedResearch, new Map()),
        (error) => error.statusCode === 502 &&
          error.details?.reason === 'unverified_place' &&
          error.details?.placeId === 'gplace_1001'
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
      resetGoogleMapsState();

      const capturedPrompts = [];
      let geminiAttempt = 0;
      const baseHandler3 = mockGoogleResearchFetch('Hyderabad');
      global.fetch = async (input, options = {}) => {
        const res = await baseHandler3(input, options);
        if (res) return res;
        const url = new URL(String(input));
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
      assert.match(capturedPrompts[1], /unknown attraction placeId \\?"gplace_2001\\?"/);
      assert.match(capturedPrompts[1], /gplace_1001 \(Hyderabad Heritage Museum\)/);
      assert.match(capturedPrompts[1], /gplace_2001 \(Hyderabad Spice Kitchen\)/);
      assert.match(capturedPrompts[2], /duplicate placeId \\?"gplace_1001\\?"/);

      // 6. Exhausted corrective retries (max 2 retries => 3 total attempts) preserve existing valid itinerary
      const savedBeforeFailure = JSON.parse(JSON.stringify(tripDoc.itinerary));
      tripDoc.itineraryMeta.version = 1;
      saveCalls = 0;
      let exhaustedCalls = 0;
      global.fetch = async (input) => {
        const url = new URL(String(input));
        if (url.hostname === 'routes.googleapis.com') {
          return jsonResponse([{ originIndex: 0, destinationIndex: 1, condition: 'ROUTE_EXISTS', distanceMeters: 2000, duration: '300s' }]);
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
    resetGoogleMapsState();
  }
});

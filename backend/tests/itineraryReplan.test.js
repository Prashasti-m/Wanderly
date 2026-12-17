const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const Trip = require('../models/Trip');
const { _testOnly: weatherInternals } = require('../services/weatherService');
const {
  analyzeWeatherImpact,
  generateWeatherReplanSuggestions,
  applyWeatherReplanChanges,
} = require('../services/itineraryReplanService');
const {
  analyzeItineraryWeatherImpact,
  replanItinerary,
  applyItineraryReplan,
} = require('../controllers/itineraryController');
const { ItineraryError } = require('../services/itineraryService');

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

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function makeTripWithItinerary({ creatorId, friendId, itineraryStatus = 'Group Personalized' } = {}) {
  let saveCalls = 0;
  const doc = new Trip({
    _id: new mongoose.Types.ObjectId(),
    createdBy: creatorId,
    name: 'Monsoon Coorg Escape',
    destination: 'Coorg',
    startingLocation: 'Bengaluru',
    startDate: '2026-12-18',
    endDate: '2026-12-19',
    expectedMembers: 2,
    status: 'Planning',
    budgetPerPerson: 5000,
    vibe: 'Nature',
    interests: ['Waterfalls', 'Museums & Art'],
    centerCoords: [12.4244, 75.7382],
    centerDestination: 'Coorg',
    members: [
      {
        id: creatorId.toString(),
        userId: creatorId,
        name: 'Creator',
        email: 'creator@gmail.com',
        role: 'Organizer',
        budget: 5000,
        vibe: 'Nature',
        interests: ['Waterfalls'],
        preferencesSubmitted: true,
      },
      ...(friendId
        ? [
            {
              id: friendId.toString(),
              userId: friendId,
              name: 'Friend',
              email: 'friend@gmail.com',
              role: 'Member',
              budget: 5000,
              vibe: 'Food and Culture',
              interests: ['Museums & Art'],
              preferencesSubmitted: true,
            },
          ]
        : []),
    ],
    expenses: [
      {
        id: 'exp-1',
        title: 'Bus Advance',
        category: 'Transport',
        amount: 1200,
        paidById: creatorId.toString(),
        splitAmongIds: [creatorId.toString()],
        date: '2026-12-17',
      },
    ],
    packingList: [
      {
        id: 'pack-1',
        name: 'Rain jacket',
        category: 'Clothing',
        packed: true,
        source: 'weather',
        reason: 'Rain expected',
      },
    ],
    itineraryMeta: {
      status: itineraryStatus,
      version: 1,
      perPersonBudget: 5000,
      totalBudget: 2600,
      budgetBreakdown: {
        accommodation: 1000,
        food: 800,
        transport: 300,
        activities: 400,
        miscellaneous: 100,
        total: 2600,
      },
      approvedBy: [creatorId.toString()],
    },
    itinerary: [
      {
        day: 1,
        date: '2026-12-18',
        title: 'Day 1: Abbey Falls & Coffee Estates',
        aiNote: 'Estimated per-person spend: ₹1,400.',
        activities: [
          {
            id: 'act-day1-morning',
            slot: 'Morning',
            title: 'Abbey Falls Trek',
            location: 'Madikeri, Coorg',
            address: 'Abbey Falls Road, Coorg',
            description: 'Scenic outdoor waterfall walk.',
            startTime: '09:00 AM',
            endTime: '11:00 AM',
            cost: 100,
            priceStatus: 'estimated',
            duration: '2 hr',
            visitDurationMinutes: 120,
            travelTimeMinutes: 15,
            travelDistanceKm: 6.5,
            travelEstimateSource: 'osrm',
            travelFrom: 'Destination center',
            aiRecommended: true,
            coords: [12.4582, 75.7168],
            sourceId: 'node/101',
            sourceUrl: 'https://www.openstreetmap.org/node/101',
          },
          {
            id: 'act-day1-afternoon',
            slot: 'Afternoon',
            title: 'Madikeri Heritage Museum',
            location: 'Fort Complex, Coorg',
            description: 'Indoor local history exhibits.',
            startTime: '01:00 PM',
            endTime: '02:30 PM',
            cost: 150,
            priceStatus: 'estimated',
            duration: '1 hr 30 min',
            visitDurationMinutes: 90,
            aiRecommended: true,
            coords: [12.421, 75.738],
            sourceId: 'way/102',
            sourceUrl: 'https://www.openstreetmap.org/way/102',
          },
        ],
        foodRecommendations: [
          {
            name: 'Coorg Spice Kitchen',
            location: 'Madikeri',
            recommendation: 'Pandi curry & rice',
            sourceId: 'node/201',
            sourceUrl: 'https://www.openstreetmap.org/node/201',
          },
        ],
        mealBreaks: [
          { meal: 'Lunch', timeWindow: '12:00 PM – 01:00 PM', note: 'Local lunch stop' },
        ],
        budgetBreakdown: {
          accommodation: 500,
          food: 400,
          transport: 150,
          activities: 250,
          miscellaneous: 100,
          total: 1400,
        },
      },
      {
        day: 2,
        date: '2026-12-19',
        title: 'Day 2: Raja Seat & Markets',
        aiNote: 'Estimated per-person spend: ₹1,200.',
        activities: [
          {
            id: 'act-day2-morning',
            slot: 'Morning',
            title: 'Raja Seat Viewpoint',
            location: 'Stuart Hill, Coorg',
            description: 'Morning valley viewpoint.',
            startTime: '09:00 AM',
            endTime: '10:30 AM',
            cost: 150,
            priceStatus: 'estimated',
            duration: '1 hr 30 min',
            visitDurationMinutes: 90,
            aiRecommended: true,
            coords: [12.415, 75.736],
            sourceId: 'node/103',
            sourceUrl: 'https://www.openstreetmap.org/node/103',
          },
        ],
        foodRecommendations: [],
        mealBreaks: [],
        budgetBreakdown: {
          accommodation: 500,
          food: 400,
          transport: 150,
          activities: 150,
          miscellaneous: 0,
          total: 1200,
        },
      },
    ],
  });

  doc.save = async () => {
    saveCalls += 1;
    return doc;
  };
  doc._getSaveCalls = () => saveCalls;
  return doc;
}

test('Dynamic AI Itinerary Replanner preview, error handling, approval persistence, and preservation', async (t) => {
  const realFetch = global.fetch;
  const realTripFindById = Trip.findById;
  const realReadyState = mongoose.connection.readyState;
  const savedEnv = {
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    GEMINI_MODEL: process.env.GEMINI_MODEL,
    GEMINI_RETRIES: process.env.GEMINI_RETRIES,
  };

  try {
    process.env.GEMINI_API_KEY = 'test-gemini-replan-key';
    process.env.GEMINI_MODEL = 'gemini-3.5-flash-lite';
    process.env.GEMINI_RETRIES = '0';

    await t.test('generates structured weather replan suggestions without mutating MongoDB', async () => {
      weatherInternals.resetCache();
      const creatorId = new mongoose.Types.ObjectId();
      const trip = makeTripWithItinerary({ creatorId });

      global.fetch = async (input) => {
        const url = new URL(String(input));
        if (url.hostname === 'api.open-meteo.com') {
          return jsonResponse({
            daily: {
              time: ['2026-12-18', '2026-12-19'],
              temperature_2m_min: [15, 16],
              temperature_2m_max: [22, 24],
              precipitation_sum: [24.5, 0.2],
              precipitation_probability_max: [90, 15],
              uv_index_max: [3, 6],
              wind_speed_10m_max: [32, 12],
              weather_code: [65, 1],
            },
          });
        }
        if (url.hostname === 'generativelanguage.googleapis.com') {
          return jsonResponse({
            candidates: [{
              content: {
                parts: [{
                  text: JSON.stringify({
                    summary: 'Heavy rain on Day 1 affects your outdoor waterfall trek.',
                    suggestions: [{
                      activityId: 'act-day1-morning',
                      dayNumber: 1,
                      weatherCondition: 'Heavy rain, 90% rain chance, 15–22°C',
                      reasonForChange: 'Slippery trails and heavy rainfall make Abbey Falls Trek unsafe.',
                      alternativeTitle: 'Coorg Coffee & Spice Tasting Studio',
                      alternativeLocation: 'Madikeri Town Center, Coorg',
                      alternativeDescription: 'Covered indoor coffee roasting demo and tasting session.',
                      estimatedCostPerPersonINR: 300,
                      visitDurationMinutes: 120,
                      explanation: 'Keeps your morning immersed in Coorg culture while staying completely dry.',
                    }],
                  }),
                }],
              },
            }],
          });
        }
        throw new Error(`Unexpected URL: ${url.href}`);
      };

      const result = await generateWeatherReplanSuggestions(trip, { todayIso: '2026-12-17' });

      assert.equal(trip._getSaveCalls(), 0);
      assert.equal(result.weatherAvailable, true);
      assert.equal(result.weather.daily.length, 2);
      assert.equal(result.suggestions.length, 1);

      const suggestion = result.suggestions[0];
      assert.equal(suggestion.originalActivity.id, 'act-day1-morning');
      assert.equal(suggestion.originalActivity.title, 'Abbey Falls Trek');
      assert.match(suggestion.weatherCondition, /Heavy rain/);
      assert.match(suggestion.reasonForChange, /Slippery trails/);
      assert.equal(suggestion.suggestedAlternative.title, 'Coorg Coffee & Spice Tasting Studio');
      assert.equal(suggestion.suggestedAlternative.estimatedCostPerPersonINR, 300);
      assert.equal(suggestion.suggestedAlternative.duration, '2 hr');
      assert.match(suggestion.explanation, /staying completely dry/);
      // Original activity in trip doc remains untouched
      assert.equal(trip.itinerary[0].activities[0].title, 'Abbey Falls Trek');
    });

    await t.test('handles missing weather data gracefully without calling Gemini', async () => {
      weatherInternals.resetCache();
      const creatorId = new mongoose.Types.ObjectId();
      const trip = makeTripWithItinerary({ creatorId });
      let geminiCalled = false;

      global.fetch = async (input) => {
        const url = new URL(String(input));
        if (url.hostname === 'generativelanguage.googleapis.com') {
          geminiCalled = true;
        }
        throw new Error('Weather API down');
      };

      const result = await generateWeatherReplanSuggestions(trip, { todayIso: '2026-12-17' });
      assert.equal(geminiCalled, false);
      assert.equal(result.weatherAvailable, false);
      assert.deepEqual(result.suggestions, []);
      assert.match(result.summary, /unavailable/i);
      assert.equal(trip._getSaveCalls(), 0);
    });

    await t.test('handles invalid AI JSON and unknown activityId gracefully', async () => {
      weatherInternals.resetCache();
      const creatorId = new mongoose.Types.ObjectId();
      const trip = makeTripWithItinerary({ creatorId });

      global.fetch = async (input) => {
        const url = new URL(String(input));
        if (url.hostname === 'api.open-meteo.com') {
          return jsonResponse({
            daily: {
              time: ['2026-12-18', '2026-12-19'],
              temperature_2m_min: [15, 16],
              temperature_2m_max: [22, 24],
              precipitation_sum: [20, 0],
              precipitation_probability_max: [85, 10],
              weather_code: [65, 0],
            },
          });
        }
        if (url.hostname === 'generativelanguage.googleapis.com') {
          return jsonResponse({
            candidates: [{
              content: {
                parts: [{
                  text: JSON.stringify({
                    summary: 'Bad ID test',
                    suggestions: [{
                      activityId: 'non-existent-id',
                      dayNumber: 1,
                      weatherCondition: 'Rain',
                      reasonForChange: 'Wet',
                      alternativeTitle: 'Indoor Cafe',
                      alternativeLocation: 'Coorg',
                      alternativeDescription: 'Coffee inside.',
                      estimatedCostPerPersonINR: 200,
                      visitDurationMinutes: 90,
                      explanation: 'Dry indoor alternative.',
                    }],
                  }),
                }],
              },
            }],
          });
        }
        throw new Error(`Unexpected URL: ${url.href}`);
      };

      await assert.rejects(
        () => generateWeatherReplanSuggestions(trip, { todayIso: '2026-12-17' }),
        (err) => err instanceof ItineraryError && err.statusCode === 502 && /unknown or duplicate/i.test(err.message)
      );
      assert.equal(trip._getSaveCalls(), 0);
    });

    await t.test('handles Gemini API failures cleanly via controller without mutating trip', async () => {
      weatherInternals.resetCache();
      const creatorId = new mongoose.Types.ObjectId();
      const trip = makeTripWithItinerary({ creatorId });

      Object.defineProperty(mongoose.connection, 'readyState', { value: 1, configurable: true });
      Trip.findById = async () => trip;

      global.fetch = async (input) => {
        const url = new URL(String(input));
        if (url.hostname === 'api.open-meteo.com') {
          return jsonResponse({
            daily: {
              time: ['2026-12-18', '2026-12-19'],
              temperature_2m_min: [15, 16],
              temperature_2m_max: [22, 24],
              precipitation_sum: [15, 0],
              precipitation_probability_max: [80, 10],
              weather_code: [63, 0],
            },
          });
        }
        if (url.hostname === 'generativelanguage.googleapis.com') {
          return jsonResponse({ error: { message: 'Service unavailable' } }, 503);
        }
        throw new Error(`Unexpected URL: ${url.href}`);
      };

      const req = { params: { tripId: trip._id.toString() }, user: { _id: creatorId } };
      const res = mockRes();
      await replanItinerary(req, res, (err) => { throw err; });
      assert.equal(res.statusCode, 503);
      assert.match(res.body.message, /temporarily unavailable/i);
      assert.equal(trip._getSaveCalls(), 0);
    });

    await t.test('updates MongoDB only on approval and preserves unaffected activities and trip data', async () => {
      const creatorId = new mongoose.Types.ObjectId();
      const friendId = new mongoose.Types.ObjectId();
      const trip = makeTripWithItinerary({ creatorId, friendId });

      Object.defineProperty(mongoose.connection, 'readyState', { value: 1, configurable: true });
      Trip.findById = async () => trip;

      const req = {
        params: { tripId: trip._id.toString() },
        user: { _id: friendId },
        body: {
          acceptedChanges: [{
            activityId: 'act-day1-morning',
            day: 1,
            suggestedAlternative: {
              title: 'Coorg Coffee & Spice Tasting Studio',
              location: 'Madikeri Town Center, Coorg',
              description: 'Covered indoor coffee roasting demo and tasting session.',
              estimatedCostPerPersonINR: 300,
              visitDurationMinutes: 120,
            },
          }],
        },
      };
      const res = mockRes();
      await applyItineraryReplan(req, res, (err) => { throw err; });

      assert.equal(res.statusCode, 200);
      assert.equal(res.body.updatedCount, 1);
      assert.equal(trip._getSaveCalls(), 1);

      // Replaced activity updated, preserving slot and schedule window
      const updatedAct = trip.itinerary[0].activities[0];
      assert.equal(updatedAct.title, 'Coorg Coffee & Spice Tasting Studio');
      assert.equal(updatedAct.slot, 'Morning');
      assert.equal(updatedAct.startTime, '09:00 AM');
      assert.equal(updatedAct.endTime, '11:00 AM');
      assert.equal(updatedAct.cost, 300);

      // Unaffected activity on Day 1 and Day 2 preserved intact
      assert.equal(trip.itinerary[0].activities[1].id, 'act-day1-afternoon');
      assert.equal(trip.itinerary[0].activities[1].title, 'Madikeri Heritage Museum');
      assert.equal(trip.itinerary[1].activities[0].id, 'act-day2-morning');
      assert.equal(trip.itinerary[1].activities[0].title, 'Raja Seat Viewpoint');

      // Other trip data preserved
      assert.equal(trip.itinerary[0].foodRecommendations[0].name, 'Coorg Spice Kitchen');
      assert.equal(trip.expenses[0].title, 'Bus Advance');
      assert.equal(trip.packingList[0].name, 'Rain jacket');

      // Budget totals recalculated accurately (+200 INR from 100 -> 300)
      assert.equal(trip.itinerary[0].budgetBreakdown.activities, 450);
      assert.equal(trip.itinerary[0].budgetBreakdown.total, 1600);
      assert.equal(trip.itineraryMeta.budgetBreakdown.activities, 600);
      assert.equal(trip.itineraryMeta.totalBudget, 2800);
      assert.deepEqual(trip.itineraryMeta.approvedBy, []);
      assert.ok(trip.itineraryMeta.modifiedAt instanceof Date);
    });

    await t.test('blocks replanning on finalized itineraries and empty change payloads', async () => {
      const creatorId = new mongoose.Types.ObjectId();
      const finalizedTrip = makeTripWithItinerary({ creatorId, itineraryStatus: 'Finalized' });

      assert.throws(
        () => applyWeatherReplanChanges(finalizedTrip, [{
          activityId: 'act-day1-morning',
          suggestedAlternative: { title: 'Museum', location: 'Coorg', description: 'Indoor', estimatedCostPerPersonINR: 100, visitDurationMinutes: 60 },
        }]),
        (err) => err instanceof ItineraryError && err.statusCode === 409
      );

      const editableTrip = makeTripWithItinerary({ creatorId });
      assert.throws(
        () => applyWeatherReplanChanges(editableTrip, []),
        (err) => err instanceof ItineraryError && err.statusCode === 400
      );
    });

    await t.test('analyses every planned activity with mixed impact levels without mutating itinerary', async () => {
      weatherInternals.resetCache();
      const creatorId = new mongoose.Types.ObjectId();
      const trip = makeTripWithItinerary({ creatorId, itineraryStatus: 'Finalized' });

      global.fetch = async (input) => {
        const url = new URL(String(input));
        if (url.hostname === 'api.open-meteo.com') {
          return jsonResponse({
            daily: {
              time: ['2026-12-18', '2026-12-19'],
              temperature_2m_min: [15, 16],
              temperature_2m_max: [22, 24],
              precipitation_sum: [24.5, 0.0],
              precipitation_probability_max: [90, 5],
              uv_index_max: [3, 5],
              wind_speed_10m_max: [34, 10],
              weather_code: [65, 0],
            },
          });
        }
        if (url.hostname === 'generativelanguage.googleapis.com') {
          return jsonResponse({
            candidates: [{
              content: {
                parts: [{
                  text: JSON.stringify({
                    summary: 'Day 1 heavy rain impacts Abbey Falls Trek; Day 2 is clear so outdoor Raja Seat Viewpoint has no impact.',
                    activities: [
                      {
                        activityId: 'act-day1-morning',
                        dayNumber: 1,
                        impactLevel: 'High',
                        weatherCondition: 'Heavy rain, 90% rain chance, winds up to 34 km/h, 15–22°C',
                        explanation: 'Heavy rainfall and strong winds make exposed waterfall trails slippery and unsafe.',
                        recommendedAction: 'Replace with an indoor coffee or cultural experience.',
                      },
                      {
                        activityId: 'act-day1-afternoon',
                        dayNumber: 1,
                        impactLevel: 'No Impact',
                        weatherCondition: 'Heavy rain, 90% rain chance, 15–22°C',
                        explanation: 'Madikeri Heritage Museum is indoors and unaffected by afternoon rain.',
                        recommendedAction: 'Keep as planned; carry an umbrella for transit.',
                      },
                      {
                        activityId: 'act-day2-morning',
                        dayNumber: 2,
                        impactLevel: 'No Impact',
                        weatherCondition: 'Clear sky, 16–24°C',
                        explanation: 'Clear and mild weather on Day 2 is ideal for an outdoor valley viewpoint.',
                        recommendedAction: 'Keep as planned.',
                      },
                    ],
                  }),
                }],
              },
            }],
          });
        }
        throw new Error(`Unexpected URL: ${url.href}`);
      };

      const result = await analyzeWeatherImpact(trip, { todayIso: '2026-12-17' });

      assert.equal(trip._getSaveCalls(), 0);
      assert.equal(result.weatherAvailable, true);
      assert.equal(result.activities.length, 3);
      assert.deepEqual(result.impactCounts, { high: 1, medium: 0, low: 0, noImpact: 2 });
      assert.equal(result.activities[0].impactLevel, 'High');
      assert.equal(result.activities[1].impactLevel, 'No Impact');
      // Outdoor activity on clear Day 2 is classified as No Impact, not auto-affected
      assert.equal(result.activities[2].activityId, 'act-day2-morning');
      assert.equal(result.activities[2].impactLevel, 'No Impact');
      assert.equal(trip.itinerary[0].activities[0].title, 'Abbey Falls Trek');
    });

    await t.test('impact analysis handles missing weather and incomplete Gemini responses gracefully', async () => {
      weatherInternals.resetCache();
      const creatorId = new mongoose.Types.ObjectId();
      const trip = makeTripWithItinerary({ creatorId });
      let geminiCalled = false;

      global.fetch = async (input) => {
        const url = new URL(String(input));
        if (url.hostname === 'generativelanguage.googleapis.com') geminiCalled = true;
        throw new Error('Weather API unavailable');
      };

      const unavailableResult = await analyzeWeatherImpact(trip, { todayIso: '2026-12-17' });
      assert.equal(geminiCalled, false);
      assert.equal(unavailableResult.weatherAvailable, false);
      assert.deepEqual(unavailableResult.activities, []);
      assert.equal(trip._getSaveCalls(), 0);

      // Reject incomplete analysis when Gemini omits an activity
      weatherInternals.resetCache();
      global.fetch = async (input) => {
        const url = new URL(String(input));
        if (url.hostname === 'api.open-meteo.com') {
          return jsonResponse({
            daily: {
              time: ['2026-12-18', '2026-12-19'],
              temperature_2m_min: [15, 16],
              temperature_2m_max: [22, 24],
              precipitation_sum: [12, 0],
              precipitation_probability_max: [75, 10],
              weather_code: [63, 0],
            },
          });
        }
        if (url.hostname === 'generativelanguage.googleapis.com') {
          return jsonResponse({
            candidates: [{
              content: {
                parts: [{
                  text: JSON.stringify({
                    summary: 'Incomplete response',
                    activities: [{
                      activityId: 'act-day1-morning',
                      dayNumber: 1,
                      impactLevel: 'Medium',
                      weatherCondition: 'Rain',
                      explanation: 'Wet trails.',
                      recommendedAction: 'Pack rain gear.',
                    }],
                  }),
                }],
              },
            }],
          });
        }
        throw new Error(`Unexpected URL: ${url.href}`);
      };

      await assert.rejects(
        () => analyzeWeatherImpact(trip, { todayIso: '2026-12-17' }),
        (err) => err instanceof ItineraryError && err.statusCode === 502 && /every planned activity/i.test(err.message)
      );

      // Controller returns Gemini 503 cleanly without mutating trip
      weatherInternals.resetCache();
      Object.defineProperty(mongoose.connection, 'readyState', { value: 1, configurable: true });
      Trip.findById = async () => trip;
      global.fetch = async (input) => {
        const url = new URL(String(input));
        if (url.hostname === 'api.open-meteo.com') {
          return jsonResponse({
            daily: {
              time: ['2026-12-18', '2026-12-19'],
              temperature_2m_min: [15, 16],
              temperature_2m_max: [22, 24],
              precipitation_sum: [12, 0],
              precipitation_probability_max: [75, 10],
              weather_code: [63, 0],
            },
          });
        }
        if (url.hostname === 'generativelanguage.googleapis.com') {
          return jsonResponse({ error: { message: 'Service unavailable' } }, 503);
        }
        throw new Error(`Unexpected URL: ${url.href}`);
      };

      const req = { params: { tripId: trip._id.toString() }, user: { _id: creatorId } };
      const res = mockRes();
      await analyzeItineraryWeatherImpact(req, res, (err) => { throw err; });
      assert.equal(res.statusCode, 503);
      assert.match(res.body.message, /temporarily unavailable/i);
      assert.equal(trip._getSaveCalls(), 0);
    });
  } finally {
    global.fetch = realFetch;
    Trip.findById = realTripFindById;
    Object.defineProperty(mongoose.connection, 'readyState', { value: realReadyState, configurable: true });
    weatherInternals.resetCache();
    for (const [k, v] of Object.entries(savedEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const Trip = require('../models/Trip');
const { _testOnly: weatherInternals } = require('../services/weatherService');
const { resetGoogleMapsState } = require('../services/googleMapsService');
const { _testOnly: mediaInternals } = require('../services/placeMediaService');
const {
  analyzeWeatherImpact,
  generateWeatherReplanSuggestions,
  applyWeatherReplanChanges,
  _testOnly: replanInternals,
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

function makeTripWithItinerary({ creatorId, friendId, itineraryStatus = 'Group Personalized', startDate = '2026-12-18', endDate = '2026-12-19' } = {}) {
  let saveCalls = 0;
  const doc = new Trip({
    _id: new mongoose.Types.ObjectId(),
    createdBy: creatorId,
    name: 'Monsoon Coorg Escape',
    destination: 'Coorg',
    startingLocation: 'Bengaluru',
    startDate,
    endDate,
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
        date: startDate,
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
        date: endDate,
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

function googlePlacesSamplePayload() {
  return {
    places: [
      {
        id: '101',
        displayName: { text: 'Abbey Falls' },
        formattedAddress: 'Madikeri, Karnataka, India',
        addressComponents: [
          { longText: 'Madikeri', shortText: 'Madikeri', types: ['locality'] },
          { longText: 'India', shortText: 'IN', types: ['country'] },
        ],
        location: { latitude: 12.4582, longitude: 75.7168 },
        types: ['tourist_attraction'],
        primaryType: 'tourist_attraction',
        googleMapsUri: 'https://maps.google.com/?cid=101',
        businessStatus: 'OPERATIONAL',
      },
      {
        id: '301',
        displayName: { text: 'Coorg Coffee & Spice Museum' },
        formattedAddress: 'Madikeri, Karnataka, India',
        addressComponents: [
          { longText: 'Madikeri', shortText: 'Madikeri', types: ['locality'] },
          { longText: 'India', shortText: 'IN', types: ['country'] },
        ],
        location: { latitude: 12.4231, longitude: 75.7392 },
        types: ['museum'],
        primaryType: 'museum',
        regularOpeningHours: {
          weekdayDescriptions: ['Daily: 9:00 AM – 6:00 PM'],
          periods: Array.from({ length: 7 }, (_, d) => ({
            open: { day: d, hour: 9, minute: 0 },
            close: { day: d, hour: 18, minute: 0 },
          })),
        },
        googleMapsUri: 'https://maps.google.com/?cid=301',
        businessStatus: 'OPERATIONAL',
      },
      {
        id: '302',
        displayName: { text: 'Kodagu Craft Gallery' },
        formattedAddress: 'Madikeri, Karnataka, India',
        addressComponents: [
          { longText: 'Madikeri', shortText: 'Madikeri', types: ['locality'] },
          { longText: 'India', shortText: 'IN', types: ['country'] },
        ],
        location: { latitude: 12.4205, longitude: 75.7375 },
        types: ['art_gallery'],
        primaryType: 'art_gallery',
        priceLevel: 'PRICE_LEVEL_FREE',
        googleMapsUri: 'https://maps.google.com/?cid=302',
        businessStatus: 'OPERATIONAL',
      },
      {
        id: '303',
        displayName: { text: 'Madikeri Indoor Planetarium' },
        formattedAddress: 'Madikeri, Karnataka, India',
        addressComponents: [
          { longText: 'Madikeri', shortText: 'Madikeri', types: ['locality'] },
          { longText: 'India', shortText: 'IN', types: ['country'] },
        ],
        location: { latitude: 12.426, longitude: 75.741 },
        types: ['museum'],
        primaryType: 'museum',
        googleMapsUri: 'https://maps.google.com/?cid=303',
        businessStatus: 'OPERATIONAL',
      },
    ],
  };
}

test('Weather-Based Activity Impact Analysis & Production Replanner', async (t) => {
  const realFetch = global.fetch;
  const realTripFindById = Trip.findById;
  const realReadyState = mongoose.connection.readyState;
  const envKeys = [
    'GEMINI_API_KEY', 'GEMINI_MODEL', 'GEMINI_RETRIES', 'JWT_SECRET', 'REPLAN_SIGNING_SECRET',
    'GOOGLE_MAPS_API_KEY', 'WIKIPEDIA_API_HOST', 'WIKIMEDIA_COMMONS_API_URL',
  ];
  const savedEnv = Object.fromEntries(envKeys.map((k) => [k, process.env[k]]));

  try {
    process.env.GEMINI_API_KEY = 'test-gemini-replan-key';
    process.env.GEMINI_MODEL = 'gemini-3.5-flash-lite';
    process.env.GEMINI_RETRIES = '0';
    process.env.JWT_SECRET = 'test-replan-jwt-secret-12345';
    process.env.GOOGLE_MAPS_API_KEY = 'test-gmaps-replan-key';
    process.env.WIKIPEDIA_API_HOST = 'https://wiki.test';
    process.env.WIKIMEDIA_COMMONS_API_URL = 'https://commons.test/w/api.php';

    function setupMockServices({
      geminiResponse = null,
      placesOverride = null,
    } = {}) {
      weatherInternals.resetCache();
      resetGoogleMapsState();
      mediaInternals.resetCache();

      global.fetch = async (input, init) => {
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
        if (url.hostname === 'archive-api.open-meteo.com') {
          const year = url.searchParams.get('start_date').slice(0, 4);
          return jsonResponse({
            daily: {
              time: [`${year}-07-10`, `${year}-07-11`],
              temperature_2m_min: [18, 19],
              temperature_2m_max: [25, 26],
              precipitation_sum: [18.4, 1.0],
              wind_speed_10m_max: [34, 14],
              weather_code: [65, 2],
            },
          });
        }
        if (url.hostname === 'places.googleapis.com') {
          const body = JSON.parse(init?.body || '{}');
          if (url.pathname.endsWith('/v1/places:searchText') && body.textQuery === 'Coorg') {
            return jsonResponse({
              places: [{
                id: 'center_Coorg',
                displayName: { text: 'Coorg' },
                addressComponents: [{ longText: 'India', shortText: 'IN', types: ['country'] }],
                location: { latitude: 12.4244, longitude: 75.7382 },
                types: ['locality'],
              }],
            });
          }
          if (url.pathname.endsWith('/v1/places:searchNearby')) {
            if (body.includedTypes?.includes('restaurant')) {
              return jsonResponse({
                places: [{
                  id: '401',
                  displayName: { text: 'Taste of Coorg Cafe' },
                  formattedAddress: 'Madikeri, India',
                  addressComponents: [{ longText: 'India', shortText: 'IN', types: ['country'] }],
                  location: { latitude: 12.421, longitude: 75.736 },
                  types: ['cafe'],
                  primaryType: 'cafe',
                  googleMapsUri: 'https://maps.google.com/?cid=401',
                }],
              });
            }
            return jsonResponse(placesOverride || googlePlacesSamplePayload());
          }
          return jsonResponse({ places: [] });
        }
        if (url.hostname === 'routes.googleapis.com') {
          return jsonResponse([
            { originIndex: 0, destinationIndex: 1, condition: 'ROUTE_EXISTS', distanceMeters: 3200, duration: '600s' },
            { originIndex: 1, destinationIndex: 2, condition: 'ROUTE_EXISTS', distanceMeters: 2100, duration: '420s' },
          ]);
        }
        if (url.hostname === 'wiki.test' || url.hostname === 'commons.test') {
          return jsonResponse({ query: { pages: {} } });
        }
        if (url.hostname === 'generativelanguage.googleapis.com') {
          if (typeof geminiResponse === 'function') return geminiResponse(url);
          return geminiResponse instanceof Response ? geminiResponse.clone() : jsonResponse(geminiResponse);
        }
        throw new Error(`Unexpected URL: ${url.href}`);
      };
    }

    await t.test('1. selects replanning alternatives exclusively from verified Google Maps candidates and signs suggestions', async () => {
      const creatorId = new mongoose.Types.ObjectId();
      const trip = makeTripWithItinerary({ creatorId });
      let capturedPrompt = '';

      setupMockServices({
        geminiResponse: () => ({}),
      });
      const origFetch = global.fetch;
      global.fetch = async (input, init) => {
        const url = new URL(String(input));
        if (url.hostname === 'generativelanguage.googleapis.com') {
          capturedPrompt = JSON.parse(init.body).contents[0].parts[0].text;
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
                      alternativePlaceId: 'gplace_301',
                      alternativeDescription: 'Covered indoor coffee roasting demo and local museum exhibits.',
                      estimatedCostPerPersonINR: 300,
                      visitDurationMinutes: 120,
                      explanation: 'Keeps your morning immersed in Coorg coffee heritage while staying dry.',
                    }],
                  }),
                }],
              },
            }],
          });
        }
        return origFetch(input, init);
      };

      const result = await generateWeatherReplanSuggestions(trip, { todayIso: '2026-12-17' });

      assert.equal(trip._getSaveCalls(), 0);
      assert.equal(result.weatherAvailable, true);
      assert.equal(result.weatherBasis, 'live_forecast');
      assert.equal(result.isHistoricalSeasonal, false);
      assert.equal(result.suggestions.length, 1);

      // Existing place gplace_101 must NOT be in candidates sent to Gemini
      assert.ok(!capturedPrompt.includes('"id":"gplace_101"'));
      assert.ok(capturedPrompt.includes('"id":"gplace_301"'));

      const suggestion = result.suggestions[0];
      assert.equal(suggestion.suggestedAlternative.placeId, 'gplace_301');
      assert.equal(suggestion.suggestedAlternative.title, 'Coorg Coffee & Spice Museum');
      assert.equal(suggestion.suggestedAlternative.sourceUrl, 'https://maps.google.com/?cid=301');
      assert.deepEqual(suggestion.suggestedAlternative.coords, [12.4231, 75.7392]);
      assert.equal(suggestion.weatherSource, 'live_forecast');
      assert.equal(suggestion.weatherSourceLabel, 'Live Forecast');
      assert.ok(typeof suggestion.suggestionToken === 'string' && suggestion.suggestionToken.includes('.'));
      // Original activity untouched
      assert.equal(trip.itinerary[0].activities[0].title, 'Abbey Falls Trek');
    });

    await t.test('2. rejects fabricated places or duplicates selected by Gemini outside verified OSM candidates', async () => {
      const creatorId = new mongoose.Types.ObjectId();
      const trip = makeTripWithItinerary({ creatorId });

      setupMockServices({
        geminiResponse: jsonResponse({
          candidates: [{
            content: {
              parts: [{
                text: JSON.stringify({
                  summary: 'Fabricated place test',
                  suggestions: [{
                    activityId: 'act-day1-morning',
                    dayNumber: 1,
                    weatherCondition: 'Heavy rain',
                    reasonForChange: 'Wet trails',
                    alternativePlaceId: 'node/99999999', // Not in OSM results
                    alternativeDescription: 'Imaginary indoor place.',
                    estimatedCostPerPersonINR: 250,
                    visitDurationMinutes: 90,
                    explanation: 'Indoor alternative.',
                  }],
                }),
              }],
            },
          }],
        }),
      });

      await assert.rejects(
        () => generateWeatherReplanSuggestions(trip, { todayIso: '2026-12-17' }),
        (err) => err instanceof ItineraryError && err.statusCode === 502 && /unverified or fabricated/i.test(err.message)
      );
      assert.equal(trip._getSaveCalls(), 0);
    });

    await t.test('3. rejects arbitrary, tampered, cross-trip, and stale alternatives on apply', async () => {
      const creatorId = new mongoose.Types.ObjectId();
      const trip = makeTripWithItinerary({ creatorId });

      setupMockServices({
        geminiResponse: jsonResponse({
          candidates: [{
            content: {
              parts: [{
                text: JSON.stringify({
                  summary: 'Rain swap',
                  suggestions: [{
                    activityId: 'act-day1-morning',
                    dayNumber: 1,
                    weatherCondition: 'Heavy rain',
                    reasonForChange: 'Slippery trail',
                    alternativePlaceId: 'node/301',
                    alternativeDescription: 'Indoor coffee museum tour.',
                    estimatedCostPerPersonINR: 300,
                    visitDurationMinutes: 120,
                    explanation: 'Dry indoor option.',
                  }],
                }),
              }],
            },
          }],
        }),
      });

      const generated = await generateWeatherReplanSuggestions(trip, { todayIso: '2026-12-17' });
      const validToken = generated.suggestions[0].suggestionToken;

      // A) Arbitrary frontend alternative without suggestionToken
      await assert.rejects(
        () => applyWeatherReplanChanges(trip, [{
          activityId: 'act-day1-morning',
          suggestedAlternative: {
            title: 'Arbitrary Unverified Venue',
            location: 'Coorg',
            description: 'Client-invented alternative',
            estimatedCostPerPersonINR: 0,
            visitDurationMinutes: 60,
          },
        }]),
        (err) => err instanceof ItineraryError && err.statusCode === 400 && /token/i.test(err.message)
      );

      // B) Tampered token signature
      const tamperedToken = `${validToken.slice(0, -4)}AAAA`;
      await assert.rejects(
        () => applyWeatherReplanChanges(trip, [{ activityId: 'act-day1-morning', suggestionToken: tamperedToken }]),
        (err) => err instanceof ItineraryError && err.statusCode === 400 && /tampered|invalid/i.test(err.message)
      );

      // C) Valid token paired with mismatched/fabricated suggestedAlternative fields
      await assert.rejects(
        () => applyWeatherReplanChanges(trip, [{
          activityId: 'act-day1-morning',
          suggestionToken: validToken,
          suggestedAlternative: { title: 'Fabricated Override' },
        }]),
        (err) => err instanceof ItineraryError && err.statusCode === 400 && /does not match/i.test(err.message)
      );

      // D) Token belonging to another trip
      const otherTrip = makeTripWithItinerary({ creatorId });
      await assert.rejects(
        () => applyWeatherReplanChanges(otherTrip, [{ activityId: 'act-day1-morning', suggestionToken: validToken }]),
        (err) => err instanceof ItineraryError && err.statusCode === 409 && /does not belong/i.test(err.message)
      );

      // E) Stale suggestion after itinerary was modified
      trip.itinerary[0].activities[1].title = 'Manually Edited Museum';
      await assert.rejects(
        () => applyWeatherReplanChanges(trip, [{ activityId: 'act-day1-morning', suggestionToken: validToken }]),
        (err) => err instanceof ItineraryError && err.statusCode === 409 && /stale/i.test(err.message)
      );
      assert.equal(trip._getSaveCalls(), 0);
    });

    await t.test('4. distinguishes historical seasonal averages from live forecasts in AI analysis & replanning', async () => {
      const creatorId = new mongoose.Types.ObjectId();
      // Dates far beyond 16-day forecast horizon -> triggers Open-Meteo archive historical seasonal averages
      const futureTrip = makeTripWithItinerary({
        creatorId,
        startDate: '2027-07-10',
        endDate: '2027-07-11',
      });

      let impactPrompt = '';
      setupMockServices();
      const origFetch = global.fetch;
      global.fetch = async (input, init) => {
        const url = new URL(String(input));
        if (url.hostname === 'generativelanguage.googleapis.com') {
          impactPrompt = JSON.parse(init.body).contents[0].parts[0].text;
          return jsonResponse({
            candidates: [{
              content: {
                parts: [{
                  text: JSON.stringify({
                    summary: 'Based on 3-year historical seasonal averages, July mornings typically see heavy monsoon rain.',
                    activities: [
                      {
                        activityId: 'act-day1-morning',
                        dayNumber: 1,
                        impactLevel: 'High',
                        weatherCondition: 'Seasonal avg: wet in ~100% of prior years, avg 18.4 mm, 18–25°C',
                        explanation: 'Historical seasonal averages show heavy monsoon rainfall in mid-July.',
                        recommendedAction: 'Consider an indoor backup closer to the trip.',
                      },
                      {
                        activityId: 'act-day1-afternoon',
                        dayNumber: 1,
                        impactLevel: 'No Impact',
                        weatherCondition: 'Seasonal avg: wet in ~100% of prior years, 18–25°C',
                        explanation: 'Indoor museum visit remains compatible regardless of seasonal rain.',
                        recommendedAction: 'Keep as planned.',
                      },
                      {
                        activityId: 'act-day2-morning',
                        dayNumber: 2,
                        impactLevel: 'Low',
                        weatherCondition: 'Seasonal avg: typically dry, 19–26°C',
                        explanation: 'Historical seasonal average is mild with light rain risk.',
                        recommendedAction: 'Keep as planned; pack a light rain layer.',
                      },
                    ],
                  }),
                }],
              },
            }],
          });
        }
        return origFetch(input, init);
      };

      const impact = await analyzeWeatherImpact(futureTrip, { todayIso: '2026-12-17' });

      assert.equal(impact.weatherAvailable, true);
      assert.equal(impact.weatherBasis, 'historical_seasonal_average');
      assert.equal(impact.isHistoricalSeasonal, true);
      assert.match(impact.weatherBasisLabel, /Historical seasonal average/i);
      assert.match(impact.weatherBasisNote, /beyond the 16-day live forecast window/i);
      assert.equal(impact.weather.daily[0].source, 'historical_seasonal_average');
      assert.equal(impact.weather.daily[0].basisLabel, 'Historical seasonal average');
      assert.match(impact.weather.daily[0].condition, /^Seasonal avg:/);
      assert.equal(impact.activities[0].weatherSource, 'historical_seasonal_average');
      assert.equal(impact.activities[0].weatherSourceLabel, 'Historical Seasonal Average');
      assert.match(impactPrompt, /historical_seasonal_average/);
      assert.equal(futureTrip._getSaveCalls(), 0);
    });

    await t.test('5. preserves version history, clears approvals, notifies group, recalculates routes & budgets on approval', async () => {
      const creatorId = new mongoose.Types.ObjectId();
      const friendId = new mongoose.Types.ObjectId();
      const trip = makeTripWithItinerary({ creatorId, friendId });

      setupMockServices({
        geminiResponse: jsonResponse({
          candidates: [{
            content: {
              parts: [{
                text: JSON.stringify({
                  summary: 'Heavy rain on Day 1.',
                  suggestions: [{
                    activityId: 'act-day1-morning',
                    dayNumber: 1,
                    weatherCondition: 'Heavy rain, 90% rain chance',
                    reasonForChange: 'Unsafe outdoor waterfall trail.',
                    alternativePlaceId: 'way/302',
                    alternativeDescription: 'Indoor craft gallery showcasing Kodagu artisans.',
                    estimatedCostPerPersonINR: 250,
                    visitDurationMinutes: 120,
                    explanation: 'Great cultural indoor alternative matching group interests.',
                  }],
                }),
              }],
            },
          }],
        }),
      });

      const preview = await generateWeatherReplanSuggestions(trip, { todayIso: '2026-12-17' });
      const suggestion = preview.suggestions[0];
      assert.equal(trip._getSaveCalls(), 0);

      Object.defineProperty(mongoose.connection, 'readyState', { value: 1, configurable: true });
      Trip.findById = async () => trip;

      const req = {
        params: { tripId: trip._id.toString() },
        user: { _id: friendId, name: 'Friend' },
        body: {
          acceptedChanges: [{
            activityId: suggestion.activityId,
            day: suggestion.day,
            suggestionToken: suggestion.suggestionToken,
          }],
        },
      };
      const res = mockRes();
      t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-17T10:00:00Z') });
      try {
        await applyItineraryReplan(req, res, (err) => { throw err; });
      } finally {
        t.mock.timers.reset();
      }

      assert.equal(res.statusCode, 200);
      assert.equal(res.body.updatedCount, 1);
      assert.equal(trip._getSaveCalls(), 1);

      // Version history preserved & version incremented
      assert.equal(trip.itineraryVersions.length, 1);
      assert.equal(trip.itineraryVersions[0].version, 1);
      assert.equal(trip.itineraryVersions[0].days[0].activities[0].title, 'Abbey Falls Trek');
      assert.equal(trip.itineraryMeta.version, 2);

      // Replaced activity uses verified OSM place data & recalculated routes
      const updatedAct = trip.itinerary[0].activities[0];
      assert.equal(updatedAct.title, 'Kodagu Craft Gallery');
      assert.equal(updatedAct.sourceId, 'gplace_302');
      assert.equal(updatedAct.sourceUrl, 'https://maps.google.com/?cid=302');
      assert.deepEqual(updatedAct.coords, [12.4205, 75.7375]);
      assert.equal(updatedAct.slot, 'Morning');
      assert.equal(updatedAct.startTime, '09:00 AM');
      assert.equal(updatedAct.endTime, '11:00 AM');
      assert.equal(updatedAct.cost, 250);
      assert.equal(updatedAct.travelEstimateSource, 'google_routes');
      assert.equal(updatedAct.travelTimeMinutes, 10);

      // Unaffected activities and trip data preserved
      assert.equal(trip.itinerary[0].activities[1].id, 'act-day1-afternoon');
      assert.equal(trip.itinerary[0].activities[1].title, 'Madikeri Heritage Museum');
      assert.equal(trip.itinerary[1].activities[0].id, 'act-day2-morning');
      assert.equal(trip.itinerary[0].foodRecommendations[0].name, 'Coorg Spice Kitchen');
      assert.equal(trip.expenses[0].title, 'Bus Advance');
      assert.equal(trip.packingList[0].name, 'Rain jacket');

      // Budget totals recalculated (+150 INR from 100 -> 250)
      assert.equal(trip.itinerary[0].budgetBreakdown.activities, 400);
      assert.equal(trip.itinerary[0].budgetBreakdown.total, 1550);
      assert.equal(trip.itineraryMeta.budgetBreakdown.activities, 550);
      assert.equal(trip.itineraryMeta.totalBudget, 2750);

      // Approvals cleared & creator notified for review
      assert.deepEqual(trip.itineraryMeta.approvedBy, []);
      assert.ok(trip.itineraryMeta.modifiedAt instanceof Date);
      assert.ok(trip.notifications.some((n) => n.recipientUserId.toString() === creatorId.toString() && n.version === 2));
    });

    await t.test('6. enforces per-person budget cap and rejects finalized or invalid Gemini error responses', async () => {
      const creatorId = new mongoose.Types.ObjectId();
      const trip = makeTripWithItinerary({ creatorId });
      trip.itineraryMeta.perPersonBudget = 2700;

      setupMockServices({
        geminiResponse: jsonResponse({
          candidates: [{
            content: {
              parts: [{
                text: JSON.stringify({
                  summary: 'Expensive alternative',
                  suggestions: [{
                    activityId: 'act-day1-morning',
                    dayNumber: 1,
                    weatherCondition: 'Heavy rain',
                    reasonForChange: 'Wet',
                    alternativePlaceId: 'node/301',
                    alternativeDescription: 'Private tasting.',
                    estimatedCostPerPersonINR: 500, // pushes 2600 -> 3000 (> 2700 cap)
                    visitDurationMinutes: 120,
                    explanation: 'Indoor option.',
                  }],
                }),
              }],
            },
          }],
        }),
      });

      const overBudgetPreview = await generateWeatherReplanSuggestions(trip, { todayIso: '2026-12-17' });
      await assert.rejects(
        () => applyWeatherReplanChanges(trip, [{
          activityId: 'act-day1-morning',
          suggestionToken: overBudgetPreview.suggestions[0].suggestionToken,
        }]),
        (err) => err instanceof ItineraryError && err.statusCode === 422 && /exceed your per-person/i.test(err.message)
      );

      // Controller handles Gemini 503 cleanly on impact analysis
      setupMockServices({
        geminiResponse: () => jsonResponse({ error: { message: 'Service unavailable' } }, 503),
      });
      Object.defineProperty(mongoose.connection, 'readyState', { value: 1, configurable: true });
      Trip.findById = async () => trip;

      const req = { params: { tripId: trip._id.toString() }, user: { _id: creatorId } };
      const res = mockRes();
      await analyzeItineraryWeatherImpact(req, res, (err) => { throw err; });
      assert.equal(res.statusCode, 503);
      assert.match(res.body.message, /temporarily unavailable/i);
      assert.equal(trip._getSaveCalls(), 0);

      // Replan endpoint blocks finalized itineraries
      const finalizedTrip = makeTripWithItinerary({ creatorId, itineraryStatus: 'Finalized' });
      Trip.findById = async () => finalizedTrip;
      const finRes = mockRes();
      await replanItinerary(req, finRes, (err) => { throw err; });
      assert.equal(finRes.statusCode, 409);
      assert.match(finRes.body.message, /finalized/i);
    });
  } finally {
    global.fetch = realFetch;
    Trip.findById = realTripFindById;
    Object.defineProperty(mongoose.connection, 'readyState', { value: realReadyState, configurable: true });
    weatherInternals.resetCache();
    researchInternals.resetCache();
    mediaInternals.resetCache();
    for (const [k, v] of Object.entries(savedEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

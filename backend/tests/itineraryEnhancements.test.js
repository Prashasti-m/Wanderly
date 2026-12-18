const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const Trip = require('../models/Trip');
const {
  parseOpeningHours,
  isOpenOnDate,
  fitVisitInOpeningHours,
  formatMinutes12h,
} = require('../utils/openingHours');
const {
  resolvePlaceMedia,
  _testOnly: mediaInternals,
} = require('../services/placeMediaService');
const {
  ItineraryError,
  generateAndSaveItinerary,
  _testOnly: itineraryInternals,
} = require('../services/itineraryService');
const { _testOnly: researchInternals } = require('../services/itineraryResearchService');

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

test('openingHours parser, placeMediaService, and enhanced itinerary scheduling', async (t) => {
  const realFetch = global.fetch;
  const realTripFindById = Trip.findById;
  const realTripUpdateOne = Trip.updateOne;
  const envKeys = [
    'GEMINI_API_KEY', 'GEMINI_MODEL', 'OSM_NOMINATIM_URL', 'OSM_OVERPASS_URL',
    'OSM_OVERPASS_FALLBACK_URLS', 'OSM_OVERPASS_RETRIES', 'OSM_NOMINATIM_MIN_INTERVAL_MS',
    'OSRM_BASE_URL', 'WIKIPEDIA_API_HOST', 'WIKIMEDIA_COMMONS_API_URL',
  ];
  const savedEnv = Object.fromEntries(envKeys.map((k) => [k, process.env[k]]));

  try {
    await t.test('parses OSM opening_hours, detects closed weekdays, and fits visits inside open windows', () => {
      const museumHours = parseOpeningHours('Tu-Su 10:00-17:00; Mo off');
      assert.equal(museumHours.verified, true);
      assert.match(museumHours.operatingDays, /Closed Monday/);
      assert.equal(isOpenOnDate(museumHours, '2027-03-15'), false); // Monday
      assert.equal(isOpenOnDate(museumHours, '2027-03-16'), true);  // Tuesday
      assert.equal(fitVisitInOpeningHours(museumHours, '2027-03-16', 9 * 60, 120), 10 * 60);
      assert.equal(formatMinutes12h(10 * 60), '10:00 AM');
      assert.equal(fitVisitInOpeningHours(museumHours, '2027-03-16', 16 * 60, 120), null);

      const missingHours = parseOpeningHours('');
      assert.equal(missingHours.verified, false);
      assert.equal(missingHours.label, 'Hours not verified');
      assert.equal(isOpenOnDate(missingHours, '2027-03-15'), true);
    });

    await t.test('resolves exact attraction images & Wikimedia attribution and rejects non-photo/unrelated files', async () => {
      mediaInternals.resetCache();
      process.env.WIKIPEDIA_API_HOST = 'https://wiki.test';
      process.env.WIKIMEDIA_COMMONS_API_URL = 'https://commons.test/w/api.php';

      assert.equal(mediaInternals.isAttractionTitleMatch('Abbey Falls', 'Abbey Falls'), true);
      assert.equal(mediaInternals.isAttractionTitleMatch('Abbey Falls', 'Kodagu district'), false);
      assert.equal(mediaInternals.isUsablePhotoTitle('File:Abbey_Falls_Coorg.jpg', 'image/jpeg'), true);
      assert.equal(mediaInternals.isUsablePhotoTitle('File:Location_map_India.svg', 'image/svg+xml'), false);

      global.fetch = async (input) => {
        const url = new URL(input);
        if (url.hostname === 'wiki.test') {
          return jsonResponse({
            query: {
              pages: {
                1: {
                  pageid: 1,
                  title: 'Abbey Falls',
                  pageimage: 'Abbey_Falls_Coorg.jpg',
                  fullurl: 'https://en.wikipedia.org/wiki/Abbey_Falls',
                  extract: 'Abbey Falls is a scenic waterfall in Kodagu, Karnataka.',
                  thumbnail: { source: 'https://upload.wikimedia.org/abbey_thumb.jpg' },
                },
              },
            },
          });
        }
        if (url.hostname === 'commons.test') {
          return jsonResponse({
            query: {
              pages: {
                2: {
                  imageinfo: [{
                    thumburl: 'https://upload.wikimedia.org/commons/thumb/800px-Abbey_Falls_Coorg.jpg',
                    descriptionurl: 'https://commons.wikimedia.org/wiki/File:Abbey_Falls_Coorg.jpg',
                    mime: 'image/jpeg',
                    extmetadata: {
                      Artist: { value: '<a href="#">Photographer</a>' },
                      LicenseShortName: { value: 'CC BY-SA 4.0' },
                    },
                  }],
                },
              },
            },
          });
        }
        throw new Error(`Unexpected host ${url.hostname}`);
      };

      const media = await resolvePlaceMedia({
        id: 'node/9001',
        name: 'Abbey Falls',
        lat: 12.4582,
        lon: 75.7168,
        wikipediaTag: 'en:Abbey Falls',
      });
      assert.equal(media.image, 'https://upload.wikimedia.org/commons/thumb/800px-Abbey_Falls_Coorg.jpg');
      assert.equal(media.imageLicense, 'CC BY-SA 4.0');
      assert.match(media.imageAttribution, /Photographer via Wikimedia Commons/);

      // Unavailable media API fails gracefully without throwing
      mediaInternals.resetCache();
      global.fetch = async () => { throw new Error('network error'); };
      const fallback = await resolvePlaceMedia({ id: 'node/9002', name: 'Raja Seat', lat: 12.41, lon: 75.73 });
      assert.equal(fallback.image, '');
    });

    await t.test('prevents cross-day duplicates, rejects closed weekdays, and enriches schedules & photos for Coorg', async () => {
      process.env.GEMINI_API_KEY = 'test-key';
      process.env.GEMINI_MODEL = 'gemini-3.5-flash-lite';
      process.env.OSM_NOMINATIM_URL = 'https://nominatim.test/search';
      process.env.OSM_OVERPASS_URL = 'https://overpass.test/api/interpreter';
      process.env.OSM_OVERPASS_FALLBACK_URLS = 'https://overpass.test/api/interpreter';
      process.env.OSM_OVERPASS_RETRIES = '0';
      process.env.OSM_NOMINATIM_MIN_INTERVAL_MS = '0';
      process.env.OSRM_BASE_URL = 'https://osrm.test';
      process.env.WIKIPEDIA_API_HOST = 'https://wiki.test';
      process.env.WIKIMEDIA_COMMONS_API_URL = 'https://commons.test/w/api.php';

      researchInternals.resetCache();
      mediaInternals.resetCache();

      const coorgAttractions = [
        { id: 'node/101', name: 'Raja Seat', lat: 12.415, lon: 75.736, tags: { tourism: 'viewpoint', name: 'Raja Seat', opening_hours: '06:00-19:30', fee: 'no', wikipedia: 'en:Raja Seat' } },
        { id: 'node/102', name: 'Abbey Falls', lat: 12.458, lon: 75.716, tags: { waterway: 'waterfall', name: 'Abbey Falls', opening_hours: '09:00-17:00' } },
        { id: 'way/103', name: 'Madikeri Fort', lat: 12.421, lon: 75.738, tags: { historic: 'fort', name: 'Madikeri Fort', opening_hours: 'Tu-Su 09:00-17:30; Mo off' } },
        { id: 'node/104', name: 'Nisargadhama', lat: 12.444, lon: 75.873, tags: { leisure: 'nature_reserve', name: 'Nisargadhama' } },
        { id: 'node/105', name: 'Dubare Elephant Camp', lat: 12.371, lon: 75.901, tags: { tourism: 'attraction', name: 'Dubare Elephant Camp', opening_hours: '08:30-16:30' } },
        { id: 'node/106', name: 'Mandalpatti Viewpoint', lat: 12.548, lon: 75.702, tags: { tourism: 'viewpoint', name: 'Mandalpatti Viewpoint' } },
      ];

      const creatorId = new mongoose.Types.ObjectId();
      const tripDoc = new Trip({
        _id: new mongoose.Types.ObjectId(),
        createdBy: creatorId,
        name: 'Coorg Monsoon Escape',
        destination: 'Coorg, Karnataka',
        startingLocation: 'Bengaluru, Karnataka',
        startDate: '2027-03-16', // Tuesday (Madikeri Fort is open!)
        endDate: '2027-03-17',   // Wednesday
        expectedMembers: 2,
        status: 'Planning',
        members: [{
          id: creatorId.toString(),
          userId: creatorId,
          name: 'Varshini',
          email: 'v@gmail.com',
          role: 'Organizer',
          budget: 6000,
          vibe: 'Nature',
          interests: ['Photography', 'Hiking & Trails'],
          foodPreferences: ['Vegetarian', 'South Indian'],
          preferencesSubmitted: true,
        }],
      });
      tripDoc.save = async () => tripDoc;
      Trip.findById = async () => tripDoc;
      Trip.updateOne = async () => ({ acknowledged: true });

      global.fetch = async (input) => {
        const url = new URL(input);
        if (url.hostname === 'nominatim.test') {
          return jsonResponse([{ lat: '12.4244', lon: '75.7382', address: { country_code: 'in', country: 'India' } }]);
        }
        if (url.hostname === 'overpass.test') {
          return jsonResponse({
            elements: [
              ...coorgAttractions.map((a) => ({ type: a.id.split('/')[0], id: Number(a.id.split('/')[1]), lat: a.lat, lon: a.lon, tags: a.tags })),
              { type: 'node', id: 201, lat: 12.42, lon: 75.74, tags: { amenity: 'restaurant', name: 'Coorg Cuisine', cuisine: 'south_indian', 'diet:vegetarian': 'yes' } },
            ],
          });
        }
        if (url.hostname === 'osrm.test') {
          return jsonResponse({
            code: 'Ok',
            durations: Array.from({ length: 7 }, (_, i) => Array.from({ length: 7 }, (_, j) => (i === j ? 0 : 900))),
            distances: Array.from({ length: 7 }, (_, i) => Array.from({ length: 7 }, (_, j) => (i === j ? 0 : 8500))),
          });
        }
        if (url.hostname === 'generativelanguage.googleapis.com') {
          return jsonResponse({
            candidates: [{
              content: {
                parts: [{
                  text: JSON.stringify({
                    summary: 'Nature-first two-day itinerary across Coorg waterfalls and viewpoints.',
                    days: [
                      {
                        dayNumber: 1,
                        date: '2027-03-16',
                        title: 'Waterfalls & Fort Heritage',
                        activities: [
                          { placeId: 'node/101', slot: 'Morning', description: 'Enjoy panoramic valley views at Raja Seat garden.', visitDurationMinutes: 90, estimatedCostPerPersonINR: 0 },
                          { placeId: 'node/102', slot: 'Afternoon', description: 'Walk through spice plantations to Abbey Falls.', visitDurationMinutes: 90, estimatedCostPerPersonINR: 50 },
                          { placeId: 'way/103', slot: 'Evening', description: 'Visit historic Madikeri Fort courtyard and museum.', visitDurationMinutes: 90, estimatedCostPerPersonINR: 30 },
                        ],
                        foodRecommendations: [{ placeId: 'node/201', recommendation: 'Vegetarian Kodava meal and filter coffee.' }],
                        foodCostPerPersonINR: 500,
                        accommodationCostPerPersonINR: 1200,
                        transportCostPerPersonINR: 400,
                        miscellaneousCostPerPersonINR: 100,
                      },
                      {
                        dayNumber: 2,
                        date: '2027-03-17',
                        title: 'River Islands & Misty Peaks',
                        activities: [
                          { placeId: 'node/104', slot: 'Morning', description: 'Stroll bamboo groves at Kaveri Nisargadhama.', visitDurationMinutes: 120, estimatedCostPerPersonINR: 60 },
                          { placeId: 'node/105', slot: 'Afternoon', description: 'Visit Dubare riverfront sanctuary and trails.', visitDurationMinutes: 120, estimatedCostPerPersonINR: 100 },
                          { placeId: 'node/106', slot: 'Evening', description: 'Golden-hour photography above Mandalpatti hills.', visitDurationMinutes: 90, estimatedCostPerPersonINR: 0 },
                        ],
                        foodRecommendations: [{ placeId: 'node/201', recommendation: 'Try fresh pandi-free vegetarian Coorg thali.' }],
                        foodCostPerPersonINR: 450,
                        accommodationCostPerPersonINR: 1000,
                        transportCostPerPersonINR: 450,
                        miscellaneousCostPerPersonINR: 100,
                      },
                    ],
                  }),
                }],
              },
            }],
          });
        }
        if (url.hostname === 'wiki.test') {
          return jsonResponse({
            query: {
              pages: {
                1: {
                  title: 'Raja Seat',
                  pageimage: 'Raja_Seat.jpg',
                  fullurl: 'https://en.wikipedia.org/wiki/Raja_Seat',
                },
              },
            },
          });
        }
        if (url.hostname === 'commons.test') {
          return jsonResponse({
            query: {
              pages: {
                2: {
                  imageinfo: [{
                    thumburl: 'https://upload.wikimedia.org/commons/800px-Raja_Seat.jpg',
                    descriptionurl: 'https://commons.wikimedia.org/wiki/File:Raja_Seat.jpg',
                    mime: 'image/jpeg',
                    extmetadata: { LicenseShortName: { value: 'CC BY 4.0' } },
                  }],
                },
              },
            },
          });
        }
        return jsonResponse({});
      };

      const result = await generateAndSaveItinerary(tripDoc, { mode: 'preliminary' });
      assert.equal(result.trip.itinerary.length, 2);

      const day1 = result.trip.itinerary[0];
      const rajaSeat = day1.activities.find((a) => a.sourceId === 'node/101');
      const nisargadhama = result.trip.itinerary[1].activities.find((a) => a.sourceId === 'node/104');
      assert.ok(rajaSeat.startTime);
      assert.ok(rajaSeat.endTime);
      assert.equal(rajaSeat.openingHours, '06:00-19:30');
      assert.equal(rajaSeat.priceStatus, 'verified'); // fee=no
      assert.equal(rajaSeat.image, 'https://upload.wikimedia.org/commons/800px-Raja_Seat.jpg');
      assert.equal(rajaSeat.imageLicense, 'CC BY 4.0');
      assert.equal(nisargadhama.openingHours, 'Hours not verified');
      assert.equal(day1.mealBreaks.length, 3);
      assert.match(day1.paceNote, /Arrival day/i);

      // Verify cross-day duplicate rejection when enough attractions exist
      const researchObj = {
        destinationPoint: { lat: 12.4244, lon: 75.7382, countryCode: 'in', countryName: 'India' },
        attractions: coorgAttractions.map((a) => ({
          id: a.id,
          name: a.name,
          kind: 'attraction',
          category: 'attraction',
          location: 'Coorg',
          lat: a.lat,
          lon: a.lon,
          countryCode: 'in',
          countryName: 'India',
          sourceUrl: `https://www.openstreetmap.org/${a.id}`,
          countryBoundaryVerified: true,
          openingHoursRaw: a.tags.opening_hours || '',
          openingHours: a.tags.opening_hours || 'Hours not verified',
          openingHoursVerified: Boolean(a.tags.opening_hours),
        })),
        food: [{
          id: 'node/201', name: 'Coorg Cuisine', kind: 'food', category: 'restaurant',
          location: 'Madikeri', lat: 12.42, lon: 75.74, countryCode: 'in', countryName: 'India',
          sourceUrl: 'https://www.openstreetmap.org/node/201', countryBoundaryVerified: true,
        }],
      };

      assert.throws(
        () => itineraryInternals.validateAndNormalize({
          summary: 'dup test',
          days: [
            {
              dayNumber: 1, date: '2027-03-16', title: 'Day 1',
              activities: [
                { placeId: 'node/101', slot: 'Morning', description: 'Visit Raja Seat in the morning.', visitDurationMinutes: 90, estimatedCostPerPersonINR: 0 },
                { placeId: 'node/102', slot: 'Afternoon', description: 'Visit Abbey Falls in the afternoon.', visitDurationMinutes: 90, estimatedCostPerPersonINR: 50 },
                { placeId: 'way/103', slot: 'Evening', description: 'Visit Madikeri Fort in the evening.', visitDurationMinutes: 90, estimatedCostPerPersonINR: 30 },
              ],
              foodRecommendations: [{ placeId: 'node/201', recommendation: 'Local lunch.' }],
              foodCostPerPersonINR: 400, accommodationCostPerPersonINR: 800, transportCostPerPersonINR: 300, miscellaneousCostPerPersonINR: 50,
            },
            {
              dayNumber: 2, date: '2027-03-17', title: 'Day 2',
              activities: [
                { placeId: 'node/101', slot: 'Morning', description: 'Repeat Raja Seat again on day 2.', visitDurationMinutes: 90, estimatedCostPerPersonINR: 0 },
                { placeId: 'node/104', slot: 'Afternoon', description: 'Visit Nisargadhama bamboo park.', visitDurationMinutes: 90, estimatedCostPerPersonINR: 50 },
                { placeId: 'node/105', slot: 'Evening', description: 'Visit Dubare riverfront sanctuary.', visitDurationMinutes: 90, estimatedCostPerPersonINR: 50 },
              ],
              foodRecommendations: [{ placeId: 'node/201', recommendation: 'Local dinner.' }],
              foodCostPerPersonINR: 400, accommodationCostPerPersonINR: 800, transportCostPerPersonINR: 300, miscellaneousCostPerPersonINR: 50,
            },
          ],
        }, { destination: 'Coorg, Karnataka', startingLocation: 'Bengaluru', startDate: '2027-03-16', endDate: '2027-03-17' }, 'group', { considered: [{ vibe: 'Nature' }], perPersonBudget: 6000, groupSize: 1 }, researchObj, new Map()),
        (err) => err instanceof ItineraryError && /repeated an attraction/i.test(err.message)
      );

      // Verify closed weekday rejection (2027-03-15 is Monday; Madikeri Fort has Mo off)
      assert.throws(
        () => itineraryInternals.validateAndNormalize({
          summary: 'closed day test',
          days: [{
            dayNumber: 1, date: '2027-03-15', title: 'Monday test',
            activities: [
              { placeId: 'node/101', slot: 'Morning', description: 'Visit Raja Seat in the morning.', visitDurationMinutes: 90, estimatedCostPerPersonINR: 0 },
              { placeId: 'node/102', slot: 'Afternoon', description: 'Visit Abbey Falls in the afternoon.', visitDurationMinutes: 90, estimatedCostPerPersonINR: 50 },
              { placeId: 'way/103', slot: 'Evening', description: 'Visit Madikeri Fort in the evening.', visitDurationMinutes: 90, estimatedCostPerPersonINR: 30 },
            ],
            foodRecommendations: [{ placeId: 'node/201', recommendation: 'Local lunch.' }],
            foodCostPerPersonINR: 400, accommodationCostPerPersonINR: 800, transportCostPerPersonINR: 300, miscellaneousCostPerPersonINR: 50,
          }],
        }, { destination: 'Coorg, Karnataka', startingLocation: 'Bengaluru', startDate: '2027-03-15', endDate: '2027-03-15' }, 'group', { considered: [{ vibe: 'Nature' }], perPersonBudget: 6000, groupSize: 1 }, researchObj, new Map()),
        (err) => err instanceof ItineraryError && /closed on 2027-03-15/i.test(err.message)
      );
    });

    await t.test('differentiates prompt ranking by preferences for Goa and Hyderabad and notes limited attractions', () => {
      const goaResearch = {
        destinationPoint: { lat: 15.4909, lon: 73.8278, countryCode: 'in', countryName: 'India' },
        originPoint: { lat: 17.385, lon: 78.4867 },
        attractions: [
          { id: 'node/501', name: 'Baga Beach', kind: 'attraction', category: 'beach', location: 'North Goa', lat: 15.555, lon: 73.751, countryCode: 'in', countryName: 'India', sourceUrl: 'https://www.openstreetmap.org/node/501', countryBoundaryVerified: true, openingHours: 'Open 24 hours (Daily)', openingHoursVerified: true, feeTag: 'no' },
          { id: 'way/502', name: 'Chapora Fort', kind: 'attraction', category: 'fort', location: 'Bardez', lat: 15.606, lon: 73.736, countryCode: 'in', countryName: 'India', sourceUrl: 'https://www.openstreetmap.org/way/502', countryBoundaryVerified: true, openingHours: '09:30-17:30', openingHoursVerified: true },
          { id: 'node/503', name: 'Basilica of Bom Jesus', kind: 'attraction', category: 'heritage', location: 'Old Goa', lat: 15.501, lon: 73.911, countryCode: 'in', countryName: 'India', sourceUrl: 'https://www.openstreetmap.org/node/503', countryBoundaryVerified: true, openingHours: '09:00-18:30', openingHoursVerified: true },
        ],
        food: [
          { id: 'node/601', name: 'Goan Spice Shack', kind: 'food', category: 'restaurant', location: 'Anjuna', lat: 15.573, lon: 73.741, cuisine: 'seafood', dietary: ['vegetarian'], countryCode: 'in', countryName: 'India', sourceUrl: 'https://www.openstreetmap.org/node/601', countryBoundaryVerified: true },
        ],
      };

      const relaxedPrompt = itineraryInternals.promptFor(
        { destination: 'Goa', startingLocation: 'Hyderabad, Telangana', startDate: '2027-04-10', endDate: '2027-04-11', weatherSummary: 'Warm · 26°C – 33°C' },
        'group',
        { considered: [{ name: 'Alex', budget: 12000, vibe: 'Relaxation', interests: ['Beaches & Coast'], foodPreferences: ['Vegetarian'] }], perPersonBudget: 12000, groupSize: 2 },
        goaResearch
      );
      const culturalPrompt = itineraryInternals.promptFor(
        { destination: 'Hyderabad, Telangana', startingLocation: 'Bengaluru', startDate: '2027-04-10', endDate: '2027-04-11' },
        'group',
        { considered: [{ name: 'Maya', budget: 8000, vibe: 'Food and Culture', interests: ['Architecture', 'Museums & Art'], foodPreferences: ['Street Food'] }], perPersonBudget: 8000, groupSize: 2 },
        goaResearch
      );
      assert.match(relaxedPrompt, /7–8 hours\/day/);
      assert.match(relaxedPrompt, /Warm · 26°C – 33°C/);
      assert.match(culturalPrompt, /9–10 hours\/day/);
      assert.notEqual(relaxedPrompt, culturalPrompt);

      // Verify limited-attraction notice when 2-day Goa trip only has 3 verified attractions
      const limitedResult = itineraryInternals.validateAndNormalize({
        summary: 'Relaxed two-day Goa plan.',
        days: [
          {
            dayNumber: 1, date: '2027-04-10', title: 'Coastal Arrival',
            activities: [
              { placeId: 'node/501', slot: 'Morning', description: 'Unwind along the sandy shoreline at Baga Beach.', visitDurationMinutes: 120, estimatedCostPerPersonINR: 0 },
              { placeId: 'way/502', slot: 'Afternoon', description: 'Walk the laterite ramparts of Chapora Fort.', visitDurationMinutes: 90, estimatedCostPerPersonINR: 0 },
            ],
            foodRecommendations: [{ placeId: 'node/601', recommendation: 'Vegetarian coastal curry lunch.' }],
            foodCostPerPersonINR: 600, accommodationCostPerPersonINR: 1800, transportCostPerPersonINR: 400, miscellaneousCostPerPersonINR: 150,
          },
          {
            dayNumber: 2, date: '2027-04-11', title: 'Old Goa Heritage',
            activities: [
              { placeId: 'node/503', slot: 'Morning', description: 'Explore UNESCO-listed Basilica of Bom Jesus.', visitDurationMinutes: 120, estimatedCostPerPersonINR: 0 },
            ],
            foodRecommendations: [{ placeId: 'node/601', recommendation: 'Light Goan café brunch before departure.' }],
            foodCostPerPersonINR: 500, accommodationCostPerPersonINR: 1500, transportCostPerPersonINR: 400, miscellaneousCostPerPersonINR: 100,
          },
        ],
      }, { destination: 'Goa', startingLocation: 'Hyderabad, Telangana', startDate: '2027-04-10', endDate: '2027-04-11' }, 'group', { considered: [{ vibe: 'Relaxation' }], perPersonBudget: 12000, groupSize: 2 }, goaResearch, new Map());

      assert.match(limitedResult.limitedAttractionsNotice, /verified 3 distinct attractions/i);
      assert.equal(limitedResult.days[0].activities[0].priceStatus, 'verified'); // Baga Beach feeTag='no'
      assert.equal(limitedResult.days[1].activities[0].priceStatus, 'unavailable'); // Basilica has no feeTag and cost=0
    });
  } finally {
    global.fetch = realFetch;
    Trip.findById = realTripFindById;
    Trip.updateOne = realTripUpdateOne;
    for (const key of envKeys) {
      if (savedEnv[key] === undefined) delete process.env[key];
      else process.env[key] = savedEnv[key];
    }
    researchInternals.resetCache();
    mediaInternals.resetCache();
  }
});

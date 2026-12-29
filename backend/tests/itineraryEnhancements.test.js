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
const { resetGoogleMapsState } = require('../services/googleMapsService');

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
    'GEMINI_API_KEY', 'GEMINI_MODEL', 'GOOGLE_MAPS_API_KEY',
    'WIKIPEDIA_API_HOST', 'WIKIMEDIA_COMMONS_API_URL',
  ];
  const savedEnv = Object.fromEntries(envKeys.map((k) => [k, process.env[k]]));

  try {
    await t.test('parses openingHours, detects closed weekdays, and fits visits inside open windows', () => {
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
      process.env.GOOGLE_MAPS_API_KEY = 'test-gmaps-key';
      process.env.WIKIPEDIA_API_HOST = 'https://wiki.test';
      process.env.WIKIMEDIA_COMMONS_API_URL = 'https://commons.test/w/api.php';

      resetGoogleMapsState();
      mediaInternals.resetCache();

      const coorgAttractions = [
        { id: 'gp101', name: 'Raja Seat', lat: 12.415, lon: 75.736, primaryType: 'tourist_attraction', priceLevel: 'PRICE_LEVEL_FREE', openingHours: { weekdayDescriptions: ['Daily: 06:00 AM – 07:30 PM'], periods: [{ open: { day: 0, hour: 6, minute: 0 }, close: { day: 0, hour: 19, minute: 30 } }, { open: { day: 1, hour: 6, minute: 0 }, close: { day: 1, hour: 19, minute: 30 } }, { open: { day: 2, hour: 6, minute: 0 }, close: { day: 2, hour: 19, minute: 30 } }, { open: { day: 3, hour: 6, minute: 0 }, close: { day: 3, hour: 19, minute: 30 } }] } },
        { id: 'gp102', name: 'Abbey Falls', lat: 12.458, lon: 75.716, primaryType: 'tourist_attraction', openingHours: { weekdayDescriptions: ['Daily: 09:00 AM – 05:00 PM'], periods: [{ open: { day: 2, hour: 9, minute: 0 }, close: { day: 2, hour: 17, minute: 0 } }] } },
        { id: 'gp103', name: 'Madikeri Fort', lat: 12.421, lon: 75.738, primaryType: 'historical_landmark', openingHours: { weekdayDescriptions: ['Monday: Closed', 'Tuesday: 09:00 AM – 05:30 PM'], periods: [{ open: { day: 2, hour: 9, minute: 0 }, close: { day: 2, hour: 17, minute: 30 } }, { open: { day: 3, hour: 9, minute: 0 }, close: { day: 3, hour: 17, minute: 30 } }] } },
        { id: 'gp104', name: 'Nisargadhama', lat: 12.444, lon: 75.873, primaryType: 'park', openingHours: null },
        { id: 'gp105', name: 'Dubare Elephant Camp', lat: 12.371, lon: 75.901, primaryType: 'tourist_attraction', openingHours: { weekdayDescriptions: ['Daily: 08:30 AM – 04:30 PM'], periods: [{ open: { day: 2, hour: 8, minute: 30 }, close: { day: 2, hour: 16, minute: 30 } }, { open: { day: 3, hour: 8, minute: 30 }, close: { day: 3, hour: 16, minute: 30 } }] } },
        { id: 'gp106', name: 'Mandalpatti Viewpoint', lat: 12.548, lon: 75.702, primaryType: 'tourist_attraction', openingHours: null },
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

      global.fetch = async (input, init = {}) => {
        const url = new URL(String(input));
        if (url.hostname === 'places.googleapis.com') {
          const body = JSON.parse(init.body || '{}');
          if (url.pathname.endsWith('/v1/places:searchText')) {
            if (body.textQuery === 'Coorg, Karnataka' || body.textQuery === 'Bengaluru, Karnataka') {
              return jsonResponse({
                places: [{
                  id: 'center_coorg',
                  displayName: { text: body.textQuery },
                  formattedAddress: `${body.textQuery}, India`,
                  addressComponents: [{ longText: 'India', shortText: 'IN', types: ['country'] }],
                  location: body.textQuery.includes('Coorg') ? { latitude: 12.4244, longitude: 75.7382 } : { latitude: 12.9716, longitude: 77.5946 },
                  types: ['locality'],
                  googleMapsUri: 'https://maps.google.com/?cid=coorg',
                }],
              });
            }
            return jsonResponse({ places: [] });
          }
          if (url.pathname.endsWith('/v1/places:searchNearby')) {
            if (body.includedTypes.includes('restaurant')) {
              return jsonResponse({
                places: [{
                  id: 'gp201',
                  displayName: { text: 'Coorg Cuisine' },
                  formattedAddress: 'Madikeri, Coorg, India',
                  addressComponents: [{ longText: 'India', shortText: 'IN', types: ['country'] }],
                  location: { latitude: 12.42, longitude: 75.74 },
                  types: ['restaurant'],
                  primaryType: 'restaurant',
                  rating: 4.6,
                  userRatingCount: 1500,
                  priceLevel: 'PRICE_LEVEL_INEXPENSIVE',
                  googleMapsUri: 'https://maps.google.com/?cid=201',
                }],
              });
            }
            return jsonResponse({
              places: coorgAttractions.map((a) => ({
                id: a.id,
                displayName: { text: a.name },
                formattedAddress: `${a.name}, Madikeri, India`,
                addressComponents: [{ longText: 'India', shortText: 'IN', types: ['country'] }],
                location: { latitude: a.lat, longitude: a.lon },
                types: [a.primaryType],
                primaryType: a.primaryType,
                rating: 4.7,
                userRatingCount: 1200,
                ...(a.priceLevel ? { priceLevel: a.priceLevel } : {}),
                ...(a.openingHours ? { regularOpeningHours: a.openingHours } : {}),
                ...(a.id === 'gp101' ? { photos: [{ name: 'places/gp101/photos/raja-seat' }] } : {}),
                googleMapsUri: `https://maps.google.com/?cid=${a.id}`,
                businessStatus: 'OPERATIONAL',
              })),
            });
          }
          if (url.pathname.includes('/media')) {
            return jsonResponse({ photoUri: 'https://lh3.googleusercontent.com/raja-seat-photo' });
          }
          return jsonResponse({});
        }
        if (url.hostname === 'routes.googleapis.com') {
          const rows = [];
          for (let i = 0; i < 7; i += 1) {
            for (let j = 0; j < 7; j += 1) {
              if (i !== j) rows.push({ originIndex: i, destinationIndex: j, condition: 'ROUTE_EXISTS', distanceMeters: 8500, duration: '900s' });
            }
          }
          return jsonResponse(rows);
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
                          { placeId: 'gplace_gp101', slot: 'Morning', description: 'Enjoy panoramic valley views at Raja Seat garden.', visitDurationMinutes: 90, estimatedCostPerPersonINR: 0 },
                          { placeId: 'gplace_gp102', slot: 'Afternoon', description: 'Walk through spice plantations to Abbey Falls.', visitDurationMinutes: 90, estimatedCostPerPersonINR: 50 },
                          { placeId: 'gplace_gp103', slot: 'Evening', description: 'Visit historic Madikeri Fort courtyard and museum.', visitDurationMinutes: 90, estimatedCostPerPersonINR: 30 },
                        ],
                        foodRecommendations: [{ placeId: 'gplace_gp201', recommendation: 'Vegetarian Kodava meal and filter coffee.' }],
                        foodCostPerPersonINR: 500,
                        accommodationCostPerPersonINR: 0,
                        transportCostPerPersonINR: 400,
                        miscellaneousCostPerPersonINR: 100,
                      },
                      {
                        dayNumber: 2,
                        date: '2027-03-17',
                        title: 'River Islands & Misty Peaks',
                        activities: [
                          { placeId: 'gplace_gp104', slot: 'Morning', description: 'Stroll bamboo groves at Kaveri Nisargadhama.', visitDurationMinutes: 120, estimatedCostPerPersonINR: 60 },
                          { placeId: 'gplace_gp105', slot: 'Afternoon', description: 'Visit Dubare riverfront sanctuary and trails.', visitDurationMinutes: 120, estimatedCostPerPersonINR: 100 },
                          { placeId: 'gplace_gp106', slot: 'Evening', description: 'Golden-hour photography above Mandalpatti hills.', visitDurationMinutes: 90, estimatedCostPerPersonINR: 0 },
                        ],
                        foodRecommendations: [{ placeId: 'gplace_gp201', recommendation: 'Try fresh vegetarian Coorg thali.' }],
                        foodCostPerPersonINR: 450,
                        accommodationCostPerPersonINR: 0,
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
        return jsonResponse({});
      };

      const result = await generateAndSaveItinerary(tripDoc, { mode: 'preliminary' });
      assert.equal(result.trip.itinerary.length, 2);

      const day1 = result.trip.itinerary[0];
      const rajaSeat = day1.activities.find((a) => a.sourceId === 'gplace_gp101');
      const nisargadhama = result.trip.itinerary[1].activities.find((a) => a.sourceId === 'gplace_gp104');
      assert.ok(rajaSeat.startTime);
      assert.ok(rajaSeat.endTime);
      assert.match(rajaSeat.openingHours, /06:00 AM/);
      assert.equal(rajaSeat.priceStatus, 'verified'); // PRICE_LEVEL_FREE
      assert.equal(rajaSeat.image, 'https://lh3.googleusercontent.com/raja-seat-photo');
      assert.equal(nisargadhama.openingHours, 'Hours not verified');
      assert.equal(day1.mealBreaks.length, 3);
      assert.match(day1.paceNote, /Arrival day/i);

      // Verify cross-day duplicate rejection & closed-weekday check
      const researchObj = {
        destinationPoint: { lat: 12.4244, lon: 75.7382, countryCode: 'in', countryName: 'India' },
        attractions: coorgAttractions.map((a) => ({
          id: `gplace_${a.id}`,
          googlePlaceId: a.id,
          name: a.name,
          kind: 'attraction',
          category: a.primaryType,
          location: 'Coorg',
          lat: a.lat,
          lon: a.lon,
          countryCode: 'in',
          countryName: 'India',
          sourceUrl: `https://maps.google.com/?cid=${a.id}`,
          googleMapsUri: `https://maps.google.com/?cid=${a.id}`,
          openingHours: a.openingHours ? '09:00-17:30' : 'Hours not verified',
          openingHoursRaw: a.id === 'gp103' ? 'Tu-Su 09:00-17:30; Mo off' : '',
          openingHoursVerified: Boolean(a.openingHours),
        })),
        food: [{
          id: 'gplace_gp201', googlePlaceId: 'gp201', name: 'Coorg Cuisine', kind: 'food', category: 'restaurant',
          location: 'Madikeri', lat: 12.42, lon: 75.74, countryCode: 'in', countryName: 'India',
          sourceUrl: 'https://maps.google.com/?cid=201', googleMapsUri: 'https://maps.google.com/?cid=201',
        }],
      };

      assert.throws(
        () => itineraryInternals.validateAndNormalize({
          summary: 'dup test',
          days: [
            {
              dayNumber: 1, date: '2027-03-16', title: 'Day 1',
              activities: [
                { placeId: 'gplace_gp101', slot: 'Morning', description: 'Visit Raja Seat in the morning.', visitDurationMinutes: 90, estimatedCostPerPersonINR: 0 },
                { placeId: 'gplace_gp102', slot: 'Afternoon', description: 'Visit Abbey Falls in the afternoon.', visitDurationMinutes: 90, estimatedCostPerPersonINR: 50 },
                { placeId: 'gplace_gp103', slot: 'Evening', description: 'Visit Madikeri Fort in the evening.', visitDurationMinutes: 90, estimatedCostPerPersonINR: 30 },
              ],
              foodRecommendations: [{ placeId: 'gplace_gp201', recommendation: 'Local lunch.' }],
              foodCostPerPersonINR: 400, accommodationCostPerPersonINR: 0, transportCostPerPersonINR: 300, miscellaneousCostPerPersonINR: 50,
            },
            {
              dayNumber: 2, date: '2027-03-17', title: 'Day 2',
              activities: [
                { placeId: 'gplace_gp101', slot: 'Morning', description: 'Repeat Raja Seat again on day 2.', visitDurationMinutes: 90, estimatedCostPerPersonINR: 0 },
                { placeId: 'gplace_gp104', slot: 'Afternoon', description: 'Visit Nisargadhama bamboo park.', visitDurationMinutes: 90, estimatedCostPerPersonINR: 50 },
                { placeId: 'gplace_gp105', slot: 'Evening', description: 'Visit Dubare riverfront sanctuary.', visitDurationMinutes: 90, estimatedCostPerPersonINR: 50 },
              ],
              foodRecommendations: [{ placeId: 'gplace_gp201', recommendation: 'Local dinner.' }],
              foodCostPerPersonINR: 400, accommodationCostPerPersonINR: 0, transportCostPerPersonINR: 300, miscellaneousCostPerPersonINR: 50,
            },
          ],
        }, { destination: 'Coorg, Karnataka', startingLocation: 'Bengaluru', startDate: '2027-03-16', endDate: '2027-03-17' }, 'group', { considered: [{ vibe: 'Nature' }], perPersonBudget: 6000, groupSize: 1 }, researchObj, new Map()),
        (err) => err instanceof ItineraryError && /repeated an attraction/i.test(err.message)
      );

      // Verify automatic verified open replacement or closed rejection on Monday (Madikeri Fort closed Monday -> replaced with open gp106)
      const mondayPlanResult = itineraryInternals.validateAndNormalize({
        summary: 'closed day test',
        days: [{
          dayNumber: 1, date: '2027-03-15', title: 'Monday test',
          activities: [
            { placeId: 'gplace_gp101', slot: 'Morning', description: 'Visit Raja Seat in the morning.', visitDurationMinutes: 90, estimatedCostPerPersonINR: 0 },
            { placeId: 'gplace_gp102', slot: 'Afternoon', description: 'Visit Abbey Falls in the afternoon.', visitDurationMinutes: 90, estimatedCostPerPersonINR: 50 },
            { placeId: 'gplace_gp103', slot: 'Evening', description: 'Visit Madikeri Fort in the evening.', visitDurationMinutes: 90, estimatedCostPerPersonINR: 30 },
          ],
          foodRecommendations: [{ placeId: 'gplace_gp201', recommendation: 'Local lunch.' }],
          foodCostPerPersonINR: 400, accommodationCostPerPersonINR: 0, transportCostPerPersonINR: 300, miscellaneousCostPerPersonINR: 50,
        }],
      }, { destination: 'Coorg, Karnataka', startingLocation: 'Bengaluru', startDate: '2027-03-15', endDate: '2027-03-15' }, 'group', { considered: [{ vibe: 'Nature' }], perPersonBudget: 6000, groupSize: 1 }, researchObj, new Map());
      assert.ok(mondayPlanResult.days[0].activities.every((a) => a.sourceId !== 'gplace_gp103'), 'closed Monday fort should be replaced');
    });

    await t.test('differentiates prompt ranking by preferences for Goa and Hyderabad and notes limited attractions', () => {
      const goaResearch = {
        destinationPoint: { lat: 15.4909, lon: 73.8278, countryCode: 'in', countryName: 'India' },
        originPoint: { lat: 17.385, lon: 78.4867 },
        attractions: [
          { id: 'gplace_gp501', googlePlaceId: 'gp501', name: 'Baga Beach', kind: 'attraction', category: 'beach', location: 'North Goa', lat: 15.555, lon: 73.751, countryCode: 'in', countryName: 'India', sourceUrl: 'https://maps.google.com/?cid=501', googleMapsUri: 'https://maps.google.com/?cid=501', openingHours: 'Open 24 hours (Daily)', openingHoursVerified: true, priceLevel: 'PRICE_LEVEL_FREE' },
          { id: 'gplace_gp502', googlePlaceId: 'gp502', name: 'Chapora Fort', kind: 'attraction', category: 'fort', location: 'Bardez', lat: 15.606, lon: 73.736, countryCode: 'in', countryName: 'India', sourceUrl: 'https://maps.google.com/?cid=502', googleMapsUri: 'https://maps.google.com/?cid=502', openingHours: '09:30-17:30', openingHoursVerified: true },
          { id: 'gplace_gp503', googlePlaceId: 'gp503', name: 'Basilica of Bom Jesus', kind: 'attraction', category: 'heritage', location: 'Old Goa', lat: 15.501, lon: 73.911, countryCode: 'in', countryName: 'India', sourceUrl: 'https://maps.google.com/?cid=503', googleMapsUri: 'https://maps.google.com/?cid=503', openingHours: '09:00-18:30', openingHoursVerified: true },
        ],
        food: [
          { id: 'gplace_gp601', googlePlaceId: 'gp601', name: 'Goan Spice Shack', kind: 'food', category: 'restaurant', location: 'Anjuna', lat: 15.573, lon: 73.741, countryCode: 'in', countryName: 'India', sourceUrl: 'https://maps.google.com/?cid=601', googleMapsUri: 'https://maps.google.com/?cid=601', priceLevelLabel: 'Budget-friendly tier (approx. estimate — not live menu prices)' },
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
              { placeId: 'gplace_gp501', slot: 'Morning', description: 'Unwind along the sandy shoreline at Baga Beach.', visitDurationMinutes: 120, estimatedCostPerPersonINR: 0 },
              { placeId: 'gplace_gp502', slot: 'Afternoon', description: 'Walk the laterite ramparts of Chapora Fort.', visitDurationMinutes: 90, estimatedCostPerPersonINR: 0 },
            ],
            foodRecommendations: [{ placeId: 'gplace_gp601', recommendation: 'Vegetarian coastal curry lunch.' }],
            foodCostPerPersonINR: 600, accommodationCostPerPersonINR: 0, transportCostPerPersonINR: 400, miscellaneousCostPerPersonINR: 150,
          },
          {
            dayNumber: 2, date: '2027-04-11', title: 'Old Goa Heritage',
            activities: [
              { placeId: 'gplace_gp503', slot: 'Morning', description: 'Explore UNESCO-listed Basilica of Bom Jesus.', visitDurationMinutes: 120, estimatedCostPerPersonINR: 0 },
            ],
            foodRecommendations: [{ placeId: 'gplace_gp601', recommendation: 'Light Goan café brunch before departure.' }],
            foodCostPerPersonINR: 500, accommodationCostPerPersonINR: 0, transportCostPerPersonINR: 400, miscellaneousCostPerPersonINR: 100,
          },
        ],
      }, { destination: 'Goa', startingLocation: 'Hyderabad, Telangana', startDate: '2027-04-10', endDate: '2027-04-11' }, 'group', { considered: [{ vibe: 'Relaxation' }], perPersonBudget: 12000, groupSize: 2 }, goaResearch, new Map());

      assert.match(limitedResult.limitedAttractionsNotice, /verified 3 distinct attractions/i);
      assert.equal(limitedResult.days[0].activities[0].priceStatus, 'verified'); // Baga Beach PRICE_LEVEL_FREE
      assert.equal(limitedResult.days[1].activities[0].priceStatus, 'unavailable'); // Basilica has no priceLevel and cost=0
    });
  } finally {
    global.fetch = realFetch;
    Trip.findById = realTripFindById;
    Trip.updateOne = realTripUpdateOne;
    for (const key of envKeys) {
      if (savedEnv[key] === undefined) delete process.env[key];
      else process.env[key] = savedEnv[key];
    }
    resetGoogleMapsState();
    mediaInternals.resetCache();
  }
});

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  resolveIndianStateRegion,
  buildCuratedStateResearch,
  selectDiverseStateCandidates,
} = require('../data/indiaDestinations');
const {
  enrichPlacesCollection,
  getEnrichmentStats,
  _testOnly: enrichInternals,
} = require('../services/placeEnrichmentService');
const { scoreCandidateForPreferences } = require('../services/itineraryService');

test('Google Places matching rejects wrong state, wrong country, hotels, and >25km drift', () => {
  const kerala = buildCuratedStateResearch(resolveIndianStateRegion('Kerala'));
  const munnar = kerala.attractions.find((p) => p.name.includes('Munnar'));

  const badCandidates = [
    // Wrong country
    {
      id: 'bad-country',
      displayName: { text: 'Munnar Tea Gardens' },
      location: { latitude: munnar.lat, longitude: munnar.lon },
      addressComponents: [{ types: ['country'], shortText: 'US', longText: 'United States' }],
      types: ['tourist_attraction'],
    },
    // Wrong state
    {
      id: 'bad-state',
      displayName: { text: 'Munnar Tea Gardens' },
      location: { latitude: munnar.lat, longitude: munnar.lon },
      addressComponents: [
        { types: ['country'], shortText: 'IN', longText: 'India' },
        { types: ['administrative_area_level_1'], shortText: 'TN', longText: 'Tamil Nadu' },
      ],
      types: ['tourist_attraction'],
    },
    // Unrelated hotel
    {
      id: 'bad-hotel',
      displayName: { text: 'Munnar Tea Gardens Resort' },
      location: { latitude: munnar.lat, longitude: munnar.lon },
      addressComponents: [
        { types: ['country'], shortText: 'IN', longText: 'India' },
        { types: ['administrative_area_level_1'], shortText: 'KL', longText: 'Kerala' },
      ],
      primaryType: 'hotel',
      types: ['hotel', 'lodging'],
    },
    // Far drift (> 25km)
    {
      id: 'bad-drift',
      displayName: { text: 'Munnar Tea Gardens' },
      location: { latitude: munnar.lat + 0.6, longitude: munnar.lon },
      addressComponents: [
        { types: ['country'], shortText: 'IN', longText: 'India' },
        { types: ['administrative_area_level_1'], shortText: 'KL', longText: 'Kerala' },
      ],
      types: ['tourist_attraction'],
    },
  ];

  assert.equal(enrichInternals.selectBestGooglePlaceMatch(badCandidates, munnar, 'Kerala'), null);

  const validCandidate = {
    id: 'ChIJ_valid_munnar',
    displayName: { text: 'Munnar Tea Museum & Gardens' },
    formattedAddress: 'Munnar, Kerala 685612, India',
    location: { latitude: munnar.lat + 0.01, longitude: munnar.lon + 0.01 },
    addressComponents: [
      { types: ['country'], shortText: 'IN', longText: 'India' },
      { types: ['administrative_area_level_1'], shortText: 'KL', longText: 'Kerala' },
    ],
    primaryType: 'tourist_attraction',
    types: ['tourist_attraction', 'point_of_interest'],
    rating: 4.6,
    userRatingCount: 18500,
    googleMapsUri: 'https://maps.google.com/?cid=123',
  };

  const match = enrichInternals.selectBestGooglePlaceMatch([...badCandidates, validCandidate], munnar, 'Kerala');
  assert.ok(match);
  assert.equal(match.candidate.id, 'ChIJ_valid_munnar');
});

test('Google Places field mask defaults exclude ratings, photos, and googleMapsUri for cost & terms compliance', () => {
  const savedRatings = process.env.GOOGLE_PLACES_INCLUDE_RATINGS;
  const savedPhotos = process.env.GOOGLE_PLACES_INCLUDE_PHOTOS;
  delete process.env.GOOGLE_PLACES_INCLUDE_RATINGS;
  delete process.env.GOOGLE_PLACES_INCLUDE_PHOTOS;

  try {
    const defaultMask = enrichInternals.buildGoogleFieldMask();
    assert.ok(defaultMask.includes('places.id'));
    assert.ok(defaultMask.includes('places.displayName'));
    assert.ok(!defaultMask.includes('places.rating'));
    assert.ok(!defaultMask.includes('places.userRatingCount'));
    assert.ok(!defaultMask.includes('places.photos'));
    assert.ok(!defaultMask.includes('places.googleMapsUri'));

    const optInMask = enrichInternals.buildGoogleFieldMask({ includeRatings: true, includePhotos: true });
    assert.ok(optInMask.includes('places.rating'));
    assert.ok(optInMask.includes('places.userRatingCount'));
    assert.ok(optInMask.includes('places.photos'));
  } finally {
    if (savedRatings === undefined) delete process.env.GOOGLE_PLACES_INCLUDE_RATINGS; else process.env.GOOGLE_PLACES_INCLUDE_RATINGS = savedRatings;
    if (savedPhotos === undefined) delete process.env.GOOGLE_PLACES_INCLUDE_PHOTOS; else process.env.GOOGLE_PLACES_INCLUDE_PHOTOS = savedPhotos;
  }
});

test('Google Places enrichment keeps only googlePlaceId persistently, tracks counters, prevents repeat calls, and falls back to Geoapify', async () => {
  const realFetch = global.fetch;
  const envBackup = {
    GOOGLE_PLACES_API_KEY: process.env.GOOGLE_PLACES_API_KEY,
    GOOGLE_MAPS_API_KEY: process.env.GOOGLE_MAPS_API_KEY,
    GEOAPIFY_API_KEY: process.env.GEOAPIFY_API_KEY,
    OPENTRIPMAP_API_KEY: process.env.OPENTRIPMAP_API_KEY,
    GOOGLE_PLACES_INCLUDE_PHOTOS: process.env.GOOGLE_PLACES_INCLUDE_PHOTOS,
    GOOGLE_PLACES_INCLUDE_RATINGS: process.env.GOOGLE_PLACES_INCLUDE_RATINGS,
  };

  process.env.GOOGLE_PLACES_API_KEY = 'secret-google-test-key';
  process.env.GEOAPIFY_API_KEY = 'secret-geoapify-test-key';
  delete process.env.GOOGLE_PLACES_INCLUDE_PHOTOS;
  delete process.env.GOOGLE_PLACES_INCLUDE_RATINGS;
  delete process.env.OPENTRIPMAP_API_KEY;
  enrichInternals.resetCache();
  enrichInternals.resetStats();

  try {
    const rajasthan = buildCuratedStateResearch(resolveIndianStateRegion('Rajasthan'));
    const amber = rajasthan.attractions.find((p) => p.name.includes('Amber Fort'));
    const hawa = rajasthan.attractions.find((p) => p.name.includes('Hawa Mahal'));
    const originalAmberCoords = [amber.lat, amber.lon];

    let googleSearchCalls = 0;
    let geoapifyCalls = 0;

    global.fetch = async (input, options = {}) => {
      const url = new URL(input);
      if (url.hostname === 'places.googleapis.com' && url.pathname === '/v1/places:searchText') {
        googleSearchCalls += 1;
        assert.equal(options.headers['X-Goog-Api-Key'], 'secret-google-test-key');
        assert.ok(options.headers['X-Goog-FieldMask'].includes('places.id'));
        assert.ok(!options.headers['X-Goog-FieldMask'].includes('places.rating'));
        assert.ok(!options.headers['X-Goog-FieldMask'].includes('places.photos'));
        const body = JSON.parse(options.body);
        if (body.textQuery.includes('Amber Fort')) {
          return new Response(JSON.stringify({
            places: [{
              id: 'ChIJ_amber',
              displayName: { text: 'Amber Fort' },
              formattedAddress: 'Devisinghpura, Amer, Jaipur, Rajasthan 302001, India',
              location: { latitude: amber.lat + 0.005, longitude: amber.lon + 0.005 },
              addressComponents: [
                { types: ['country'], shortText: 'IN', longText: 'India' },
                { types: ['administrative_area_level_1'], shortText: 'RJ', longText: 'Rajasthan' },
              ],
              primaryType: 'historical_landmark',
              types: ['historical_landmark', 'tourist_attraction'],
              rating: 4.7,
              userRatingCount: 150000,
              googleMapsUri: 'https://maps.google.com/?cid=amber',
              photos: [{ name: 'places/ChIJ_amber/photos/photo123' }],
            }],
          }), { status: 200, headers: { 'content-type': 'application/json' } });
        }
        // Simulate Google returning HTTP 503 -> triggers retry, then Geoapify fallback
        return new Response(JSON.stringify({ error: { message: 'Unavailable' } }), { status: 503 });
      }

      if (url.hostname === 'api.geoapify.com') {
        geoapifyCalls += 1;
        return new Response(JSON.stringify({
          features: [{
            properties: {
              formatted: 'Hawa Mahal, Jaipur, RJ, India',
              lat: hawa.lat,
              lon: hawa.lon,
            },
          }],
        }), { status: 200, headers: { 'content-type': 'application/json' } });
      }

      throw new Error(`Unexpected fetch URL: ${url.hostname}`);
    };

    // Call concurrently with duplicate Amber Fort to verify in-flight dedupe
    const enriched = await enrichPlacesCollection([amber, amber, hawa], {
      maxItems: 3,
      regionName: 'Rajasthan',
    });

    // Only googlePlaceId retained; NO prohibited Google content persisted/overwritten
    assert.equal(enriched[0].googlePlaceId, 'ChIJ_amber');
    assert.equal(enriched[0].rating, undefined);
    assert.equal(enriched[0].userRatingCount, undefined);
    assert.equal(enriched[0].googleMapsUri, undefined);
    assert.equal(enriched[0].image, undefined);
    assert.equal(enriched[0].address, undefined);
    assert.deepEqual([enriched[0].lat, enriched[0].lon], originalAmberCoords, 'Curated coords must NOT be overwritten by Google coords');
    assert.equal(enriched[0].popularityScore, amber.popularityScore);
    assert.equal(enriched[0].mustVisit, amber.mustVisit);
    assert.equal(enriched[0].enrichmentProvider, 'google_places');

    // Duplicate Amber Fort reused in-flight result
    assert.equal(enriched[1].googlePlaceId, 'ChIJ_amber');
    // Hawa Mahal fell back cleanly to Geoapify after Google 503
    assert.equal(enriched[2].enrichmentProvider, 'geoapify');
    assert.equal(enriched[2].address, 'Hawa Mahal, Jaipur, RJ, India');
    assert.ok(geoapifyCalls >= 1);
    assert.equal(googleSearchCalls, 3); // 1 for Amber + 2 (initial + retry) for Hawa Mahal

    // Calling again for Amber Fort uses Place ID cache -> ZERO extra Google API calls!
    const repeat = await enrichPlacesCollection([amber], { maxItems: 1, regionName: 'Rajasthan' });
    assert.equal(repeat[0].googlePlaceId, 'ChIJ_amber');
    assert.equal(googleSearchCalls, 3);

    const stats = getEnrichmentStats();
    assert.equal(stats.googleTextSearchRequests, 3);
    assert.equal(stats.googlePhotoRequests, 0);
    assert.equal(stats.googleCacheHits, 1);
    assert.equal(stats.geoapifyRequests, 1);
    assert.equal(stats.cachedPlaceIds, 1);
  } finally {
    global.fetch = realFetch;
    for (const [k, v] of Object.entries(envBackup)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    enrichInternals.resetCache();
    enrichInternals.resetStats();
  }
});

test('all 5 requested state + preference scenarios return famous multi-city destinations and valid map pins', async () => {
  const { getTripMapLocations } = await import('../../frontend/src/features/maps/tripMapLocations.js');
  const scenarios = [
    { state: 'Kerala', vibe: 'Nature', interests: ['Nature', 'Hill Stations', 'Backwaters'], expectedCities: 4 },
    { state: 'Rajasthan', vibe: 'Historical', interests: ['Historical', 'Heritage'], expectedCities: 4 },
    { state: 'Goa', vibe: 'Relaxation', interests: ['Beaches'], expectedCities: 3 },
    { state: 'Himachal Pradesh', vibe: 'Adventure', interests: ['Adventure', 'Trekking'], expectedCities: 4 },
    { state: 'Telangana', vibe: 'Shopping', interests: ['Shopping', 'Handlooms', 'Markets'], expectedCities: 2 },
  ];

  for (const s of scenarios) {
    const region = resolveIndianStateRegion(s.state);
    assert.ok(region, `${s.state} must resolve`);
    const research = buildCuratedStateResearch(region);
    const profile = [{ travelVibe: s.vibe, interests: s.interests, foodPreferences: [], activityPreferences: [] }];

    const ranked = [...research.attractions].sort(
      (a, b) => scoreCandidateForPreferences(b, profile) - scoreCandidateForPreferences(a, profile)
    );
    const topDiverse = selectDiverseStateCandidates(ranked, 6);
    const cities = new Set(topDiverse.map((p) => p.city));
    assert.ok(cities.size >= s.expectedCities, `${s.state} + ${s.vibe}: expected >= ${s.expectedCities} cities, got ${cities.size} (${[...cities].join(', ')})`);

    // Top picks must match the requested preference category
    const prefLower = s.vibe === 'Relaxation' ? 'beaches' : s.vibe.toLowerCase();
    const matchingTop = topDiverse.filter((p) =>
      p.categories.some((c) => c.toLowerCase().includes(prefLower))
    );
    assert.ok(matchingTop.length >= 3, `${s.state} + ${s.vibe}: expected >= 3 matching top picks, got ${matchingTop.length}`);

    // All selected pins display cleanly on the map
    const mapResult = getTripMapLocations({
      destination: s.state,
      centerDestination: s.state,
      centerCoords: [research.destinationPoint.lat, research.destinationPoint.lon],
      itinerary: [{
        day: 1,
        activities: topDiverse.map((p, idx) => ({
          id: `pin-${idx}`,
          title: p.name,
          coords: [p.lat, p.lon],
          sourceId: p.id,
        })),
      }],
    });
    assert.equal(mapResult.locations.length, topDiverse.length, `${s.state}: all selected state-wide pins must render on map`);
  }
});

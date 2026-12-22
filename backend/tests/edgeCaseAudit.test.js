const test = require('node:test');
const assert = require('node:assert/strict');
const {
  INDIA_REGIONS,
  resolveIndianStateRegion,
  buildCuratedStateResearch,
  selectDiverseStateCandidates,
  findCuratedCityLandmarks,
} = require('../data/indiaDestinations');
const {
  enrichPlacesCollection,
  getEnrichmentStats,
  _testOnly: enrichInternals,
} = require('../services/placeEnrichmentService');
const {
  scoreCandidateForPreferences,
  snapshotCurrent,
  _testOnly: itineraryInternals,
} = require('../services/itineraryService');
const { _testOnly: researchInternals } = require('../services/itineraryResearchService');

const INDIA_BOUNDS = { minLat: 6, maxLat: 38, minLon: 67, maxLon: 98 };

function makeValidPlan(research, startDate, durationDays, { costPerDay = 800, placeIdsOverride = null } = {}) {
  const attractions = research.attractions;
  const food = research.food;
  const days = [];
  for (let i = 0; i < durationDays; i += 1) {
    const [y, m, d] = startDate.split('-').map(Number);
    const date = new Date(Date.UTC(y, m - 1, d + i)).toISOString().slice(0, 10);
    const pick = (offset) => {
      if (placeIdsOverride && placeIdsOverride[i]?.[offset]) return placeIdsOverride[i][offset];
      const idx = (i * 3 + offset) % attractions.length;
      return attractions[idx].id;
    };
    const dayFood = food[i % food.length];
    days.push({
      dayNumber: i + 1,
      date,
      title: `Explore Day ${i + 1}`,
      activities: [
        { placeId: pick(0), slot: 'Morning', description: 'Morning sightseeing at a verified landmark.', visitDurationMinutes: 120, estimatedCostPerPersonINR: 100 },
        { placeId: pick(1), slot: 'Afternoon', description: 'Afternoon visit to a famous attraction.', visitDurationMinutes: 120, estimatedCostPerPersonINR: 100 },
        { placeId: pick(2), slot: 'Evening', description: 'Evening stroll and sunset experience.', visitDurationMinutes: 90, estimatedCostPerPersonINR: 0 },
      ],
      foodRecommendations: [{ placeId: dayFood.id, recommendation: 'Enjoy signature local cuisine here.' }],
      accommodationCostPerPersonINR: Math.round(costPerDay * 0.4),
      foodCostPerPersonINR: Math.round(costPerDay * 0.25),
      transportCostPerPersonINR: Math.round(costPerDay * 0.25),
      miscellaneousCostPerPersonINR: Math.round(costPerDay * 0.1),
    });
  }
  return { summary: 'Verified state-wide itinerary plan.', days };
}

test('1. Location inputs resolve state, UT, city, comma-less, alias, typo, and slash-delimited names', () => {
  // State-level & alias queries
  const stateCases = [
    ['Telangana', 'Telangana'],
    ['Telangana, India', 'Telangana'],
    ['Kerala, India', 'Kerala'],
    ['  kerala  ', 'Kerala'],
    ['Tamil Nadu', 'Tamil Nadu'],
    ['tamilnadu', 'Tamil Nadu'],
    ['Rajasthan State', 'Rajasthan'],
    ['Goa', 'Goa'],
    ['North Goa', 'Goa'],
    ['South Goa', 'Goa'],
    ['Pondicherry', 'Puducherry'],
    ['Orissa', 'Odisha'],
    ['Uttaranchal', 'Uttarakhand'],
    ['Jammu & Kashmir', 'Jammu and Kashmir'],
    ['J&K', 'Jammu and Kashmir'],
    ['New Delhi', 'Delhi'],
    ['Delhi NCR', 'Delhi'],
    ['Leh Ladakh', 'Ladakh'],
    ['Andaman & Nicobar', 'Andaman and Nicobar Islands'],
    ['Daman & Diu', 'Dadra and Nagar Haveli and Daman and Diu'],
  ];
  for (const [input, expected] of stateCases) {
    assert.equal(resolveIndianStateRegion(input)?.regionName, expected, `State failed for "${input}"`);
  }

  // City queries must NOT trigger state-wide override
  for (const city of ['Hyderabad', 'Hyderabad, Telangana', 'Jaipur', 'Jaipur, Rajasthan', 'Kochi', 'Munnar', 'Bengaluru', 'Mysore']) {
    assert.equal(resolveIndianStateRegion(city), null, `City "${city}" should not resolve as a state`);
  }

  // Curated city landmarks lookup (including aliases, typos, comma-less, and slash-delimited cities)
  const cityCases = [
    ['Hyderabad', 'Charminar'],
    ['Hyderabad, Telangana', 'Charminar'],
    ['hyderabad india', 'Charminar'],
    ['Jaipur', 'Amber Fort'],
    ['Jaipur, Rajasthan', 'Amber Fort'],
    ['Kochi', 'Fort Kochi'],
    ['KOCHI, KERALA', 'Fort Kochi'],
    ['Munnar', 'Munnar'],
    ['Mysore', 'Mysore'],
    ['Mysuru', 'Mysore'],
    ['Banglore', 'Bengaluru'],
    ['Bangalore', 'Bengaluru'],
    ['Bengaluru', 'Bengaluru'],
    ['Alappuzha', 'Alleppey'],
    ['Trivandrum', 'Thiruvananthapuram'],
    ['Cochin', 'Fort Kochi'],
    ['Puri', 'Chilika'],
    ['Vrindavan', 'Prem Mandir'],
    ['Leh', 'Pangong'],
  ];
  for (const [query, mustContain] of cityCases) {
    const matches = findCuratedCityLandmarks(query);
    assert.ok(matches.length > 0, `Expected curated landmarks for "${query}"`);
    assert.ok(
      matches.some((p) => `${p.name} ${p.city}`.toLowerCase().includes(mustContain.toLowerCase())),
      `Expected "${query}" matches to include "${mustContain}", got: ${matches.map((p) => `${p.name} (${p.city})`).join(', ')}`
    );
  }
});

test('2. Individual & combined preferences rank matching destinations properly without substring false positives', () => {
  // Word-boundary & stopword check: "art" must NOT match "Market"; "and" must NOT match "Island"
  const baseMarket = { id: 't1', name: 'Central Market', city: 'X', categories: ['Shopping'], description: 'Busy local market.', popularityScore: 7, mustVisit: false };
  const baseArt = { id: 't2', name: 'Fine Art Gallery', city: 'Y', categories: ['Heritage'], description: 'Contemporary art gallery.', popularityScore: 7, mustVisit: false };
  const artProfile = [{ travelVibe: 'Culture', interests: ['Art'], foodPreferences: [], activityPreferences: [] }];
  assert.ok(scoreCandidateForPreferences(baseArt, artProfile) > scoreCandidateForPreferences(baseMarket, artProfile));

  const baseIsland = { id: 't3', name: 'Green Island', city: 'Z', categories: ['Nature'], description: 'Scenic island.', popularityScore: 7, mustVisit: false };
  const stopwordProfile = [{ travelVibe: '', interests: ['and'], foodPreferences: [], activityPreferences: [] }];
  assert.equal(scoreCandidateForPreferences(baseIsland, stopwordProfile), 21, 'Stopword "and" must not add score');

  // Every supported preference ranks relevant categories into the top 4
  const singlePrefs = [
    { state: 'Kerala', interest: 'Nature', match: /nature|hill|backwater/i },
    { state: 'Kerala', interest: 'Beaches', match: /beach/i },
    { state: 'Kerala', interest: 'Religious/Spiritual', match: /religious/i },
    { state: 'Kerala', interest: 'Wildlife', match: /wildlife/i },
    { state: 'Kerala', interest: 'Hill Stations', match: /hill station/i },
    { state: 'Kerala', interest: 'Relaxation', match: /wellness|backwater|beach|relaxation/i },
    { state: 'Rajasthan', interest: 'Historical/Heritage', match: /historical|heritage/i },
    { state: 'Rajasthan', interest: 'Shopping', match: /shopping/i },
    { state: 'Rajasthan', interest: 'Sightseeing', match: /sightseeing/i },
    { state: 'Telangana', interest: 'Shopping', match: /shopping/i },
    { state: 'Telangana', interest: 'Food and Culture', match: /food & culture/i },
    { state: 'Himachal Pradesh', interest: 'Adventure', match: /adventure/i },
  ];
  for (const spec of singlePrefs) {
    const research = buildCuratedStateResearch(resolveIndianStateRegion(spec.state));
    const profile = [{ travelVibe: spec.interest, interests: [spec.interest], foodPreferences: [], activityPreferences: [] }];
    const ranked = [...research.attractions].sort(
      (a, b) => scoreCandidateForPreferences(b, profile) - scoreCandidateForPreferences(a, profile)
    );
    const selected = selectDiverseStateCandidates(ranked, 6);
    const matchingInTop4 = selected.slice(0, 4).filter((p) => p.categories.some((c) => spec.match.test(c)));
    assert.ok(
      matchingInTop4.length >= 1,
      `${spec.state} + ${spec.interest}: expected matching stop in top 4, got ${selected.slice(0, 4).map((p) => `${p.name}(${p.categories.join('/')})`).join(', ')}`
    );
  }

  // Combined preference regression: Telangana + Shopping + Food and Culture
  // 1) In the actual prompt pool (maxCount=50), ALL Shopping hubs rank in top 5 ahead of non-shopping stops.
  // 2) In a diverse 6-stop shortlist, top 3 are all Shopping across 3 distinct cities (Charminar, Pochampally, Nirmal)
  //    with 6 distinct cities represented (no Hyderabad monopolization).
  const telangana = buildCuratedStateResearch(resolveIndianStateRegion('Telangana'));
  const shopProfile = [{ travelVibe: 'Shopping', interests: ['Shopping', 'Food and Culture'], foodPreferences: [], activityPreferences: [] }];
  const shopRanked = [...telangana.attractions].sort(
    (a, b) => scoreCandidateForPreferences(b, shopProfile) - scoreCandidateForPreferences(a, shopProfile)
  );
  const promptPool = selectDiverseStateCandidates(shopRanked, 50);
  assert.ok(promptPool.some((p) => p.name.includes('Shilparamam')), 'Shilparamam must be included in prompt pool');
  assert.ok(
    shopRanked.slice(0, 5).every((p) => p.categories.includes('Shopping')),
    `Top 5 scored Telangana+Shopping stops must all match Shopping, got: ${shopRanked.slice(0, 5).map((p) => p.name).join(', ')}`
  );
  const shopTop6 = selectDiverseStateCandidates(shopRanked, 6);
  const shopTop3 = shopTop6.slice(0, 3);
  assert.equal(new Set(shopTop6.map((p) => p.city)).size, 6, 'Shortlist should span 6 distinct cities');
  assert.ok(shopTop3.every((p) => p.categories.includes('Shopping')), 'Top 3 diverse picks must all match Shopping');
  assert.ok(shopTop3.some((p) => p.name.includes('Charminar')), 'Charminar must remain #1 in Telangana Shopping');
  assert.ok(shopTop3.some((p) => p.name.includes('Pochampally')), 'Pochampally must appear in top 3');
  assert.ok(shopTop3.some((p) => p.name.includes('Nirmal Toys')), 'Nirmal Toys must appear in top 3');
});

test('3. Flagship protection policy & strict maxCount clamping', () => {
  const candidates = [
    { id: 'f1', name: 'Icon Both', city: 'A', categories: ['Heritage'], popularityScore: 10, mustVisit: true },
    { id: 'f2', name: 'Icon Pop10 Only', city: 'B', categories: ['Heritage'], popularityScore: 10, mustVisit: false },
    { id: 'f3', name: 'Strong Match Pop9 MV', city: 'C', categories: ['Shopping'], popularityScore: 9, mustVisit: true },
    { id: 'f4', name: 'Strong Match Pop9', city: 'D', categories: ['Shopping'], popularityScore: 9, mustVisit: false },
    { id: 'f5', name: 'Minor Match Pop8', city: 'E', categories: ['Shopping'], popularityScore: 8, mustVisit: false },
    { id: 'f6', name: 'Unrelated Pop7', city: 'F', categories: ['Nature'], popularityScore: 7, mustVisit: false },
  ];
  const shoppingProfile = [{ travelVibe: 'Shopping', interests: ['Shopping'], foodPreferences: [], activityPreferences: [] }];
  const scored = [...candidates].sort(
    (a, b) => scoreCandidateForPreferences(b, shoppingProfile) - scoreCandidateForPreferences(a, shoppingProfile)
  );

  // Clear policy verification:
  // pop=9 + mustVisit + Shopping (44) > pop=9 + Shopping (38) > pop=10 + mustVisit no match (36) > pop=8 + Shopping (35) > pop=10 no match (30) > pop=7 no match (21)
  assert.equal(scored[0].id, 'f3');
  assert.equal(scored[1].id, 'f4');
  assert.equal(scored[2].id, 'f1');
  assert.equal(scored[3].id, 'f5');
  assert.equal(scored[4].id, 'f2');
  assert.equal(scored[5].id, 'f6');

  // Strict maxCount clamping for every size including maxCount < 4 (fixes old bug returning 4 for maxCount=3)
  for (const n of [0, 1, 2, 3, 4, 5, 6, 9]) {
    const out = selectDiverseStateCandidates(scored, n);
    assert.equal(out.length, Math.min(n, scored.length), `selectDiverseStateCandidates(list, ${n}) returned ${out.length}`);
  }

  // Flagship safety net preserves at least 1 pop=10 && mustVisit icon when maxCount >= 4 and none ranked top naturally
  const nicheList = [
    { id: 'm1', city: 'C1', popularityScore: 9, mustVisit: false },
    { id: 'm2', city: 'C2', popularityScore: 9, mustVisit: false },
    { id: 'm3', city: 'C3', popularityScore: 9, mustVisit: false },
    { id: 'm4', city: 'C4', popularityScore: 9, mustVisit: false },
    { id: 'icon', city: 'C5', popularityScore: 10, mustVisit: true },
  ];
  const safeguarded = selectDiverseStateCandidates(nicheList, 4);
  assert.equal(safeguarded.length, 4);
  assert.ok(safeguarded.some((p) => p.id === 'icon'), 'Flagship safety net should keep 1 iconic landmark');
  assert.equal(safeguarded.filter((p) => p.id !== 'icon').length, 3, 'Top 3 preference matches must stay untouched');
});

test('4. Geographic diversity prevents single-city dominance without distance-from-center filtering', () => {
  const kerala = buildCuratedStateResearch(resolveIndianStateRegion('Kerala'));
  const cityCounts = new Set(kerala.attractions.map((p) => p.city));
  assert.ok(cityCounts.size >= 8);

  const manySameCity = [
    { id: 'h1', city: 'Hyderabad', popularityScore: 10, mustVisit: true },
    { id: 'h2', city: 'Hyderabad', popularityScore: 10, mustVisit: true },
    { id: 'h3', city: 'Hyderabad', popularityScore: 10, mustVisit: true },
    { id: 'w1', city: 'Warangal', popularityScore: 9, mustVisit: true },
    { id: 'm1', city: 'Mulugu', popularityScore: 9, mustVisit: true },
    { id: 'n1', city: 'Nalgonda', popularityScore: 8, mustVisit: true },
  ];
  const spread = selectDiverseStateCandidates(manySameCity, 4);
  assert.equal(new Set(spread.map((p) => p.city)).size, 4, 'Top 4 must span 4 distinct cities instead of clustering in Hyderabad');

  // Distant stops (> 150km from center) remain valid
  const farStops = kerala.attractions.filter(
    (p) => researchInternals.distanceKm(kerala.destinationPoint, p) > 150
  );
  assert.ok(farStops.length >= 2, 'State-wide list must retain destinations > 150km from center');
});

test('5. API failure matrix handles timeout, 429, 500, 503, invalid key, bad matches, Geoapify & OpenTripMap failures safely', async () => {
  const realFetch = global.fetch;
  const envBackup = {
    GOOGLE_PLACES_API_KEY: process.env.GOOGLE_PLACES_API_KEY,
    GOOGLE_MAPS_API_KEY: process.env.GOOGLE_MAPS_API_KEY,
    GEOAPIFY_API_KEY: process.env.GEOAPIFY_API_KEY,
    OPENTRIPMAP_API_KEY: process.env.OPENTRIPMAP_API_KEY,
    GOOGLE_PLACES_INCLUDE_RATINGS: process.env.GOOGLE_PLACES_INCLUDE_RATINGS,
    GOOGLE_PLACES_INCLUDE_PHOTOS: process.env.GOOGLE_PLACES_INCLUDE_PHOTOS,
  };
  delete process.env.GOOGLE_PLACES_INCLUDE_RATINGS;
  delete process.env.GOOGLE_PLACES_INCLUDE_PHOTOS;

  const kerala = buildCuratedStateResearch(resolveIndianStateRegion('Kerala'));
  const munnar = kerala.attractions.find((p) => p.name.includes('Munnar'));
  const snapshot = JSON.stringify({
    lat: munnar.lat,
    lon: munnar.lon,
    popularityScore: munnar.popularityScore,
    mustVisit: munnar.mustVisit,
    categories: munnar.categories,
  });

  const failureModes = [
    { name: 'timeout', fn: async () => { const e = new Error('aborted'); e.name = 'AbortError'; throw e; } },
    { name: '429', fn: async () => new Response('{}', { status: 429 }) },
    { name: '500', fn: async () => new Response('{}', { status: 500 }) },
    { name: '503', fn: async () => new Response('{}', { status: 503 }) },
    { name: 'invalid_key_403', fn: async () => new Response(JSON.stringify({ error: { message: 'API key invalid' } }), { status: 403 }) },
    { name: 'wrong_state', fn: async () => new Response(JSON.stringify({ places: [{ id: 'x1', displayName: { text: 'Munnar Tea Gardens' }, location: { latitude: munnar.lat, longitude: munnar.lon }, addressComponents: [{ types: ['country'], shortText: 'IN' }, { types: ['administrative_area_level_1'], longText: 'Tamil Nadu' }], types: ['tourist_attraction'] }] }), { status: 200 }) },
    { name: 'wrong_country', fn: async () => new Response(JSON.stringify({ places: [{ id: 'x2', displayName: { text: 'Munnar Tea Gardens' }, location: { latitude: munnar.lat, longitude: munnar.lon }, addressComponents: [{ types: ['country'], shortText: 'PK' }], types: ['tourist_attraction'] }] }), { status: 200 }) },
    { name: 'similar_hotel', fn: async () => new Response(JSON.stringify({ places: [{ id: 'x3', displayName: { text: 'Munnar Tea Gardens Hotel' }, location: { latitude: munnar.lat, longitude: munnar.lon }, addressComponents: [{ types: ['country'], shortText: 'IN' }, { types: ['administrative_area_level_1'], longText: 'Kerala' }], primaryType: 'hotel', types: ['hotel'] }] }), { status: 200 }) },
  ];

  try {
    process.env.GOOGLE_PLACES_API_KEY = 'fake-key-for-test';
    process.env.GEOAPIFY_API_KEY = 'fake-geo-key';
    process.env.OPENTRIPMAP_API_KEY = 'fake-otm-key';

    for (const mode of failureModes) {
      enrichInternals.resetCache();
      enrichInternals.resetStats();
      global.fetch = async (input) => {
        const host = new URL(input).hostname;
        if (host === 'places.googleapis.com') return mode.fn();
        // Geoapify & OpenTripMap also fail -> all providers unavailable
        return new Response('{}', { status: 503 });
      };

      const [out] = await enrichPlacesCollection([munnar], { maxItems: 1, regionName: 'Kerala' });
      assert.equal(out.googlePlaceId, undefined, `${mode.name}: must not attach bad googlePlaceId`);
      assert.equal(out.rating, undefined, `${mode.name}: must not attach rating`);
      assert.equal(out.userRatingCount, undefined, `${mode.name}: must not attach review count`);
      assert.equal(out.googleMapsUri, undefined, `${mode.name}: must not attach googleMapsUri`);
      assert.equal(
        JSON.stringify({
          lat: out.lat,
          lon: out.lon,
          popularityScore: out.popularityScore,
          mustVisit: out.mustVisit,
          categories: out.categories,
        }),
        snapshot,
        `${mode.name}: curated record must not be corrupted`
      );
      const stats = getEnrichmentStats();
      assert.equal(stats.googlePhotoRequests, 0, `${mode.name}: zero photo calls by default`);
    }

    // All providers disabled -> pure curated fallback, zero network calls
    delete process.env.GOOGLE_PLACES_API_KEY;
    delete process.env.GOOGLE_MAPS_API_KEY;
    delete process.env.GEOAPIFY_API_KEY;
    delete process.env.OPENTRIPMAP_API_KEY;
    let fetchCalls = 0;
    global.fetch = async () => { fetchCalls += 1; return new Response('{}', { status: 500 }); };
    const [unmodified] = await enrichPlacesCollection([munnar], { maxItems: 1, regionName: 'Kerala' });
    assert.equal(fetchCalls, 0);
    assert.equal(unmodified.id, munnar.id);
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

test('6. Data quality across all 28 states and 8 UTs (bounds, URLs, uniqueness, popularity, no businesses)', () => {
  const seenIds = new Set();
  const businessNoise = /\b(hotel|homestay|lodge|hostel|inn|shopping mall|pvt ltd)\b|(?<!(?:ski|hill)\s)\bresort\b/i;

  for (const region of INDIA_REGIONS) {
    const built = buildCuratedStateResearch(region);
    const seenNames = new Set();
    for (const place of [...built.attractions, ...built.food]) {
      assert.ok(!seenIds.has(place.id), `Global duplicate ID: ${place.id}`);
      seenIds.add(place.id);
      const nameKey = place.name.toLowerCase().trim();
      assert.ok(!seenNames.has(nameKey), `Duplicate name in ${region.regionName}: ${place.name}`);
      seenNames.add(nameKey);

      assert.ok(place.lat >= INDIA_BOUNDS.minLat && place.lat <= INDIA_BOUNDS.maxLat, `Out-of-India lat for ${place.name}`);
      assert.ok(place.lon >= INDIA_BOUNDS.minLon && place.lon <= INDIA_BOUNDS.maxLon, `Out-of-India lon for ${place.name}`);
      assert.equal(place.countryCode, 'in');
      assert.equal(place.countryName, 'India');
      assert.ok(place.sourceUrl.startsWith('https://'), `Non-HTTPS sourceUrl for ${place.name}`);
      assert.ok(Number.isInteger(place.popularityScore) && place.popularityScore >= 1 && place.popularityScore <= 10);
      assert.ok(Array.isArray(place.categories) && place.categories.length >= 1);
      if (place.kind !== 'food') {
        assert.ok(!businessNoise.test(place.name), `Attraction looks like business/hotel: ${place.name}`);
      }
      assert.equal(place.rating, undefined, 'Curated record must not carry Google rating');
      assert.equal(place.googleMapsUri, undefined, 'Curated record must not carry googleMapsUri');
    }
  }
});

test('7. Itinerary durations (1, 3, 5, 7 days), small budget, unverified placeId, preference change & snapshot', () => {
  const kerala = buildCuratedStateResearch(resolveIndianStateRegion('Kerala'));
  const prefs = {
    considered: [{ name: 'Asha', vibe: 'Nature', interests: ['Hill Stations', 'Backwaters'] }],
    perPersonBudget: 50000,
    groupSize: 2,
  };

  // Realistic regional clusters across Kerala so each day is geographically feasible
  const clusteredIdxs = [
    [2, 10, 7], // Kochi + Athirappilly
    [1, 9, 6],  // Alleppey + Kumarakom + Thekkady
    [4, 5, 8],  // Varkala + Kovalam + Padmanabhaswamy
    [0, 6, 7],  // Munnar + Thekkady + Athirappilly
    [0, 2, 10], // Munnar + Fort Kochi + Mattancherry
    [2, 1, 9],  // Kochi + Alleppey + Kumarakom
    [8, 5, 4],  // South Heritage
  ];
  const idsOverride = clusteredIdxs.map((row) => row.map((idx) => kerala.attractions[idx].id));

  for (const duration of [1, 3, 5, 7]) {
    const startDate = '2027-03-01';
    const endDate = new Date(Date.UTC(2027, 2, duration)).toISOString().slice(0, 10);
    const plan = makeValidPlan(kerala, startDate, duration, { placeIdsOverride: idsOverride.slice(0, duration) });
    const normalized = itineraryInternals.validateAndNormalize(
      plan,
      { destination: 'Kerala', startingLocation: 'Hyderabad', startDate, endDate },
      'group',
      prefs,
      kerala,
      new Map()
    );
    assert.equal(normalized.days.length, duration);
    assert.equal(normalized.days[0].activities[0].travelTimeMinutes, 0, 'State-wide first stop skips fake drive from state center');
    if (duration === 7) {
      assert.ok(
        normalized.limitedAttractionsNotice.includes('Wanderly curated'),
        `7-day curated notice must credit Wanderly curated, got: "${normalized.limitedAttractionsNotice}"`
      );
      assert.ok(!normalized.limitedAttractionsNotice.includes('OpenStreetMap'));
    }
  }

  // Physically impossible single-day zigzag (Wayanad -> Varkala -> Kovalam > 500km) must be rejected with 422
  assert.throws(
    () => itineraryInternals.validateAndNormalize(
      makeValidPlan(kerala, '2027-03-01', 1, {
        placeIdsOverride: [[kerala.attractions[3].id, kerala.attractions[4].id, kerala.attractions[5].id]],
      }),
      { destination: 'Kerala', startingLocation: 'Hyderabad', startDate: '2027-03-01', endDate: '2027-03-01' },
      'group',
      prefs,
      kerala,
      new Map()
    ),
    (err) => err.statusCode === 422
  );

  // Small budget must throw BudgetExceededError
  assert.throws(
    () => itineraryInternals.validateAndNormalize(
      makeValidPlan(kerala, '2027-03-01', 3, { costPerDay: 2000 }),
      { destination: 'Kerala', startingLocation: 'Hyderabad', startDate: '2027-03-01', endDate: '2027-03-03' },
      'group',
      { ...prefs, perPersonBudget: 1500 },
      kerala,
      new Map()
    ),
    (err) => err instanceof itineraryInternals.BudgetExceededError
  );

  // Invented / unverified Gemini placeId must throw ItineraryValidationError
  assert.throws(
    () => itineraryInternals.validateAndNormalize(
      makeValidPlan(kerala, '2027-03-01', 1, { placeIdsOverride: [['curated/invented-fake-palace']] }),
      { destination: 'Kerala', startingLocation: 'Hyderabad', startDate: '2027-03-01', endDate: '2027-03-01' },
      'group',
      prefs,
      kerala,
      new Map()
    ),
    (err) => err instanceof itineraryInternals.ItineraryValidationError
  );

  // Changed preferences produce a different generationFingerprint & regeneration snapshots previous version
  const tripA = {
    createdBy: 'u1',
    destination: 'Kerala',
    startingLocation: 'Hyderabad',
    startDate: '2027-03-01',
    endDate: '2027-03-03',
    status: 'Planning',
    expectedMembers: 1,
    itineraryMeta: { version: 1, status: 'Preliminary' },
    itineraryVersions: [],
    itinerary: [{ day: 1, activities: [{ title: 'Munnar' }] }],
    members: [{ id: 'u1', userId: 'u1', name: 'Asha', preferencesSubmitted: true, budget: 10000, vibe: 'Nature', interests: ['Nature'] }],
  };
  const tripB = {
    ...tripA,
    members: [{ ...tripA.members[0], vibe: 'Shopping', interests: ['Shopping'] }],
  };
  assert.notEqual(
    itineraryInternals.generationFingerprint(tripA, 'group'),
    itineraryInternals.generationFingerprint(tripB, 'group'),
    'Changing preferences must invalidate fingerprint'
  );
  snapshotCurrent(tripA, 'Regenerated after preference change');
  assert.equal(tripA.itineraryVersions.length, 1);
  assert.equal(tripA.itineraryVersions[0].version, 1);
});

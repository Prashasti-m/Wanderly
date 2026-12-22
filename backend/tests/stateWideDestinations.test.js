const test = require('node:test');
const assert = require('node:assert/strict');
const {
  INDIA_REGIONS,
  resolveIndianStateRegion,
  buildCuratedStateResearch,
  selectDiverseStateCandidates,
} = require('../data/indiaDestinations');
const {
  fetchDestinationResearch,
  _testOnly: researchInternals,
} = require('../services/itineraryResearchService');
const {
  isVerifiedResearchPlace,
  scoreCandidateForPreferences,
  _testOnly: itineraryInternals,
} = require('../services/itineraryService');

test('curated database covers all 28 Indian states and all 8 Union Territories with valid data', () => {
  const states = INDIA_REGIONS.filter((r) => r.regionType === 'state');
  const uts = INDIA_REGIONS.filter((r) => r.regionType === 'union_territory');
  assert.equal(states.length, 28, 'Must include all 28 Indian states');
  assert.equal(uts.length, 8, 'Must include all 8 Union Territories');

  for (const region of INDIA_REGIONS) {
    assert.ok(region.regionName, 'Region name required');
    assert.ok(region.tourismSource.startsWith('https://'), `${region.regionName} tourismSource must be HTTPS`);
    assert.ok(researchInternals.isValidCoordinates(region.center.lat, region.center.lon), `${region.regionName} valid center`);
    assert.ok(region.destinations.length >= 6, `${region.regionName} should have at least 6 famous destinations`);
    assert.ok(region.foodSpots.length >= 2, `${region.regionName} should have regional food spots`);

    const research = buildCuratedStateResearch(region);
    const ids = new Set();
    for (const place of [...research.attractions, ...research.food]) {
      assert.match(place.id, /^curated\/[a-z0-9-]+$/);
      assert.ok(!ids.has(place.id), `Duplicate id ${place.id} in ${region.regionName}`);
      ids.add(place.id);
      assert.ok(researchInternals.isValidCoordinates(place.lat, place.lon), `Invalid coords for ${place.name}`);
      assert.ok(place.sourceUrl.startsWith('https://'), `Source URL must be HTTPS for ${place.name}`);
      assert.ok(place.city, `City required for ${place.name}`);
      assert.ok(isVerifiedResearchPlace(place, research.destinationPoint, research), `${place.name} should verify without small-radius filter`);
    }
  }
});

test('resolves state and UT aliases cleanly while keeping city queries on OSM path', () => {
  assert.equal(resolveIndianStateRegion('Kerala')?.regionName, 'Kerala');
  assert.equal(resolveIndianStateRegion('Kerala, India')?.regionName, 'Kerala');
  assert.equal(resolveIndianStateRegion('Pondicherry')?.regionName, 'Puducherry');
  assert.equal(resolveIndianStateRegion('Jammu & Kashmir')?.regionName, 'Jammu and Kashmir');
  assert.equal(resolveIndianStateRegion('Orissa')?.regionName, 'Odisha');
  assert.equal(resolveIndianStateRegion('Leh Ladakh')?.regionName, 'Ladakh');
  assert.equal(resolveIndianStateRegion('New Delhi')?.regionName, 'Delhi');
  assert.equal(resolveIndianStateRegion('Andaman')?.regionName, 'Andaman and Nicobar Islands');

  // Specific cities should NOT trigger state-wide override
  assert.equal(resolveIndianStateRegion('Hyderabad'), null);
  assert.equal(resolveIndianStateRegion('Coorg'), null);
  assert.equal(resolveIndianStateRegion('Kochi'), null);
  assert.equal(resolveIndianStateRegion('Paris'), null);
});

test('Kerala research returns iconic destinations across multiple cities without 18km radius filtering', async () => {
  researchInternals.resetCache();
  const research = await fetchDestinationResearch('Kerala', '');

  assert.equal(research.scope, 'state_wide');
  assert.equal(research.regionName, 'Kerala');
  const names = research.attractions.map((p) => p.name);
  const cities = new Set(research.attractions.map((p) => p.city));

  assert.ok(names.some((n) => n.includes('Munnar')), 'Should include Munnar');
  assert.ok(names.some((n) => n.includes('Alleppey')), 'Should include Alleppey');
  assert.ok(names.some((n) => n.includes('Wayanad')), 'Should include Wayanad');
  assert.ok(names.some((n) => n.includes('Fort Kochi')), 'Should include Kochi');
  assert.ok(names.some((n) => n.includes('Varkala')), 'Should include Varkala');
  assert.ok(names.some((n) => n.includes('Thekkady')), 'Should include Thekkady');
  assert.ok(cities.size >= 6, 'Should span at least 6 distinct cities across Kerala');

  // Confirm distances span way beyond any 18km / 35km radius
  const maxSpreadKm = Math.max(
    ...research.attractions.map((p) => researchInternals.distanceKm(research.destinationPoint, p))
  );
  assert.ok(maxSpreadKm > 150, `Expected state-wide spread > 150km, got ${maxSpreadKm}`);
});

test('selectDiverseStateCandidates guarantees multi-city spread and famous-first ranking', () => {
  const candidates = [
    { id: 'c1', city: 'CityA', popularityScore: 10 },
    { id: 'c2', city: 'CityA', popularityScore: 9 },
    { id: 'c3', city: 'CityB', popularityScore: 10 },
    { id: 'c4', city: 'CityC', popularityScore: 9 },
    { id: 'c5', city: 'CityD', popularityScore: 9 },
  ];
  const diverse = selectDiverseStateCandidates(candidates, 4);
  const cities = new Set(diverse.map((p) => p.city));
  assert.equal(cities.size, 4, 'Should pick top destination from each distinct city');
});

test('scoreCandidateForPreferences ranks famous destinations + matching categories without proximity bias', () => {
  const kerala = buildCuratedStateResearch(resolveIndianStateRegion('Kerala'));
  const munnar = kerala.attractions.find((p) => p.name.includes('Munnar'));
  const obscureLocal = {
    id: 'node/999',
    name: 'Unnamed Corner Park',
    category: 'park',
    description: 'Small neighborhood park',
    distanceFromDestinationKm: 0.2,
    popularityScore: 1,
    mustVisit: false,
  };
  const natureProfile = [{ travelVibe: 'Nature', interests: ['Hill Stations', 'Wildlife'], foodPreferences: [], activityPreferences: [] }];

  assert.ok(
    scoreCandidateForPreferences(munnar, natureProfile) > scoreCandidateForPreferences(obscureLocal, natureProfile),
    'Famous Munnar should outrank a close-by obscure spot'
  );
});

test('state-wide curated Kerala itinerary validates cleanly and map displays multi-city pins', async () => {
  const research = buildCuratedStateResearch(resolveIndianStateRegion('Kerala'));
  const munnar = research.attractions.find((p) => p.name.includes('Munnar'));
  const alleppey = research.attractions.find((p) => p.name.includes('Alleppey'));
  const kochi = research.attractions.find((p) => p.name.includes('Fort Kochi'));
  const foodSpot = research.food[0];

  const plan = {
    summary: 'Classic Kerala highlights spanning Munnar, Alleppey, and Kochi.',
    days: [
      {
        dayNumber: 1,
        date: '2027-02-10',
        title: 'Iconic Kerala Highlights',
        activities: [
          { placeId: munnar.id, slot: 'Morning', description: 'Explore Munnar tea hills and Eravikulam.', visitDurationMinutes: 150, estimatedCostPerPersonINR: 200 },
          { placeId: alleppey.id, slot: 'Afternoon', description: 'Backwater cruise through Alleppey canals.', visitDurationMinutes: 150, estimatedCostPerPersonINR: 800 },
          { placeId: kochi.id, slot: 'Evening', description: 'Sunset walk along Fort Kochi fishing nets.', visitDurationMinutes: 120, estimatedCostPerPersonINR: 0 },
        ],
        foodRecommendations: [{ placeId: foodSpot.id, recommendation: 'Try classic Kerala dining in Fort Kochi.' }],
        accommodationCostPerPersonINR: 1200,
        foodCostPerPersonINR: 600,
        transportCostPerPersonINR: 500,
        miscellaneousCostPerPersonINR: 200,
      },
    ],
  };

  const normalized = itineraryInternals.validateAndNormalize(
    plan,
    { destination: 'Kerala', startingLocation: 'Hyderabad', startDate: '2027-02-10', endDate: '2027-02-10' },
    'group',
    { considered: [{ name: 'Asha', vibe: 'Nature', interests: ['Hill Stations'] }], perPersonBudget: 10000, groupSize: 2 },
    research,
    new Map()
  );

  assert.equal(normalized.days.length, 1);
  assert.equal(normalized.days[0].activities.length, 3);
  assert.equal(normalized.days[0].activities[0].travelTimeMinutes, 0, 'First stop should not include fake drive from arbitrary state center');

  const { getTripMapLocations } = await import('../../frontend/src/features/maps/tripMapLocations.js');
  const mapResult = getTripMapLocations({
    destination: 'Kerala',
    centerDestination: 'Kerala',
    centerCoords: [research.destinationPoint.lat, research.destinationPoint.lon],
    itinerary: [
      {
        day: 1,
        activities: [
          { id: '1', title: munnar.name, coords: [munnar.lat, munnar.lon], sourceId: munnar.id },
          { id: '2', title: alleppey.name, coords: [alleppey.lat, alleppey.lon], sourceId: alleppey.id },
          { id: '3', title: kochi.name, coords: [kochi.lat, kochi.lon], sourceId: kochi.id },
          { id: '4', title: 'Stale Paris Pin', coords: [48.8566, 2.3522], sourceId: 'node/1' },
        ],
      },
    ],
  });
  const shownTitles = mapResult.locations.map((loc) => loc.name);
  assert.ok(shownTitles.includes(munnar.name));
  assert.ok(shownTitles.includes(alleppey.name));
  assert.ok(shownTitles.includes(kochi.name));
  assert.ok(!shownTitles.includes('Stale Paris Pin'), 'Wrong-country stale pin must still be rejected');
});

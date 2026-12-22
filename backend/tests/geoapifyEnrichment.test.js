const test = require('node:test');
const assert = require('node:assert/strict');
const {
  resolveIndianStateRegion,
  buildCuratedStateResearch,
} = require('../data/indiaDestinations');
const {
  enrichPlacesCollection,
  _testOnly: enrichInternals,
} = require('../services/placeEnrichmentService');

test('placeEnrichmentService reads GOOGLE_PLACES_API_KEY, GOOGLE_MAPS_API_KEY fallback, and GEOAPIFY_API_KEY', () => {
  const saved = {
    GEOAPIFY_API_KEY: process.env.GEOAPIFY_API_KEY,
    GOOGLE_MAPS_API_KEY: process.env.GOOGLE_MAPS_API_KEY,
    GOOGLE_PLACES_API_KEY: process.env.GOOGLE_PLACES_API_KEY,
    OPENTRIPMAP_API_KEY: process.env.OPENTRIPMAP_API_KEY,
  };
  try {
    process.env.GEOAPIFY_API_KEY = 'test-geoapify-key';
    process.env.GOOGLE_MAPS_API_KEY = 'test-maps-key';
    delete process.env.GOOGLE_PLACES_API_KEY;
    delete process.env.OPENTRIPMAP_API_KEY;

    const providers = enrichInternals.getConfiguredProviders();
    assert.equal(providers.geoapifyKey, 'test-geoapify-key');
    assert.equal(providers.googlePlacesKey, 'test-maps-key');

    process.env.GOOGLE_PLACES_API_KEY = 'test-places-key';
    assert.equal(enrichInternals.getConfiguredProviders().googlePlacesKey, 'test-places-key');
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

test('Geoapify enrichment preserves fame/order, rejects far-away drift, and handles errors gracefully', async () => {
  const realFetch = global.fetch;
  const savedGeo = process.env.GEOAPIFY_API_KEY;
  const savedGoogle = process.env.GOOGLE_PLACES_API_KEY;
  const savedGoogleMaps = process.env.GOOGLE_MAPS_API_KEY;
  const savedOtm = process.env.OPENTRIPMAP_API_KEY;

  process.env.GEOAPIFY_API_KEY = 'dummy-key-never-logged';
  delete process.env.GOOGLE_PLACES_API_KEY;
  delete process.env.GOOGLE_MAPS_API_KEY;
  delete process.env.OPENTRIPMAP_API_KEY;
  enrichInternals.resetCache();

  try {
    const kerala = buildCuratedStateResearch(resolveIndianStateRegion('Kerala'));
    const rajasthan = buildCuratedStateResearch(resolveIndianStateRegion('Rajasthan'));
    const sample = [
      kerala.attractions[0], // Munnar — valid nearby match
      kerala.attractions[3], // Wayanad — mock bad far-away match (1000km away)
      rajasthan.attractions[0], // Amber Fort — mock HTTP 429 failure
    ];
    const originalWayanadCoords = [sample[1].lat, sample[1].lon];
    const originalAmberCoords = [sample[2].lat, sample[2].lon];

    let callIndex = 0;
    global.fetch = async (urlStr) => {
      const url = new URL(urlStr);
      assert.equal(url.hostname, 'api.geoapify.com');
      assert.ok(url.searchParams.get('bias')?.startsWith('proximity:'));
      callIndex += 1;
      if (callIndex === 1) {
        return new Response(JSON.stringify({
          features: [{
            properties: {
              formatted: 'Munnar, KL, India',
              lat: 10.087,
              lon: 77.06,
            },
          }],
        }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      if (callIndex === 2) {
        // Far away wrong state match (> 1000km) — MUST be rejected
        return new Response(JSON.stringify({
          features: [{
            properties: {
              formatted: 'Wrong State Cave, Gujarat, India',
              lat: 20.8,
              lon: 73.7,
            },
          }],
        }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      // Simulated API failure (HTTP 429) — MUST fall back gracefully
      return new Response(JSON.stringify({ message: 'Rate limited' }), {
        status: 429,
        headers: { 'content-type': 'application/json' },
      });
    };

    const enriched = await enrichPlacesCollection(sample, { maxItems: 3 });
    assert.equal(enriched.length, 3);

    // Order & fame strictly unchanged
    assert.equal(enriched[0].id, sample[0].id);
    assert.equal(enriched[0].popularityScore, sample[0].popularityScore);
    assert.equal(enriched[0].mustVisit, sample[0].mustVisit);
    assert.equal(enriched[0].enrichmentProvider, 'geoapify');
    assert.equal(enriched[0].address, 'Munnar, KL, India');

    // Far-away drift rejected — curated Wayanad coordinates preserved
    assert.deepEqual([enriched[1].lat, enriched[1].lon], originalWayanadCoords);
    assert.equal(enriched[1].enrichmentProvider, undefined);

    // HTTP 429 handled gracefully — curated Amber Fort preserved
    assert.deepEqual([enriched[2].lat, enriched[2].lon], originalAmberCoords);
    assert.equal(enriched[2].enrichmentProvider, undefined);
  } finally {
    global.fetch = realFetch;
    if (savedGeo === undefined) delete process.env.GEOAPIFY_API_KEY; else process.env.GEOAPIFY_API_KEY = savedGeo;
    if (savedGoogle === undefined) delete process.env.GOOGLE_PLACES_API_KEY; else process.env.GOOGLE_PLACES_API_KEY = savedGoogle;
    if (savedGoogleMaps === undefined) delete process.env.GOOGLE_MAPS_API_KEY; else process.env.GOOGLE_MAPS_API_KEY = savedGoogleMaps;
    if (savedOtm === undefined) delete process.env.OPENTRIPMAP_API_KEY; else process.env.OPENTRIPMAP_API_KEY = savedOtm;
    enrichInternals.resetCache();
  }
});

test('primaryPlaceQuery strips compound secondary landmarks and parentheses', () => {
  assert.equal(
    enrichInternals.primaryPlaceQuery('Munnar Tea Gardens & Eravikulam National Park'),
    'Munnar Tea Gardens'
  );
  assert.equal(
    enrichInternals.primaryPlaceQuery('Wayanad (Edakkal Caves & Banasura Sagar Dam)'),
    'Wayanad'
  );
  assert.equal(
    enrichInternals.primaryPlaceQuery('Amber Fort & Sheesh Mahal'),
    'Amber Fort'
  );
});

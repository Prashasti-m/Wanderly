const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const Trip = require('../models/Trip');
const {
  getTripWeather,
  _testOnly: weatherInternals,
} = require('../services/weatherService');
const {
  buildDeterministicPackingItems,
  mergePackingLists,
  generateSmartPackingList,
} = require('../services/packingService');
const {
  addPackingItem,
  togglePackingItem,
  removePackingItem,
  refreshTripPacking,
} = require('../controllers/packingController');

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

function makeTripDoc({ creatorId, friendId } = {}) {
  return new Trip({
    _id: new mongoose.Types.ObjectId(),
    createdBy: creatorId,
    name: 'Weather Packing Test Trip',
    destination: 'Munnar',
    startDate: '2027-01-10',
    endDate: '2027-01-12',
    expectedMembers: 2,
    status: 'Planning',
    budgetPerPerson: 3500,
    vibe: 'Nature',
    interests: ['Hiking & Trails', 'Photography'],
    centerCoords: [10.0889, 77.0595],
    centerDestination: 'Munnar',
    members: [
      {
        id: creatorId.toString(),
        userId: creatorId,
        name: 'Creator',
        email: 'creator@example.com',
        role: 'Organizer',
        budget: 3500,
        vibe: 'Nature',
        interests: ['Hiking & Trails'],
        activityPreferences: ['Mountain Treks'],
        preferencesSubmitted: true,
      },
      ...(friendId
        ? [
            {
              id: friendId.toString(),
              userId: friendId,
              name: 'Friend',
              email: 'friend@example.com',
              role: 'Member',
              budget: 3500,
              vibe: 'Nature',
              interests: ['Photography'],
              preferencesSubmitted: true,
            },
          ]
        : []),
    ],
    packingList: [
      {
        id: 'pack-user-1',
        name: 'Custom Polaroid camera',
        category: 'Electronics',
        packed: true,
        source: 'user',
        reason: 'Added by member',
      },
      {
        id: 'pack-old-default',
        name: 'Comfortable walking shoes',
        category: 'Clothing',
        packed: true,
        source: 'default',
        reason: 'Baseline default item',
      },
    ],
  });
}

test('weatherService uses live forecast within 16-day horizon and caches responses', async () => {
  weatherInternals.resetCache();
  const originalFetch = global.fetch;
  let fetchCount = 0;

  global.fetch = async (url) => {
    fetchCount += 1;
    const href = String(url);
    assert.match(href, /api\.open-meteo\.com\/v1\/forecast/);
    assert.match(href, /start_date=2026-12-16/);
    assert.match(href, /end_date=2026-12-18/);
    return jsonResponse({
      daily: {
        time: ['2026-12-16', '2026-12-17', '2026-12-18'],
        temperature_2m_min: [11, 10, 12],
        temperature_2m_max: [21, 20, 22],
        precipitation_sum: [0, 3.2, 0.5],
        precipitation_probability_max: [15, 65, 20],
        uv_index_max: [5, 6, 7],
        wind_speed_10m_max: [14, 22, 16],
      },
    });
  };

  try {
    const first = await getTripWeather({
      destination: 'Coorg',
      startDate: '2026-12-16',
      endDate: '2026-12-18',
      knownCoords: [12.4244, 75.7382],
      todayIso: '2026-12-14',
    });

    assert.equal(first.weatherMeta.source, 'live_forecast');
    assert.equal(first.weatherMeta.label, 'Live forecast');
    assert.equal(first.weatherMeta.forecastDays, 3);
    assert.equal(first.weatherMeta.historicalDays, 0);
    assert.equal(first.weatherMeta.tempMinC, 10);
    assert.equal(first.weatherMeta.tempMaxC, 22);
    assert.equal(first.weatherMeta.rainProbabilityMax, 65);
    assert.equal(fetchCount, 1);

    // Cached repeat call must avoid external network calls
    const second = await getTripWeather({
      destination: 'Coorg',
      startDate: '2026-12-16',
      endDate: '2026-12-18',
      knownCoords: [12.4244, 75.7382],
      todayIso: '2026-12-14',
    });
    assert.equal(second.weatherMeta.source, 'live_forecast');
    assert.equal(fetchCount, 1);
  } finally {
    global.fetch = originalFetch;
    weatherInternals.resetCache();
  }
});

test('weatherService averages multiple prior years for dates beyond 16-day forecast horizon', async () => {
  weatherInternals.resetCache();
  const originalFetch = global.fetch;
  const requestedYears = [];

  global.fetch = async (url) => {
    const parsed = new URL(String(url));
    assert.match(parsed.hostname, /archive-api\.open-meteo\.com/);
    const year = parsed.searchParams.get('start_date').slice(0, 4);
    requestedYears.push(year);
    return jsonResponse({
      daily: {
        time: [`${year}-05-10`, `${year}-05-11`],
        temperature_2m_min: year === '2026' ? [26, 27] : [24, 25],
        temperature_2m_max: year === '2026' ? [38, 39] : [35, 36],
        precipitation_sum: [0, 0.2],
        wind_speed_10m_max: [18, 20],
      },
    });
  };

  try {
    const result = await getTripWeather({
      destination: 'Hyderabad',
      startDate: '2027-05-10',
      endDate: '2027-05-11',
      knownCoords: [17.385, 78.4867],
      todayIso: '2026-12-14',
    });

    assert.equal(requestedYears.length, 3);
    assert.deepEqual(requestedYears.sort(), ['2024', '2025', '2026']);
    assert.equal(result.weatherMeta.source, 'historical_seasonal_average');
    assert.equal(result.weatherMeta.historicalYearsSampled, 3);
    assert.equal(result.weatherMeta.forecastDays, 0);
    assert.equal(result.weatherMeta.historicalDays, 2);
    assert.equal(result.weatherMeta.label, 'Historical seasonal average (3-yr)');
    assert.ok(result.weatherMeta.tempMaxC > 35);
  } finally {
    global.fetch = originalFetch;
    weatherInternals.resetCache();
  }
});

test('weatherService combines forecast + historical archive when trip straddles 16-day horizon', async () => {
  weatherInternals.resetCache();
  const originalFetch = global.fetch;
  let forecastCalls = 0;
  let archiveCalls = 0;

  global.fetch = async (url) => {
    const parsed = new URL(String(url));
    if (parsed.hostname.includes('archive-api.open-meteo.com')) {
      archiveCalls += 1;
      const year = parsed.searchParams.get('start_date').slice(0, 4);
      return jsonResponse({
        daily: {
          time: [`${year}-12-30`, `${year}-12-31`],
          temperature_2m_min: [9, 8],
          temperature_2m_max: [20, 19],
          precipitation_sum: [4.5, 2.0],
          wind_speed_10m_max: [24, 21],
        },
      });
    }
    forecastCalls += 1;
    return jsonResponse({
      daily: {
        time: ['2026-12-28', '2026-12-29'],
        temperature_2m_min: [13, 12],
        temperature_2m_max: [23, 22],
        precipitation_sum: [0, 0.5],
        precipitation_probability_max: [10, 25],
        uv_index_max: [6, 5],
        wind_speed_10m_max: [15, 17],
      },
    });
  };

  try {
    const result = await getTripWeather({
      destination: 'Ooty',
      startDate: '2026-12-28',
      endDate: '2026-12-31',
      knownCoords: [11.4102, 76.695],
      todayIso: '2026-12-14',
    });

    assert.equal(forecastCalls, 1);
    assert.equal(archiveCalls, 3);
    assert.equal(result.weatherMeta.source, 'mixed_forecast_and_seasonal');
    assert.equal(result.weatherMeta.forecastDays, 2);
    assert.equal(result.weatherMeta.historicalDays, 2);
    assert.equal(result.weatherMeta.historicalYearsSampled, 3);
    assert.equal(result.weatherMeta.label, 'Live forecast + 3-yr seasonal average');
  } finally {
    global.fetch = originalFetch;
    weatherInternals.resetCache();
  }
});

test('weatherService returns unavailable status gracefully when external weather APIs fail', async () => {
  weatherInternals.resetCache();
  const originalFetch = global.fetch;
  global.fetch = async () => {
    throw new Error('Network unreachable');
  };

  try {
    const result = await getTripWeather({
      destination: 'Goa',
      startDate: '2026-12-16',
      endDate: '2026-12-18',
      knownCoords: [15.2993, 74.124],
      todayIso: '2026-12-14',
    });

    assert.equal(result.weatherMeta.source, 'unavailable');
    assert.equal(result.weatherMeta.label, 'Weather unavailable');
    assert.match(result.weatherSummary, /Weather unavailable/);
  } finally {
    global.fetch = originalFetch;
    weatherInternals.resetCache();
  }
});

test('deterministic packing engine works without Gemini and preserves packed/user items without duplicates', async () => {
  const originalFetch = global.fetch;
  const prevApiKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'fake-key-for-test';
  global.fetch = async () => {
    throw new Error('Gemini unavailable');
  };

  try {
    const creatorId = new mongoose.Types.ObjectId();
    const trip = makeTripDoc({ creatorId });
    const coldRainyMeta = {
      source: 'live_forecast',
      label: 'Live 16-day forecast',
      tempMinC: 8,
      tempMaxC: 17,
      precipitationMm: 6.4,
      rainProbabilityMax: 75,
      uvIndexMax: 4,
      windSpeedMaxKmh: 30,
    };

    const deterministic = buildDeterministicPackingItems(trip, coldRainyMeta);
    const names = deterministic.map((i) => i.name.toLowerCase());
    assert.ok(names.some((n) => n.includes('sweater') || n.includes('jacket')));
    assert.ok(names.some((n) => n.includes('umbrella') || n.includes('poncho')));
    assert.ok(names.some((n) => n.includes('trail shoes')));

    // Even when Gemini fails, generateSmartPackingList returns a complete deduplicated list
    // preserving user items and packed state of existing items.
    const merged = await generateSmartPackingList(trip, coldRainyMeta, { enrich: true });
    assert.ok(merged.some((i) => i.name === 'Custom Polaroid camera' && i.packed === true && i.source === 'user'));
    assert.ok(merged.some((i) => i.name === 'Comfortable walking shoes' && i.packed === true));

    // Check strict deduplication case-insensitively
    const dedupCheck = mergePackingLists(
      [
        { id: '1', name: 'Umbrella!', category: 'Travel Essentials', packed: true, source: 'user' },
      ],
      [
        { name: 'umbrella', category: 'Travel Essentials', source: 'weather', reason: 'Rain' },
        { name: 'Warm fleece', category: 'Clothing', source: 'weather', reason: 'Cold' },
      ]
    );
    assert.equal(dedupCheck.filter((i) => i.name.toLowerCase().includes('umbrella')).length, 1);
    assert.equal(dedupCheck.length, 2);
  } finally {
    global.fetch = originalFetch;
    if (prevApiKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevApiKey;
  }
});

test('packingController enforces membership, prevents duplicates, and handles concurrent VersionError refresh safely', async () => {
  const originalReadyState = mongoose.connection.readyState;
  const originalFindById = Trip.findById;
  const originalFindOneAndUpdate = Trip.findOneAndUpdate;

  const creatorId = new mongoose.Types.ObjectId();
  const friendId = new mongoose.Types.ObjectId();
  const outsiderId = new mongoose.Types.ObjectId();
  const tripDoc = makeTripDoc({ creatorId, friendId });

  Object.defineProperty(mongoose.connection, 'readyState', { value: 1, configurable: true });
  Trip.findById = async () => tripDoc;

  try {
    // 1. Non-member blocked with 403
    const outsiderRes = mockRes();
    await addPackingItem(
      { params: { tripId: tripDoc._id.toString() }, user: { _id: outsiderId }, body: { name: 'Torch', category: 'Electronics' } },
      outsiderRes,
      (err) => { throw err; }
    );
    assert.equal(outsiderRes.statusCode, 403);

    // 2. Duplicate custom item blocked with 409
    const dupRes = mockRes();
    await addPackingItem(
      { params: { tripId: tripDoc._id.toString() }, user: { _id: friendId }, body: { name: 'Custom Polaroid camera', category: 'Electronics' } },
      dupRes,
      (err) => { throw err; }
    );
    assert.equal(dupRes.statusCode, 409);

    // 3. Accepted member atomic add succeeds with 201
    Trip.findOneAndUpdate = async (_filter, update) => {
      if (update.$push?.packingList) {
        tripDoc.packingList.push(update.$push.packingList);
      }
      return tripDoc;
    };
    const addRes = mockRes();
    await addPackingItem(
      { params: { tripId: tripDoc._id.toString() }, user: { _id: friendId }, body: { name: 'Trekking poles', category: 'Travel Essentials' } },
      addRes,
      (err) => { throw err; }
    );
    assert.equal(addRes.statusCode, 201);
    assert.ok(addRes.body.trip.packingList.some((i) => i.name === 'Trekking poles' && i.source === 'user'));

    // 4. Toggle item packed state atomically
    const addedItemId = addRes.body.item.id;
    Trip.findOneAndUpdate = async (_filter, update) => {
      const target = tripDoc.packingList.find((i) => i.id === addedItemId);
      target.packed = update.$set['packingList.$.packed'];
      return tripDoc;
    };
    const toggleRes = mockRes();
    await togglePackingItem(
      { params: { tripId: tripDoc._id.toString(), itemId: addedItemId }, user: { _id: creatorId }, body: { packed: true } },
      toggleRes,
      (err) => { throw err; }
    );
    assert.equal(toggleRes.statusCode, 200);
    assert.equal(toggleRes.body.trip.packingList.find((i) => i.id === addedItemId).packed, true);

    // 5. Remove item atomically
    Trip.findOneAndUpdate = async () => {
      tripDoc.packingList = tripDoc.packingList.filter((i) => i.id !== addedItemId);
      return tripDoc;
    };
    const removeRes = mockRes();
    await removePackingItem(
      { params: { tripId: tripDoc._id.toString(), itemId: addedItemId }, user: { _id: friendId } },
      removeRes,
      (err) => { throw err; }
    );
    assert.equal(removeRes.statusCode, 200);
    assert.equal(removeRes.body.trip.packingList.some((i) => i.id === addedItemId), false);

    // 6. Refresh retries once on VersionError and preserves user/packed items
    const originalFetch = global.fetch;
    weatherInternals.resetCache();
    global.fetch = async () =>
      jsonResponse({
        daily: {
          time: ['2026-01-10', '2026-01-11', '2026-01-12'],
          temperature_2m_min: [11, 10, 11],
          temperature_2m_max: [21, 20, 22],
          precipitation_sum: [0, 0, 0],
          wind_speed_10m_max: [12, 14, 13],
        },
      });

    let saveAttempts = 0;
    tripDoc.save = async function saveMock() {
      saveAttempts += 1;
      if (saveAttempts === 1) {
        const err = new Error('Version mismatch');
        err.name = 'VersionError';
        throw err;
      }
      return tripDoc;
    };

    try {
      const refreshRes = mockRes();
      await refreshTripPacking(
        { params: { tripId: tripDoc._id.toString() }, user: { _id: creatorId }, body: { enrich: false } },
        refreshRes,
        (err) => { throw err; }
      );
      assert.equal(refreshRes.statusCode, 200);
      assert.equal(saveAttempts, 2);
      assert.equal(refreshRes.body.trip.weatherMeta.source, 'historical_seasonal_average');
      assert.ok(refreshRes.body.trip.packingList.some((i) => i.name === 'Custom Polaroid camera' && i.packed));
    } finally {
      global.fetch = originalFetch;
      weatherInternals.resetCache();
    }
  } finally {
    Object.defineProperty(mongoose.connection, 'readyState', { value: originalReadyState, configurable: true });
    Trip.findById = originalFindById;
    Trip.findOneAndUpdate = originalFindOneAndUpdate;
  }
});

test('weatherService shifts cross-year historical ranges without inverting start and end dates', async () => {
  weatherInternals.resetCache();
  const originalFetch = global.fetch;
  const requestedRanges = [];

  global.fetch = async (url) => {
    const parsed = new URL(String(url));
    assert.match(parsed.hostname, /archive-api\.open-meteo\.com/);
    const start = parsed.searchParams.get('start_date');
    const end = parsed.searchParams.get('end_date');
    assert.ok(start <= end, `Expected start_date (${start}) <= end_date (${end})`);
    requestedRanges.push([start, end]);
    const startYear = Number(start.slice(0, 4));
    const endYear = Number(end.slice(0, 4));
    return jsonResponse({
      daily: {
        time: [
          `${startYear}-12-29`,
          `${startYear}-12-30`,
          `${startYear}-12-31`,
          `${endYear}-01-01`,
          `${endYear}-01-02`,
          `${endYear}-01-03`,
        ],
        temperature_2m_min: [18, 19, 18, 17, 18, 19],
        temperature_2m_max: [30, 31, 30, 29, 30, 31],
        precipitation_sum: [0, 0, 0, 0, 0, 0],
        wind_speed_10m_max: [12, 13, 12, 11, 12, 13],
      },
    });
  };

  try {
    const result = await getTripWeather({
      destination: 'Goa',
      startDate: '2027-12-29',
      endDate: '2028-01-03',
      knownCoords: [15.2993, 74.124],
      todayIso: '2026-12-21',
    });

    assert.equal(requestedRanges.length, 3);
    assert.deepEqual(requestedRanges, [
      ['2025-12-29', '2026-01-03'],
      ['2024-12-29', '2025-01-03'],
      ['2023-12-29', '2024-01-03'],
    ]);
    assert.equal(result.weatherMeta.source, 'historical_seasonal_average');
    assert.equal(result.weatherMeta.historicalYearsSampled, 3);
    assert.equal(result.daily.length, 6);
    assert.equal(result.daily[0].date, '2027-12-29');
    assert.equal(result.daily[5].date, '2028-01-03');
  } finally {
    global.fetch = originalFetch;
    weatherInternals.resetCache();
  }
});

test('weatherService retries transient 429 responses and falls back to Open-Meteo geocoding when Nominatim fails', async () => {
  weatherInternals.resetCache();
  const originalFetch = global.fetch;
  const prevInterval = process.env.OSM_NOMINATIM_MIN_INTERVAL_MS;
  process.env.OSM_NOMINATIM_MIN_INTERVAL_MS = '0';
  let forecastAttempts = 0;
  let openMeteoGeocodeCalled = false;

  global.fetch = async (url) => {
    const parsed = new URL(String(url));
    if (parsed.hostname.includes('nominatim.openstreetmap.org')) {
      return new Response('Forbidden', { status: 403, headers: { 'content-type': 'text/plain' } });
    }
    if (parsed.hostname.includes('geocoding-api.open-meteo.com')) {
      openMeteoGeocodeCalled = true;
      return jsonResponse({
        results: [{ latitude: 15.2993, longitude: 74.124, name: 'Goa' }],
      });
    }
    if (parsed.hostname.includes('api.open-meteo.com')) {
      forecastAttempts += 1;
      if (forecastAttempts === 1) {
        return new Response(JSON.stringify({ reason: 'Rate limit exceeded' }), {
          status: 429,
          headers: { 'content-type': 'application/json', 'retry-after': '0' },
        });
      }
      return jsonResponse({
        daily: {
          time: ['2026-12-23', '2026-12-24'],
          temperature_2m_min: [20, 21],
          temperature_2m_max: [31, 32],
          precipitation_sum: [0, 0],
          precipitation_probability_max: [5, 10],
          uv_index_max: [6, 7],
          wind_speed_10m_max: [14, 15],
        },
      });
    }
    throw new Error(`Unexpected URL: ${parsed.href}`);
  };

  try {
    const result = await getTripWeather({
      destination: 'Goa, India',
      startDate: '2026-12-23',
      endDate: '2026-12-24',
      knownCoords: [],
      todayIso: '2026-12-21',
    });

    assert.equal(openMeteoGeocodeCalled, true);
    assert.equal(forecastAttempts, 2);
    assert.equal(result.weatherMeta.source, 'live_forecast');
    assert.deepEqual(result.coords, [15.2993, 74.124]);
  } finally {
    global.fetch = originalFetch;
    if (prevInterval === undefined) delete process.env.OSM_NOMINATIM_MIN_INTERVAL_MS;
    else process.env.OSM_NOMINATIM_MIN_INTERVAL_MS = prevInterval;
    weatherInternals.resetCache();
  }
});

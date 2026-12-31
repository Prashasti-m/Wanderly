const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const User = require('../models/User');
const { updateMe } = require('../controllers/authController');
const {
  findNearbyStations,
  normalizeStationType,
  clampRadius,
} = require('../services/stationFinderService');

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

test('PATCH /auth/me validates inputs and updates name, homeCity, and avatarColor', async () => {
  const origReady = mongoose.connection.readyState;
  const origFindByIdAndUpdate = User.findByIdAndUpdate;
  const origExists = User.exists;
  const userId = new mongoose.Types.ObjectId();

  Object.defineProperty(mongoose.connection, 'readyState', {
    value: 1,
    configurable: true,
  });

  let savedUpdate = null;
  User.findByIdAndUpdate = async (_id, update) => {
    savedUpdate = update;
    return {
      _id: userId,
      name: update.$set.name ?? 'Asha Rao',
      email: 'asha@example.com',
      homeCity: update.$set.homeCity ?? '',
      avatarColor: update.$set.avatarColor ?? '#087E83',
      authProvider: 'local',
      isEmailVerified: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  };
  User.exists = async () => true;

  try {
    // Reject short name
    const res1 = mockRes();
    await updateMe({ user: { _id: userId }, body: { name: 'A' } }, res1, () => {});
    assert.equal(res1.statusCode, 400);

    // Reject invalid hex color
    const res2 = mockRes();
    await updateMe({ user: { _id: userId }, body: { avatarColor: 'blue' } }, res2, () => {});
    assert.equal(res2.statusCode, 400);

    // Reject empty update
    const res3 = mockRes();
    await updateMe({ user: { _id: userId }, body: {} }, res3, () => {});
    assert.equal(res3.statusCode, 400);

    // Accept valid update
    const res4 = mockRes();
    await updateMe(
      {
        user: { _id: userId },
        body: { name: '  Asha Sharma ', homeCity: ' Hyderabad ', avatarColor: '#397fc5' },
      },
      res4,
      () => {}
    );
    assert.equal(res4.statusCode, 200);
    assert.equal(savedUpdate.$set.name, 'Asha Sharma');
    assert.equal(savedUpdate.$set.homeCity, 'Hyderabad');
    assert.equal(savedUpdate.$set.avatarColor, '#397FC5');
    assert.equal(res4.body.user.name, 'Asha Sharma');
    assert.equal(res4.body.user.homeCity, 'Hyderabad');
    assert.equal(res4.body.user.avatarColor, '#397FC5');
    assert.equal(res4.body.user.hasPassword, true);
  } finally {
    Object.defineProperty(mongoose.connection, 'readyState', {
      value: origReady,
      configurable: true,
    });
    User.findByIdAndUpdate = origFindByIdAndUpdate;
    User.exists = origExists;
  }
});

test('stationFinderService normalizes types, clamps radius, maps Google Places, and falls back to OSM', async () => {
  assert.equal(normalizeStationType('ev'), 'ev');
  assert.equal(normalizeStationType('charging'), 'ev');
  assert.equal(normalizeStationType('electric_vehicle_charging_station'), 'ev');
  assert.equal(normalizeStationType('fuel'), 'fuel');
  assert.equal(normalizeStationType('anything'), 'fuel');

  assert.equal(clampRadius(100), 500);
  assert.equal(clampRadius(999999), 25000);
  assert.equal(clampRadius(null), 5000);
  assert.equal(clampRadius(10000), 10000);

  const origFetch = global.fetch;
  const origPlacesKey = process.env.GOOGLE_PLACES_API_KEY;
  const origMapsKey = process.env.GOOGLE_MAPS_API_KEY;

  try {
    // 1. Google Places EV response
    process.env.GOOGLE_PLACES_API_KEY = 'fake-test-key';
    global.fetch = async (url) => {
      assert.ok(String(url).includes('places.googleapis.com'));
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            places: [
              {
                id: 'place-ev-1',
                displayName: { text: 'Tata Power EV Station' },
                formattedAddress: 'Hitech City, Hyderabad',
                location: { latitude: 17.445, longitude: 78.382 },
                currentOpeningHours: { openNow: true },
                googleMapsUri: 'https://maps.google.com/?q=17.445,78.382',
                evChargeOptions: {
                  connectorCount: 4,
                  connectorAggregation: [
                    {
                      type: 'EV_CONNECTOR_TYPE_CCS_COMBO_2',
                      maxChargeRateKw: 60,
                      count: 2,
                      availableCount: 1,
                    },
                  ],
                },
              },
            ],
          };
        },
      };
    };

    const googleRes = await findNearbyStations({
      lat: 17.44,
      lng: 78.38,
      type: 'ev',
      radiusMeters: 5000,
    });
    assert.equal(googleRes.provider, 'Google Places');
    assert.equal(googleRes.type, 'ev');
    assert.equal(googleRes.stations.length, 1);
    assert.equal(googleRes.stations[0].name, 'Tata Power EV Station');
    assert.equal(googleRes.stations[0].openNow, true);
    assert.equal(googleRes.stations[0].availableConnectors, 1);
    assert.equal(googleRes.stations[0].connectorCount, 4);
    assert.deepEqual(googleRes.stations[0].connectors, ['CCS2 · 60 kW · ×2']);

    // 2. Fallback to OpenStreetMap Overpass when Google Places key is absent
    delete process.env.GOOGLE_PLACES_API_KEY;
    delete process.env.GOOGLE_MAPS_API_KEY;
    global.fetch = async (url) => {
      assert.ok(String(url).includes('overpass'));
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            elements: [
              {
                type: 'node',
                id: 12345,
                lat: 17.441,
                lon: 78.381,
                tags: {
                  name: 'IndianOil Fuel Pump',
                  brand: 'IndianOil',
                  'fuel:petrol': 'yes',
                  'fuel:diesel': 'yes',
                  'addr:street': 'Madhapur Road',
                  'addr:city': 'Hyderabad',
                },
              },
            ],
          };
        },
      };
    };

    const osmRes = await findNearbyStations({
      lat: 17.44,
      lng: 78.38,
      type: 'fuel',
      radiusMeters: 3000,
    });
    assert.equal(osmRes.provider, 'OpenStreetMap');
    assert.equal(osmRes.stations.length, 1);
    assert.equal(osmRes.stations[0].name, 'IndianOil Fuel Pump');
    assert.deepEqual(osmRes.stations[0].fuelTypes, ['Petrol', 'Diesel']);
    assert.equal(osmRes.stations[0].address, 'Madhapur Road, Hyderabad');
  } finally {
    global.fetch = origFetch;
    if (origPlacesKey === undefined) delete process.env.GOOGLE_PLACES_API_KEY;
    else process.env.GOOGLE_PLACES_API_KEY = origPlacesKey;
    if (origMapsKey === undefined) delete process.env.GOOGLE_MAPS_API_KEY;
    else process.env.GOOGLE_MAPS_API_KEY = origMapsKey;
  }
});

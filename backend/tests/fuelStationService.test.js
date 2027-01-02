const test = require('node:test');
const assert = require('node:assert/strict');
const {
  FuelStationError,
  discoverStationsAlongRoute,
  _testOnly,
} = require('../services/transport/fuelStationService');

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

// Encodes an array of [lat, lon] points into Google Encoded Polyline format (test helper).
function encodePolyline(points) {
  let lastLat = 0;
  let lastLng = 0;
  let result = '';
  const encodeValue = (val) => {
    let v = val < 0 ? ~(val << 1) : val << 1;
    while (v >= 0x20) {
      result += String.fromCharCode((0x20 | (v & 0x1f)) + 63);
      v >>= 5;
    }
    result += String.fromCharCode(v + 63);
  };
  for (const [lat, lng] of points) {
    const iLat = Math.round(lat * 1e5);
    const iLng = Math.round(lng * 1e5);
    encodeValue(iLat - lastLat);
    encodeValue(iLng - lastLng);
    lastLat = iLat;
    lastLng = iLng;
  }
  return result;
}

test('decodeEncodedPolyline and computeRouteProximity distinguish distance-from-route vs progress-from-origin', () => {
  // Straight route heading east along lat=17.40 from lon=78.40 to lon=79.40 (~106 km long)
  const encoded = encodePolyline([
    [17.4, 78.4],
    [17.4, 78.9],
    [17.4, 79.4],
  ]);
  const decoded = _testOnly.decodeEncodedPolyline(encoded);
  assert.equal(decoded.length, 3);
  assert.ok(Math.abs(decoded[1][1] - 78.9) < 1e-4);

  const cumulative = _testOnly.buildCumulativeDistances(decoded);
  const totalKm = cumulative[cumulative.length - 1];
  assert.ok(totalKm > 100 && totalKm < 112);

  // Station halfway along the route (~53 km from start), only ~0.55 km north of highway
  const nearMidway = _testOnly.computeRouteProximity({ lat: 17.405, lon: 78.9 }, decoded, cumulative);
  assert.ok(nearMidway.distanceFromRouteKm >= 0.4 && nearMidway.distanceFromRouteKm <= 0.7, `got ${nearMidway.distanceFromRouteKm}`);
  assert.ok(nearMidway.routeProgressKm >= 48 && nearMidway.routeProgressKm <= 58, `got ${nearMidway.routeProgressKm}`);
  assert.ok(nearMidway.routeProgressRatio >= 0.45 && nearMidway.routeProgressRatio <= 0.55);
});

test('computeDetourFromRoutingSummary uses both Google legs and never invents missing detours', () => {
  const baseRoute = { distanceMeters: 100000, durationSeconds: 7200 };

  // Complete two-leg summary => exact extra distance/time
  const complete = _testOnly.computeDetourFromRoutingSummary(
    {
      legs: [
        { distanceMeters: 40000, duration: '2800s' },
        { distanceMeters: 62400, duration: '4640s' },
      ],
    },
    baseRoute
  );
  assert.equal(complete.detourDistanceKm, 2.4);
  assert.equal(complete.detourDurationMinutes, 4);
  assert.equal(complete.detourSource, 'Google Places routing summary');

  // Missing second leg => nulls (never invented)
  const incomplete = _testOnly.computeDetourFromRoutingSummary(
    { legs: [{ distanceMeters: 40000, duration: '2800s' }] },
    baseRoute
  );
  assert.equal(incomplete.detourDistanceKm, null);
  assert.equal(incomplete.detourDurationMinutes, null);
  assert.equal(incomplete.detourSource, '');

  // Null summary => nulls
  const empty = _testOnly.computeDetourFromRoutingSummary(null, baseRoute);
  assert.equal(empty.detourDistanceKm, null);
  assert.equal(empty.detourDurationMinutes, null);
});

test('classifyStation never assumes every petrol pump offers diesel or CNG', () => {
  // Generic gas station returned by diesel query with no fuelOptions and no "diesel" in name
  const genericPump = _testOnly.classifyStation(
    {
      displayName: { text: 'IndianOil Fuel Station' },
      primaryType: 'gas_station',
      types: ['gas_station'],
    },
    'diesel'
  );
  assert.deepEqual(genericPump.categories, ['petrol']);
  assert.equal(genericPump.availabilityNotes.includes('Diesel availability not confirmed by Google Places'), true);

  // Gas station with explicit Google fuelOptions confirming petrol, diesel, and CNG
  const multiFuel = _testOnly.classifyStation(
    {
      displayName: { text: 'Highway Energy Hub' },
      primaryType: 'gas_station',
      types: ['gas_station'],
      fuelOptions: {
        fuelPrices: [
          { type: 'REGULAR_UNLEADED', price: { currencyCode: 'INR', units: '105', nanos: 0 } },
          { type: 'DIESEL', price: { currencyCode: 'INR', units: '94', nanos: 0 } },
          { type: 'CNG', price: { currencyCode: 'INR', units: '85', nanos: 0 } },
        ],
      },
    },
    'petrol'
  );
  assert.deepEqual(multiFuel.categories, ['cng', 'diesel', 'petrol']);
  assert.equal(multiFuel.fuelConfirmation.diesel, 'google_fuel_options');
  assert.equal(multiFuel.fuelConfirmation.cng, 'google_fuel_options');

  // CNG-only named station should NOT be blindly classified as petrol
  const cngOnly = _testOnly.classifyStation(
    {
      displayName: { text: 'Bhagyanagar CNG Station' },
      primaryType: 'gas_station',
      types: ['gas_station'],
    },
    'cng'
  );
  assert.deepEqual(cngOnly.categories, ['cng']);
  assert.equal(cngOnly.fuelConfirmation.cng, 'name_indicated');

  // EV charging station
  const evStation = _testOnly.classifyStation(
    {
      displayName: { text: 'Tata Power EV Charger' },
      primaryType: 'electric_vehicle_charging_station',
      types: ['electric_vehicle_charging_station'],
      evChargeOptions: {
        connectorCount: 4,
        connectorAggregation: [
          { type: 'EV_CONNECTOR_TYPE_CCS_COMBO_2', maxChargeRateKw: 60, count: 2 },
        ],
      },
    },
    'ev'
  );
  assert.deepEqual(evStation.categories, ['ev']);
  assert.equal(evStation.evChargeOptions.connectorCount, 4);
});

test('discoverStationsAlongRoute queries Google Routes + Places Search Along Route, paginates, deduplicates, and computes detours', async (t) => {
  const prevFetch = global.fetch;
  const prevMapsKey = process.env.GOOGLE_MAPS_API_KEY;
  const prevPlacesKey = process.env.GOOGLE_PLACES_API_KEY;
  const encodedPolyline = encodePolyline([
    [17.385, 78.4867],
    [16.75, 78.0],
    [15.8281, 78.0373],
  ]);

  process.env.GOOGLE_MAPS_API_KEY = 'secret-test-google-key-12345';
  delete process.env.GOOGLE_PLACES_API_KEY;
  _testOnly.clearInFlight();

  const placesRequests = [];
  let routesCalls = 0;

  global.fetch = async (url, options = {}) => {
    const target = String(url);
    if (target.includes('routes.googleapis.com')) {
      routesCalls += 1;
      assert.equal(options.headers['X-Goog-Api-Key'], 'secret-test-google-key-12345');
      return jsonResponse({
        routes: [
          {
            distanceMeters: 210000,
            duration: '14400s',
            description: 'NH44',
            polyline: { encodedPolyline },
          },
        ],
      });
    }
    if (target.includes('places.googleapis.com/v1/places:searchText')) {
      const body = JSON.parse(options.body);
      placesRequests.push(body);
      assert.equal(body.searchAlongRouteParameters.polyline.encodedPolyline, encodedPolyline);
      assert.ok(body.routingParameters?.origin);

      if (body.includedType === 'electric_vehicle_charging_station') {
        if (!body.pageToken) {
          return jsonResponse({
            places: [
              {
                id: 'place-ev-1',
                displayName: { text: 'Zeon Fast Charger' },
                formattedAddress: 'NH44 Jadcherla',
                location: { latitude: 16.76, longitude: 78.01 },
                primaryType: 'electric_vehicle_charging_station',
                types: ['electric_vehicle_charging_station'],
                rating: 4.5,
                userRatingCount: 42,
                regularOpeningHours: { openNow: true, weekdayDescriptions: ['Monday: Open 24 hours'] },
                evChargeOptions: { connectorCount: 2 },
                googleMapsUri: 'https://maps.google.com/?cid=1',
              },
            ],
            routingSummaries: [
              {
                legs: [
                  { distanceMeters: 92000, duration: '6400s' },
                  { distanceMeters: 120000, duration: '8180s' },
                ],
              },
            ],
            nextPageToken: 'page-2-token',
          });
        }
        return jsonResponse({
          places: [
            {
              id: 'place-ev-2',
              displayName: { text: 'Kurnool Highway EV Hub' },
              formattedAddress: 'NH44 Kurnool',
              location: { latitude: 15.85, longitude: 78.04 },
              primaryType: 'electric_vehicle_charging_station',
              types: ['electric_vehicle_charging_station'],
            },
          ],
          routingSummaries: [],
        });
      }

      if (body.textQuery.includes('CNG')) {
        return jsonResponse({
          places: [
            {
              id: 'place-shared-1',
              displayName: { text: 'Bharat Petroleum & CNG Station' },
              formattedAddress: 'NH44 Mahabubnagar',
              location: { latitude: 16.74, longitude: 78.0 },
              primaryType: 'gas_station',
              types: ['gas_station'],
            },
            {
              id: 'place-closed',
              displayName: { text: 'Old Closed Station' },
              formattedAddress: 'NH44',
              location: { latitude: 16.5, longitude: 78.0 },
              primaryType: 'gas_station',
              types: ['gas_station'],
              businessStatus: 'CLOSED_PERMANENTLY',
            },
            {
              id: 'place-far-outlier',
              displayName: { text: 'Far Off-Route CNG Station' },
              formattedAddress: 'Remote Detour Road',
              location: { latitude: 16.75, longitude: 78.45 },
              primaryType: 'gas_station',
              types: ['gas_station'],
            },
          ],
        });
      }

      // Petrol & Diesel queries return duplicate place-shared-1 + diesel-confirmed pump
      return jsonResponse({
        places: [
          {
            id: 'place-shared-1',
            displayName: { text: 'Bharat Petroleum & CNG Station' },
            formattedAddress: 'NH44 Mahabubnagar',
            location: { latitude: 16.74, longitude: 78.0 },
            primaryType: 'gas_station',
            types: ['gas_station'],
            fuelOptions: {
              fuelPrices: [
                { type: 'REGULAR_UNLEADED', price: { currencyCode: 'INR', units: '105' } },
                { type: 'DIESEL', price: { currencyCode: 'INR', units: '94' } },
              ],
            },
          },
        ],
      });
    }
    throw new Error(`Unexpected fetch URL: ${target}`);
  };

  t.after(() => {
    global.fetch = prevFetch;
    if (prevMapsKey === undefined) delete process.env.GOOGLE_MAPS_API_KEY;
    else process.env.GOOGLE_MAPS_API_KEY = prevMapsKey;
    if (prevPlacesKey === undefined) delete process.env.GOOGLE_PLACES_API_KEY;
    else process.env.GOOGLE_PLACES_API_KEY = prevPlacesKey;
    _testOnly.clearInFlight();
  });

  // Fire two concurrent requests to verify in-flight deduplication
  const [res1, res2] = await Promise.all([
    discoverStationsAlongRoute({
      originLabel: 'Hyderabad',
      destinationLabel: 'Kurnool',
      originCoords: [17.385, 78.4867],
      destinationCoords: [15.8281, 78.0373],
      direction: 'outbound',
    }),
    discoverStationsAlongRoute({
      originLabel: 'Hyderabad',
      destinationLabel: 'Kurnool',
      originCoords: [17.385, 78.4867],
      destinationCoords: [15.8281, 78.0373],
      direction: 'outbound',
    }),
  ]);

  assert.equal(routesCalls, 1, 'Concurrent calls should deduplicate Routes API requests');
  assert.equal(placesRequests.length, 5, '4 category queries + 1 EV page 2 token fetch');
  assert.equal(res1.persisted, false);
  assert.equal(res1.counts.all, 3, 'Closed station and >25km off-route outlier excluded; shared station deduplicated');
  assert.ok(res1.warnings.some((w) => w.includes('far off-route station')));
  assert.equal(res1.counts.ev, 2);
  assert.equal(res1.counts.petrol, 1);
  assert.equal(res1.counts.diesel, 1);
  assert.equal(res1.counts.cng, 1);
  assert.equal(res2.counts.all, 3);

  const shared = res1.stations.find((s) => s.id === 'place-shared-1');
  assert.deepEqual(shared.categories, ['cng', 'diesel', 'petrol']);
  assert.ok(shared.navigateUrl.includes('destination_place_id=place-shared-1'));

  const ev1 = res1.stations.find((s) => s.id === 'place-ev-1');
  assert.equal(ev1.detourDistanceKm, 2);
  assert.equal(ev1.detourDurationMinutes, 3);
  assert.equal(ev1.rating, 4.5);

  const ev2 = res1.stations.find((s) => s.id === 'place-ev-2');
  assert.equal(ev2.detourDistanceKm, null);
  assert.equal(ev2.detourDurationMinutes, null);

  // Ensure API key never appears in response payload
  assert.equal(JSON.stringify(res1).includes('secret-test-google-key-12345'), false);
});

test('discoverStationsAlongRoute fails gracefully when API keys are missing or denied without leaking keys', async (t) => {
  const prevFetch = global.fetch;
  const prevMapsKey = process.env.GOOGLE_MAPS_API_KEY;
  const prevPlacesKey = process.env.GOOGLE_PLACES_API_KEY;

  t.after(() => {
    global.fetch = prevFetch;
    if (prevMapsKey === undefined) delete process.env.GOOGLE_MAPS_API_KEY;
    else process.env.GOOGLE_MAPS_API_KEY = prevMapsKey;
    if (prevPlacesKey === undefined) delete process.env.GOOGLE_PLACES_API_KEY;
    else process.env.GOOGLE_PLACES_API_KEY = prevPlacesKey;
    _testOnly.clearInFlight();
  });

  // Missing keys
  delete process.env.GOOGLE_MAPS_API_KEY;
  delete process.env.GOOGLE_PLACES_API_KEY;
  await assert.rejects(
    () =>
      discoverStationsAlongRoute({
        originLabel: 'Hyderabad',
        destinationLabel: 'Goa',
        originCoords: [17.385, 78.4867],
        destinationCoords: [15.2993, 74.124],
      }),
    (err) => err instanceof FuelStationError && err.code === 'GOOGLE_API_NOT_CONFIGURED' && err.statusCode === 503
  );

  // Invalid/denied key (403)
  process.env.GOOGLE_MAPS_API_KEY = 'super-secret-denied-key';
  global.fetch = async () => jsonResponse({ error: { message: 'denied super-secret-denied-key' } }, 403);
  await assert.rejects(
    () =>
      discoverStationsAlongRoute({
        originLabel: 'Hyderabad',
        destinationLabel: 'Goa',
        originCoords: [17.385, 78.4867],
        destinationCoords: [15.2993, 74.124],
      }),
    (err) =>
      err instanceof FuelStationError &&
      err.code === 'GOOGLE_API_DENIED' &&
      !err.message.includes('super-secret-denied-key')
  );
});

test('discoverStationsAlongRoute retries with fallback mask on HTTP 400 and handles empty route results cleanly', async (t) => {
  const prevFetch = global.fetch;
  const prevMapsKey = process.env.GOOGLE_MAPS_API_KEY;
  const encodedPolyline = encodePolyline([
    [17.385, 78.4867],
    [17.5, 78.6],
  ]);

  process.env.GOOGLE_MAPS_API_KEY = 'test-key';
  _testOnly.clearInFlight();

  let sawFallback = false;
  global.fetch = async (url, options = {}) => {
    const target = String(url);
    if (target.includes('routes.googleapis.com')) {
      return jsonResponse({
        routes: [{ distanceMeters: 25000, duration: '1800s', polyline: { encodedPolyline } }],
      });
    }
    const mask = options.headers['X-Goog-FieldMask'];
    if (mask.includes('routingSummaries')) {
      return jsonResponse({ error: { message: 'Unsupported field' } }, 400);
    }
    sawFallback = true;
    return jsonResponse({ places: [] });
  };

  t.after(() => {
    global.fetch = prevFetch;
    if (prevMapsKey === undefined) delete process.env.GOOGLE_MAPS_API_KEY;
    else process.env.GOOGLE_MAPS_API_KEY = prevMapsKey;
    _testOnly.clearInFlight();
  });

  const result = await discoverStationsAlongRoute({
    originLabel: 'Hyderabad',
    destinationLabel: 'Medchal',
    originCoords: [17.385, 78.4867],
    destinationCoords: [17.5, 78.6],
  });
  assert.equal(sawFallback, true);
  assert.equal(result.counts.all, 0);
  assert.deepEqual(result.stations, []);
  assert.ok(result.warnings.length > 0);
});

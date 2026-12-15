const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const Trip = require('../models/Trip');
const transportation = require('../services/transportationService');
const research = require('../services/itineraryResearchService');

function response(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function haversineKm(a, b) {
  const radians = (value) => value * Math.PI / 180;
  const dLat = radians(b.lat - a.lat);
  const dLon = radians(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function makeTrip({ destination, first, firstCoords, last = first, lastCoords = firstCoords, travelers = 1, budget = 20000 }) {
  const start = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
  const end = new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10);
  return {
    startingLocation: 'Hyderabad, India',
    destination,
    startDate: start,
    endDate: end,
    expectedMembers: travelers,
    members: Array.from({ length: travelers }, (_, index) => ({ userId: new mongoose.Types.ObjectId(), name: `Traveler ${index + 1}` })),
    budgetPerPerson: budget,
    itineraryMeta: {
      totalBudget: 12000,
      perPersonBudget: budget,
      transportCostBasis: 'local_only',
      budgetBreakdown: { transport: 1600 },
    },
    itinerary: [
      { day: 1, activities: [{ id: 'first', sourceId: `osm-${first}`, title: first, location: destination, coords: firstCoords }] },
      { day: 3, activities: [{ id: 'last', sourceId: `osm-${last}`, title: last, location: destination, coords: lastCoords }] },
    ],
  };
}

test('transport anchors use the actual first and last itinerary stops for domestic and international trips', () => {
  const cases = [
    { destination: 'Coorg, India', first: 'Abbey Falls', coords: [12.45, 75.74] },
    { destination: 'Goa, India', first: 'Baga Beach', coords: [15.56, 73.75] },
    { destination: 'Rome, Italy', first: 'Colosseum', coords: [41.89, 12.49] },
    { destination: 'Remote mountain village', first: 'Village Square', coords: [27.98, 86.92] },
  ];
  for (const entry of cases) {
    const trip = makeTrip({ ...entry, last: 'Final stop', travelers: 3 });
    const anchors = transportation.getItineraryAnchors(trip);
    assert.match(anchors.firstLocation, new RegExp(entry.first));
    assert.equal(anchors.firstPlaceId, `osm-${entry.first}`);
    assert.equal(anchors.lastPlaceId, 'osm-Final stop');
    assert.equal(anchors.travelerCount, 3);
    assert.equal(anchors.origin, 'Hyderabad, India');
  }
});

test('budget summary adds separately selected outbound and return fares without counting local transport twice', () => {
  const trip = makeTrip({ destination: 'Goa', first: 'Baga Beach', firstCoords: [15.56, 73.75], travelers: 4, budget: 14000 });
  const plan = {
    outboundOptions: [{ id: 'out', mode: 'transit', budgetImpactIncluded: true, farePerPersonINR: 900 }],
    returnOptions: [{ id: 'back', mode: 'transit', budgetImpactIncluded: true, farePerPersonINR: 1300 }],
    selectedOutboundOptionId: 'out',
    selectedReturnOptionId: 'back',
  };
  const summary = transportation.calculateBudgetSummary(trip, plan);
  assert.equal(summary.localTransportPerPersonINR, 1600);
  assert.equal(summary.outboundJourneyPerPersonINR, 900);
  assert.equal(summary.returnJourneyPerPersonINR, 1300);
  assert.equal(summary.estimatedTransportPerPersonINR, 3800);
  assert.equal(summary.estimatedTripTotalPerPersonINR, 14200);
  assert.equal(summary.remainingBudgetPerPersonINR, -200);
  assert.equal(summary.overBudget, true);
});

test('legacy transport totals are removed before adding new routes when local and round-trip costs cannot be separated', () => {
  const trip = makeTrip({ destination: 'Goa', first: 'Baga Beach', firstCoords: [15.56, 73.75], budget: 14000 });
  delete trip.itineraryMeta.transportCostBasis;
  const plan = {
    outboundOptions: [{ id: 'out', mode: 'transit', budgetImpactIncluded: true, farePerPersonINR: 900 }],
    returnOptions: [{ id: 'back', mode: 'transit', budgetImpactIncluded: true, farePerPersonINR: 1300 }],
    selectedOutboundOptionId: 'out',
    selectedReturnOptionId: 'back',
  };
  const summary = transportation.calculateBudgetSummary(trip, plan);
  assert.equal(summary.baseTripEstimatePerPersonINR, 10400, 'legacy transport is removed from the old itinerary total');
  assert.equal(summary.localTransportPerPersonINR, 0, 'the legacy local share cannot be identified safely');
  assert.equal(summary.estimatedTripTotalPerPersonINR, 12600);
  assert.equal(summary.legacyTransportUnpacked, true);
});

test('incomplete flight or transfer fares stay out of the budget and are marked incomplete', () => {
  const trip = makeTrip({ destination: 'Rome', first: 'Colosseum', firstCoords: [41.89, 12.49], budget: 20000 });
  const plan = {
    outboundOptions: [{ id: 'flight', mode: 'flight', budgetImpactIncluded: false, flightFarePerPersonINR: 18000, farePerPersonINR: null }],
    returnOptions: [{ id: 'road', mode: 'car', budgetImpactIncluded: false, farePerPersonINR: null }],
    selectedOutboundOptionId: 'flight',
    selectedReturnOptionId: 'road',
  };
  const summary = transportation.calculateBudgetSummary(trip, plan);
  assert.equal(summary.outboundJourneyPerPersonINR, null);
  assert.equal(summary.returnJourneyPerPersonINR, null);
  assert.equal(summary.estimatedTripTotalPerPersonINR, 12000);
  assert.deepEqual(summary.incompleteFareDirections, ['outbound', 'return']);
});

test('Hyderabad to Goa, Coorg, and Bengaluru uses domestic Google transit and OSRM road routes without Duffel', async (t) => {
  const previousFetch = global.fetch;
  const env = {
    OSM_NOMINATIM_MIN_INTERVAL_MS: process.env.OSM_NOMINATIM_MIN_INTERVAL_MS,
    DUFFEL_ACCESS_TOKEN: process.env.DUFFEL_ACCESS_TOKEN,
    GOOGLE_MAPS_API_KEY: process.env.GOOGLE_MAPS_API_KEY,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    TRANSPORT_ENABLE_INTERNATIONAL_FLIGHTS: process.env.TRANSPORT_ENABLE_INTERNATIONAL_FLIGHTS,
  };
  const calls = { google: [], duffel: 0, osrm: 0 };
  let googleBehavior = 'ok';
  let includeTransitFare = true;
  process.env.OSM_NOMINATIM_MIN_INTERVAL_MS = '0';
  delete process.env.DUFFEL_ACCESS_TOKEN;
  delete process.env.GEMINI_API_KEY;
  process.env.GOOGLE_MAPS_API_KEY = 'test-key';
  process.env.TRANSPORT_ENABLE_INTERNATIONAL_FLIGHTS = 'false';
  research._testOnly.resetCache();

  global.fetch = async (input, options = {}) => {
    const url = new URL(String(input));
    if (url.hostname === 'nominatim.openstreetmap.org') {
      const query = url.searchParams.get('q').toLowerCase();
      const place = query.includes('goa')
        ? { lat: '15.2993', lon: '74.124', name: 'Goa' }
        : query.includes('coorg')
        ? { lat: '12.3375', lon: '75.8069', name: 'Coorg' }
        : query.includes('bengaluru') || query.includes('bangalore')
        ? { lat: '12.9716', lon: '77.5946', name: 'Bengaluru' }
        : query.includes('rome') || query.includes('italy')
        ? { lat: '41.9028', lon: '12.4964', name: 'Rome', countryCode: 'it', country: 'Italy' }
        : { lat: '17.385', lon: '78.4867', name: 'Hyderabad' };
      return response([{
        lat: place.lat,
        lon: place.lon,
        display_name: `${place.name}, ${place.country || 'India'}`,
        address: { country_code: place.countryCode || 'in', country: place.country || 'India' },
      }]);
    }
    if (url.hostname === 'routes.googleapis.com') {
      const body = JSON.parse(options.body);
      calls.google.push({ mode: body.travelMode, body, headers: options.headers });
      if (googleBehavior === 'error') return response({ error: { message: 'API key rejected' } }, 403);
      const from = { lat: body.origin.location.latLng.latitude, lon: body.origin.location.latLng.longitude };
      const to = { lat: body.destination.location.latLng.latitude, lon: body.destination.location.latLng.longitude };
      if (body.travelMode === 'TRANSIT') {
        const route = {
          duration: 'PT9H20M',
          distanceMeters: 820000,
          legs: [{ steps: [
            { travelMode: 'WALK', duration: '300s' },
            { travelMode: 'TRANSIT', duration: 'PT4H', transitDetails: { stopCount: 7, transitLine: { nameShort: 'R1', vehicle: { type: 'TRAIN' }, agencies: [{ name: 'Fixture Rail Operator' }] }, stopDetails: { departureStop: { name: 'Departure Station' }, arrivalStop: { name: 'Interchange Station' } } } },
            { travelMode: 'TRANSIT', duration: 'PT5H', transitDetails: { stopCount: 9, transitLine: { nameShort: 'B2', vehicle: { type: 'BUS' }, agencies: [{ name: 'Fixture Bus Operator' }] }, stopDetails: { departureStop: { name: 'Interchange Station' }, arrivalStop: { name: 'First Stop' } } } },
            { travelMode: 'TRANSIT', duration: 'PT20M', transitDetails: { stopCount: 2, transitLine: { nameShort: 'M1', vehicle: { type: 'SUBWAY' }, agencies: [{ name: 'Fixture Metro Operator' }] }, stopDetails: { departureStop: { name: 'First Stop' }, arrivalStop: { name: 'Last Stop' } } } },
          ] }],
        };
        if (includeTransitFare) {
          route.travelAdvisory = { transitFare: { units: String(from.lat > to.lat ? 900 : 1250), nanos: 0, currencyCode: 'INR' } };
        }
        return response({ routes: [route] });
      }
      if (body.travelMode === 'WALK') return response({ routes: [{ duration: 'PT12M', distanceMeters: 900 }] });
      return response({ routes: [{ duration: 'PT30M', distanceMeters: 22000 }] });
    }
    if (url.hostname === 'router.project-osrm.org') {
      calls.osrm += 1;
      const path = url.pathname.split('/').pop().split(';');
      const [lonA, latA] = path[0].split(',').map(Number);
      const [lonB, latB] = path[1].split(',').map(Number);
      const distance = haversineKm({ lat: latA, lon: lonA }, { lat: latB, lon: lonB });
      return response({ code: 'Ok', routes: [{ distance: distance * 1350, duration: distance * 100 }] });
    }
    if (url.hostname === 'api.duffel.com') {
      calls.duffel += 1;
      throw new Error('Duffel must not be called in the domestic-only phase without credentials.');
    }
    throw new Error(`Unexpected mocked transport request: ${url.hostname}${url.pathname}`);
  };
  t.after(() => {
    global.fetch = previousFetch;
    for (const [key, value] of Object.entries(env)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    research._testOnly.resetCache();
    transportation._testOnly.clearRateCache();
  });

  const cases = [
    { destination: 'Goa, India', first: 'Baga Beach', coords: [15.56, 73.75] },
    { destination: 'Coorg, India', first: 'Abbey Falls', coords: [12.45, 75.74] },
    { destination: 'Bengaluru, India', first: 'Lalbagh Botanical Garden', coords: [12.95, 77.59] },
  ];
  for (const entry of cases) {
    research._testOnly.resetCache();
    const plan = await transportation.generateTransportationPlan(makeTrip({
      destination: entry.destination,
      first: entry.first,
      firstCoords: entry.coords,
      last: 'Return stop',
      lastCoords: [entry.coords[0] + 0.01, entry.coords[1] + 0.01],
      travelers: 3,
      budget: 20000,
    }));
    assert.equal(plan.status, 'ready', `${entry.destination} has outbound and return routes`);
    for (const options of [plan.outboundOptions, plan.returnOptions]) {
      assert.ok(options.some((option) => option.mode === 'transit'));
      assert.ok(options.some((option) => option.mode === 'car'));
      assert.ok(options.some((option) => option.mode === 'taxi'));
      assert.equal(options.some((option) => option.mode === 'flight'), false);
      const transit = options.find((option) => option.mode === 'transit');
      assert.equal(transit.fareStatus, 'provider');
      assert.equal(transit.farePerPersonINR, options === plan.outboundOptions ? 900 : 1250);
      assert.equal(transit.groupFareINR, transit.farePerPersonINR * 3);
      assert.match(transit.fareSource, /Fare returned by Google Routes API/);
      assert.match(transit.legs.map((leg) => leg.mode).join(' '), /train.*bus.*metro/i);
      const car = options.find((option) => option.mode === 'car');
      assert.ok(car.legs[0].distanceKm > 0);
      assert.ok(car.durationMinutes > 0);
      assert.match(car.source, /OSRM/);
      assert.equal(car.farePerPersonINR, null, 'road distance alone must not create a guessed vehicle cost');
    }
  }
  research._testOnly.resetCache();
  const shortTrip = await transportation.generateTransportationPlan(makeTrip({
    destination: 'Hyderabad, India',
    first: 'Nearby stop',
    firstCoords: [17.386, 78.487],
    last: 'Nearby return stop',
    lastCoords: [17.386, 78.487],
  }));
  assert.ok(shortTrip.outboundOptions.some((option) => option.mode === 'walking'));
  assert.ok(calls.google.some((call) => call.mode === 'TRANSIT'));
  assert.ok(calls.google.some((call) => call.mode === 'WALK'));
  assert.ok(calls.google.some((call) => call.mode === 'DRIVE'));
  assert.ok(calls.google.every((call) => call.headers['X-Goog-Api-Key'] === 'test-key'));
  assert.ok(calls.osrm > 0, 'OSRM road routes were queried');
  assert.equal(calls.duffel, 0, 'no Duffel API calls are made while flight search is disabled');

  research._testOnly.resetCache();
  const foreignTrip = makeTrip({ destination: 'Rome, Italy', first: 'Colosseum', firstCoords: [41.89, 12.49] });
  await assert.rejects(
    transportation.generateTransportationPlan(foreignTrip),
    /domestic trips within India only/i,
  );
  assert.equal(calls.duffel, 0);
});

test('missing Google key leaves OSRM road routes available and does not issue Google or Duffel requests', async (t) => {
  const previousFetch = global.fetch;
  const env = {
    OSM_NOMINATIM_MIN_INTERVAL_MS: process.env.OSM_NOMINATIM_MIN_INTERVAL_MS,
    DUFFEL_ACCESS_TOKEN: process.env.DUFFEL_ACCESS_TOKEN,
    GOOGLE_MAPS_API_KEY: process.env.GOOGLE_MAPS_API_KEY,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    TRANSPORT_ENABLE_INTERNATIONAL_FLIGHTS: process.env.TRANSPORT_ENABLE_INTERNATIONAL_FLIGHTS,
  };
  const hosts = [];
  process.env.OSM_NOMINATIM_MIN_INTERVAL_MS = '0';
  delete process.env.DUFFEL_ACCESS_TOKEN;
  delete process.env.GOOGLE_MAPS_API_KEY;
  delete process.env.GEMINI_API_KEY;
  process.env.TRANSPORT_ENABLE_INTERNATIONAL_FLIGHTS = 'false';
  research._testOnly.resetCache();
  global.fetch = async (input) => {
    const url = new URL(String(input));
    hosts.push(url.hostname);
    if (url.hostname === 'nominatim.openstreetmap.org') {
      const isCoorg = url.searchParams.get('q').toLowerCase().includes('coorg');
      return response([{ lat: isCoorg ? '12.3375' : '17.385', lon: isCoorg ? '75.8069' : '78.4867', display_name: 'India', address: { country_code: 'in', country: 'India' } }]);
    }
    if (url.hostname === 'router.project-osrm.org') return response({ code: 'Ok', routes: [{ distance: 500000, duration: 30000 }] });
    throw new Error(`Unexpected mocked request: ${url.hostname}`);
  };
  t.after(() => {
    global.fetch = previousFetch;
    for (const [key, value] of Object.entries(env)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    research._testOnly.resetCache();
  });
  const plan = await transportation.generateTransportationPlan(makeTrip({
    destination: 'Coorg, India', first: 'Abbey Falls', firstCoords: [12.45, 75.74],
  }));
  assert.equal(plan.status, 'ready');
  for (const options of [plan.outboundOptions, plan.returnOptions]) {
    assert.ok(options.some((option) => option.mode === 'car'));
    assert.ok(options.some((option) => option.mode === 'taxi'));
    assert.equal(options.some((option) => option.mode === 'transit'), false);
    assert.equal(options.some((option) => option.mode === 'flight'), false);
    const car = options.find((option) => option.mode === 'car');
    assert.equal(car.legs[0].distanceKm, 500);
    assert.equal(car.farePerPersonINR, null);
    assert.equal(car.fareStatus, 'unavailable');
  }
  assert.match(plan.notes.join(' '), /GOOGLE_MAPS_API_KEY/i);
  assert.equal(hosts.includes('routes.googleapis.com'), false);
  assert.equal(hosts.includes('api.duffel.com'), false);
});

test('Google Routes errors are non-fatal and OSRM keeps road routes available', async (t) => {
  const previousFetch = global.fetch;
  const env = {
    OSM_NOMINATIM_MIN_INTERVAL_MS: process.env.OSM_NOMINATIM_MIN_INTERVAL_MS,
    DUFFEL_ACCESS_TOKEN: process.env.DUFFEL_ACCESS_TOKEN,
    GOOGLE_MAPS_API_KEY: process.env.GOOGLE_MAPS_API_KEY,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    TRANSPORT_ENABLE_INTERNATIONAL_FLIGHTS: process.env.TRANSPORT_ENABLE_INTERNATIONAL_FLIGHTS,
  };
  const hosts = [];
  process.env.OSM_NOMINATIM_MIN_INTERVAL_MS = '0';
  delete process.env.DUFFEL_ACCESS_TOKEN;
  process.env.GOOGLE_MAPS_API_KEY = 'invalid-test-key';
  delete process.env.GEMINI_API_KEY;
  process.env.TRANSPORT_ENABLE_INTERNATIONAL_FLIGHTS = 'false';
  research._testOnly.resetCache();
  global.fetch = async (input) => {
    const url = new URL(String(input));
    hosts.push(url.hostname);
    if (url.hostname === 'nominatim.openstreetmap.org') {
      const isGoa = url.searchParams.get('q').toLowerCase().includes('goa');
      return response([{ lat: isGoa ? '15.2993' : '17.385', lon: isGoa ? '74.124' : '78.4867', display_name: 'India', address: { country_code: 'in', country: 'India' } }]);
    }
    if (url.hostname === 'routes.googleapis.com') return response({ error: { message: 'API key rejected' } }, 403);
    if (url.hostname === 'router.project-osrm.org') return response({ code: 'Ok', routes: [{ distance: 700000, duration: 40000 }] });
    throw new Error(`Unexpected mocked request: ${url.hostname}`);
  };
  t.after(() => {
    global.fetch = previousFetch;
    for (const [key, value] of Object.entries(env)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    research._testOnly.resetCache();
  });
  const plan = await transportation.generateTransportationPlan(makeTrip({
    destination: 'Goa, India', first: 'Baga Beach', firstCoords: [15.56, 73.75],
  }));
  assert.equal(plan.status, 'ready');
  assert.ok(plan.outboundOptions.some((option) => option.mode === 'car'));
  assert.ok(plan.returnOptions.some((option) => option.mode === 'taxi'));
  assert.equal([...plan.outboundOptions, ...plan.returnOptions].some((option) => option.mode === 'transit'), false);
  assert.match(plan.notes.join(' '), /Google Routes (transit|drive) lookup failed/i);
  assert.ok(hosts.filter((host) => host === 'routes.googleapis.com').length >= 4);
});

test('transit routes without Google fare data explicitly remain unpriced', async (t) => {
  const previousFetch = global.fetch;
  const env = {
    OSM_NOMINATIM_MIN_INTERVAL_MS: process.env.OSM_NOMINATIM_MIN_INTERVAL_MS,
    DUFFEL_ACCESS_TOKEN: process.env.DUFFEL_ACCESS_TOKEN,
    GOOGLE_MAPS_API_KEY: process.env.GOOGLE_MAPS_API_KEY,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    TRANSPORT_ENABLE_INTERNATIONAL_FLIGHTS: process.env.TRANSPORT_ENABLE_INTERNATIONAL_FLIGHTS,
  };
  process.env.OSM_NOMINATIM_MIN_INTERVAL_MS = '0';
  delete process.env.DUFFEL_ACCESS_TOKEN;
  process.env.GOOGLE_MAPS_API_KEY = 'test-key';
  delete process.env.GEMINI_API_KEY;
  process.env.TRANSPORT_ENABLE_INTERNATIONAL_FLIGHTS = 'false';
  research._testOnly.resetCache();
  global.fetch = async (input, options = {}) => {
    const url = new URL(String(input));
    if (url.hostname === 'nominatim.openstreetmap.org') {
      const isBengaluru = url.searchParams.get('q').toLowerCase().includes('bengaluru');
      return response([{ lat: isBengaluru ? '12.9716' : '17.385', lon: isBengaluru ? '77.5946' : '78.4867', display_name: 'India', address: { country_code: 'in', country: 'India' } }]);
    }
    if (url.hostname === 'routes.googleapis.com') {
      const mode = JSON.parse(options.body).travelMode;
      if (mode === 'TRANSIT') return response({ routes: [{ duration: 'PT3H', distanceMeters: 200000, legs: [{ steps: [{ travelMode: 'TRANSIT', duration: 'PT3H', transitDetails: { stopCount: 4, transitLine: { nameShort: 'Provider route', vehicle: { type: 'BUS' }, agencies: [{ name: 'Provider-supplied operator' }] }, stopDetails: { departureStop: { name: 'A' }, arrivalStop: { name: 'B' } } } }] }] }] });
      return response({ routes: [{ duration: 'PT2H', distanceMeters: 180000 }] });
    }
    if (url.hostname === 'router.project-osrm.org') return response({ code: 'Ok', routes: [{ distance: 190000, duration: 7000 }] });
    throw new Error(`Unexpected mocked request: ${url.hostname}`);
  };
  t.after(() => {
    global.fetch = previousFetch;
    for (const [key, value] of Object.entries(env)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    research._testOnly.resetCache();
  });
  const plan = await transportation.generateTransportationPlan(makeTrip({
    destination: 'Bengaluru, India', first: 'Lalbagh', firstCoords: [12.95, 77.59],
  }));
  const transit = plan.outboundOptions.find((option) => option.mode === 'transit');
  assert.ok(transit);
  assert.equal(transit.fareStatus, 'unavailable');
  assert.equal(transit.fareAmount, null);
  assert.equal(transit.farePerPersonINR, null);
  assert.equal(transit.groupFareINR, null);
  assert.equal(transit.fareRangeMinINR, undefined);
  assert.equal(transit.fareRangeMaxINR, undefined);
  assert.match(transit.fareSource, /no complete transit fare/i);
});

test('optional fare estimation is shown as a separate labelled range', async (t) => {
  const previousFetch = global.fetch;
  const env = {
    OSM_NOMINATIM_MIN_INTERVAL_MS: process.env.OSM_NOMINATIM_MIN_INTERVAL_MS,
    DUFFEL_ACCESS_TOKEN: process.env.DUFFEL_ACCESS_TOKEN,
    GOOGLE_MAPS_API_KEY: process.env.GOOGLE_MAPS_API_KEY,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    TRANSPORT_ENABLE_INTERNATIONAL_FLIGHTS: process.env.TRANSPORT_ENABLE_INTERNATIONAL_FLIGHTS,
  };
  process.env.OSM_NOMINATIM_MIN_INTERVAL_MS = '0';
  delete process.env.DUFFEL_ACCESS_TOKEN;
  process.env.GOOGLE_MAPS_API_KEY = 'test-key';
  process.env.GEMINI_API_KEY = 'test-gemini-key';
  process.env.TRANSPORT_ENABLE_INTERNATIONAL_FLIGHTS = 'false';
  research._testOnly.resetCache();
  global.fetch = async (input, options = {}) => {
    const url = new URL(String(input));
    if (url.hostname === 'nominatim.openstreetmap.org') {
      const isGoa = url.searchParams.get('q').toLowerCase().includes('goa');
      return response([{ lat: isGoa ? '15.2993' : '17.385', lon: isGoa ? '74.124' : '78.4867', display_name: 'India', address: { country_code: 'in', country: 'India' } }]);
    }
    if (url.hostname === 'routes.googleapis.com') {
      const mode = JSON.parse(options.body).travelMode;
      if (mode === 'TRANSIT') return response({ routes: [{ duration: 'PT3H', distanceMeters: 200000, legs: [{ steps: [{ travelMode: 'TRANSIT', duration: 'PT3H', transitDetails: { stopCount: 4, transitLine: { nameShort: 'Provider route', vehicle: { type: 'BUS' }, agencies: [{ name: 'Provider-supplied operator' }] }, stopDetails: { departureStop: { name: 'A' }, arrivalStop: { name: 'B' } } } }] }] }] });
      return response({ routes: [{ duration: 'PT2H', distanceMeters: 180000 }] });
    }
    if (url.hostname === 'router.project-osrm.org') return response({ code: 'Ok', routes: [{ distance: 190000, duration: 7000 }] });
    if (url.hostname === 'generativelanguage.googleapis.com') {
      const prompt = JSON.parse(options.body).contents[0].parts[0].text;
      const context = JSON.parse(prompt.slice(prompt.lastIndexOf('\n\n') + 2));
      const estimates = context.routes.map((route) => ({ optionId: route.id, minINR: 100, maxINR: 300 }));
      return response({ candidates: [{ content: { parts: [{ text: JSON.stringify({ estimates }) }] } }] });
    }
    throw new Error(`Unexpected mocked request: ${url.hostname}`);
  };
  t.after(() => {
    global.fetch = previousFetch;
    for (const [key, value] of Object.entries(env)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    research._testOnly.resetCache();
  });
  const plan = await transportation.generateTransportationPlan(makeTrip({
    destination: 'Goa, India', first: 'Baga Beach', firstCoords: [15.56, 73.75],
  }));
  const transit = plan.outboundOptions.find((option) => option.mode === 'transit');
  assert.ok(transit);
  assert.equal(transit.fareStatus, 'estimated');
  assert.equal(transit.fareRangeMinINR, 100);
  assert.equal(transit.fareRangeMaxINR, 300);
  assert.equal(transit.farePerPersonINR, 300);
  assert.match(transit.fareSource, /not a live or verified fare/i);
});

test('saved transportation selections are included in trip JSON for refresh and group visibility', () => {
  const trip = new Trip({
    transportationPlan: {
      status: 'ready',
      origin: 'Hyderabad',
      firstLocation: 'Colosseum, Rome',
      outboundOptions: [
        { id: 'outbound-1', mode: 'flight', modeLabel: 'Flight' },
        { id: 'outbound-2', mode: 'transit', modeLabel: 'Train', fareStatus: 'provider', farePerPersonINR: 850 },
      ],
      selectedOutboundOptionId: 'outbound-1',
    },
  });
  const stored = trip.toJSON().transportationPlan;
  assert.equal(stored.selectedOutboundOptionId, 'outbound-1');
  assert.equal(stored.outboundOptions[0].id, 'outbound-1');
  assert.equal(stored.outboundOptions[1].fareStatus, 'provider');
  const validation = trip.validateSync();
  assert.equal(validation?.errors['transportationPlan.outboundOptions.1.fareStatus'], undefined);
});

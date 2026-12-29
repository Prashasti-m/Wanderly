const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const Trip = require('../models/Trip');
const transportation = require('../services/transportationService');
const research = require('../services/itineraryResearchService');
const stationLookup = require('../services/transport/stationLookupService');
const trainProvider = require('../services/transport/trainProvider');
const busProvider = require('../services/transport/busProvider');

function resetAllCaches() {
  research._testOnly.resetCache();
  stationLookup._testOnly.resetCache();
  trainProvider._testOnly.clearCache();
  busProvider._testOnly.clearCache();
}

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

test('Hyderabad to Goa, Coorg, Bengaluru, and Chennai integrates RailCore trains, Reclaim City GTFS buses, OSRM road highways, and Google tolls without Duffel', async (t) => {
  const previousFetch = global.fetch;
  const env = {
    OSM_NOMINATIM_MIN_INTERVAL_MS: process.env.OSM_NOMINATIM_MIN_INTERVAL_MS,
    DUFFEL_ACCESS_TOKEN: process.env.DUFFEL_ACCESS_TOKEN,
    GOOGLE_MAPS_API_KEY: process.env.GOOGLE_MAPS_API_KEY,
    RAILCORE_API_KEY: process.env.RAILCORE_API_KEY,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    TRANSPORT_ENABLE_INTERNATIONAL_FLIGHTS: process.env.TRANSPORT_ENABLE_INTERNATIONAL_FLIGHTS,
  };
  const calls = { google: [], duffel: 0, osrm: 0, railcore: 0, reclaim: 0 };
  process.env.OSM_NOMINATIM_MIN_INTERVAL_MS = '0';
  delete process.env.DUFFEL_ACCESS_TOKEN;
  delete process.env.GEMINI_API_KEY;
  process.env.GOOGLE_MAPS_API_KEY = 'test-google-key';
  process.env.RAILCORE_API_KEY = 'test-railcore-key';
  process.env.TRANSPORT_ENABLE_INTERNATIONAL_FLIGHTS = 'false';
  resetAllCaches();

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
        : query.includes('chennai')
        ? { lat: '13.0827', lon: '80.2707', name: 'Chennai' }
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

    if (url.hostname.includes('overpass')) {
      const bodyStr = String(options.body || '');
      if (bodyStr.includes('17.385')) {
        return response({ elements: [{ type: 'node', lat: 17.4344, lon: 78.5013, tags: { name: 'Secunderabad Junction', ref: 'SC', railway: 'station' } }] });
      }
      if (bodyStr.includes('15.56') || bodyStr.includes('15.2993')) {
        return response({ elements: [{ type: 'node', lat: 15.272, lon: 73.958, tags: { name: 'Madgaon Junction', ref: 'MAO', railway: 'station' } }] });
      }
      if (bodyStr.includes('12.45') || bodyStr.includes('12.3375')) {
        // Coorg itself has no rail station; Mysuru Jn (~105 km) is the nearest railway hub
        return response({ elements: [{ type: 'node', lat: 12.3131, lon: 76.6448, tags: { name: 'Mysuru Junction', ref: 'MYS', railway: 'station' } }] });
      }
      if (bodyStr.includes('12.95') || bodyStr.includes('12.9716')) {
        return response({ elements: [{ type: 'node', lat: 12.9781, lon: 77.5697, tags: { name: 'KSR Bengaluru City Junction', ref: 'SBC', railway: 'station' } }] });
      }
      return response({ elements: [{ type: 'node', lat: 13.0822, lon: 80.2755, tags: { name: 'MGR Chennai Central', ref: 'MAS', railway: 'station' } }] });
    }

    if (url.hostname === 'ir.railcore.tech') {
      calls.railcore += 1;
      if (url.pathname.includes('/stations/search')) {
        const q = (url.searchParams.get('q') || '').toLowerCase();
        if (q.includes('hyderabad')) return response({ data: [{ code: 'SC', name: 'Secunderabad Jn', lat: 17.4344, lon: 78.5013 }] });
        if (q.includes('goa')) return response({ data: [{ code: 'MAO', name: 'Madgaon Jn', lat: 15.272, lon: 73.958 }] });
        if (q.includes('bengaluru')) return response({ data: [{ code: 'SBC', name: 'KSR Bengaluru', lat: 12.9781, lon: 77.5697 }] });
        if (q.includes('chennai')) return response({ data: [{ code: 'MAS', name: 'MGR Chennai Central', lat: 13.0822, lon: 80.2755 }] });
        return response({ data: [] });
      }
      if (url.pathname.includes('/routes/trains')) {
        const from = url.searchParams.get('from');
        const to = url.searchParams.get('to');
        return response({
          data: [{
            trainNumber: to === 'MAO' || from === 'MAO' ? '17039' : to === 'MAS' || from === 'MAS' ? '12604' : '12785',
            trainName: to === 'MAO' || from === 'MAO' ? 'Vasco Express' : to === 'MAS' || from === 'MAS' ? 'Hyderabad Chennai SF Express' : 'Kacheguda Mysuru SF Express',
            fromStationCode: from,
            toStationCode: to,
            fromStationName: from,
            toStationName: to,
            departureTime: '17:00',
            arrivalTime: '06:30',
            duration: '13h 30m',
            distanceKm: 620,
          }],
        });
      }
      if (url.pathname.includes('/fares/search')) {
        return response({
          data: [
            { trainNumber: '17039', classes: [{ classCode: '3A', fare: 1120 }] },
            { trainNumber: '12604', classes: [{ classCode: '3A', fare: 980 }] },
            { trainNumber: '12785', classes: [{ classCode: '3A', fare: 1050 }] },
          ],
        });
      }
    }

    if (url.hostname === 'api.reclaim.city') {
      calls.reclaim += 1;
      if (url.pathname.endsWith('/systems')) {
        const lat = Number(url.searchParams.get('lat'));
        const id = lat > 16 ? 'hyderabad' : 'bengaluru';
        return response({ systems: [{ id, name: id === 'hyderabad' ? 'Hyderabad TGSRTC' : 'Bengaluru BMTC', live_buses: false }] });
      }
      if (url.pathname.endsWith('/stops')) {
        const lat = Number(url.searchParams.get('lat'));
        return response({ stops: [{ name: lat > 16 ? 'MGBS Bus Terminal' : 'Majestic Bus Stand', dist_m: 1400 }] });
      }
      if (url.pathname.endsWith('/plan')) {
        const sys = url.searchParams.get('system');
        if (sys === 'hyderabad') {
          return response({
            options: [{
              leave: '08:15',
              arrive: '09:05',
              total_min: 50,
              changes: 0,
              legs: [{
                role: 'ride',
                bus: '49M',
                towards: 'Mehdipatnam',
                board: 'MGBS Bus Terminal',
                alight: 'Central Bus Stand',
                board_at: '08:15',
                arrive_at: '09:05',
                stops: 11,
              }],
            }],
          });
        }
        return response({ options: [] });
      }
    }

    if (url.hostname === 'routes.googleapis.com') {
      const body = JSON.parse(options.body);
      calls.google.push({ mode: body.travelMode, body, headers: options.headers });
      if (body.travelMode === 'DRIVE') {
        return response({
          routes: [{
            duration: '36000s',
            distanceMeters: 575000,
            description: 'NH44',
            travelAdvisory: { tollInfo: { estimatedPrice: [{ currencyCode: 'INR', units: '840', nanos: 0 }] } },
          }],
        });
      }
      if (body.travelMode === 'WALK') return response({ routes: [{ duration: '720s', distanceMeters: 900 }] });
      return response({ routes: [{ duration: 'PT9H', distanceMeters: 600000 }] });
    }

    if (url.hostname === 'router.project-osrm.org') {
      calls.osrm += 1;
      const pathPart = url.pathname.split('/').pop().split(';');
      const [lonA, latA] = pathPart[0].split(',').map(Number);
      const [lonB, latB] = pathPart[1].split(',').map(Number);
      const distance = haversineKm({ lat: latA, lon: lonA }, { lat: latB, lon: lonB });
      return response({
        code: 'Ok',
        routes: [{
          distance: Math.max(1200, distance * 1250),
          duration: Math.max(300, distance * 95),
          geometry: { type: 'LineString', coordinates: [[lonA, latA], [(lonA + lonB) / 2, (latA + latB) / 2], [lonB, latB]] },
          legs: [{ steps: [{ ref: 'NH44', name: 'Bangalore-Hyderabad Highway' }, { ref: 'NH275', name: 'Mysore Road' }] }],
        }],
      });
    }

    if (url.hostname === 'api.duffel.com') {
      calls.duffel += 1;
      throw new Error('Duffel must not be called in domestic mode without credentials.');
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
    { destination: 'Goa, India', first: 'Baga Beach', coords: [15.56, 73.75], expectTransferStation: false },
    { destination: 'Coorg, India', first: 'Abbey Falls', coords: [12.45, 75.74], expectTransferStation: true },
    { destination: 'Bengaluru, India', first: 'Lalbagh Botanical Garden', coords: [12.95, 77.59], expectTransferStation: false },
    { destination: 'Chennai, India', first: 'Marina Beach', coords: [13.05, 80.28], expectTransferStation: false },
  ];

  for (const entry of cases) {
    research._testOnly.resetCache();
    const plan = await transportation.generateTransportationPlan(makeTrip({
      destination: entry.destination,
      first: entry.first,
      firstCoords: entry.coords,
      last: 'Return stop',
      lastCoords: [entry.coords[0] + 0.01, entry.coords[1] + 0.01],
      travelers: 4,
      budget: 20000,
    }));
    assert.equal(plan.status, 'ready', `${entry.destination} plan is ready`);
    assert.equal(calls.duffel, 0);

    for (const options of [plan.outboundOptions, plan.returnOptions]) {
      const car = options.find((o) => o.mode === 'car');
      assert.ok(car, `${entry.destination} includes Private Vehicle route`);
      assert.ok(car.legs[0].distanceKm > 0);
      assert.ok(car.durationMinutes > 0);
      assert.ok(car.highways.includes('NH44'));
      assert.ok(Array.isArray(car.routeGeometry) && car.routeGeometry.length >= 2);
      assert.equal(car.fareStatus, 'estimated');
      assert.ok(car.vehicleCostDetails);
      assert.equal(car.vehicleCostDetails.tollChargesINR, 840);
      assert.equal(car.vehicleCostDetails.tollStatus, 'provider');
      assert.equal(car.vehicleCostDetails.passengers, 4);
      assert.equal(
        car.vehicleCostDetails.perPersonCostINR,
        Math.round((car.vehicleCostDetails.fuelCostINR + 840) / 4)
      );

      const train = options.find((o) => o.mode === 'train');
      assert.ok(train, `${entry.destination} includes RailCore train schedule`);
      assert.ok(train.trainNumber);
      assert.ok(train.departureAt);
      assert.ok(train.arrivalAt);
      assert.match(train.source, /RailCore/i);
      const hasTransferLeg = train.legs.some((leg) => /transfer/i.test(leg.mode));
      if (entry.expectTransferStation) {
        assert.ok(hasTransferLeg, 'Coorg attaches station transfer leg from Mysuru');
      }
      if (hasTransferLeg) {
        assert.equal(train.fareStatus, 'partial', 'station road transfer keeps combined ticket partial until transfer cost is known');
      } else {
        assert.equal(train.fareStatus, 'provider');
        assert.ok(train.farePerPersonINR > 0);
      }
    }
  }

  assert.ok(calls.railcore > 0, 'RailCore station/route/fare endpoints were called');
  assert.ok(calls.reclaim > 0, 'Reclaim City GTFS endpoints were checked');
  assert.ok(calls.google.some((c) => c.mode === 'DRIVE'), 'Google Routes DRIVE requested tolls');

  research._testOnly.resetCache();
  const foreignTrip = makeTrip({ destination: 'Rome, Italy', first: 'Colosseum', firstCoords: [41.89, 12.49] });
  await assert.rejects(
    transportation.generateTransportationPlan(foreignTrip),
    /domestic trips within India only/i
  );
});

test('missing API keys leave OSRM private vehicle route available with explicit unavailable tolls and zero key requests', async (t) => {
  const previousFetch = global.fetch;
  const env = {
    OSM_NOMINATIM_MIN_INTERVAL_MS: process.env.OSM_NOMINATIM_MIN_INTERVAL_MS,
    DUFFEL_ACCESS_TOKEN: process.env.DUFFEL_ACCESS_TOKEN,
    GOOGLE_MAPS_API_KEY: process.env.GOOGLE_MAPS_API_KEY,
    RAILCORE_API_KEY: process.env.RAILCORE_API_KEY,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    TRANSPORT_ENABLE_INTERNATIONAL_FLIGHTS: process.env.TRANSPORT_ENABLE_INTERNATIONAL_FLIGHTS,
  };
  const hosts = [];
  process.env.OSM_NOMINATIM_MIN_INTERVAL_MS = '0';
  delete process.env.DUFFEL_ACCESS_TOKEN;
  delete process.env.GOOGLE_MAPS_API_KEY;
  delete process.env.RAILCORE_API_KEY;
  delete process.env.GEMINI_API_KEY;
  process.env.TRANSPORT_ENABLE_INTERNATIONAL_FLIGHTS = 'false';
  resetAllCaches();

  global.fetch = async (input) => {
    const url = new URL(String(input));
    hosts.push(url.hostname);
    if (url.hostname === 'nominatim.openstreetmap.org') {
      const isCoorg = url.searchParams.get('q').toLowerCase().includes('coorg');
      return response([{ lat: isCoorg ? '12.3375' : '17.385', lon: isCoorg ? '75.8069' : '78.4867', display_name: 'India', address: { country_code: 'in', country: 'India' } }]);
    }
    if (url.hostname.includes('overpass')) return response({ elements: [] });
    if (url.hostname === 'api.reclaim.city') return response({ systems: [], stops: [], options: [] });
    if (url.hostname === 'router.project-osrm.org') {
      return response({
        code: 'Ok',
        routes: [{
          distance: 500000,
          duration: 30000,
          geometry: { type: 'LineString', coordinates: [[78.4867, 17.385], [75.74, 12.45]] },
          legs: [{ steps: [{ ref: 'NH44', name: 'NH 44' }] }],
        }],
      });
    }
    throw new Error(`Unexpected mocked request: ${url.hostname}`);
  };
  t.after(() => {
    global.fetch = previousFetch;
    for (const [key, value] of Object.entries(env)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    resetAllCaches();
  });

  const plan = await transportation.generateTransportationPlan(makeTrip({
    destination: 'Coorg, India', first: 'Abbey Falls', firstCoords: [12.45, 75.74], travelers: 2,
  }));
  assert.equal(plan.status, 'ready');
  for (const options of [plan.outboundOptions, plan.returnOptions]) {
    const car = options.find((o) => o.mode === 'car');
    assert.ok(car);
    assert.equal(car.legs[0].distanceKm, 500);
    assert.equal(car.fareStatus, 'estimated');
    assert.equal(car.vehicleCostDetails.tollChargesINR, null);
    assert.equal(car.vehicleCostDetails.tollStatus, 'unavailable');
    assert.match(car.vehicleCostDetails.tollSourceLabel, /Toll charges not available/i);
    assert.equal(car.vehicleCostDetails.fuelRequired, Number((500 / 16).toFixed(2)));
    assert.equal(car.farePerPersonINR, Math.round(car.vehicleCostDetails.fuelCostINR / 2));
  }
  assert.match(plan.notes.join(' '), /No suitable train options found|Unable to find nearby railway stations/i);
  assert.doesNotMatch(plan.notes.join(' '), /RAILCORE_API_KEY|GOOGLE_MAPS_API_KEY|Loko API|OSRM/i);
  assert.equal(hosts.includes('routes.googleapis.com'), false);
  assert.equal(hosts.includes('ir.railcore.tech'), false);
  assert.equal(hosts.includes('api.duffel.com'), false);
});

test('provider HTTP failures are non-fatal and OSRM keeps road routes available', async (t) => {
  const previousFetch = global.fetch;
  const env = {
    OSM_NOMINATIM_MIN_INTERVAL_MS: process.env.OSM_NOMINATIM_MIN_INTERVAL_MS,
    DUFFEL_ACCESS_TOKEN: process.env.DUFFEL_ACCESS_TOKEN,
    GOOGLE_MAPS_API_KEY: process.env.GOOGLE_MAPS_API_KEY,
    RAILCORE_API_KEY: process.env.RAILCORE_API_KEY,
    TRANSPORT_ENABLE_INTERNATIONAL_FLIGHTS: process.env.TRANSPORT_ENABLE_INTERNATIONAL_FLIGHTS,
  };
  process.env.OSM_NOMINATIM_MIN_INTERVAL_MS = '0';
  delete process.env.DUFFEL_ACCESS_TOKEN;
  process.env.GOOGLE_MAPS_API_KEY = 'invalid-google-key';
  process.env.RAILCORE_API_KEY = 'invalid-railcore-key';
  process.env.TRANSPORT_ENABLE_INTERNATIONAL_FLIGHTS = 'false';
  resetAllCaches();

  global.fetch = async (input) => {
    const url = new URL(String(input));
    if (url.hostname === 'nominatim.openstreetmap.org') {
      const isGoa = url.searchParams.get('q').toLowerCase().includes('goa');
      return response([{ lat: isGoa ? '15.2993' : '17.385', lon: isGoa ? '74.124' : '78.4867', display_name: 'India', address: { country_code: 'in', country: 'India' } }]);
    }
    if (url.hostname.includes('overpass')) return response({ elements: [{ type: 'node', lat: 17.43, lon: 78.5, tags: { name: 'SC', ref: 'SC', railway: 'station' } }] });
    if (url.hostname === 'routes.googleapis.com') return response({ error: { message: 'API key rejected' } }, 403);
    if (url.hostname === 'ir.railcore.tech') return response({ error: 'Upstream rail gateway down' }, 502);
    if (url.hostname === 'api.reclaim.city') return response({ error: 'GTFS timeout' }, 500);
    if (url.hostname === 'router.project-osrm.org') {
      return response({ code: 'Ok', routes: [{ distance: 700000, duration: 40000, legs: [{ steps: [{ ref: 'NH65' }] }] }] });
    }
    throw new Error(`Unexpected mocked request: ${url.hostname}`);
  };
  t.after(() => {
    global.fetch = previousFetch;
    for (const [key, value] of Object.entries(env)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    resetAllCaches();
  });

  const plan = await transportation.generateTransportationPlan(makeTrip({
    destination: 'Goa, India', first: 'Baga Beach', firstCoords: [15.56, 73.75],
  }));
  assert.equal(plan.status, 'ready');
  assert.ok(plan.outboundOptions.some((o) => o.mode === 'car'));
  assert.ok(plan.returnOptions.some((o) => o.mode === 'car'));
  assert.match(plan.notes.join(' '), /No suitable train options found|No suitable bus options found/i);
  assert.doesNotMatch(plan.notes.join(' '), /Google Routes drive lookup failed|API key|502|500|RAILCORE|GTFS/i);
});

test('Reclaim City GTFS bus routes distinguish estimated RTC slab fares from unavailable unknown-operator fares', async (t) => {
  const previousFetch = global.fetch;
  const env = {
    OSM_NOMINATIM_MIN_INTERVAL_MS: process.env.OSM_NOMINATIM_MIN_INTERVAL_MS,
    DUFFEL_ACCESS_TOKEN: process.env.DUFFEL_ACCESS_TOKEN,
    GOOGLE_MAPS_API_KEY: process.env.GOOGLE_MAPS_API_KEY,
    RAILCORE_API_KEY: process.env.RAILCORE_API_KEY,
    TRANSPORT_ENABLE_INTERNATIONAL_FLIGHTS: process.env.TRANSPORT_ENABLE_INTERNATIONAL_FLIGHTS,
  };
  process.env.OSM_NOMINATIM_MIN_INTERVAL_MS = '0';
  delete process.env.DUFFEL_ACCESS_TOKEN;
  delete process.env.GOOGLE_MAPS_API_KEY;
  delete process.env.RAILCORE_API_KEY;
  process.env.TRANSPORT_ENABLE_INTERNATIONAL_FLIGHTS = 'false';
  resetAllCaches();

  let systemMode = 'hyderabad';
  global.fetch = async (input) => {
    const url = new URL(String(input));
    if (url.hostname === 'nominatim.openstreetmap.org') {
      return response([{ lat: '17.385', lon: '78.4867', display_name: 'Hyderabad, India', address: { country_code: 'in', country: 'India' } }]);
    }
    if (url.hostname.includes('overpass')) return response({ elements: [] });
    if (url.hostname === 'api.reclaim.city') {
      if (url.pathname.endsWith('/systems')) {
        return response({
          systems: [
            systemMode === 'hyderabad'
              ? { id: 'hyderabad', name: 'Hyderabad TGSRTC', live_buses: false }
              : { id: 'custom-unpriced', name: 'Unmapped Municipal Bus', live_buses: false },
          ],
        });
      }
      if (url.pathname.endsWith('/stops')) return response({ stops: [{ name: 'Secunderabad Bus Stop', dist_m: 300 }] });
      if (url.pathname.endsWith('/plan')) {
        return response({
          options: [{
            leave: '09:00',
            arrive: '09:42',
            total_min: 42,
            changes: 0,
            legs: [{
              role: 'ride',
              bus: '10H',
              towards: 'Charminar',
              board: 'Secunderabad Bus Stop',
              alight: 'Charminar Bus Stand',
              board_at: '09:00',
              arrive_at: '09:42',
              stops: 8,
            }],
          }],
        });
      }
    }
    if (url.hostname === 'router.project-osrm.org') return response({ code: 'Ok', routes: [{ distance: 12000, duration: 1500, legs: [{ steps: [] }] }] });
    throw new Error(`Unexpected mocked request: ${url.hostname}`);
  };
  t.after(() => {
    global.fetch = previousFetch;
    for (const [key, value] of Object.entries(env)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    resetAllCaches();
  });

  const estimatedPlan = await transportation.generateTransportationPlan(makeTrip({
    destination: 'Hyderabad, India', first: 'Charminar', firstCoords: [17.3616, 78.4747],
  }));
  const estBus = estimatedPlan.outboundOptions.find((o) => o.mode === 'bus');
  assert.ok(estBus, 'Reclaim City GTFS bus option is returned');
  assert.equal(estBus.fareStatus, 'estimated');
  assert.equal(estBus.fareType, 'estimated');
  assert.ok(estBus.farePerPersonINR >= 15);
  assert.match(estBus.fareSource, /TGSRTC|tariff/i);
  assert.match(estBus.dataFreshness, /Scheduled bus timetable/i);
  assert.equal(estBus.departureAt, '09:00');
  assert.equal(estBus.arrivalAt, '09:42');

  systemMode = 'unknown';
  resetAllCaches();
  const unpricedPlan = await transportation.generateTransportationPlan(makeTrip({
    destination: 'Hyderabad, India', first: 'Charminar', firstCoords: [17.3616, 78.4747],
  }));
  const unpricedBus = unpricedPlan.outboundOptions.find((o) => o.mode === 'bus');
  assert.ok(unpricedBus, 'Unmapped GTFS bus option still returns schedule without fabricated fare');
  assert.equal(unpricedBus.fareStatus, 'unavailable');
  assert.equal(unpricedBus.farePerPersonINR, null);
});

test('applyVehicleConfigToPlan recalculates shared car costs and updates selected budget totals without double counting', () => {
  const trip = makeTrip({ budget: 15000, travelers: 4 });
  const carOut = {
    id: 'car-out-1',
    mode: 'car',
    modeLabel: 'Private Vehicle',
    fareStatus: 'estimated',
    farePerPersonINR: 800,
    groupFareINR: 3200,
    legs: [{ mode: 'Private Vehicle', distanceKm: 400, durationMinutes: 360 }],
    vehicleCostDetails: {
      fuelType: 'petrol',
      fuelLabel: 'Petrol',
      fuelUnit: 'L',
      mileage: 16,
      fuelPriceINR: 105,
      fuelRequired: 25,
      fuelCostINR: 2625,
      tollChargesINR: null,
      tollStatus: 'unavailable',
      tollSourceLabel: 'Toll charges not available',
      otherCostsINR: 0,
      totalVehicleCostINR: 2625,
      passengers: 4,
      perPersonCostINR: 656,
    },
  };
  const plan = {
    outboundOptions: [carOut],
    returnOptions: [],
    selectedOutboundOptionId: 'car-out-1',
    selectedReturnOptionId: '',
    vehicleConfig: {},
    budgetSummary: {},
  };

  transportation.applyVehicleConfigToPlan(trip, plan, {
    fuelType: 'diesel',
    mileage: 20,
    fuelPriceINR: 90,
    tollChargesINR: 600,
    otherCostsINR: 200,
    passengers: 4,
  });

  const updatedCar = plan.outboundOptions[0];
  // 400 km / 20 km/L = 20L * ₹90 = ₹1800 + ₹600 tolls + ₹200 other = ₹2600 total / 4 = ₹650/person
  assert.equal(updatedCar.vehicleCostDetails.fuelRequired, 20);
  assert.equal(updatedCar.vehicleCostDetails.fuelCostINR, 1800);
  assert.equal(updatedCar.vehicleCostDetails.tollChargesINR, 600);
  assert.equal(updatedCar.vehicleCostDetails.tollStatus, 'user_entered');
  assert.equal(updatedCar.vehicleCostDetails.totalVehicleCostINR, 2600);
  assert.equal(updatedCar.farePerPersonINR, 650);
  assert.equal(updatedCar.groupFareINR, 2600);
  assert.equal(plan.budgetSummary.outboundJourneyPerPersonINR, 650);
  assert.equal(plan.budgetSummary.groupTransportTotalINR, 9000); // 1600 local * 4 + 2600 shared car
  assert.equal(plan.budgetSummary.estimatedTripTotalPerPersonINR, 12650); // 12000 base itinerary + 650 outbound car share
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

test('parseLocationContext resolves area, town, city, and attraction spots without leaking attraction names', () => {
  const baga = stationLookup.parseLocationContext('Baga Beach, Goa');
  assert.equal(baga.city, 'Goa');
  assert.equal(baga.spotName, 'Baga Beach');
  assert.ok(!baga.searchCities.includes('Baga Beach'));

  const coorg = stationLookup.parseLocationContext('Abbey Falls, Madikeri, Coorg');
  assert.equal(coorg.city, 'Coorg');
  assert.equal(coorg.town, 'Madikeri');
  assert.equal(coorg.spotName, 'Abbey Falls');
  assert.ok(coorg.searchCities.includes('Madikeri'));
  assert.ok(coorg.searchCities.includes('Coorg'));

  const blr = stationLookup.parseLocationContext('Whitefield, Bengaluru');
  assert.equal(blr.city, 'Bengaluru');
  assert.equal(blr.area, 'Whitefield');
  assert.ok(blr.searchCities.includes('Bengaluru'));
});

test('Multi-station RailCore v1 compare searches multiple city station pairs and separates ticket fare from shared road transfers', async (t) => {
  const previousFetch = global.fetch;
  const env = {
    OSM_NOMINATIM_MIN_INTERVAL_MS: process.env.OSM_NOMINATIM_MIN_INTERVAL_MS,
    DUFFEL_ACCESS_TOKEN: process.env.DUFFEL_ACCESS_TOKEN,
    GOOGLE_MAPS_API_KEY: process.env.GOOGLE_MAPS_API_KEY,
    RAILCORE_API_KEY: process.env.RAILCORE_API_KEY,
    TRANSPORT_ENABLE_INTERNATIONAL_FLIGHTS: process.env.TRANSPORT_ENABLE_INTERNATIONAL_FLIGHTS,
  };
  process.env.OSM_NOMINATIM_MIN_INTERVAL_MS = '0';
  delete process.env.DUFFEL_ACCESS_TOKEN;
  delete process.env.GOOGLE_MAPS_API_KEY;
  process.env.RAILCORE_API_KEY = 'test-railcore-v1';
  process.env.TRANSPORT_ENABLE_INTERNATIONAL_FLIGHTS = 'false';
  resetAllCaches();

  const comparedPairs = [];
  global.fetch = async (input, init) => {
    const url = new URL(String(input));
    if (url.hostname === 'nominatim.openstreetmap.org') {
      const q = (url.searchParams.get('q') || '').toLowerCase();
      const isBlr = q.includes('bengaluru') || q.includes('whitefield');
      return response([{
        lat: isBlr ? '12.9716' : '17.385',
        lon: isBlr ? '77.5946' : '78.4867',
        display_name: isBlr ? 'Bengaluru, Karnataka, India' : 'Hyderabad, Telangana, India',
        address: { country_code: 'in', city: isBlr ? 'Bengaluru' : 'Hyderabad', country: 'India' },
      }]);
    }
    if (url.hostname.includes('overpass')) return response({ elements: [] });
    if (url.hostname === 'api.reclaim.city') return response({ systems: [], stops: [], options: [] });
    if (url.hostname === 'ir.railcore.tech') {
      if (url.pathname.endsWith('/stations/search')) {
        const q = (url.searchParams.get('q') || '').toLowerCase();
        if (q.includes('bengaluru') || q.includes('whitefield')) {
          return response({
            data: {
              results: [
                { station_code: 'SBC', station_name: 'KSR Bengaluru City Jn', city: 'Bengaluru', latitude: 12.9784, longitude: 77.5714, is_major: true },
                { station_code: 'YPR', station_name: 'Yesvantpur Jn', city: 'Bengaluru', latitude: 13.0285, longitude: 77.5409, is_major: true },
                { station_code: 'SMVB', station_name: 'SMVT Bengaluru', city: 'Bengaluru', latitude: 12.9998, longitude: 77.6518, is_major: true },
              ],
            },
          });
        }
        return response({
          data: {
            results: [
              { station_code: 'SC', station_name: 'Secunderabad Jn', city: 'Hyderabad', latitude: 17.4344, longitude: 78.5013, is_major: true },
              { station_code: 'KCG', station_name: 'Kacheguda', city: 'Hyderabad', latitude: 17.3894, longitude: 78.4979, is_major: true },
            ],
          },
        });
      }
      if (url.pathname.endsWith('/journeys/compare')) {
        const body = JSON.parse(init.body || '{}');
        for (const j of body.journeys || []) comparedPairs.push(`${j.from}->${j.to}`);
        return response({
          data: {
            results: [
              {
                trains: [
                  {
                    train_number: '12785',
                    train_name: 'Kacheguda - Ashokapuram SF Exp',
                    from_station_code: 'KCG',
                    from_station_name: 'Kacheguda',
                    to_station_code: 'SBC',
                    to_station_name: 'KSR Bengaluru City Jn',
                    departure_time: '19:05',
                    arrival_time: '06:25',
                    duration_minutes: 680,
                    distance_km: 615,
                    classes: ['3A', '2A', 'SL'],
                    availability_summary: [
                      { class_code: '3A', status: 'AVAILABLE-42', fare: 1020 },
                      { class_code: '2A', status: 'AVAILABLE-14', fare: 1450 },
                      { class_code: 'SL', status: 'RAC 12', fare: 385 },
                    ],
                  },
                ],
              },
            ],
          },
        });
      }
      if (url.pathname.endsWith('/fares/search')) return response({ data: { trains: [] } });
      return response({ data: {} });
    }
    if (url.hostname === 'router.project-osrm.org') {
      return response({
        code: 'Ok',
        routes: [{ distance: 25000, duration: 2400, legs: [{ steps: [{ ref: 'ORR' }] }] }],
      });
    }
    throw new Error(`Unexpected mocked request: ${url.hostname}`);
  };
  t.after(() => {
    global.fetch = previousFetch;
    for (const [key, value] of Object.entries(env)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    resetAllCaches();
  });

  const trip = makeTrip({
    destination: 'Whitefield, Bengaluru',
    first: 'ITPL, Whitefield',
    firstCoords: [12.985, 77.736],
    travelers: 4,
    budget: 15000,
  });
  const plan = await transportation.generateTransportationPlan(trip);
  assert.ok(comparedPairs.length >= 2, `Expected multiple station pairs queried, got: ${comparedPairs.join(', ')}`);
  assert.ok(plan.searchedRailCombinations.length >= 2, 'searchedRailCombinations is exposed on plan');

  const train = plan.outboundOptions.find((o) => o.mode === 'train' && o.trainNumber === '12785');
  assert.ok(train, 'Normalized RailCore v1 train option is returned');
  assert.equal(train.ticketFarePerPersonINR, 1020);
  assert.ok(train.fareClasses.length >= 3, 'Class-wise fares from availability_summary are included');
  assert.equal(train.fareClasses.find((c) => c.classCode === 'SL')?.fareINR, 385);
  assert.ok(train.transferDistanceKm > 0 && train.transferVehicleCostINR > 0, 'Last-mile station transfer distance & shared vehicle cost calculated');
  assert.equal(train.transferCostPerPersonINR, Math.round(train.transferVehicleCostINR / 4));
  // Ticket fare stays 1020/person (3A default); only shared road transfer divides by passenger count!
  assert.equal(train.farePerPersonINR, 1020 + train.transferCostPerPersonINR);
  assert.equal(train.groupFareINR, 1020 * 4 + train.transferVehicleCostINR);

  plan.selectedOutboundOptionId = train.id;
  transportation.applyVehicleConfigToPlan(trip, plan, { passengers: 2 });
  const updatedTrain = plan.outboundOptions.find((o) => o.id === train.id);
  assert.equal(updatedTrain.ticketFarePerPersonINR, 1020, 'Individual rail ticket fare does NOT divide by group size');
  assert.equal(updatedTrain.transferCostPerPersonINR, Math.round(updatedTrain.transferVehicleCostINR / 2));
});

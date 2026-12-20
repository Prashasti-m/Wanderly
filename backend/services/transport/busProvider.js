const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { estimateDrivingRoute } = require('../itineraryResearchService');
const {
  resolveNearbyBusStops,
  parseLocationContext,
  haversineKm,
} = require('./stationLookupService');
const { estimateRoadTransferCost } = require('./trainProvider');

const BUS_CACHE_TTL_MS = 15 * 60 * 1000;
const busCache = new Map();

// Verified Reclaim City statewide/intercity operator networks in India GTFS.
const STATE_INTERCITY_SYSTEMS = [
  { id: 'ksrtc', name: 'KSRTC + NWKRTC + KKRTC intercity (Karnataka state transport)', state: 'Karnataka', kind: 'state', live_buses: false },
  { id: 'apsrtc', name: 'APSRTC (Andhra Pradesh, statewide)', state: 'Andhra Pradesh', kind: 'state', live_buses: true },
  { id: 'tgsrtc', name: 'TGSRTC (Telangana, statewide)', state: 'Telangana', kind: 'state', live_buses: false },
  { id: 'kerala', name: 'Kerala KSRTC (intercity and mofussil)', state: 'Kerala', kind: 'state', live_buses: false },
  { id: 'msrtc', name: 'MSRTC (Maharashtra State Road Transport Corporation)', state: 'Maharashtra', kind: 'state', live_buses: false },
  { id: 'goa', name: 'Goa (Kadamba Transport Corporation)', state: 'Goa', kind: 'state', live_buses: false },
];

/**
 * Documented Indian State Road Transport Corporation (STA-notified) passenger fare slab models.
 * Applied ONLY to verified schedules with actual OSRM road distances when GTFS feeds lack fare files,
 * and always labelled clearly as `estimated` (never presented as live/actual ticket prices).
 */
const RTC_TARIFF_MODELS = {
  apsrtc: {
    operator: 'APSRTC',
    category: 'Express / Super Luxury',
    minFareINR: 15,
    baseRatePerKmINR: 0.85,
    luxuryRatePerKmINR: 1.08,
    tollCessINR: 35,
    reference: 'AP State Transport Authority (APSRTC Express ~₹0.85/km – Super Luxury ~₹1.08/km + highway toll cess)',
  },
  tgsrtc: {
    operator: 'TGSRTC',
    category: 'Express / Super Luxury',
    minFareINR: 15,
    baseRatePerKmINR: 0.90,
    luxuryRatePerKmINR: 1.15,
    tollCessINR: 35,
    reference: 'Telangana STA tariff slabs (TGSRTC Express ~₹0.90/km – Super Luxury ~₹1.15/km + toll cess)',
  },
  hyderabad: {
    operator: 'TGSRTC City',
    category: 'City Ordinary / Metro Express',
    minFareINR: 10,
    baseRatePerKmINR: 1.25,
    luxuryRatePerKmINR: 1.80,
    tollCessINR: 0,
    reference: 'TGSRTC Hyderabad urban stage-carriage slabs',
  },
  ksrtc: {
    operator: 'KSRTC Karnataka',
    category: 'Karnataka Sarige / Rajahamsa',
    minFareINR: 15,
    baseRatePerKmINR: 0.96,
    luxuryRatePerKmINR: 1.28,
    tollCessINR: 35,
    reference: 'Karnataka STA tariff slabs (KSRTC Sarige ~₹0.96/km – Rajahamsa Executive ~₹1.28/km + toll cess)',
  },
  kerala: {
    operator: 'Kerala KSRTC',
    category: 'Super Fast / Deluxe',
    minFareINR: 15,
    baseRatePerKmINR: 1.10,
    luxuryRatePerKmINR: 1.50,
    tollCessINR: 20,
    reference: 'Kerala MVD regulated stage-carriage tariff (₹1.10/km Express – ₹1.50/km AC)',
  },
  goa: {
    operator: 'Goa KTCL',
    category: 'Shuttle / Express',
    minFareINR: 15,
    baseRatePerKmINR: 1.40,
    luxuryRatePerKmINR: 2.00,
    tollCessINR: 0,
    reference: 'Goa Transport Dept notified ceiling (₹1.40/km Point-to-Point – ₹2.00/km AC)',
  },
  msrtc: {
    operator: 'MSRTC',
    category: 'Express / Hirkani / Shivshahi',
    minFareINR: 15,
    baseRatePerKmINR: 0.98,
    luxuryRatePerKmINR: 1.42,
    tollCessINR: 35,
    reference: 'Maharashtra STA MSRTC tariff model (₹0.98/km Semi-Luxury – ₹1.42/km Shivshahi AC)',
  },
};

function getCachedBus(key) {
  const hit = busCache.get(key);
  if (!hit || hit.expiresAt <= Date.now()) return null;
  return hit.value;
}

function setCachedBus(key, value) {
  busCache.set(key, { value, expiresAt: Date.now() + BUS_CACHE_TTL_MS });
  return value;
}

function parseCsvLine(line) {
  const fields = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

function readGtfsCsv(filePath, maxRows = 50000) {
  if (!fs.existsSync(filePath)) return [];
  const raw = fs.readFileSync(filePath, 'utf8');
  const lines = raw.split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) return [];
  const headers = parseCsvLine(lines[0].replace(/^\uFEFF/, ''));
  const rows = [];
  for (let i = 1; i < lines.length && rows.length < maxRows; i += 1) {
    const values = parseCsvLine(lines[i]);
    const row = {};
    headers.forEach((h, idx) => {
      row[h] = values[idx] ?? '';
    });
    rows.push(row);
  }
  return rows;
}

function parseGtfsTimeToMinutes(timeStr) {
  const match = String(timeStr || '').trim().match(/^(\d{1,2}):(\d{2})/);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function estimateBusFareFromTariff(systemId, roadDistanceKm, transfers = 0) {
  const model = RTC_TARIFF_MODELS[String(systemId || '').toLowerCase()];
  if (!model || !Number.isFinite(roadDistanceKm) || roadDistanceKm <= 0) {
    return null;
  }
  const tollPerSegment = roadDistanceKm >= 80 ? model.tollCessINR * Math.max(1, transfers + 1) : 0;
  const minINR = Math.max(model.minFareINR, Math.round(roadDistanceKm * model.baseRatePerKmINR + tollPerSegment * 0.5));
  const maxINR = Math.max(minINR, Math.round(roadDistanceKm * model.luxuryRatePerKmINR + tollPerSegment));
  const representativeINR = Math.round((minINR + maxINR) / 2);
  return {
    minINR,
    maxINR,
    representativeINR,
    category: model.category,
    explanation: `Estimated using ${model.reference} across ${roadDistanceKm} km OSRM road distance (${model.minFareINR} INR min base). Confirm live ticket price on ${model.operator} portal.`,
  };
}

/**
 * Resolves exact GTFS fares across `fare_attributes.txt` + `fare_rules.txt` + GTFS v2 `fare_products.txt`/`fare_leg_rules.txt`.
 */
function resolveLocalGtfsFare(dir, routeId, originZoneId, destZoneId) {
  // GTFS Fares v2 check first
  const fareProducts = readGtfsCsv(path.join(dir, 'fare_products.txt'));
  const fareLegRules = readGtfsCsv(path.join(dir, 'fare_leg_rules.txt'));
  if (fareProducts.length) {
    const productMap = new Map(fareProducts.map((p) => [p.fare_product_id, p]));
    const legMatch = fareLegRules.find((r) => !r.route_id || r.route_id === routeId) || fareLegRules[0];
    const prod = (legMatch && productMap.get(legMatch.fare_product_id)) || fareProducts[0];
    if (prod && String(prod.currency || 'INR').toUpperCase() === 'INR' && Number.isFinite(Number(prod.amount))) {
      return { amount: Math.round(Number(prod.amount)), source: 'GTFS fare_products.txt' };
    }
  }

  // GTFS v1 `fare_attributes.txt` + `fare_rules.txt`
  const attrs = readGtfsCsv(path.join(dir, 'fare_attributes.txt'));
  if (!attrs.length) return null;
  const attrMap = new Map(attrs.map((a) => [a.fare_id, a]));
  const rules = readGtfsCsv(path.join(dir, 'fare_rules.txt'));

  let matchedAttr = null;
  if (rules.length) {
    const exactRule =
      rules.find((r) => r.route_id === routeId && (!r.origin_id || r.origin_id === originZoneId) && (!r.destination_id || r.destination_id === destZoneId)) ||
      rules.find((r) => r.route_id === routeId) ||
      rules.find((r) => originZoneId && destZoneId && r.origin_id === originZoneId && r.destination_id === destZoneId);
    if (exactRule && attrMap.has(exactRule.fare_id)) {
      matchedAttr = attrMap.get(exactRule.fare_id);
    }
  }
  if (!matchedAttr) matchedAttr = attrs[0];

  if (matchedAttr && String(matchedAttr.currency_type || 'INR').toUpperCase() === 'INR' && Number.isFinite(Number(matchedAttr.price))) {
    return { amount: Math.round(Number(matchedAttr.price)), source: 'GTFS fare_attributes.txt' };
  }
  return null;
}

/**
 * Optional local GTFS directory search (e.g. TGSRTC Open Data / Goa KTCL / India_GTFS static feeds).
 */
function searchLocalGtfsDirectory({ originPoint, endpointPoint, originLabel, destinationLabel, direction, travelerCount = 1 }) {
  const dir = process.env.GTFS_DATA_DIR?.trim();
  if (!dir || !fs.existsSync(path.join(dir, 'stops.txt'))) return [];

  try {
    const stops = readGtfsCsv(path.join(dir, 'stops.txt'));
    const nearOrigin = new Map();
    const nearDest = new Map();

    for (const stop of stops) {
      const lat = Number(stop.stop_lat);
      const lon = Number(stop.stop_lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      if (haversineKm(originPoint, { lat, lon }) <= 12) nearOrigin.set(stop.stop_id, stop);
      if (haversineKm(endpointPoint, { lat, lon }) <= 12) nearDest.set(stop.stop_id, stop);
    }

    if (!nearOrigin.size || !nearDest.size) return [];

    const stopTimes = readGtfsCsv(path.join(dir, 'stop_times.txt'), 150000);
    const trips = new Map(readGtfsCsv(path.join(dir, 'trips.txt')).map((t) => [t.trip_id, t]));
    const routes = new Map(readGtfsCsv(path.join(dir, 'routes.txt')).map((r) => [r.route_id, r]));
    const agencies = readGtfsCsv(path.join(dir, 'agency.txt'));
    const defaultAgency = agencies[0]?.agency_name || 'Local GTFS Transit';

    const tripStops = new Map();
    for (const st of stopTimes) {
      if (!nearOrigin.has(st.stop_id) && !nearDest.has(st.stop_id)) continue;
      if (!tripStops.has(st.trip_id)) tripStops.set(st.trip_id, []);
      tripStops.get(st.trip_id).push(st);
    }

    const options = [];
    const seenRouteKeys = new Set();

    for (const [tripId, list] of tripStops.entries()) {
      list.sort((a, b) => Number(a.stop_sequence) - Number(b.stop_sequence));
      const boardStopTime = list.find((s) => nearOrigin.has(s.stop_id));
      const alightStopTime = list.find((s) => nearDest.has(s.stop_id) && Number(s.stop_sequence) > Number(boardStopTime?.stop_sequence ?? -1));
      if (!boardStopTime || !alightStopTime) continue;

      const tripMeta = trips.get(tripId) || {};
      const routeMeta = routes.get(tripMeta.route_id) || {};
      const routeLabel = routeMeta.route_short_name || routeMeta.route_long_name || 'Bus';
      if (seenRouteKeys.has(routeLabel)) continue;
      seenRouteKeys.add(routeLabel);

      const depMin = parseGtfsTimeToMinutes(boardStopTime.departure_time);
      const arrMin = parseGtfsTimeToMinutes(alightStopTime.arrival_time);
      const durationMinutes = depMin !== null && arrMin !== null && arrMin > depMin ? arrMin - depMin : null;
      const boardStop = nearOrigin.get(boardStopTime.stop_id);
      const alightStop = nearDest.get(alightStopTime.stop_id);
      const gtfsFare = resolveLocalGtfsFare(dir, tripMeta.route_id, boardStop?.zone_id, alightStop?.zone_id);
      const fareINR = gtfsFare?.amount ?? null;

      options.push({
        id: `gtfs-${direction}-${crypto.randomUUID()}`,
        mode: 'bus',
        modeLabel: `Bus · ${routeLabel}`,
        operator: defaultAgency,
        serviceCategory: 'GTFS Scheduled Service',
        departurePoint: originLabel,
        arrivalPoint: destinationLabel,
        departureAt: String(boardStopTime.departure_time || '').slice(0, 5),
        arrivalAt: String(alightStopTime.arrival_time || '').slice(0, 5),
        durationMinutes,
        transferCount: 0,
        transferLocations: [],
        ticketFarePerPersonINR: fareINR,
        transferCostPerPersonINR: 0,
        fareAmount: fareINR,
        fareCurrency: fareINR !== null ? 'INR' : '',
        groupFareAmount: fareINR !== null ? fareINR * travelerCount : null,
        farePerPersonINR: fareINR,
        groupFareINR: fareINR !== null ? fareINR * travelerCount : null,
        flightFarePerPersonINR: null,
        fareType: fareINR !== null ? 'actual' : 'unavailable',
        fareStatus: fareINR !== null ? 'provider' : 'unavailable',
        fareSource: gtfsFare
          ? `Actual GTFS fare from ${gtfsFare.source} (${defaultAgency}).`
          : 'Static GTFS feed does not contain fare_attributes.txt / fare_rules.txt pricing.',
        fareIncludesTransfers: fareINR !== null,
        budgetImpactIncluded: fareINR !== null,
        source: `${defaultAgency} (Static GTFS)`,
        dataFreshness: 'Static GTFS schedule',
        lastUpdatedAt: new Date().toISOString(),
        sourceUrl: 'https://www.tgsrtc.telangana.gov.in/open-data',
        bookingUrl: '',
        legs: [
          {
            mode: 'Bus',
            operator: `${defaultAgency} · ${routeLabel}`,
            departurePoint: boardStop?.stop_name || originLabel,
            arrivalPoint: alightStop?.stop_name || destinationLabel,
            durationMinutes,
            distanceKm: null,
            fareAmount: fareINR,
            fareCurrency: fareINR !== null ? 'INR' : '',
            farePerPersonINR: fareINR,
            fareStatus: fareINR !== null ? 'provider' : 'unavailable',
            fareSource: gtfsFare ? gtfsFare.source : '',
            source: `${defaultAgency} (Static GTFS)`,
            sourceUrl: 'https://www.tgsrtc.telangana.gov.in/open-data',
            departureAt: String(boardStopTime.departure_time || '').slice(0, 5),
            arrivalAt: String(alightStopTime.arrival_time || '').slice(0, 5),
          },
        ],
      });
      if (options.length >= 4) break;
    }

    return options;
  } catch {
    return [];
  }
}

async function queryReclaimPlan(systemId, fromCoord, toCoord, time = '08:00') {
  const base = (process.env.RECLAIM_TRANSIT_BASE_URL || 'https://api.reclaim.city/transit/v1').replace(/\/+$/, '');
  const url = new URL(`${base}/plan`);
  url.searchParams.set('system', systemId);
  url.searchParams.set('from', fromCoord);
  url.searchParams.set('to', toCoord);
  url.searchParams.set('time', time);
  url.searchParams.set('max', '4');

  const cacheKey = `reclaim:plan:${url.toString()}`;
  const hit = getCachedBus(cacheKey);
  if (hit) return hit;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const response = await fetch(url.toString(), {
      signal: controller.signal,
      headers: {
        'User-Agent': process.env.OSM_USER_AGENT || 'Wanderly/1.0 (group trip planner)',
        Accept: 'application/json',
      },
    });
    if (!response.ok) return null;
    const payload = await response.json().catch(() => null);
    if (payload) setCachedBus(cacheKey, payload);
    return payload;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function resolveReclaimTerminalCoord(systemId, searchQuery, nearPoint = null, maxRadiusKm = 120) {
  const term = String(searchQuery || '').trim();
  if (!term) return null;
  const base = (process.env.RECLAIM_TRANSIT_BASE_URL || 'https://api.reclaim.city/transit/v1').replace(/\/+$/, '');
  const url = new URL(`${base}/stops`);
  url.searchParams.set('system', systemId);
  url.searchParams.set('q', term);

  const nearKey = nearPoint ? `:${nearPoint.lat.toFixed(2)},${nearPoint.lon.toFixed(2)}` : '';
  const cacheKey = `reclaim:hub:${systemId}:${term.toLowerCase()}${nearKey}`;
  const hit = getCachedBus(cacheKey);
  if (hit) return hit;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const response = await fetch(url.toString(), {
      signal: controller.signal,
      headers: {
        'User-Agent': process.env.OSM_USER_AGENT || 'Wanderly/1.0 (group trip planner)',
        Accept: 'application/json',
      },
    });
    if (!response.ok) return null;
    const payload = await response.json().catch(() => null);
    const places = Array.isArray(payload?.places) ? payload.places : [];
    const valid = places
      .map((p) => ({
        ...p,
        latNum: Number(p.lat),
        lonNum: Number(p.lon),
      }))
      .filter((p) => Number.isFinite(p.latNum) && Number.isFinite(p.lonNum))
      .map((p) => ({
        ...p,
        distKm: nearPoint ? haversineKm(nearPoint, { lat: p.latNum, lon: p.lonNum }) : 0,
      }))
      .filter((p) => !nearPoint || p.distKm <= maxRadiusKm)
      .sort((a, b) => {
        if (a.kind === 'stop' && b.kind !== 'stop') return -1;
        if (b.kind === 'stop' && a.kind !== 'stop') return 1;
        return a.distKm - b.distKm;
      });

    const hub = valid[0];
    if (!hub) return null;
    const resolved = {
      lat: hub.latNum,
      lon: hub.lonNum,
      coord: `${hub.latNum.toFixed(5)},${hub.lonNum.toFixed(5)}`,
      name: hub.name || term,
    };
    return setCachedBus(cacheKey, resolved);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function mapReclaimOption({
  option,
  system,
  planMeta,
  direction,
  originLabel,
  destinationLabel,
  roadDistanceKm = null,
  lastMileRoad = null,
  firstMileRoad = null,
  travelerCount = 1,
  includeEstimatedTariffFallback = true,
}) {
  const rawLegs = Array.isArray(option.legs) ? option.legs : [];
  const busLegs = rawLegs.filter((leg) => leg.bus);
  const routeNames = [...new Set(busLegs.map((leg) => leg.bus).filter(Boolean))];
  const freshnessLabel = system?.live_buses || system?.live_arrivals
    ? 'Live GTFS-Realtime + Timetable · Reclaim City'
    : 'Static GTFS Timetable · Reclaim City';

  const mappedLegs = [];
  const firstMileTransfer = firstMileRoad ? estimateRoadTransferCost(firstMileRoad.distanceKm, travelerCount) : null;
  const lastMileTransfer = lastMileRoad ? estimateRoadTransferCost(lastMileRoad.distanceKm, travelerCount) : null;

  if (firstMileRoad && firstMileTransfer) {
    mappedLegs.push({
      mode: 'Bus stand transfer by road',
      operator: 'First-mile cab / auto (estimated)',
      departurePoint: originLabel,
      arrivalPoint: busLegs[0]?.board || planMeta?.from?.name || originLabel,
      durationMinutes: firstMileRoad.durationMinutes,
      distanceKm: firstMileRoad.distanceKm,
      fareAmount: firstMileTransfer.perPersonCostINR,
      fareCurrency: 'INR',
      farePerPersonINR: firstMileTransfer.perPersonCostINR,
      fareStatus: 'estimated',
      fareSource: `Estimated transfer: ₹${firstMileTransfer.totalVehicleCostINR.toLocaleString('en-IN')} (${firstMileRoad.distanceKm} km OSRM) ÷ ${travelerCount}.`,
      source: 'OSRM + OpenStreetMap',
      sourceUrl: 'https://project-osrm.org/docs/v26.5.0/http/',
      departureAt: '',
      arrivalAt: '',
    });
  }

  let intermediateStopsTotal = 0;
  const transferLocations = [];

  rawLegs.forEach((leg, idx) => {
    if (leg.role === 'access' || leg.role === 'egress' || leg.role === 'transfer' || !leg.bus) {
      mappedLegs.push({
        mode: 'Walking transfer',
        operator: '',
        departurePoint: leg.from || 'Stop',
        arrivalPoint: leg.to || 'Next stop',
        durationMinutes: Number.isFinite(Number(leg.walk_min)) ? Number(leg.walk_min) : null,
        distanceKm: Number.isFinite(Number(leg.walk_m)) ? Number((Number(leg.walk_m) / 1000).toFixed(2)) : null,
        fareAmount: null,
        fareCurrency: '',
        farePerPersonINR: null,
        fareStatus: 'unavailable',
        fareSource: 'Walking transfer at stop',
        source: system?.name || 'Reclaim City Transit',
        sourceUrl: leg.map || system?.map || 'https://api.reclaim.city/docs/',
        departureAt: '',
        arrivalAt: '',
      });
      return;
    }

    if (Number.isFinite(Number(leg.stops))) {
      intermediateStopsTotal += Number(leg.stops);
    }
    const busIdx = busLegs.indexOf(leg);
    if (busIdx > 0 && leg.board && !transferLocations.includes(leg.board)) {
      transferLocations.push(leg.board);
    }

    const depMin = parseGtfsTimeToMinutes(leg.board_at);
    const arrMin = parseGtfsTimeToMinutes(leg.arrive_at);
    let legDuration = depMin !== null && arrMin !== null ? arrMin - depMin : null;
    if (legDuration !== null && legDuration < 0) legDuration += 24 * 60;

    mappedLegs.push({
      mode: 'Bus',
      operator: `${system?.name || 'State Bus'} · Route ${leg.bus}${leg.towards ? ` (towards ${leg.towards})` : ''}`,
      departurePoint: leg.board || originLabel,
      arrivalPoint: leg.alight || destinationLabel,
      durationMinutes: legDuration,
      distanceKm: idx === 0 && busLegs.length === 1 ? roadDistanceKm : null,
      fareAmount: null,
      fareCurrency: '',
      farePerPersonINR: null,
      fareStatus: 'unavailable',
      fareSource: Number.isFinite(Number(leg.stops))
        ? `${leg.stops} intermediate stop${Number(leg.stops) === 1 ? '' : 's'}${leg.every_min ? ` · every ${leg.every_min} min` : ''}`
        : 'Timetable route via Reclaim City GTFS',
      source: system?.name || 'Reclaim City Transit API',
      sourceUrl: leg.map || system?.map || 'https://api.reclaim.city/docs/',
      departureAt: String(leg.board_at || ''),
      arrivalAt: String(leg.arrive_at || ''),
    });
  });

  if (lastMileRoad && lastMileTransfer) {
    mappedLegs.push({
      mode: 'Last-mile road transfer',
      operator: 'Local cab / auto from bus terminal (estimated)',
      departurePoint: busLegs[busLegs.length - 1]?.alight || planMeta?.to?.name || 'Bus Terminal',
      arrivalPoint: destinationLabel,
      durationMinutes: lastMileRoad.durationMinutes,
      distanceKm: lastMileRoad.distanceKm,
      fareAmount: lastMileTransfer.perPersonCostINR,
      fareCurrency: 'INR',
      farePerPersonINR: lastMileTransfer.perPersonCostINR,
      fareStatus: 'estimated',
      fareSource: `Estimated transfer: ₹${lastMileTransfer.totalVehicleCostINR.toLocaleString('en-IN')} (${lastMileRoad.distanceKm} km OSRM) ÷ ${travelerCount}.`,
      source: 'OSRM + OpenStreetMap',
      sourceUrl: 'https://project-osrm.org/docs/v26.5.0/http/',
      departureAt: '',
      arrivalAt: '',
    });
  }

  const firstBus = busLegs[0];
  const lastBus = busLegs[busLegs.length - 1];
  const busTransfers = Number.isFinite(Number(option.changes)) ? Number(option.changes) : Math.max(0, busLegs.length - 1);
  const tariff =
    includeEstimatedTariffFallback && roadDistanceKm !== null
      ? estimateBusFareFromTariff(system?.id, roadDistanceKm, busTransfers)
      : null;

  const transferCostPerPersonINR =
    (firstMileTransfer?.perPersonCostINR || 0) + (lastMileTransfer?.perPersonCostINR || 0);
  const transferVehicleCostINR =
    (firstMileTransfer?.totalVehicleCostINR || 0) + (lastMileTransfer?.totalVehicleCostINR || 0);
  const transferDistanceKm = Number(
    ((firstMileRoad?.distanceKm || 0) + (lastMileRoad?.distanceKm || 0)).toFixed(1)
  );

  const busFarePerPersonINR = tariff ? tariff.representativeINR : null;
  const totalPerPersonINR = busFarePerPersonINR !== null ? busFarePerPersonINR + transferCostPerPersonINR : null;
  const groupFareINR =
    busFarePerPersonINR !== null ? busFarePerPersonINR * travelerCount + transferVehicleCostINR : null;

  const baseDuration = Number.isFinite(Number(option.total_min)) ? Number(option.total_min) : null;
  const totalDuration =
    baseDuration !== null
      ? baseDuration + (firstMileRoad?.durationMinutes || 0) + (lastMileRoad?.durationMinutes || 0)
      : null;

  const waitMinutes = Number.isFinite(Number(option.wait_min)) && Number(option.wait_min) > 0
    ? Number(option.wait_min)
    : null;

  return {
    id: `reclaim-bus-${direction}-${system?.id || 'gtfs'}-${crypto.randomUUID()}`,
    mode: 'bus',
    modeLabel: routeNames.length ? `Bus (${routeNames.join(' → ')})` : 'Bus',
    operator: system?.name || 'Public Bus Transit',
    serviceCategory: tariff?.category || (system?.kind === 'city' ? 'City Bus' : 'State Intercity GTFS'),
    departurePoint: firstBus?.board || originLabel,
    arrivalPoint: lastBus?.alight || destinationLabel,
    departureAt: String(option.leave || firstBus?.board_at || ''),
    arrivalAt: String(option.arrive || lastBus?.arrive_at || ''),
    durationMinutes: totalDuration,
    distanceKm: roadDistanceKm,
    transferCount: busTransfers + (firstMileRoad ? 1 : 0) + (lastMileRoad ? 1 : 0),
    transferLocations,
    intermediateStopsCount: intermediateStopsTotal > 0 ? intermediateStopsTotal : null,
    waitMinutes,
    ticketFarePerPersonINR: busFarePerPersonINR,
    transferCostPerPersonINR,
    transferVehicleCostINR,
    transferDistanceKm,
    fareAmount: totalPerPersonINR,
    fareCurrency: totalPerPersonINR !== null ? 'INR' : '',
    fareRangeMinINR: tariff ? tariff.minINR + transferCostPerPersonINR : undefined,
    fareRangeMaxINR: tariff ? tariff.maxINR + transferCostPerPersonINR : undefined,
    groupFareAmount: groupFareINR,
    farePerPersonINR: totalPerPersonINR,
    groupFareINR,
    groupFareRangeMinINR: tariff ? tariff.minINR * travelerCount + transferVehicleCostINR : undefined,
    groupFareRangeMaxINR: tariff ? tariff.maxINR * travelerCount + transferVehicleCostINR : undefined,
    flightFarePerPersonINR: null,
    fareType: tariff ? 'estimated' : 'unavailable',
    fareStatus: tariff ? 'estimated' : 'unavailable',
    fareSource: tariff
      ? `${tariff.explanation}${
          transferCostPerPersonINR > 0
            ? ` Plus est. last-mile road transfer ₹${transferCostPerPersonINR}/person (${transferDistanceKm} km OSRM).`
            : ''
        }`
      : `${planMeta?.source || system?.name || 'GTFS timetable'} provides verified schedules and stops; ticket fares are not included in this GTFS feed.`,
    fareIncludesTransfers: Boolean(tariff && transferCostPerPersonINR > 0),
    budgetImpactIncluded: Boolean(tariff),
    source: 'Reclaim City / India GTFS',
    dataFreshness: freshnessLabel,
    lastUpdatedAt: new Date().toISOString(),
    sourceUrl: planMeta?.map || system?.map || 'https://api.reclaim.city/docs/',
    bookingUrl: planMeta?.map || system?.map || '',
    legs: mappedLegs,
  };
}

/**
 * Searches verified bus schedules via Reclaim City Transit / India GTFS and optional local GTFS feeds.
 * Resolves city-level / regional bus hubs, checks both local and statewide networks,
 * never confuses intra-city buses with intercity connectivity, and never invents routes or fares.
 */
async function searchBusOptions({
  originPoint,
  endpointPoint,
  originLabel,
  destinationLabel,
  direction,
  travelerCount = 1,
}) {
  const originCtx = parseLocationContext(originLabel);
  const destCtx = parseLocationContext(destinationLabel);
  const straightDistanceKm = haversineKm(originPoint, endpointPoint);
  const isIntercity = straightDistanceKm > 60;

  const [originCoverage, destCoverage] = await Promise.all([
    resolveNearbyBusStops(originPoint),
    resolveNearbyBusStops(endpointPoint),
  ]);

  const originSystems = new Map((originCoverage.systems || []).map((s) => [s.id, s]));
  const sharedLocal = (destCoverage.systems || []).filter((s) => originSystems.has(s.id) && s.timetable_tools !== false);

  // Merge nearby shared systems + statewide India GTFS intercity operators,
  // excluding `city` networks when the trip is >60 km intercity (#9 rule).
  const candidateMap = new Map();
  for (const s of sharedLocal) {
    if (isIntercity && s.kind === 'city') continue;
    candidateMap.set(s.id, s);
  }
  if (isIntercity) {
    for (const s of STATE_INTERCITY_SYSTEMS) {
      if (!candidateMap.has(s.id)) candidateMap.set(s.id, s);
    }
  }

  const candidateSystems = [...candidateMap.values()].sort((a, b) => {
    if (a.kind === 'state' && b.kind !== 'state') return -1;
    if (b.kind === 'state' && a.kind !== 'state') return 1;
    return 0;
  });

  const options = [];
  const reasons = [];
  const fromCoord = `${originPoint.lat.toFixed(5)},${originPoint.lon.toFixed(5)}`;
  const toCoord = `${endpointPoint.lat.toFixed(5)},${endpointPoint.lon.toFixed(5)}`;
  const roadCache = new Map();

  const getRoadDist = async (a, b) => {
    const k = `${a.lat.toFixed(3)},${a.lon.toFixed(3)}->${b.lat.toFixed(3)},${b.lon.toFixed(3)}`;
    if (roadCache.has(k)) return roadCache.get(k);
    const res = await estimateDrivingRoute(a, b);
    roadCache.set(k, res);
    return res;
  };

  for (const system of candidateSystems.slice(0, 4)) {
    let planPayload = sharedLocal.some((s) => s.id === system.id)
      ? await queryReclaimPlan(system.id, fromCoord, toCoord, '06:00')
      : null;
    let rawOptions = Array.isArray(planPayload?.options) ? planPayload.options : [];
    let hubFrom = null;
    let hubTo = null;

    if (!rawOptions.length) {
      const originSearchList = originCtx.searchCities.length ? originCtx.searchCities : [originLabel.split(',')[0].trim()];
      const destSearchList = destCtx.searchCities.length ? destCtx.searchCities : [destinationLabel.split(',')[0].trim()];

      for (const oCity of originSearchList.slice(0, 2)) {
        hubFrom = await resolveReclaimTerminalCoord(system.id, oCity, originPoint, 120);
        if (hubFrom) break;
      }
      for (const dCity of destSearchList.slice(0, 3)) {
        hubTo = await resolveReclaimTerminalCoord(system.id, dCity, endpointPoint, 120);
        if (hubTo) break;
      }

      if (hubFrom?.coord && hubTo?.coord) {
        for (const depWindow of ['06:00', '16:00']) {
          planPayload = await queryReclaimPlan(system.id, hubFrom.coord, hubTo.coord, depWindow);
          rawOptions = Array.isArray(planPayload?.options) ? planPayload.options : [];
          if (rawOptions.length) break;
        }
      }
    }

    if (rawOptions.length) {
      const boardPt = hubFrom ? { lat: hubFrom.lat, lon: hubFrom.lon } : originPoint;
      const alightPt = hubTo ? { lat: hubTo.lat, lon: hubTo.lon } : endpointPoint;

      const [busCorridorRoad, firstMileRoad, lastMileRoad] = await Promise.all([
        getRoadDist(boardPt, alightPt),
        haversineKm(originPoint, boardPt) > 4 ? getRoadDist(originPoint, boardPt) : Promise.resolve(null),
        haversineKm(alightPt, endpointPoint) > 3 ? getRoadDist(alightPt, endpointPoint) : Promise.resolve(null),
      ]);

      // Guard against mis-matched transit corridors (e.g. an intra-city 30km TGSRTC segment on a 565km intercity trip)
      const corridorKm = busCorridorRoad?.distanceKm ?? null;
      if (isIntercity && corridorKm !== null && corridorKm < straightDistanceKm * 0.4) {
        continue;
      }
      if (isIntercity && ((lastMileRoad && lastMileRoad.distanceKm > 140) || (firstMileRoad && firstMileRoad.distanceKm > 140))) {
        continue;
      }

      // Distinguish whether this Reclaim endpoint had no fares vs estimated RTC fallback
      // Keep estimate strictly conditional on real OSRM road distance; if OSRM failed, fare stays unavailable.
      const hasStaticGtfsTariff = Boolean(corridorKm && RTC_TARIFF_MODELS[system.id]);

      rawOptions.slice(0, 2).forEach((opt) => {
        options.push(
          mapReclaimOption({
            option: opt,
            system,
            planMeta: planPayload,
            direction,
            originLabel,
            destinationLabel,
            roadDistanceKm: corridorKm,
            firstMileRoad,
            lastMileRoad,
            travelerCount,
            includeEstimatedTariffFallback: hasStaticGtfsTariff,
          })
        );
      });

      if (options.length >= 4) break;
    }
  }

  if (!options.length) {
    const localGtfsOptions = searchLocalGtfsDirectory({
      originPoint,
      endpointPoint,
      originLabel,
      destinationLabel,
      direction,
      travelerCount,
    });
    options.push(...localGtfsOptions);
  }

  if (!options.length) {
    const testedNames = candidateSystems.slice(0, 3).map((s) => s.name).join(', ');
    reasons.push(
      `No direct or connecting scheduled bus route matched ${originCtx.city || originLabel} → ${destCtx.city || destinationLabel} in available India GTFS networks (${testedNames || 'none'}).`
    );
  }

  return {
    options,
    nearbyStops: {
      origin: (originCoverage.stops || []).slice(0, 4),
      destination: (destCoverage.stops || []).slice(0, 4),
    },
    reason: reasons.join(' ').trim(),
  };
}

module.exports = {
  searchBusOptions,
  estimateBusFareFromTariff,
  RTC_TARIFF_MODELS,
  _testOnly: {
    searchLocalGtfsDirectory,
    resolveLocalGtfsFare,
    mapReclaimOption,
    clearCache() {
      busCache.clear();
    },
  },
};

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { resolveNearbyBusStops, haversineKm, citySearchToken } = require('./stationLookupService');

const BUS_CACHE_TTL_MS = 15 * 60 * 1000;
const busCache = new Map();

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

/**
 * Optional local GTFS directory search (e.g. TGSRTC Open Data / India_GTFS static feeds).
 */
function searchLocalGtfsDirectory({ originPoint, endpointPoint, originLabel, destinationLabel, direction }) {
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
    const fares = readGtfsCsv(path.join(dir, 'fare_attributes.txt'));
    const firstFare = fares[0] && fares[0].currency_type === 'INR' && Number.isFinite(Number(fares[0].price))
      ? Number(fares[0].price)
      : null;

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

      options.push({
        id: `gtfs-${direction}-${crypto.randomUUID()}`,
        mode: 'bus',
        modeLabel: `Bus · ${routeLabel}`,
        operator: defaultAgency,
        departurePoint: originLabel,
        arrivalPoint: destinationLabel,
        departureAt: String(boardStopTime.departure_time || '').slice(0, 5),
        arrivalAt: String(alightStopTime.arrival_time || '').slice(0, 5),
        durationMinutes,
        transferCount: 0,
        fareAmount: firstFare,
        fareCurrency: firstFare !== null ? 'INR' : '',
        groupFareAmount: null,
        farePerPersonINR: firstFare,
        groupFareINR: null,
        flightFarePerPersonINR: null,
        fareStatus: firstFare !== null ? 'provider' : 'unavailable',
        fareSource: firstFare !== null
          ? `Static GTFS fare attribute (${defaultAgency}).`
          : 'Static GTFS feed does not include fare pricing for this route.',
        fareIncludesTransfers: firstFare !== null,
        budgetImpactIncluded: firstFare !== null,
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
            fareAmount: firstFare,
            fareCurrency: firstFare !== null ? 'INR' : '',
            farePerPersonINR: firstFare,
            fareStatus: firstFare !== null ? 'provider' : 'unavailable',
            fareSource: '',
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

function mapReclaimOption({
  option,
  system,
  planMeta,
  direction,
  originLabel,
  destinationLabel,
}) {
  const rawLegs = Array.isArray(option.legs) ? option.legs : [];
  const busLegs = rawLegs.filter((leg) => leg.bus);
  const routeNames = [...new Set(busLegs.map((leg) => leg.bus).filter(Boolean))];
  const freshnessLabel = system?.live_buses || system?.live_arrivals
    ? 'Live GTFS-Realtime + Timetable · Reclaim City'
    : 'Static GTFS Timetable · Reclaim City';

  const mappedLegs = rawLegs.map((leg) => {
    if (leg.role === 'access' || leg.role === 'egress' || leg.role === 'transfer' || !leg.bus) {
      return {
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
        fareSource: 'Walking segment',
        source: system?.name || 'Reclaim City Transit',
        sourceUrl: leg.map || system?.map || 'https://api.reclaim.city/docs/',
        departureAt: '',
        arrivalAt: '',
      };
    }

    const depMin = parseGtfsTimeToMinutes(leg.board_at);
    const arrMin = parseGtfsTimeToMinutes(leg.arrive_at);
    const legDuration = depMin !== null && arrMin !== null && arrMin >= depMin ? arrMin - depMin : null;

    return {
      mode: 'Bus',
      operator: `${system?.name || 'State Bus'} · Route ${leg.bus}${leg.towards ? ` (towards ${leg.towards})` : ''}`,
      departurePoint: leg.board || originLabel,
      arrivalPoint: leg.alight || destinationLabel,
      durationMinutes: legDuration,
      distanceKm: null,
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
    };
  });

  const firstBus = busLegs[0];
  const lastBus = busLegs[busLegs.length - 1];

  return {
    id: `reclaim-bus-${direction}-${system?.id || 'gtfs'}-${crypto.randomUUID()}`,
    mode: 'bus',
    modeLabel: routeNames.length ? `Bus (${routeNames.join(' → ')})` : 'Bus',
    operator: system?.name || 'Public Bus Transit',
    departurePoint: firstBus?.board || originLabel,
    arrivalPoint: lastBus?.alight || destinationLabel,
    departureAt: String(option.leave || firstBus?.board_at || ''),
    arrivalAt: String(option.arrive || lastBus?.arrive_at || ''),
    durationMinutes: Number.isFinite(Number(option.total_min)) ? Number(option.total_min) : null,
    transferCount: Number.isFinite(Number(option.changes)) ? Number(option.changes) : Math.max(0, busLegs.length - 1),
    fareAmount: null,
    fareCurrency: '',
    groupFareAmount: null,
    farePerPersonINR: null,
    groupFareINR: null,
    flightFarePerPersonINR: null,
    fareStatus: 'unavailable',
    fareSource: `${planMeta?.source || system?.name || 'GTFS timetable'} provides verified schedules and stops; ticket fares are not included in this GTFS feed.`,
    fareIncludesTransfers: false,
    budgetImpactIncluded: false,
    source: 'Reclaim City / India GTFS',
    dataFreshness: freshnessLabel,
    lastUpdatedAt: new Date().toISOString(),
    sourceUrl: planMeta?.map || system?.map || 'https://api.reclaim.city/docs/',
    bookingUrl: planMeta?.map || system?.map || '',
    legs: mappedLegs,
  };
}

async function resolveReclaimTerminalCoord(systemId, cityLabel) {
  const token = citySearchToken(cityLabel);
  if (!token) return null;
  const base = (process.env.RECLAIM_TRANSIT_BASE_URL || 'https://api.reclaim.city/transit/v1').replace(/\/+$/, '');
  const url = new URL(`${base}/stops`);
  url.searchParams.set('system', systemId);
  url.searchParams.set('q', token);

  const cacheKey = `reclaim:hub:${systemId}:${token.toLowerCase()}`;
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
    const hub = places.find((p) => p.kind === 'stop' && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lon))) || places[0];
    if (!hub || !Number.isFinite(Number(hub.lat)) || !Number.isFinite(Number(hub.lon))) return null;
    const resolved = { coord: `${Number(hub.lat).toFixed(5)},${Number(hub.lon).toFixed(5)}`, name: hub.name || token };
    return setCachedBus(cacheKey, resolved);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Searches verified bus schedules via Reclaim City Transit / India GTFS and optional local GTFS feeds.
 * Never fabricates bus operators or schedules if coverage is unavailable.
 */
async function searchBusOptions({
  originPoint,
  endpointPoint,
  originLabel,
  destinationLabel,
  direction,
}) {
  const [originCoverage, destCoverage] = await Promise.all([
    resolveNearbyBusStops(originPoint),
    resolveNearbyBusStops(endpointPoint),
  ]);

  const originSystems = new Map((originCoverage.systems || []).map((s) => [s.id, s]));
  const sharedSystems = (destCoverage.systems || []).filter(
    (s) => originSystems.has(s.id) && s.timetable_tools !== false
  );

  // Prioritize statewide intercity systems before city networks
  sharedSystems.sort((a, b) => {
    if (a.kind === 'state' && b.kind !== 'state') return -1;
    if (b.kind === 'state' && a.kind !== 'state') return 1;
    return 0;
  });

  const options = [];
  const reasons = [];
  const fromCoord = `${originPoint.lat.toFixed(5)},${originPoint.lon.toFixed(5)}`;
  const toCoord = `${endpointPoint.lat.toFixed(5)},${endpointPoint.lon.toFixed(5)}`;

  for (const system of sharedSystems.slice(0, 2)) {
    let planPayload = await queryReclaimPlan(system.id, fromCoord, toCoord, '08:00');
    let rawOptions = Array.isArray(planPayload?.options) ? planPayload.options : [];

    // If attraction/city-center coordinates aren't directly within walk radius of the intercity bus stand,
    // resolve the operator's main terminal stops for the origin and destination cities.
    if (!rawOptions.length) {
      const originCity = originLabel.split(',')[0].trim();
      const destCity = destinationLabel.includes(',')
        ? destinationLabel.split(',').slice(-2)[0].trim()
        : destinationLabel.trim();
      const [hubFrom, hubTo] = await Promise.all([
        resolveReclaimTerminalCoord(system.id, originCity),
        resolveReclaimTerminalCoord(system.id, destCity),
      ]);
      if (hubFrom?.coord && hubTo?.coord && (hubFrom.coord !== fromCoord || hubTo.coord !== toCoord)) {
        planPayload = await queryReclaimPlan(system.id, hubFrom.coord, hubTo.coord, '08:00');
        rawOptions = Array.isArray(planPayload?.options) ? planPayload.options : [];
      }
    }

    if (rawOptions.length) {
      rawOptions.slice(0, 3).forEach((opt) => {
        options.push(
          mapReclaimOption({
            option: opt,
            system,
            planMeta: planPayload,
            direction,
            originLabel,
            destinationLabel,
          })
        );
      });
      break;
    }
  }

  if (!options.length) {
    const localGtfsOptions = searchLocalGtfsDirectory({
      originPoint,
      endpointPoint,
      originLabel,
      destinationLabel,
      direction,
    });
    options.push(...localGtfsOptions);
  }

  if (!options.length) {
    if (sharedSystems.length) {
      reasons.push(
        `No scheduled bus route matched ${originLabel} → ${destinationLabel} in ${sharedSystems.map((s) => s.name).join(', ')}.`
      );
    } else {
      reasons.push(
        'No single India GTFS / Reclaim City bus network covers both the origin and destination (common for inter-state bus routes).'
      );
    }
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
  _testOnly: {
    searchLocalGtfsDirectory,
    mapReclaimOption,
    clearCache() {
      busCache.clear();
    },
  },
};

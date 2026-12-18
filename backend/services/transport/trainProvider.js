const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { estimateDrivingRoute } = require('../itineraryResearchService');
const { resolveNearbyRailwayStations } = require('./stationLookupService');

const TRAIN_CACHE_TTL_MS = 30 * 60 * 1000;
const trainCache = new Map();

function getCachedTrain(key) {
  const hit = trainCache.get(key);
  if (!hit || hit.expiresAt <= Date.now()) return null;
  return hit.value;
}

function setCachedTrain(key, value) {
  trainCache.set(key, { value, expiresAt: Date.now() + TRAIN_CACHE_TTL_MS });
  return value;
}

function finiteNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function parseClockMinutes(clockStr) {
  const match = String(clockStr || '').trim().match(/^(\d{1,2}):(\d{2})/);
  if (!match) return null;
  const hours = Number(match[1]);
  const mins = Number(match[2]);
  if (hours < 0 || hours > 23 || mins < 0 || mins > 59) return null;
  return hours * 60 + mins;
}

function parseDurationFromString(raw) {
  if (typeof raw === 'number' && Number.isFinite(raw)) return Math.round(raw);
  const text = String(raw || '').trim();
  if (!text) return null;
  const hm = text.match(/(\d+)\s*h(?:ours?|rs?)?\s*(?:(\d+)\s*m(?:ins?)?)?/i);
  if (hm) return Number(hm[1]) * 60 + Number(hm[2] || 0);
  const colon = text.match(/^(\d{1,2}):(\d{2})$/);
  if (colon) return Number(colon[1]) * 60 + Number(colon[2]);
  return null;
}

function computeScheduleDurationMinutes(depTime, arrTime, explicitDuration) {
  const explicit = parseDurationFromString(explicitDuration);
  if (explicit !== null && explicit > 0) return explicit;
  const dep = parseClockMinutes(depTime);
  const arr = parseClockMinutes(arrTime);
  if (dep === null || arr === null) return null;
  let diff = arr - dep;
  if (diff <= 0) diff += 24 * 60;
  return diff;
}

async function fetchRailCoreJson(pathname, params = {}) {
  const apiKey = process.env.RAILCORE_API_KEY?.trim();
  if (!apiKey) return null;
  const base = (process.env.RAILCORE_BASE_URL || 'https://ir.railcore.tech/v1').replace(/\/+$/, '');
  const url = new URL(`${base}${pathname}`);
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      url.searchParams.set(k, String(v).trim());
    }
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(url.toString(), {
      signal: controller.signal,
      headers: {
        'X-RailCore-Key': apiKey,
        Accept: 'application/json',
      },
    });
    if (!response.ok) {
      const error = new Error(`RailCore API returned HTTP ${response.status}`);
      error.statusCode = response.status;
      throw error;
    }
    return await response.json().catch(() => null);
  } finally {
    clearTimeout(timer);
  }
}

function extractRailCoreFare(train, fareLookupMap) {
  // Check fares embedded on train object first
  const fareCandidates = [];
  const rawFares = train.fares || train.fare || train.classes || fareLookupMap.get(String(train.trainNumber || train.number || ''));
  if (Array.isArray(rawFares)) {
    for (const entry of rawFares) {
      const amount = finiteNumber(entry.fare ?? entry.amount ?? entry.price ?? entry.totalFare);
      if (amount !== null && amount > 0) {
        fareCandidates.push({
          classCode: String(entry.class || entry.classCode || entry.code || '').toUpperCase(),
          amount: Math.round(amount),
        });
      }
    }
  } else if (rawFares && typeof rawFares === 'object') {
    for (const [key, val] of Object.entries(rawFares)) {
      const amount = finiteNumber(typeof val === 'object' ? val?.fare ?? val?.amount ?? val?.total : val);
      if (amount !== null && amount > 0) {
        fareCandidates.push({ classCode: key.toUpperCase(), amount: Math.round(amount) });
      }
    }
  }

  if (!fareCandidates.length) return null;
  // Prefer 3A / SL / CC / lowest verified class fare
  const preferredOrder = ['3A', '3E', 'SL', 'CC', '2S', '2A', 'EC', '1A'];
  fareCandidates.sort((a, b) => {
    const aIdx = preferredOrder.indexOf(a.classCode);
    const bIdx = preferredOrder.indexOf(b.classCode);
    if (aIdx !== -1 && bIdx !== -1) return aIdx - bIdx;
    if (aIdx !== -1) return -1;
    if (bIdx !== -1) return 1;
    return a.amount - b.amount;
  });
  return {
    selected: fareCandidates[0],
    allClasses: fareCandidates,
  };
}

/**
 * Searches RailCore Indian Railways API between nearest resolved stations.
 */
async function searchRailCoreTrains({
  originStation,
  destinationStation,
  originPoint,
  destinationPoint,
  originLabel,
  destinationLabel,
  date,
  direction,
  travelerCount,
}) {
  const apiKey = process.env.RAILCORE_API_KEY?.trim();
  if (!apiKey || !originStation?.code || !destinationStation?.code) {
    return { options: [], reason: '' };
  }

  const cacheKey = `railcore:trains:${originStation.code}:${destinationStation.code}:${date}`;
  let payload = getCachedTrain(cacheKey);
  if (!payload) {
    try {
      payload = await fetchRailCoreJson('/routes/trains', {
        from: originStation.code,
        to: destinationStation.code,
        date,
        quota: 'GN',
        match: 'city',
      });
      if (payload) setCachedTrain(cacheKey, payload);
    } catch (error) {
      return {
        options: [],
        reason: `RailCore train search (${originStation.code} → ${destinationStation.code}) failed (${error.message}).`,
      };
    }
  }

  const rawTrains = Array.isArray(payload?.data?.trains)
    ? payload.data.trains
    : Array.isArray(payload?.trains)
    ? payload.trains
    : Array.isArray(payload?.data)
    ? payload.data
    : [];

  if (!rawTrains.length) {
    return {
      options: [],
      reason: `No scheduled trains found between ${originStation.name} (${originStation.code}) and ${destinationStation.name} (${destinationStation.code}) on ${date}.`,
    };
  }

  // Optional fare search across route
  const fareLookupMap = new Map();
  try {
    const farePayload = await fetchRailCoreJson('/fares/search', {
      from: originStation.code,
      to: destinationStation.code,
      date,
    });
    const fareRows = Array.isArray(farePayload?.data?.trains)
      ? farePayload.data.trains
      : Array.isArray(farePayload?.data)
      ? farePayload.data
      : [];
    fareRows.forEach((row) => {
      const num = String(row.trainNumber || row.train_number || row.number || '').trim();
      if (num) fareLookupMap.set(num, row.fares || row.classes || row);
    });
  } catch {
    // Non-fatal: train schedule still renders with fare unavailable if fare lookup fails
  }

  const [accessRoad, egressRoad] = await Promise.all([
    originStation.lat && originStation.lon && (originStation.distanceKm || 0) > 12
      ? estimateDrivingRoute(originPoint, { lat: originStation.lat, lon: originStation.lon })
      : Promise.resolve(null),
    destinationStation.lat && destinationStation.lon && (destinationStation.distanceKm || 0) > 12
      ? estimateDrivingRoute({ lat: destinationStation.lat, lon: destinationStation.lon }, destinationPoint)
      : Promise.resolve(null),
  ]);

  const fetchedAtIso = new Date().toISOString();
  const options = rawTrains.slice(0, 6).map((train) => {
    const trainNumber = String(train.trainNumber || train.train_number || train.number || '').trim();
    const trainName = String(train.trainName || train.train_name || train.name || '').trim();
    const depCode = String(train.fromStationCode || train.from || originStation.code).trim();
    const arrCode = String(train.toStationCode || train.to || destinationStation.code).trim();
    const depName = String(train.fromStationName || originStation.name).trim();
    const arrName = String(train.toStationName || destinationStation.name).trim();
    const depTime = String(train.departureTime || train.departure || train.fromTime || '').trim();
    const arrTime = String(train.arrivalTime || train.arrival || train.toTime || '').trim();
    const railDuration = computeScheduleDurationMinutes(depTime, arrTime, train.duration || train.travelTime);
    const railDistanceKm = finiteNumber(train.distanceKm ?? train.distance);
    const fareInfo = extractRailCoreFare(train, fareLookupMap);

    const legs = [];
    if (accessRoad) {
      legs.push({
        mode: 'Station transfer by road',
        operator: 'Local road transfer',
        departurePoint: originLabel,
        arrivalPoint: `${depName} (${depCode})`,
        durationMinutes: accessRoad.durationMinutes,
        distanceKm: accessRoad.distanceKm,
        fareAmount: null,
        fareCurrency: '',
        farePerPersonINR: null,
        fareStatus: 'unavailable',
        fareSource: 'Station transfer fare not supplied by OSRM.',
        source: 'OSRM + OpenStreetMap',
        sourceUrl: 'https://project-osrm.org/docs/v26.5.0/http/',
        departureAt: '',
        arrivalAt: '',
      });
    }

    legs.push({
      mode: 'Train',
      operator: trainNumber ? `${trainNumber} ${trainName}`.trim() : trainName || 'Indian Railways',
      departurePoint: `${depName} (${depCode})`,
      arrivalPoint: `${arrName} (${arrCode})`,
      durationMinutes: railDuration,
      distanceKm: railDistanceKm,
      fareAmount: fareInfo ? fareInfo.selected.amount : null,
      fareCurrency: fareInfo ? 'INR' : '',
      farePerPersonINR: fareInfo ? fareInfo.selected.amount : null,
      fareStatus: fareInfo ? 'provider' : 'unavailable',
      fareSource: fareInfo
        ? `RailCore API (${fareInfo.selected.classCode || 'Standard'} class)`
        : 'Fare unavailable from RailCore for this train.',
      source: 'RailCore Indian Railways API',
      sourceUrl: 'https://railcore.tech/developers/irctc-api',
      departureAt: depTime,
      arrivalAt: arrTime,
    });

    if (egressRoad) {
      legs.push({
        mode: 'Station transfer by road',
        operator: 'Local road transfer',
        departurePoint: `${arrName} (${arrCode})`,
        arrivalPoint: destinationLabel,
        durationMinutes: egressRoad.durationMinutes,
        distanceKm: egressRoad.distanceKm,
        fareAmount: null,
        fareCurrency: '',
        farePerPersonINR: null,
        fareStatus: 'unavailable',
        fareSource: 'Station transfer fare not supplied by OSRM.',
        source: 'OSRM + OpenStreetMap',
        sourceUrl: 'https://project-osrm.org/docs/v26.5.0/http/',
        departureAt: '',
        arrivalAt: '',
      });
    }

    const totalDuration =
      (railDuration || 0) + (accessRoad?.durationMinutes || 0) + (egressRoad?.durationMinutes || 0) || null;
    const hasTransfers = Boolean(accessRoad || egressRoad);
    const fareIncludesTransfers = !hasTransfers && Boolean(fareInfo);
    const farePerPersonINR = fareInfo && !hasTransfers ? fareInfo.selected.amount : null;

    return {
      id: `railcore-${direction}-${trainNumber || crypto.randomUUID()}`,
      mode: 'train',
      modeLabel: hasTransfers ? 'Train + station road transfer' : 'Train',
      operator: trainNumber ? `${trainNumber} · ${trainName}`.trim() : trainName || 'Indian Railways',
      trainNumber,
      trainName,
      departurePoint: originLabel,
      arrivalPoint: destinationLabel,
      departureStation: `${depName} (${depCode})`,
      arrivalStation: `${arrName} (${arrCode})`,
      departureAt: depTime,
      arrivalAt: arrTime,
      durationMinutes: totalDuration,
      transferCount: (accessRoad ? 1 : 0) + (egressRoad ? 1 : 0) + Math.max(0, Number(train.transfers) || 0),
      fareAmount: fareInfo ? fareInfo.selected.amount : null,
      fareCurrency: fareInfo ? 'INR' : '',
      groupFareAmount: fareInfo ? fareInfo.selected.amount * travelerCount : null,
      farePerPersonINR,
      groupFareINR: farePerPersonINR === null ? null : farePerPersonINR * travelerCount,
      flightFarePerPersonINR: null,
      fareStatus: fareInfo ? (hasTransfers ? 'partial' : 'provider') : 'unavailable',
      fareSource: fareInfo
        ? hasTransfers
          ? `Train fare ₹${fareInfo.selected.amount.toLocaleString('en-IN')} (${fareInfo.selected.classCode}) from RailCore; station transfer fares are not included.`
          : `RailCore API (${fareInfo.selected.classCode || 'Standard'} class${fareInfo.allClasses.length > 1 ? `; options: ${fareInfo.allClasses.map((c) => `${c.classCode} ₹${c.amount}`).join(', ')}` : ''}).`
        : 'Schedule returned by RailCore API; fare unavailable.',
      fareIncludesTransfers,
      budgetImpactIncluded: farePerPersonINR !== null,
      source: 'RailCore Indian Railways API',
      dataFreshness: 'Live schedule · RailCore API',
      lastUpdatedAt: fetchedAtIso,
      sourceUrl: 'https://railcore.tech/developers/irctc-api',
      bookingUrl: `https://www.irctc.co.in/nget/train-search`,
      legs,
    };
  });

  return { options, reason: '' };
}

/**
 * Optional read-only static Railpull dataset support when RAILPULL_DATA_DIR is supplied by developer.
 * Reads pre-exported schedules.jsonl / trains.csv without scraping NTES from the backend.
 */
async function searchLocalRailpullDataset({
  originStation,
  destinationStation,
  originLabel,
  destinationLabel,
  direction,
}) {
  const dir = process.env.RAILPULL_DATA_DIR?.trim();
  if (!dir || !originStation?.code || !destinationStation?.code) return { options: [], reason: '' };
  const schedulesPath = path.join(dir, 'schedules.jsonl');
  if (!fs.existsSync(schedulesPath)) return { options: [], reason: '' };

  try {
    const raw = fs.readFileSync(schedulesPath, 'utf8');
    const lines = raw.split(/\r?\n/).filter(Boolean);
    const matches = [];
    for (const line of lines) {
      let train;
      try {
        train = JSON.parse(line);
      } catch {
        continue;
      }
      const stops = Array.isArray(train.stops) ? train.stops : Array.isArray(train.schedule) ? train.schedule : [];
      const fromIdx = stops.findIndex((s) => String(s.station_code || s.code || '').toUpperCase() === originStation.code);
      const toIdx = stops.findIndex((s) => String(s.station_code || s.code || '').toUpperCase() === destinationStation.code);
      if (fromIdx !== -1 && toIdx > fromIdx) {
        const fromStop = stops[fromIdx];
        const toStop = stops[toIdx];
        const depTime = String(fromStop.departure || fromStop.departureTime || '').trim();
        const arrTime = String(toStop.arrival || toStop.arrivalTime || '').trim();
        const durationMinutes = computeScheduleDurationMinutes(depTime, arrTime, null);
        const distKm =
          finiteNumber(toStop.distance) !== null && finiteNumber(fromStop.distance) !== null
            ? Math.max(0, Number(toStop.distance) - Number(fromStop.distance))
            : null;
        matches.push({
          id: `railpull-${direction}-${train.train_number || train.number || crypto.randomUUID()}`,
          mode: 'train',
          modeLabel: 'Train',
          operator: `${train.train_number || train.number || ''} · ${train.train_name || train.name || 'Indian Railways'}`.trim(),
          trainNumber: String(train.train_number || train.number || ''),
          trainName: String(train.train_name || train.name || ''),
          departurePoint: originLabel,
          arrivalPoint: destinationLabel,
          departureStation: `${fromStop.station_name || originStation.name} (${originStation.code})`,
          arrivalStation: `${toStop.station_name || destinationStation.name} (${destinationStation.code})`,
          departureAt: depTime,
          arrivalAt: arrTime,
          durationMinutes,
          transferCount: 0,
          fareAmount: null,
          fareCurrency: '',
          groupFareAmount: null,
          farePerPersonINR: null,
          groupFareINR: null,
          flightFarePerPersonINR: null,
          fareStatus: 'unavailable',
          fareSource: 'Static Railpull GTFS/NTES timetable does not include live ticket fares.',
          fareIncludesTransfers: false,
          budgetImpactIncluded: false,
          source: 'Railpull static timetable',
          dataFreshness: 'Static GTFS/NTES dataset',
          lastUpdatedAt: new Date().toISOString(),
          sourceUrl: 'https://github.com/shwetankg07/railpull',
          bookingUrl: 'https://www.irctc.co.in/nget/train-search',
          legs: [
            {
              mode: 'Train',
              operator: `${train.train_number || ''} ${train.train_name || ''}`.trim(),
              departurePoint: `${fromStop.station_name || originStation.name} (${originStation.code})`,
              arrivalPoint: `${toStop.station_name || destinationStation.name} (${destinationStation.code})`,
              durationMinutes,
              distanceKm: distKm,
              fareAmount: null,
              fareCurrency: '',
              farePerPersonINR: null,
              fareStatus: 'unavailable',
              fareSource: 'Fares unavailable in static dataset.',
              source: 'Railpull static timetable',
              sourceUrl: 'https://github.com/shwetankg07/railpull',
              departureAt: depTime,
              arrivalAt: arrTime,
            },
          ],
        });
      }
      if (matches.length >= 6) break;
    }
    return { options: matches, reason: '' };
  } catch {
    return { options: [], reason: '' };
  }
}

/**
 * Searches verified train options between origin and destination points.
 * Note: Loko (loko.devh.in) restricts automated server-side queries and is excluded.
 */
async function searchTrainOptions({
  originPoint,
  endpointPoint,
  originLabel,
  destinationLabel,
  date,
  direction,
  travelerCount,
}) {
  const [originStations, destinationStations] = await Promise.all([
    resolveNearbyRailwayStations(originLabel, originPoint),
    resolveNearbyRailwayStations(destinationLabel, endpointPoint),
  ]);

  const nearestOrigin = originStations[0] || null;
  const nearestDest = destinationStations[0] || null;
  const reasons = [];
  let options = [];

  if (process.env.RAILCORE_API_KEY?.trim()) {
    const codedOrigin = originStations.find((s) => s.code);
    const codedDest = destinationStations.find((s) => s.code);
    if (codedOrigin && codedDest) {
      const railCoreRes = await searchRailCoreTrains({
        originStation: codedOrigin,
        destinationStation: codedDest,
        originPoint,
        destinationPoint: endpointPoint,
        originLabel,
        destinationLabel,
        date,
        direction,
        travelerCount,
      });
      options = railCoreRes.options;
      if (railCoreRes.reason) reasons.push(railCoreRes.reason);
    } else {
      reasons.push('Could not match railway station codes for this origin/destination pair.');
    }
  } else {
    const railpullRes = await searchLocalRailpullDataset({
      originStation: originStations.find((s) => s.code),
      destinationStation: destinationStations.find((s) => s.code),
      originLabel,
      destinationLabel,
      direction,
    });
    options = railpullRes.options;
    if (!options.length) {
      const stationHint =
        nearestOrigin && nearestDest
          ? ` Nearest stations identified via OpenStreetMap: ${nearestOrigin.name}${nearestOrigin.distanceKm !== null ? ` (${nearestOrigin.distanceKm} km from start)` : ''} → ${nearestDest.name}${nearestDest.distanceKm !== null ? ` (${nearestDest.distanceKm} km from destination)` : ''}.`
          : '';
      reasons.push(
        `Live Indian Railways schedule provider (RAILCORE_API_KEY) is not configured.${stationHint} Loko API is excluded because its terms prohibit automated server-side queries.`
      );
    }
  }

  return {
    options,
    nearbyStations: {
      origin: originStations.slice(0, 3),
      destination: destinationStations.slice(0, 3),
    },
    reason: reasons.join(' ').trim(),
  };
}

module.exports = {
  searchTrainOptions,
  _testOnly: {
    computeScheduleDurationMinutes,
    extractRailCoreFare,
    clearCache() {
      trainCache.clear();
    },
  },
};

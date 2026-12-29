const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { estimateDrivingRoute } = require('../googleRoutesService');
const {
  resolveNearbyRailwayStations,
  fetchRailCoreStationByCode,
  haversineKm,
} = require('./stationLookupService');

const TRAIN_CACHE_TTL_MS = 15 * 60 * 1000;
const trainCache = new Map();

// Conservative Indian local cab/auto transfer model for >12 km station road access/egress legs (INR).
const STATION_TRANSFER_BASE_INR = 60;
const STATION_TRANSFER_PER_KM_INR = 18;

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

function addMinutesToClock(clockStr, addMinutes) {
  const start = parseClockMinutes(clockStr);
  if (start === null) return '';
  const total = (start + Math.max(0, Math.round(addMinutes))) % (24 * 60);
  const hh = String(Math.floor(total / 60)).padStart(2, '0');
  const mm = String(total % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

function computeTransferWaitMinutes(arrivalClock, nextDepartureClock) {
  const arr = parseClockMinutes(arrivalClock);
  const dep = parseClockMinutes(nextDepartureClock);
  if (arr === null || dep === null) return null;
  let diff = dep - arr;
  if (diff < 0) diff += 24 * 60;
  return diff;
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

function estimateRoadTransferCost(distanceKm, travelerCount) {
  const km = finiteNumber(distanceKm);
  if (km === null || km <= 0) return null;
  const passengers = Math.max(1, Math.round(Number(travelerCount) || 1));
  const totalVehicleCostINR = Math.round(STATION_TRANSFER_BASE_INR + km * STATION_TRANSFER_PER_KM_INR);
  const perPersonCostINR = Math.round(totalVehicleCostINR / passengers);
  return {
    distanceKm: Number(km.toFixed(1)),
    totalVehicleCostINR,
    perPersonCostINR,
    passengers,
  };
}

function railCoreHeaders(apiKey) {
  return {
    'X-RailCore-Key': apiKey,
    Accept: 'application/json',
  };
}

async function fetchRailCoreJson(pathname, params = {}, options = {}) {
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
  const timer = setTimeout(() => controller.abort(), 14000);
  try {
    const fetchOpts = {
      method: options.method || 'GET',
      signal: controller.signal,
      headers: {
        ...railCoreHeaders(apiKey),
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(options.body ? { body: JSON.stringify(options.body) } : {}),
    };
    const response = await fetch(url.toString(), fetchOpts);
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

/**
 * Normalizes class-wise fares and seat availability from RailCore v1 `availability_summary`,
 * embedded `fares` / `classes`, or `/fares/search` / `/fares/estimate`.
 */
function extractRailCoreFare(train, fareLookupMap) {
  const byClass = new Map();

  const upsertClass = (classCodeRaw, fareRaw, status = '', availabilityText = '') => {
    const classCode = String(classCodeRaw || '').trim().toUpperCase();
    const amount = finiteNumber(fareRaw);
    if (!classCode && (amount === null || amount <= 0)) return;
    const existing = byClass.get(classCode) || { classCode, fareINR: null, status: '', availabilityText: '' };
    if (amount !== null && amount > 0) existing.fareINR = Math.round(amount);
    if (status) existing.status = String(status);
    if (availabilityText) existing.availabilityText = String(availabilityText);
    if (classCode) byClass.set(classCode, existing);
  };

  // 1. RailCore OpenAPI v1 `availability_summary`
  if (Array.isArray(train.availability_summary)) {
    for (const item of train.availability_summary) {
      upsertClass(item.class_code || item.classCode, item.fare, item.status, item.text || item.availability_text);
    }
  }

  // 2. Embedded fares/classes or `/fares/search` map
  const trainNo = String(train.train_number || train.trainNumber || train.number || '').trim();
  const rawSources = [train.fares, train.fare, train.classes, fareLookupMap.get(trainNo)].filter(Boolean);

  for (const rawFares of rawSources) {
    if (Array.isArray(rawFares)) {
      for (const entry of rawFares) {
        if (typeof entry === 'string') {
          upsertClass(entry, null);
        } else if (entry && typeof entry === 'object') {
          upsertClass(
            entry.class_code || entry.class || entry.classCode || entry.code,
            entry.fare ?? entry.total_fare ?? entry.amount ?? entry.price ?? entry.totalFare,
            entry.status,
            entry.text || entry.availability_text
          );
        }
      }
    } else if (typeof rawFares === 'object') {
      for (const [key, val] of Object.entries(rawFares)) {
        const amount = finiteNumber(typeof val === 'object' ? val?.fare ?? val?.total_fare ?? val?.amount ?? val?.total : val);
        upsertClass(key, amount, val?.status, val?.text);
      }
    }
  }

  const allClasses = [...byClass.values()];
  const pricedClasses = allClasses.filter((c) => finiteNumber(c.fareINR) !== null && c.fareINR > 0);
  if (!pricedClasses.length) {
    return allClasses.length ? { selected: null, allClasses } : null;
  }

  const preferredOrder = ['3A', '3E', 'SL', 'CC', '2S', '2A', 'EC', '1A'];
  pricedClasses.sort((a, b) => {
    const aIdx = preferredOrder.indexOf(a.classCode);
    const bIdx = preferredOrder.indexOf(b.classCode);
    if (aIdx !== -1 && bIdx !== -1) return aIdx - bIdx;
    if (aIdx !== -1) return -1;
    if (bIdx !== -1) return 1;
    return a.fareINR - b.fareINR;
  });

  return {
    selected: { classCode: pricedClasses[0].classCode, amount: pricedClasses[0].fareINR },
    allClasses,
  };
}

/**
 * Dynamically generates prioritized multi-station (origin, destination) pairs without blowing rate limits.
 */
function buildStationCombinations(originStations, destinationStations, maxPairs = 6) {
  const codedOrigins = originStations.filter((s) => s.code);
  const codedDests = destinationStations.filter((s) => s.code);
  if (!codedOrigins.length || !codedDests.length) return [];

  const pairs = [];
  const seen = new Set();

  // Rank each pair by origin/dest priority (preferring major junctions + accessible distance)
  for (let i = 0; i < Math.min(4, codedOrigins.length); i += 1) {
    for (let j = 0; j < Math.min(4, codedDests.length); j += 1) {
      const o = codedOrigins[i];
      const d = codedDests[j];
      if (o.code === d.code) continue;
      const key = `${o.code}->${d.code}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const priorityScore =
        i * 15 +
        j * 15 +
        (o.isMajor ? 0 : 12) +
        (d.isMajor ? 0 : 12) +
        ((o.distanceKm ?? 10) * 0.25) +
        ((d.distanceKm ?? 10) * 0.15);
      pairs.push({ originStation: o, destinationStation: d, key, priorityScore });
    }
  }

  pairs.sort((a, b) => a.priorityScore - b.priorityScore);
  return pairs.slice(0, maxPairs);
}

/**
 * Queries RailCore across multiple station combinations using `/journeys/compare` batch endpoint first,
 * with fallback to `/routes/trains` per pair. Respects 429 rate limits and caches responses.
 */
async function queryRailCoreCombinations(combinations, date) {
  const apiKey = process.env.RAILCORE_API_KEY?.trim();
  if (!apiKey || !combinations.length) return { routeBuckets: [], errors: [] };

  const routeBuckets = [];
  const errors = [];
  const uncached = [];

  for (const combo of combinations) {
    const cacheKey = `railcore:trains:${combo.originStation.code}:${combo.destinationStation.code}:${date}`;
    const hit = getCachedTrain(cacheKey);
    if (hit) {
      routeBuckets.push({ combo, ...hit });
    } else {
      uncached.push(combo);
    }
  }

  // Try batch POST /journeys/compare (up to 5 pairs in 1 call per RailCore OpenAPI v1 spec)
  if (uncached.length >= 2) {
    const batch = uncached.slice(0, 5);
    try {
      const comparePayload = await fetchRailCoreJson(
        '/journeys/compare',
        { trains: 'all' },
        {
          method: 'POST',
          body: {
            journeys: batch.map((c) => ({
              from: c.originStation.code,
              to: c.destinationStation.code,
              date,
              quota: 'GN',
            })),
          },
        }
      );
      const results = Array.isArray(comparePayload?.data?.results) ? comparePayload.data.results : [];
      if (results.length) {
        results.forEach((resItem, idx) => {
          const combo = batch[idx] || batch[0];
          const trains = Array.isArray(resItem?.trains) ? resItem.trains : [];
          if (trains.length) {
            const bucketData = { trains, matchedBy: resItem.matched_by || 'station' };
            setCachedTrain(
              `railcore:trains:${combo.originStation.code}:${combo.destinationStation.code}:${date}`,
              bucketData
            );
            routeBuckets.push({ combo, ...bucketData });
          }
        });
        return { routeBuckets, errors };
      }
    } catch (error) {
      if (error.statusCode === 429) {
        errors.push('RailCore rate limit reached during multi-station compare.');
        return { routeBuckets, errors };
      }
      // 404/405/not implemented -> fall through to /routes/trains per pair cleanly
    }
  }

  // Individual GET /routes/trains across top pairs (with rate-limit stop)
  for (const combo of uncached.slice(0, 5)) {
    const cacheKey = `railcore:trains:${combo.originStation.code}:${combo.destinationStation.code}:${date}`;
    try {
      const payload = await fetchRailCoreJson('/routes/trains', {
        from: combo.originStation.code,
        to: combo.destinationStation.code,
        date,
        quota: 'GN',
        match: 'city',
        trains: 'all',
      });
      const trains = Array.isArray(payload?.data?.trains)
        ? payload.data.trains
        : Array.isArray(payload?.trains)
        ? payload.trains
        : Array.isArray(payload?.data)
        ? payload.data
        : [];
      const bucketData = { trains, matchedBy: payload?.data?.matched_by || 'city' };
      if (trains.length) {
        setCachedTrain(cacheKey, bucketData);
        routeBuckets.push({ combo, ...bucketData });
      }
      // If RailCore `matched_by === 'city'` already returned multi-station results covering major terminals, stop early to save credits
      if (bucketData.matchedBy === 'city' && trains.length >= 6) {
        break;
      }
    } catch (error) {
      if (error.statusCode === 429) {
        errors.push('RailCore API rate limit reached; showing stations checked so far.');
        break;
      }
      if (error.statusCode !== 404) {
        errors.push(`RailCore (${combo.key}): ${error.message}`);
      }
    }
  }

  return { routeBuckets, errors };
}

/**
 * Fetches `/fares/search` once per unique boarded station-pair that lacks inline fares.
 */
async function enrichFaresForPairs(pairs, date) {
  const fareLookupMap = new Map();
  for (const pairKey of [...pairs].slice(0, 3)) {
    const [from, to] = pairKey.split('->');
    const cacheKey = `railcore:fares:${from}:${to}:${date}`;
    let farePayload = getCachedTrain(cacheKey);
    if (!farePayload) {
      try {
        farePayload = await fetchRailCoreJson('/fares/search', { from, to, date, quota: 'GN' });
        if (farePayload) setCachedTrain(cacheKey, farePayload);
      } catch {
        continue;
      }
    }
    const fareRows = Array.isArray(farePayload?.data?.trains)
      ? farePayload.data.trains
      : Array.isArray(farePayload?.data)
      ? farePayload.data
      : [];
    fareRows.forEach((row) => {
      const num = String(row.train_number || row.trainNumber || row.number || '').trim();
      if (num) fareLookupMap.set(num, row.fares || row.classes || row);
    });
  }
  return fareLookupMap;
}

/**
 * Searches verified RailCore Indian Railways options across multiple station pairs,
 * computes first/last-mile OSRM road transfer distances/costs separately, and ranks results.
 */
async function searchRailCoreMultiStation({
  originStations,
  destinationStations,
  originPoint,
  destinationPoint,
  originLabel,
  destinationLabel,
  date,
  direction,
  travelerCount,
}) {
  const combinations = buildStationCombinations(originStations, destinationStations, 6);
  if (!combinations.length) {
    return {
      options: [],
      searchedCombinations: [],
      reason: 'Could not match railway station codes for this origin/destination pair.',
    };
  }

  const searchedCombinations = combinations.map((c) => c.key);
  const { routeBuckets, errors } = await queryRailCoreCombinations(combinations, date);

  if (!routeBuckets.length) {
    return {
      options: [],
      searchedCombinations,
      reason:
        errors[0] ||
        `No scheduled trains found across ${searchedCombinations.slice(0, 4).join(', ')} on ${date}.`,
    };
  }

  // Station coordinate index for accurate OSRM station transfers
  const stationByCode = new Map();
  [...originStations, ...destinationStations].forEach((s) => {
    if (s.code) stationByCode.set(s.code, s);
  });

  // Deduplicate trains returned across city/multi-station queries
  const dedupedTrains = new Map();
  const pairsMissingFares = new Set();

  for (const { combo, trains } of routeBuckets) {
    for (const train of trains) {
      const trainNumber = String(train.train_number || train.trainNumber || train.number || '').trim();
      const depCode = String(train.from_station_code || train.fromStationCode || train.from || combo.originStation.code).trim().toUpperCase();
      const arrCode = String(train.to_station_code || train.toStationCode || train.to || combo.destinationStation.code).trim().toUpperCase();
      const dedupeKey = `${trainNumber || train.train_name}:${depCode}->${arrCode}`;
      if (!dedupedTrains.has(dedupeKey)) {
        dedupedTrains.set(dedupeKey, { train, combo, depCode, arrCode });
        const hasInlineFare =
          Array.isArray(train.availability_summary) &&
          train.availability_summary.some((a) => finiteNumber(a.fare) > 0);
        if (!hasInlineFare && !train.fares) {
          pairsMissingFares.add(`${depCode}->${arrCode}`);
        }
      }
    }
  }

  const fareLookupMap = pairsMissingFares.size
    ? await enrichFaresForPairs(pairsMissingFares, date)
    : new Map();

  // Resolve coordinates + OSRM station road transfers (>12 km threshold separates intra-city station access from hub transfers)
  const transferCache = new Map();
  const getTransferRoad = async (kind, stCode, stName) => {
    const key = `${kind}:${stCode}`;
    if (transferCache.has(key)) return transferCache.get(key);

    let st = stationByCode.get(stCode);
    if (!st || st.lat === null || st.lon === null) {
      const fetched = await fetchRailCoreStationByCode(stCode);
      if (fetched) {
        st = { ...fetched, source: 'RailCore API' };
        stationByCode.set(stCode, st);
      }
    }
    if (!st || !Number.isFinite(st.lat) || !Number.isFinite(st.lon)) {
      transferCache.set(key, null);
      return null;
    }

    const fromPt = kind === 'access' ? originPoint : { lat: st.lat, lon: st.lon };
    const toPt = kind === 'access' ? { lat: st.lat, lon: st.lon } : destinationPoint;
    const straightDist = haversineKm(fromPt, toPt);
    if (straightDist <= 12) {
      transferCache.set(key, null);
      return null;
    }

    const road = await estimateDrivingRoute(fromPt, toPt);
    const val = road ? { ...road, station: st, stationName: stName || st.name } : null;
    transferCache.set(key, val);
    return val;
  };

  const fetchedAtIso = new Date().toISOString();
  const entries = [...dedupedTrains.values()].slice(0, 12);

  // If still missing fares for top 3 entries, try /fares/estimate rate-safely
  for (const item of entries.slice(0, 3)) {
    const num = String(item.train.train_number || item.train.trainNumber || '').trim();
    const fareCheck = extractRailCoreFare(item.train, fareLookupMap);
    if ((!fareCheck || !fareCheck.selected) && num) {
      const estKey = `railcore:est:${num}:${item.depCode}:${item.arrCode}`;
      let estPayload = getCachedTrain(estKey);
      if (!estPayload) {
        try {
          estPayload = await fetchRailCoreJson('/fares/estimate', {
            train_number: num,
            from: item.depCode,
            to: item.arrCode,
            quota: 'GN',
          });
          if (estPayload) setCachedTrain(estKey, estPayload);
        } catch {
          estPayload = null;
        }
      }
      if (Array.isArray(estPayload?.data?.fares)) {
        fareLookupMap.set(num, estPayload.data.fares);
      }
    }
  }

  const rawOptions = await Promise.all(
    entries.map(async ({ train, combo, depCode, arrCode }) => {
      const trainNumber = String(train.train_number || train.trainNumber || train.number || '').trim();
      const trainName = String(
        train.extended_train_name || train.train_name || train.trainName || train.name || ''
      ).trim();
      const depName = String(
        train.from_station_name || train.fromStationName || stationByCode.get(depCode)?.name || combo.originStation.name
      ).trim();
      const arrName = String(
        train.to_station_name || train.toStationName || stationByCode.get(arrCode)?.name || combo.destinationStation.name
      ).trim();
      const depTime = String(train.departure_time || train.departureTime || train.departure || train.fromTime || '').trim();
      const arrTime = String(train.arrival_time || train.arrivalTime || train.arrival || train.toTime || '').trim();
      const railDuration = computeScheduleDurationMinutes(
        depTime,
        arrTime,
        train.duration_minutes ?? train.duration ?? train.travelTime
      );
      const railDistanceKm = finiteNumber(train.distance_km ?? train.distanceKm ?? train.distance);
      const fareInfo = extractRailCoreFare(train, fareLookupMap);

      const [accessRoad, egressRoad] = await Promise.all([
        getTransferRoad('access', depCode, depName),
        getTransferRoad('egress', arrCode, arrName),
      ]);

      const accessTransfer = accessRoad ? estimateRoadTransferCost(accessRoad.distanceKm, travelerCount) : null;
      const egressTransfer = egressRoad ? estimateRoadTransferCost(egressRoad.distanceKm, travelerCount) : null;

      const legs = [];
      if (accessRoad && accessTransfer) {
        legs.push({
          mode: 'Station transfer by road',
          operator: 'First-mile cab / auto (estimated)',
          departurePoint: originLabel,
          arrivalPoint: `${depName} (${depCode})`,
          durationMinutes: accessRoad.durationMinutes,
          distanceKm: accessRoad.distanceKm,
          fareAmount: accessTransfer.perPersonCostINR,
          fareCurrency: 'INR',
          farePerPersonINR: accessTransfer.perPersonCostINR,
          fareStatus: 'estimated',
          fareSource: `Estimated road transfer: ₹${accessTransfer.totalVehicleCostINR.toLocaleString('en-IN')} vehicle (${accessRoad.distanceKm} km road) ÷ ${travelerCount} traveler${travelerCount === 1 ? '' : 's'}.`,
          source: 'Google Routes API',
          sourceUrl: 'https://developers.google.com/maps/documentation/routes/',
          departureAt: '',
          arrivalAt: '',
        });
      }

      const ticketFare = fareInfo?.selected?.amount ?? null;
      const selectedClassCode = fareInfo?.selected?.classCode || '';

      legs.push({
        mode: 'Train',
        operator: trainNumber ? `${trainNumber} ${trainName}`.trim() : trainName || 'Indian Railways',
        departurePoint: `${depName} (${depCode})`,
        arrivalPoint: `${arrName} (${arrCode})`,
        durationMinutes: railDuration,
        distanceKm: railDistanceKm,
        fareAmount: ticketFare,
        fareCurrency: ticketFare !== null ? 'INR' : '',
        farePerPersonINR: ticketFare,
        fareStatus: ticketFare !== null ? 'provider' : 'unavailable',
        fareSource:
          ticketFare !== null
            ? `RailCore actual fare (${selectedClassCode || 'Standard'} class)`
            : 'Schedule returned by RailCore API; fare unavailable.',
        source: 'RailCore Indian Railways API',
        sourceUrl: 'https://railcore.tech/developers/irctc-api',
        departureAt: depTime,
        arrivalAt: arrTime,
      });

      if (egressRoad && egressTransfer) {
        legs.push({
          mode: 'Station transfer by road',
          operator: 'Last-mile cab / auto (estimated)',
          departurePoint: `${arrName} (${arrCode})`,
          arrivalPoint: destinationLabel,
          durationMinutes: egressRoad.durationMinutes,
          distanceKm: egressRoad.distanceKm,
          fareAmount: egressTransfer.perPersonCostINR,
          fareCurrency: 'INR',
          farePerPersonINR: egressTransfer.perPersonCostINR,
          fareStatus: 'estimated',
          fareSource: `Estimated road transfer: ₹${egressTransfer.totalVehicleCostINR.toLocaleString('en-IN')} vehicle (${egressRoad.distanceKm} km road) ÷ ${travelerCount} traveler${travelerCount === 1 ? '' : 's'}.`,
          source: 'Google Routes API',
          sourceUrl: 'https://developers.google.com/maps/documentation/routes/',
          departureAt: '',
          arrivalAt: '',
        });
      }

      const totalDuration =
        (railDuration || 0) + (accessRoad?.durationMinutes || 0) + (egressRoad?.durationMinutes || 0) || null;
      const hasTransfers = Boolean(accessRoad || egressRoad);

      const transferCostPerPersonINR =
        (accessTransfer?.perPersonCostINR || 0) + (egressTransfer?.perPersonCostINR || 0);
      const transferVehicleCostINR =
        (accessTransfer?.totalVehicleCostINR || 0) + (egressTransfer?.totalVehicleCostINR || 0);
      const transferDistanceKm = Number(
        ((accessRoad?.distanceKm || 0) + (egressRoad?.distanceKm || 0)).toFixed(1)
      );

      // Total per-person journey cost = actual train ticket + shared road transfers (only when actual ticket is known)
      const farePerPersonINR =
        ticketFare !== null ? ticketFare + transferCostPerPersonINR : null;
      const groupFareINR =
        ticketFare !== null ? ticketFare * travelerCount + transferVehicleCostINR : null;

      const classSummaryStr =
        fareInfo?.allClasses?.filter((c) => c.fareINR).length > 1
          ? `; classes: ${fareInfo.allClasses
              .filter((c) => c.fareINR)
              .map((c) => `${c.classCode} ₹${c.fareINR}`)
              .join(', ')}`
          : '';

      return {
        id: `railcore-${direction}-${trainNumber || crypto.randomUUID()}-${depCode}-${arrCode}`,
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
        distanceKm: railDistanceKm,
        transferCount: (accessRoad ? 1 : 0) + (egressRoad ? 1 : 0) + Math.max(0, Number(train.transfers) || 0),
        transferLocations: [
          ...(accessRoad ? [`${depName} (${depCode})`] : []),
          ...(egressRoad ? [`${arrName} (${arrCode})`] : []),
        ],
        ticketFarePerPersonINR: ticketFare,
        transferCostPerPersonINR,
        transferVehicleCostINR,
        transferDistanceKm,
        fareClasses: fareInfo?.allClasses || [],
        fareAmount: farePerPersonINR,
        fareCurrency: farePerPersonINR !== null ? 'INR' : '',
        groupFareAmount: groupFareINR,
        farePerPersonINR,
        groupFareINR,
        flightFarePerPersonINR: null,
        fareType: ticketFare === null ? 'unavailable' : hasTransfers ? 'estimated' : 'actual',
        fareStatus: ticketFare !== null ? (hasTransfers ? 'partial' : 'provider') : 'unavailable',
        fareSource:
          ticketFare !== null
            ? hasTransfers
              ? `Actual RailCore ticket ₹${ticketFare.toLocaleString('en-IN')} (${selectedClassCode})${classSummaryStr} + Est. road transfer ₹${transferCostPerPersonINR.toLocaleString('en-IN')}/person (${transferDistanceKm} km road, ₹${transferVehicleCostINR.toLocaleString('en-IN')} vehicle ÷ ${travelerCount}).`
              : `RailCore API (${selectedClassCode || 'Standard'} class${classSummaryStr}).`
            : 'Schedule returned by RailCore API; fare unavailable.',
        fareIncludesTransfers: Boolean(ticketFare !== null && !hasTransfers),
        budgetImpactIncluded: farePerPersonINR !== null,
        source: 'RailCore Indian Railways API',
        dataFreshness: 'Live schedule · RailCore API',
        lastUpdatedAt: fetchedAtIso,
        sourceUrl: 'https://railcore.tech/developers/irctc-api',
        bookingUrl: 'https://www.irctc.co.in/nget/train-search',
        legs,
      };
    })
  );

  // Intelligent ranking: prefer schedules with known fares, shorter duration, lower transfer distance, and lower total cost
  rawOptions.sort((a, b) => {
    const aScore =
      (a.farePerPersonINR !== null ? 0 : 10000) +
      (a.durationMinutes ?? 1200) * 0.8 +
      (a.farePerPersonINR ?? 2000) * 0.15 +
      a.transferCount * 120;
    const bScore =
      (b.farePerPersonINR !== null ? 0 : 10000) +
      (b.durationMinutes ?? 1200) * 0.8 +
      (b.farePerPersonINR ?? 2000) * 0.15 +
      b.transferCount * 120;
    return aScore - bScore;
  });

  return {
    options: rawOptions.slice(0, 6),
    searchedCombinations,
    reason: errors.join(' ').trim(),
  };
}

/**
 * Optional read-only static Railpull dataset support when RAILPULL_DATA_DIR is supplied by developer.
 * Searches across discovered station combinations without scraping NTES.
 */
async function searchLocalRailpullDataset({
  originStations,
  destinationStations,
  originLabel,
  destinationLabel,
  direction,
}) {
  const dir = process.env.RAILPULL_DATA_DIR?.trim();
  if (!dir) return { options: [], reason: '' };
  const schedulesPath = path.join(dir, 'schedules.jsonl');
  if (!fs.existsSync(schedulesPath)) return { options: [], reason: '' };

  const originCodes = new Map(originStations.filter((s) => s.code).map((s) => [s.code, s]));
  const destCodes = new Map(destinationStations.filter((s) => s.code).map((s) => [s.code, s]));
  if (!originCodes.size || !destCodes.size) return { options: [], reason: '' };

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
      const fromIdx = stops.findIndex((s) => originCodes.has(String(s.station_code || s.code || '').toUpperCase()));
      const toIdx = stops.findIndex((s) => destCodes.has(String(s.station_code || s.code || '').toUpperCase()));
      if (fromIdx !== -1 && toIdx > fromIdx) {
        const fromStop = stops[fromIdx];
        const toStop = stops[toIdx];
        const fromCode = String(fromStop.station_code || fromStop.code || '').toUpperCase();
        const toCode = String(toStop.station_code || toStop.code || '').toUpperCase();
        const originStation = originCodes.get(fromCode);
        const destStation = destCodes.get(toCode);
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
          departureStation: `${fromStop.station_name || originStation.name} (${fromCode})`,
          arrivalStation: `${toStop.station_name || destStation.name} (${toCode})`,
          departureAt: depTime,
          arrivalAt: arrTime,
          durationMinutes,
          distanceKm: distKm,
          transferCount: 0,
          ticketFarePerPersonINR: null,
          transferCostPerPersonINR: 0,
          transferVehicleCostINR: 0,
          transferDistanceKm: 0,
          fareAmount: null,
          fareCurrency: '',
          groupFareAmount: null,
          farePerPersonINR: null,
          groupFareINR: null,
          flightFarePerPersonINR: null,
          fareType: 'unavailable',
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
              departurePoint: `${fromStop.station_name || originStation.name} (${fromCode})`,
              arrivalPoint: `${toStop.station_name || destStation.name} (${toCode})`,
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
 * Multi-station railway search across city & regional stations.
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
  let searchedCombinations = [];

  if (process.env.RAILCORE_API_KEY?.trim()) {
    const railCoreRes = await searchRailCoreMultiStation({
      originStations,
      destinationStations,
      originPoint,
      destinationPoint: endpointPoint,
      originLabel,
      destinationLabel,
      date,
      direction,
      travelerCount,
    });
    options = railCoreRes.options;
    searchedCombinations = railCoreRes.searchedCombinations;
    if (railCoreRes.reason) reasons.push(railCoreRes.reason);
  } else {
    const railpullRes = await searchLocalRailpullDataset({
      originStations,
      destinationStations,
      originLabel,
      destinationLabel,
      direction,
    });
    options = railpullRes.options;
    searchedCombinations = buildStationCombinations(originStations, destinationStations, 6).map((c) => c.key);
    if (!options.length) {
      const originList = originStations
        .slice(0, 3)
        .map((s) => `${s.name}${s.code ? ` (${s.code})` : ''}`)
        .join(', ');
      const destList = destinationStations
        .slice(0, 3)
        .map((s) => `${s.name}${s.code ? ` (${s.code})` : ''}`)
        .join(', ');
      const stationHint =
        nearestOrigin && nearestDest
          ? ` Multi-station hubs matched: [${originList}] → [${destList}].`
          : '';
      reasons.push(
        `Live Indian Railways schedule provider (RAILCORE_API_KEY) is not configured.${stationHint} Loko API is excluded because its terms prohibit automated server-side queries.`
      );
    }
  }

  return {
    options,
    searchedCombinations,
    nearbyStations: {
      origin: originStations.slice(0, 5),
      destination: destinationStations.slice(0, 5),
    },
    reason: reasons.join(' ').trim(),
  };
}

module.exports = {
  searchTrainOptions,
  buildStationCombinations,
  estimateRoadTransferCost,
  _testOnly: {
    computeScheduleDurationMinutes,
    extractRailCoreFare,
    parseClockMinutes,
    addMinutesToClock,
    computeTransferWaitMinutes,
    clearCache() {
      trainCache.clear();
    },
  },
};

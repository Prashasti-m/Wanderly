const crypto = require('crypto');

const FUEL_DEFAULTS = {
  petrol: { label: 'Petrol', mileage: 16, priceINR: 105, unit: 'L' },
  diesel: { label: 'Diesel', mileage: 20, priceINR: 94, unit: 'L' },
  cng: { label: 'CNG', mileage: 24, priceINR: 85, unit: 'kg' },
  ev: { label: 'Electric (EV)', mileage: 6.5, priceINR: 10, unit: 'kWh' },
};

function finiteNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function defaultFuelConfig(override = {}) {
  const rawType = String(override.fuelType || 'petrol').trim().toLowerCase();
  const fuelType = FUEL_DEFAULTS[rawType] ? rawType : 'petrol';
  const preset = FUEL_DEFAULTS[fuelType];
  const envPriceKey = `DEFAULT_${fuelType.toUpperCase()}_PRICE_INR`;
  const envPrice = finiteNumber(process.env[envPriceKey]);
  const mileage = finiteNumber(override.mileage);
  const fuelPriceINR = finiteNumber(override.fuelPriceINR);
  const tollOverrideINR = finiteNumber(override.tollChargesINR);
  const otherCostsINR = finiteNumber(override.otherCostsINR);
  const passengers = finiteNumber(override.passengers);

  return {
    fuelType,
    fuelLabel: preset.label,
    fuelUnit: preset.unit,
    mileage: mileage !== null && mileage > 0 ? mileage : preset.mileage,
    fuelPriceINR: fuelPriceINR !== null && fuelPriceINR >= 0 ? fuelPriceINR : (envPrice ?? preset.priceINR),
    tollOverrideINR: tollOverrideINR !== null && tollOverrideINR >= 0 ? Math.round(tollOverrideINR) : null,
    otherCostsINR: otherCostsINR !== null && otherCostsINR >= 0 ? Math.round(otherCostsINR) : 0,
    passengers: passengers !== null && passengers >= 1 ? Math.round(passengers) : null,
  };
}

/**
 * Computes transparent private vehicle cost breakdown using actual OSRM/Google road distance.
 * Formula:
 *   Fuel required = Actual road distance / Vehicle mileage
 *   Fuel cost = Fuel required * Fuel price
 *   Total vehicle cost = Fuel cost + Toll charges + Other applicable costs
 *   Per-person cost = Total vehicle cost / Number of passengers sharing the vehicle
 */
function calculatePrivateVehicleCost({
  distanceKm,
  passengers,
  providerTollINR = null,
  providerTollSource = '',
  vehicleConfig = {},
}) {
  const cfg = defaultFuelConfig(vehicleConfig);
  const effectivePassengers = Math.max(1, cfg.passengers || Math.round(Number(passengers) || 1));
  const roadKm = finiteNumber(distanceKm);

  if (roadKm === null || roadKm <= 0) {
    return null;
  }

  const fuelRequired = Number((roadKm / cfg.mileage).toFixed(2));
  const fuelCostINR = Math.round(fuelRequired * cfg.fuelPriceINR);

  let tollChargesINR = null;
  let tollStatus = 'unavailable';
  let tollSourceLabel = 'Toll charges not available';

  if (cfg.tollOverrideINR !== null) {
    tollChargesINR = cfg.tollOverrideINR;
    tollStatus = 'user_entered';
    tollSourceLabel = `User-entered tolls (₹${tollChargesINR.toLocaleString('en-IN')})`;
  } else if (providerTollINR !== null && providerTollINR >= 0) {
    tollChargesINR = Math.round(providerTollINR);
    tollStatus = 'provider';
    tollSourceLabel = providerTollSource || `Google Routes estimated toll (₹${tollChargesINR.toLocaleString('en-IN')})`;
  }

  const totalVehicleCostINR = fuelCostINR + (tollChargesINR || 0) + cfg.otherCostsINR;
  const perPersonCostINR = Math.round(totalVehicleCostINR / effectivePassengers);

  return {
    fuelType: cfg.fuelType,
    fuelLabel: cfg.fuelLabel,
    fuelUnit: cfg.fuelUnit,
    mileage: cfg.mileage,
    fuelPriceINR: cfg.fuelPriceINR,
    fuelRequired,
    fuelCostINR,
    tollChargesINR,
    tollStatus,
    tollSourceLabel,
    otherCostsINR: cfg.otherCostsINR,
    totalVehicleCostINR,
    passengers: effectivePassengers,
    perPersonCostINR,
    isEstimate: true,
    assumptionsNote: `Assumes ${cfg.fuelLabel} at ${cfg.mileage} km/${cfg.fuelUnit} and ₹${cfg.fuelPriceINR}/${cfg.fuelUnit} across ${roadKm} km road distance, shared by ${effectivePassengers} passenger${effectivePassengers === 1 ? '' : 's'}. ${
      tollStatus === 'unavailable' ? 'Toll charges not available (not included in total).' : tollSourceLabel
    }.`,
  };
}

function downsampleCoordinates(coords = [], maxPoints = 60) {
  if (!Array.isArray(coords) || coords.length <= 2) return [];
  const latLngPairs = coords
    .filter((pair) => Array.isArray(pair) && pair.length >= 2 && Number.isFinite(Number(pair[0])) && Number.isFinite(Number(pair[1])))
    .map((pair) => [Number(pair[1]), Number(pair[0])]); // GeoJSON [lon,lat] -> Leaflet [lat,lon]

  if (latLngPairs.length <= maxPoints) return latLngPairs;
  const step = Math.ceil(latLngPairs.length / maxPoints);
  const sampled = [];
  for (let i = 0; i < latLngPairs.length; i += step) {
    sampled.push(latLngPairs[i]);
  }
  const last = latLngPairs[latLngPairs.length - 1];
  const prev = sampled[sampled.length - 1];
  if (!prev || prev[0] !== last[0] || prev[1] !== last[1]) {
    sampled.push(last);
  }
  return sampled;
}

function extractMajorHighways(route) {
  const steps = (route?.legs || []).flatMap((leg) => leg.steps || []);
  const highwaySet = new Set();
  const roadNames = [];

  for (const step of steps) {
    const ref = String(step.ref || '').trim();
    const name = String(step.name || '').trim();
    for (const token of ref.split(/[;,]/)) {
      const clean = token.trim();
      if (/^(NH|SH|AH|NE|ORR|IRR|WEH|EEH)\s*-?\s*\d+/i.test(clean) && !highwaySet.has(clean)) {
        highwaySet.add(clean);
        roadNames.push(clean);
      }
    }
    if (
      name &&
      /(highway|expressway|nh\s*\d+|ring road|bypass|ghat|main road)/i.test(name) &&
      !highwaySet.has(name)
    ) {
      highwaySet.add(name);
      roadNames.push(name);
    }
    if (roadNames.length >= 5) break;
  }
  return roadNames;
}

async function fetchOsrmDetailedRoutes(from, to) {
  if (!from || !to || !Number.isFinite(from.lat) || !Number.isFinite(from.lon) || !Number.isFinite(to.lat) || !Number.isFinite(to.lon)) {
    return [];
  }
  const timeoutValue = Number(process.env.OSRM_TIMEOUT_MS);
  const timeoutMs = Number.isFinite(timeoutValue) ? Math.max(3000, Math.min(15000, timeoutValue)) : 10000;
  const base = (process.env.OSRM_BASE_URL || 'https://router.project-osrm.org').replace(/\/+$/, '');
  const url = `${base}/route/v1/driving/${Number(from.lon)},${Number(from.lat)};${Number(to.lon)},${Number(to.lat)}?overview=full&geometries=geojson&steps=true&alternatives=true`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': process.env.OSM_USER_AGENT || 'Wanderly/1.0 (road route planning)',
        Accept: 'application/json',
      },
    });
    if (!response.ok) return [];
    const payload = await response.json().catch(() => null);
    if (payload?.code !== 'Ok' || !Array.isArray(payload.routes)) return [];

    return payload.routes.slice(0, 3).map((route) => {
      const distanceKm = Number.isFinite(route.distance) ? Number((route.distance / 1000).toFixed(1)) : null;
      const durationMinutes = Number.isFinite(route.duration) ? Math.ceil(route.duration / 60) : null;
      const highways = extractMajorHighways(route);
      const geometry = downsampleCoordinates(route.geometry?.coordinates);
      return {
        distanceKm,
        durationMinutes,
        highways,
        geometry,
        summary: highways.length ? `Via ${highways.slice(0, 3).join(', ')}` : '',
        source: 'OSRM + OpenStreetMap',
      };
    });
  } catch (error) {
    console.warn(`[RoadProvider] OSRM detailed route failed: ${String(error.message || 'failed').slice(0, 140)}`);
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function fetchGoogleDrivingRoutesWithTolls(from, to, convertToINR) {
  const apiKey = process.env.GOOGLE_MAPS_API_KEY?.trim();
  if (!apiKey) return { routes: [], reason: '' };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask':
          'routes.duration,routes.distanceMeters,routes.description,routes.travelAdvisory.tollInfo,routes.legs.steps.navigationInstruction',
      },
      body: JSON.stringify({
        origin: { location: { latLng: { latitude: from.lat, longitude: from.lon } } },
        destination: { location: { latLng: { latitude: to.lat, longitude: to.lon } } },
        travelMode: 'DRIVE',
        computeAlternativeRoutes: true,
        extraComputations: ['TOLLS'],
        routeModifiers: {
          vehicleInfo: { emissionType: 'GASOLINE' },
        },
      }),
    });
    if (!response.ok) {
      return {
        routes: [],
        reason: `Google Routes drive lookup failed (HTTP ${response.status}); OSRM road routes remain available.`,
      };
    }
    const payload = await response.json().catch(() => null);
    const rawRoutes = Array.isArray(payload?.routes) ? payload.routes : [];
    const mapped = [];

    for (const route of rawRoutes.slice(0, 3)) {
      const distanceKm = finiteNumber(route.distanceMeters) !== null
        ? Number((Number(route.distanceMeters) / 1000).toFixed(1))
        : null;
      const secMatch = String(route.duration || '').match(/^(\d+(?:\.\d+)?)s$/);
      const durationMinutes = secMatch ? Math.ceil(Number(secMatch[1]) / 60) : null;
      const tollPrices = route.travelAdvisory?.tollInfo?.estimatedPrice;
      let tollINR = null;
      let tollSource = '';
      if (Array.isArray(tollPrices) && tollPrices.length) {
        const inrEntry = tollPrices.find((p) => String(p.currencyCode || '').toUpperCase() === 'INR') || tollPrices[0];
        const rawToll = (finiteNumber(inrEntry.units) || 0) + (finiteNumber(inrEntry.nanos) || 0) / 1e9;
        const curr = String(inrEntry.currencyCode || '').toUpperCase();
        if (curr === 'INR') {
          tollINR = Math.round(rawToll);
          tollSource = 'Google Routes API toll estimate';
        } else if (curr && convertToINR) {
          const conv = await convertToINR(rawToll, curr);
          if (conv?.amount !== null && conv?.amount !== undefined) {
            tollINR = conv.amount;
            tollSource = `Google Routes toll (${curr} converted to INR)`;
          }
        }
      }
      mapped.push({
        distanceKm,
        durationMinutes,
        description: String(route.description || '').trim(),
        tollINR,
        tollSource,
      });
    }
    return { routes: mapped, reason: '' };
  } catch (error) {
    return {
      routes: [],
      reason: `Google Routes drive lookup failed (${String(error.message || 'network').slice(0, 100)}); OSRM road routes remain available.`,
    };
  } finally {
    clearTimeout(timer);
  }
}

async function searchRoadOptions({
  from,
  to,
  direction,
  originLabel,
  destinationLabel,
  travelerCount,
  vehicleConfig = {},
  convertToINR,
}) {
  const [osrmRoutes, googleResult] = await Promise.all([
    fetchOsrmDetailedRoutes(from, to),
    fetchGoogleDrivingRoutesWithTolls(from, to, convertToINR),
  ]);

  const candidates = osrmRoutes.length
    ? osrmRoutes.map((osrmRoute, idx) => {
        const googleMatch = googleResult.routes[idx] || googleResult.routes[0] || null;
        const highways = osrmRoute.highways?.length
          ? osrmRoute.highways
          : googleMatch?.description
          ? [googleMatch.description]
          : [];
        return {
          distanceKm: osrmRoute.distanceKm ?? googleMatch?.distanceKm ?? null,
          durationMinutes: osrmRoute.durationMinutes ?? googleMatch?.durationMinutes ?? null,
          highways,
          geometry: osrmRoute.geometry || [],
          summary: googleMatch?.description || osrmRoute.summary || '',
          tollINR: googleMatch?.tollINR ?? null,
          tollSource: googleMatch?.tollSource || '',
          source: googleMatch ? 'OSRM + Google Routes API' : 'OSRM + OpenStreetMap',
        };
      })
    : googleResult.routes.map((g) => ({
        distanceKm: g.distanceKm,
        durationMinutes: g.durationMinutes,
        highways: g.description ? [g.description] : [],
        geometry: [],
        summary: g.description || '',
        tollINR: g.tollINR,
        tollSource: g.tollSource,
        source: 'Google Routes API',
      }));

  const nowIso = new Date().toISOString();
  const options = candidates.map((route, idx) => {
    const costDetails = calculatePrivateVehicleCost({
      distanceKm: route.distanceKm,
      passengers: travelerCount,
      providerTollINR: route.tollINR,
      providerTollSource: route.tollSource,
      vehicleConfig,
    });

    const routeSuffix = candidates.length > 1 ? ` · Route ${idx + 1}` : '';
    const highwayText = route.highways?.length ? `Via ${route.highways.slice(0, 3).join(', ')}` : route.summary;

    return {
      id: `car-${direction}-${crypto.randomUUID()}`,
      mode: 'car',
      modeLabel: `Private Vehicle${routeSuffix}`,
      operator: highwayText || 'Self-drive / Private car',
      departurePoint: originLabel,
      arrivalPoint: destinationLabel,
      departureAt: '',
      arrivalAt: '',
      durationMinutes: route.durationMinutes,
      transferCount: 0,
      highways: route.highways || [],
      routeGeometry: route.geometry || [],
      fareAmount: costDetails ? costDetails.perPersonCostINR : null,
      fareCurrency: costDetails ? 'INR' : '',
      groupFareAmount: costDetails ? costDetails.totalVehicleCostINR : null,
      farePerPersonINR: costDetails ? costDetails.perPersonCostINR : null,
      groupFareINR: costDetails ? costDetails.totalVehicleCostINR : null,
      flightFarePerPersonINR: null,
      fareStatus: costDetails ? 'estimated' : 'unavailable',
      fareSource: costDetails
        ? costDetails.assumptionsNote
        : `${route.source} returned road routing; distance unavailable for fuel cost calculation.`,
      fareIncludesTransfers: true,
      budgetImpactIncluded: Boolean(costDetails),
      vehicleCostDetails: costDetails || undefined,
      source: route.source,
      dataFreshness: route.source.includes('Google')
        ? 'OSRM road network + Google Routes toll check'
        : 'OSRM + OpenStreetMap road network (no live traffic)',
      lastUpdatedAt: nowIso,
      sourceUrl: route.source.includes('Google')
        ? 'https://developers.google.com/maps/documentation/routes/'
        : 'https://project-osrm.org/docs/v26.5.0/http/',
      bookingUrl: `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(originLabel)}&destination=${encodeURIComponent(destinationLabel)}&travelmode=driving`,
      legs: [
        {
          mode: 'Private Vehicle',
          operator: highwayText || 'Road drive',
          departurePoint: originLabel,
          arrivalPoint: destinationLabel,
          durationMinutes: route.durationMinutes,
          distanceKm: route.distanceKm,
          fareAmount: costDetails ? costDetails.perPersonCostINR : null,
          fareCurrency: costDetails ? 'INR' : '',
          groupFareAmount: costDetails ? costDetails.totalVehicleCostINR : null,
          farePerPersonINR: costDetails ? costDetails.perPersonCostINR : null,
          fareStatus: costDetails ? 'estimated' : 'unavailable',
          fareSource: costDetails
            ? `${costDetails.fuelRequired} ${costDetails.fuelUnit} ${costDetails.fuelLabel} (₹${costDetails.fuelCostINR.toLocaleString('en-IN')}) · ${costDetails.tollSourceLabel}`
            : '',
          source: route.source,
          sourceUrl: 'https://project-osrm.org/docs/v26.5.0/http/',
          departureAt: '',
          arrivalAt: '',
        },
      ],
    };
  });

  return { options, reason: googleResult.reason };
}

module.exports = {
  searchRoadOptions,
  calculatePrivateVehicleCost,
  defaultFuelConfig,
  FUEL_DEFAULTS,
  _testOnly: {
    extractMajorHighways,
    downsampleCoordinates,
    fetchOsrmDetailedRoutes,
  },
};

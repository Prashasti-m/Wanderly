const crypto = require('crypto');
const { computeDrivingRoutes } = require('../googleRoutesService');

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
 * Computes transparent private vehicle cost breakdown using actual Google Routes road distance.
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
  const googleResult = await computeDrivingRoutes(from, to, {
    alternatives: true,
    includeTolls: true,
    includePolyline: true,
    convertToINR,
  });

  const candidates = (googleResult.routes || []).map((g) => ({
    distanceKm: g.distanceKm,
    durationMinutes: g.durationMinutes,
    highways: g.highways || (g.summary ? [g.summary] : []),
    geometry: g.geometry || [],
    summary: g.summary || '',
    tollINR: g.tollINR ?? null,
    tollSource: g.tollSource || '',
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
      source: 'Google Routes API',
      dataFreshness: 'Google Routes road network + toll estimate',
      lastUpdatedAt: nowIso,
      sourceUrl: 'https://developers.google.com/maps/documentation/routes/',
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
          source: 'Google Routes API',
          sourceUrl: 'https://developers.google.com/maps/documentation/routes/',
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
};

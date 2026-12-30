const crypto = require('crypto');
const { getTripWeather } = require('./weatherService');
const {
  ResearchError,
  geocodeDestination,
  fetchDestinationResearch,
  estimateTravelRoutes,
} = require('./itineraryResearchService');
const { enrichPlacesWithMedia } = require('./placeMediaService');
const { appendTripNotifications } = require('./notificationService');
const { parseOpeningHours, isOpenOnDate } = require('../utils/openingHours');
const {
  ItineraryError,
  requestGemini,
  durationLabel,
  isVerifiedResearchPlace,
  resolvePriceMeta,
  scoreCandidateForPreferences,
  snapshotCurrent,
} = require('./itineraryService');

const MAX_SUGGESTIONS = 25;
const IMPACT_LEVELS = ['High', 'Medium', 'Low', 'No Impact'];
const SUGGESTION_TOKEN_TTL_MS = 2 * 60 * 60 * 1000;
const EPHEMERAL_REPLAN_SECRET = crypto.randomBytes(32).toString('hex');

function getSigningSecret() {
  return (process.env.REPLAN_SIGNING_SECRET || process.env.JWT_SECRET || EPHEMERAL_REPLAN_SECRET).trim();
}

function describeWeatherBasis(weatherMeta) {
  const source = weatherMeta?.source || 'unavailable';
  if (source === 'live_forecast') {
    return {
      weatherBasis: 'live_forecast',
      weatherBasisLabel: weatherMeta?.label || 'Live forecast',
      weatherBasisNote: 'Based on live Open-Meteo weather forecasts for your trip dates.',
      isHistoricalSeasonal: false,
    };
  }
  if (source === 'mixed_forecast_and_seasonal') {
    const years = weatherMeta?.historicalYearsSampled || 0;
    return {
      weatherBasis: 'mixed_forecast_and_seasonal',
      weatherBasisLabel: weatherMeta?.label || 'Live forecast + seasonal average',
      weatherBasisNote: `Near-term dates use live Open-Meteo forecasts; dates beyond 16 days use ${years ? `${years}-year ` : ''}historical seasonal averages, not live forecasts.`,
      isHistoricalSeasonal: true,
    };
  }
  if (source === 'historical_seasonal_average') {
    const years = weatherMeta?.historicalYearsSampled || 0;
    return {
      weatherBasis: 'historical_seasonal_average',
      weatherBasisLabel: weatherMeta?.label || 'Historical seasonal average',
      weatherBasisNote: `Your trip dates are beyond the 16-day live forecast window. Analysis uses ${years ? `${years}-year ` : ''}Open-Meteo historical seasonal averages, not a live weather forecast.`,
      isHistoricalSeasonal: true,
    };
  }
  return {
    weatherBasis: 'unavailable',
    weatherBasisLabel: 'Weather unavailable',
    weatherBasisNote: 'Weather forecast data is currently unavailable.',
    isHistoricalSeasonal: false,
  };
}

function dayWeatherSourceMeta(dayForecast, fallbackBasis) {
  const source = dayForecast?.source || (fallbackBasis === 'historical_seasonal_average' ? 'historical_seasonal_average' : 'live_forecast');
  return {
    weatherSource: source,
    weatherSourceLabel: source === 'historical_seasonal_average'
      ? 'Historical Seasonal Average'
      : 'Live Forecast',
  };
}

function buildItineraryFingerprint(trip) {
  const payload = {
    tripId: trip._id?.toString() || trip.id || '',
    destination: trip.destination || '',
    startDate: trip.startDate || '',
    endDate: trip.endDate || '',
    version: Number(trip.itineraryMeta?.version) || 0,
    modifiedAt: trip.itineraryMeta?.modifiedAt ? new Date(trip.itineraryMeta.modifiedAt).toISOString() : '',
    perPersonBudget: Number(trip.itineraryMeta?.perPersonBudget) || Number(trip.budgetPerPerson) || 0,
    days: (trip.itinerary || []).map((day) => ({
      day: day.day,
      date: day.date,
      activities: (day.activities || []).map((act) => ({
        id: act.id,
        slot: act.slot,
        title: act.title,
        sourceId: act.sourceId || '',
        cost: Number(act.cost) || 0,
      })),
    })),
  };
  return crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

function signSuggestionPayload(payload) {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${signature}`;
}

function verifySuggestionToken(token) {
  if (typeof token !== 'string' || !token.includes('.')) {
    throw new ItineraryError('Missing or invalid replan suggestion token. Refresh suggestions and try again.', 400);
  }
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new ItineraryError('Invalid replan suggestion token format. Refresh suggestions and try again.', 400);
  }
  const [encoded, signature] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(signature, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    throw new ItineraryError('Invalid or tampered replan suggestion token. Refresh suggestions and try again.', 400);
  }

  let parsed;
  try {
    parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
  } catch {
    throw new ItineraryError('Malformed replan suggestion token. Refresh suggestions and try again.', 400);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new ItineraryError('Malformed replan suggestion token.', 400);
  }
  if (!Number.isFinite(parsed.exp) || parsed.exp < Date.now()) {
    throw new ItineraryError('This replan suggestion has expired. Run Replan Itinerary again.', 409);
  }
  return parsed;
}

function impactAnalysisResponseSchema() {
  return {
    type: 'object',
    additionalProperties: false,
    properties: {
      summary: { type: 'string' },
      activities: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          properties: {
            activityId: { type: 'string' },
            dayNumber: { type: 'integer', minimum: 1 },
            impactLevel: { type: 'string', enum: IMPACT_LEVELS },
            weatherCondition: { type: 'string' },
            explanation: { type: 'string' },
            recommendedAction: { type: 'string' },
          },
          required: [
            'activityId',
            'dayNumber',
            'impactLevel',
            'weatherCondition',
            'explanation',
            'recommendedAction',
          ],
        },
      },
    },
    required: ['summary', 'activities'],
  };
}

function replanResponseSchema() {
  return {
    type: 'object',
    additionalProperties: false,
    properties: {
      summary: { type: 'string' },
      suggestions: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          properties: {
            activityId: { type: 'string' },
            dayNumber: { type: 'integer', minimum: 1 },
            weatherCondition: { type: 'string' },
            reasonForChange: { type: 'string' },
            alternativePlaceId: { type: 'string' },
            alternativeDescription: { type: 'string' },
            estimatedCostPerPersonINR: { type: 'integer', minimum: 0 },
            visitDurationMinutes: { type: 'integer', minimum: 15, maximum: 600 },
            explanation: { type: 'string' },
          },
          required: [
            'activityId',
            'dayNumber',
            'weatherCondition',
            'reasonForChange',
            'alternativePlaceId',
            'alternativeDescription',
            'estimatedCostPerPersonINR',
            'visitDurationMinutes',
            'explanation',
          ],
        },
      },
    },
    required: ['summary', 'suggestions'],
  };
}

function buildWeatherDaysContext(trip, weatherResult) {
  const weatherByDate = new Map((weatherResult.daily || []).map((entry) => [entry.date, entry]));
  const daysContext = (trip.itinerary || []).map((day) => ({
    dayNumber: day.day,
    date: day.date,
    title: day.title,
    weatherForecast: weatherByDate.get(day.date) || null,
    activities: (day.activities || []).map((activity) => ({
      activityId: activity.id,
      slot: activity.slot,
      title: activity.title,
      location: activity.location || trip.destination,
      description: activity.description || '',
      costPerPersonINR: Number(activity.cost) || 0,
      visitDurationMinutes: Number(activity.visitDurationMinutes) || 90,
      startTime: activity.startTime || '',
      endTime: activity.endTime || '',
    })),
  }));

  const memberPreferences = (trip.members || [])
    .filter((member) => member.preferencesSubmitted)
    .map((member) => ({
      travelVibe: member.vibe || '',
      interests: member.interests || [],
      activityPreferences: member.activityPreferences || [],
      foodPreferences: member.foodPreferences || [],
      budgetINR: member.budget || null,
    }));

  return { weatherByDate, daysContext, memberPreferences };
}

function buildImpactAnalysisPrompt(trip, weatherResult) {
  const { daysContext } = buildWeatherDaysContext(trip, weatherResult);
  const basis = describeWeatherBasis(weatherResult.weatherMeta);

  return [
    'You are a travel weather-impact analyst evaluating every planned activity in an itinerary against Open-Meteo weather data.',
    'Analyze EVERY activity in itineraryDays using its activity type (e.g., indoor museum/cafe vs. exposed outdoor waterfall/trail/viewpoint/beach), scheduled date, time slot, location, and the exact weatherForecast provided for that date.',
    'NEVER invent weather data or new attractions. Only cite weather numbers/conditions from the supplied weatherForecast.',
    'Pay strict attention to weatherForecast.source: when it is "historical_seasonal_average", explicitly note in your explanation that it reflects historical seasonal averages (not a live confirmed forecast). When it is "live_forecast", describe it as the live forecast.',
    'Do NOT automatically classify all outdoor activities as affected. If the forecast or seasonal outlook for that date is clear, mild, and safe (low rain risk, comfortable temperatures, calm winds), classify an outdoor activity as "No Impact" (or "Low" only if minor precautions like sunscreen or hydration are warranted).',
    'Classify each activity strictly as one of: "High", "Medium", "Low", or "No Impact":\n- "High": Severe or hazardous disruption (heavy rain, thunderstorm, high wind, extreme heat/cold) making the activity unsafe or infeasible.\n- "Medium": Noticeable discomfort or partial disruption (moderate rain, strong wind, high UV/heat) where rescheduling, shifting indoors, or backup planning is advisable.\n- "Low": Minor weather consideration (light drizzle, brisk breeze, warm sun) manageable with simple preparation.\n- "No Impact": Weather is compatible with the activity (either indoor/covered or fair outdoor conditions).',
    'Include every single activityId from itineraryDays exactly once with its exact dayNumber, concise weatherCondition from the supplied forecast, a short explanation (under 240 chars), and a clear recommendedAction (under 200 chars, e.g., "Keep as planned" for No Impact, or specific preparation/indoor swap advice for affected activities). Return valid JSON only.',
    JSON.stringify({
      destination: trip.destination,
      dates: { start: trip.startDate, end: trip.endDate },
      weatherOverview: {
        basis: basis.weatherBasis,
        basisNote: basis.weatherBasisNote,
        summary: weatherResult.weatherSummary,
        source: weatherResult.weatherMeta?.label || '',
        dailyForecast: weatherResult.daily || [],
      },
      itineraryDays: daysContext,
    }),
  ].join('\n\n');
}

function validateAndNormalizeImpactAnalysis(rawAnalysis, trip, weatherResult) {
  if (!rawAnalysis || typeof rawAnalysis !== 'object' || Array.isArray(rawAnalysis) || !Array.isArray(rawAnalysis.activities)) {
    throw new ItineraryError('Gemini returned an invalid weather impact response. No changes were made; try again.', 502);
  }

  const basis = describeWeatherBasis(weatherResult.weatherMeta);
  const weatherByDate = new Map((weatherResult.daily || []).map((entry) => [entry.date, entry]));
  const activityLookup = new Map();
  for (const day of trip.itinerary || []) {
    for (const activity of day.activities || []) {
      activityLookup.set(activity.id, { day, activity });
    }
  }

  const seenIds = new Set();
  const normalizedById = new Map();

  for (const item of rawAnalysis.activities) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new ItineraryError('Gemini returned a malformed activity impact entry. Try again.', 502);
    }
    const activityId = typeof item.activityId === 'string' ? item.activityId.trim() : '';
    const match = activityLookup.get(activityId);
    if (!match || seenIds.has(activityId) || Number(item.dayNumber) !== match.day.day) {
      throw new ItineraryError('Gemini referenced an unknown or duplicate itinerary activity. Try again.', 502);
    }

    const impactLevel = typeof item.impactLevel === 'string' ? item.impactLevel.trim() : '';
    const weatherCondition = typeof item.weatherCondition === 'string' ? item.weatherCondition.trim().slice(0, 180) : '';
    const explanation = typeof item.explanation === 'string' ? item.explanation.trim().slice(0, 320) : '';
    const recommendedAction = typeof item.recommendedAction === 'string' ? item.recommendedAction.trim().slice(0, 260) : '';

    if (!IMPACT_LEVELS.includes(impactLevel) || !weatherCondition || !explanation || !recommendedAction) {
      throw new ItineraryError('Gemini returned incomplete weather impact details. Try again.', 502);
    }

    seenIds.add(activityId);
    const { day, activity } = match;
    const origDurationMinutes = Number(activity.visitDurationMinutes) || 90;
    const dayWeather = weatherByDate.get(day.date) || null;
    const sourceMeta = dayWeatherSourceMeta(dayWeather, basis.weatherBasis);

    normalizedById.set(activityId, {
      activityId: activity.id,
      day: day.day,
      date: day.date,
      slot: activity.slot,
      title: activity.title,
      location: activity.location || trip.destination,
      description: activity.description || '',
      startTime: activity.startTime || '',
      endTime: activity.endTime || '',
      duration: activity.duration || durationLabel(origDurationMinutes),
      cost: Number(activity.cost) || 0,
      impactLevel,
      weatherCondition,
      weatherSource: sourceMeta.weatherSource,
      weatherSourceLabel: sourceMeta.weatherSourceLabel,
      dayForecast: dayWeather,
      explanation,
      recommendedAction,
    });
  }

  if (normalizedById.size !== activityLookup.size) {
    throw new ItineraryError('Gemini did not analyze every planned activity. Please try again.', 502);
  }

  const activities = [];
  for (const day of trip.itinerary || []) {
    for (const activity of day.activities || []) {
      activities.push(normalizedById.get(activity.id));
    }
  }

  const impactCounts = {
    high: activities.filter((a) => a.impactLevel === 'High').length,
    medium: activities.filter((a) => a.impactLevel === 'Medium').length,
    low: activities.filter((a) => a.impactLevel === 'Low').length,
    noImpact: activities.filter((a) => a.impactLevel === 'No Impact').length,
  };

  const affectedCount = impactCounts.high + impactCounts.medium + impactCounts.low;
  const summary = typeof rawAnalysis.summary === 'string' && rawAnalysis.summary.trim()
    ? rawAnalysis.summary.trim().slice(0, 500)
    : affectedCount > 0
      ? `Analyzed ${activities.length} planned activit${activities.length === 1 ? 'y' : 'ies'}: ${affectedCount} have weather considerations.`
      : `Analyzed all ${activities.length} planned activities: no weather disruptions expected.`;

  return { summary, activities, impactCounts, ...basis };
}

async function analyzeWeatherImpact(trip, { signal, todayIso } = {}) {
  if (!trip?.itinerary?.length) {
    throw new ItineraryError('Generate an itinerary before checking weather impact.', 409);
  }
  if (!process.env.GEMINI_API_KEY?.trim()) {
    throw new ItineraryError('Gemini is not configured. Set GEMINI_API_KEY in the backend environment.', 503);
  }

  const knownCoords = trip.centerDestination === trip.destination ? trip.centerCoords : [];
  const weatherResult = await getTripWeather({
    destination: trip.destination,
    startDate: trip.startDate,
    endDate: trip.endDate,
    knownCoords,
    ...(todayIso ? { todayIso } : {}),
  });

  if (
    !weatherResult ||
    weatherResult.weatherMeta?.source === 'unavailable' ||
    !Array.isArray(weatherResult.daily) ||
    weatherResult.daily.length === 0
  ) {
    return {
      weather: weatherResult,
      weatherAvailable: false,
      ...describeWeatherBasis(weatherResult?.weatherMeta),
      summary: 'Weather forecast data is currently unavailable for this destination and date range. Your existing itinerary was not modified.',
      activities: [],
      impactCounts: { high: 0, medium: 0, low: 0, noImpact: 0 },
    };
  }

  const prompt = buildImpactAnalysisPrompt(trip, weatherResult);
  const rawAnalysis = await requestGemini(prompt, { signal, schema: impactAnalysisResponseSchema() });
  const normalized = validateAndNormalizeImpactAnalysis(rawAnalysis, trip, weatherResult);

  return {
    weather: weatherResult,
    weatherAvailable: true,
    ...normalized,
  };
}

function buildReplanPrompt(trip, weatherResult, rankedCandidates) {
  const { daysContext, memberPreferences } = buildWeatherDaysContext(trip, weatherResult);
  const basis = describeWeatherBasis(weatherResult.weatherMeta);

  const candidatesPayload = rankedCandidates.map((place) => ({
    id: place.id,
    name: place.name,
    category: place.category,
    location: place.location || place.address || trip.destination,
    openingHours: place.openingHours || 'Hours not verified',
    operatingDays: place.operatingDays || '',
    feeTag: place.feeTag || '',
    distanceFromCenterKm: place.distanceFromDestinationKm ?? null,
    sourceUrl: place.sourceUrl,
  }));

  return [
    'You are an intelligent travel itinerary replanner evaluating an existing trip against Open-Meteo weather data and verified OpenStreetMap places.',
    'Identify ONLY activities in the current itinerary that are meaningfully affected by adverse weather on their scheduled date (such as heavy rain, thunderstorms, high precipitation probability, extreme heat/UV, strong winds, or severe cold at exposed outdoor venues). Do NOT automatically flag outdoor activities if the weather on that date is clear and comfortable.',
    'Leave indoor or weather-compatible activities unchanged and do NOT include unaffected activities in suggestions. If no activities are adversely affected, return an empty suggestions array.',
    'CRITICAL SOURCE RULE: For every suggested replacement, you MUST select an existing place ONLY by its exact `id` from `verifiedOpenStreetMapCandidates` as `alternativePlaceId`. NEVER invent, rename, or fabricate any attraction, venue, or location. Do NOT pick a place that is closed on that day of week (`operatingDays`/`openingHours`) or repeat the same `alternativePlaceId` across multiple suggestions.',
    'Respect weatherForecast.source: when it is "historical_seasonal_average", explicitly note that the recommendation is based on historical seasonal averages rather than a live forecast.',
    'Stay within the trip perPersonBudgetINR cap (and avoid increasing total trip cost above the remaining budget headroom). Keep `alternativeDescription` and `explanation` concise (under 350 chars), `estimatedCostPerPersonINR` as a realistic whole-rupee integer >= 0, and `visitDurationMinutes` between 30 and 300. Return valid JSON only.',
    JSON.stringify({
      destination: trip.destination,
      dates: { start: trip.startDate, end: trip.endDate },
      perPersonBudgetINR: Number(trip.itineraryMeta?.perPersonBudget) || Number(trip.budgetPerPerson) || null,
      currentTotalBudgetINR: Number(trip.itineraryMeta?.totalBudget) || 0,
      weatherOverview: {
        basis: basis.weatherBasis,
        basisNote: basis.weatherBasisNote,
        summary: weatherResult.weatherSummary,
        source: weatherResult.weatherMeta?.label || '',
        dailyForecast: weatherResult.daily || [],
      },
      groupPreferences: memberPreferences,
      itineraryDays: daysContext,
      verifiedOpenStreetMapCandidates: candidatesPayload,
    }),
  ].join('\n\n');
}

function validateAndNormalizeSuggestions(rawPlan, trip, weatherResult, research, mediaMap = new Map()) {
  if (!rawPlan || typeof rawPlan !== 'object' || Array.isArray(rawPlan) || !Array.isArray(rawPlan.suggestions)) {
    throw new ItineraryError('Gemini returned an invalid replan response. No changes were saved; try again.', 502);
  }

  const basis = describeWeatherBasis(weatherResult.weatherMeta);
  const weatherByDate = new Map((weatherResult.daily || []).map((entry) => [entry.date, entry]));
  const attractionById = new Map((research.attractions || []).map((place) => [place.id, place]));

  const existingSourceIds = new Set();
  const activityLookup = new Map();
  for (const day of trip.itinerary || []) {
    for (const activity of day.activities || []) {
      activityLookup.set(activity.id, { day, activity });
      if (activity.sourceId) existingSourceIds.add(activity.sourceId);
    }
  }

  const itineraryFingerprint = buildItineraryFingerprint(trip);
  const tripIdStr = trip._id?.toString() || trip.id || '';
  const seenActivityIds = new Set();
  const usedAlternativeIds = new Set();
  const normalized = [];

  for (const item of rawPlan.suggestions.slice(0, MAX_SUGGESTIONS)) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new ItineraryError('Gemini returned a malformed activity suggestion. No changes were saved; try again.', 502);
    }
    const activityId = typeof item.activityId === 'string' ? item.activityId.trim() : '';
    const match = activityLookup.get(activityId);
    if (!match || seenActivityIds.has(activityId) || Number(item.dayNumber) !== match.day.day) {
      throw new ItineraryError('Gemini referenced an unknown or duplicate itinerary activity. No changes were saved; try again.', 502);
    }

    const placeId = typeof item.alternativePlaceId === 'string' ? item.alternativePlaceId.trim() : '';
    const place = attractionById.get(placeId);
    if (!place || !isVerifiedResearchPlace(place, research.destinationPoint)) {
      throw new ItineraryError('Gemini suggested an unverified or fabricated attraction outside OpenStreetMap results. No changes were saved; try again.', 502);
    }
    if (existingSourceIds.has(place.id) || usedAlternativeIds.has(place.id)) {
      throw new ItineraryError(`Gemini suggested a duplicate OpenStreetMap place (${place.name}). No changes were saved; try again.`, 502);
    }

    const { day, activity } = match;
    const parsedHours = parseOpeningHours(place.openingHoursRaw || place.openingHours);
    if (parsedHours.verified && !isOpenOnDate(parsedHours, day.date)) {
      throw new ItineraryError(`Suggested replacement ${place.name} appears closed on ${day.date}. No changes were saved; try again.`, 502);
    }

    const weatherCondition = typeof item.weatherCondition === 'string' ? item.weatherCondition.trim().slice(0, 160) : '';
    const reasonForChange = typeof item.reasonForChange === 'string' ? item.reasonForChange.trim().slice(0, 300) : '';
    const alternativeDescription = typeof item.alternativeDescription === 'string' ? item.alternativeDescription.trim().slice(0, 400) : '';
    const explanation = typeof item.explanation === 'string' ? item.explanation.trim().slice(0, 400) : '';
    const cost = Number(item.estimatedCostPerPersonINR);
    const durationMinutes = Number(item.visitDurationMinutes);

    if (
      !weatherCondition ||
      !reasonForChange ||
      !alternativeDescription ||
      !explanation ||
      !Number.isSafeInteger(cost) ||
      cost < 0 ||
      cost > 1000000 ||
      !Number.isInteger(durationMinutes) ||
      durationMinutes < 15 ||
      durationMinutes > 600
    ) {
      throw new ItineraryError('Gemini returned incomplete suggestion details. No changes were saved; try again.', 502);
    }

    seenActivityIds.add(activityId);
    usedAlternativeIds.add(place.id);
    const origDurationMinutes = Number(activity.visitDurationMinutes) || 90;
    const dayWeather = weatherByDate.get(day.date) || null;
    const sourceMeta = dayWeatherSourceMeta(dayWeather, basis.weatherBasis);
    const media = mediaMap.get(place.id) || {};
    const priceMeta = resolvePriceMeta(place, cost);

    const verifiedPlacePayload = {
      sourceId: place.id,
      sourceUrl: place.sourceUrl,
      title: place.name,
      location: place.location || trip.destination,
      address: place.address || place.location || trip.destination,
      coords: [place.lat, place.lon],
      openingHours: parsedHours.verified ? parsedHours.label : (place.openingHours || 'Hours not verified'),
      operatingDays: parsedHours.operatingDays || place.operatingDays || '',
      priceStatus: priceMeta.priceStatus,
      priceNote: `${priceMeta.priceNote} (weather replan)`,
      image: media.image || '',
      imageAttribution: media.imageAttribution || '',
      imageLicense: media.imageLicense || '',
      imageSourceUrl: media.imageSourceUrl || '',
    };

    const suggestionToken = signSuggestionPayload({
      tripId: tripIdStr,
      itineraryFingerprint,
      activityId: activity.id,
      day: day.day,
      place: verifiedPlacePayload,
      description: alternativeDescription,
      cost,
      visitDurationMinutes: durationMinutes,
      exp: Date.now() + SUGGESTION_TOKEN_TTL_MS,
    });

    normalized.push({
      activityId: activity.id,
      day: day.day,
      date: day.date,
      slot: activity.slot,
      suggestionToken,
      originalActivity: {
        id: activity.id,
        slot: activity.slot,
        title: activity.title,
        location: activity.location || trip.destination,
        description: activity.description || '',
        cost: Number(activity.cost) || 0,
        duration: activity.duration || durationLabel(origDurationMinutes),
        visitDurationMinutes: origDurationMinutes,
        startTime: activity.startTime || '',
        endTime: activity.endTime || '',
      },
      weatherCondition,
      weatherSource: sourceMeta.weatherSource,
      weatherSourceLabel: sourceMeta.weatherSourceLabel,
      reasonForChange,
      suggestedAlternative: {
        placeId: place.id,
        sourceUrl: place.sourceUrl,
        title: verifiedPlacePayload.title,
        location: verifiedPlacePayload.location,
        address: verifiedPlacePayload.address,
        description: alternativeDescription,
        estimatedCostPerPersonINR: cost,
        visitDurationMinutes: durationMinutes,
        duration: durationLabel(durationMinutes),
        openingHours: verifiedPlacePayload.openingHours,
        operatingDays: verifiedPlacePayload.operatingDays,
        coords: verifiedPlacePayload.coords,
        image: verifiedPlacePayload.image,
      },
      explanation,
    });
  }

  const summary = typeof rawPlan.summary === 'string' && rawPlan.summary.trim()
    ? rawPlan.summary.trim().slice(0, 500)
    : normalized.length
      ? `Found ${normalized.length} weather-affected activit${normalized.length === 1 ? 'y' : 'ies'} with verified OpenStreetMap alternatives.`
      : 'No weather-affected activities found for the current forecast.';

  return { summary, suggestions: normalized, ...basis };
}

async function generateWeatherReplanSuggestions(trip, { signal, todayIso } = {}) {
  if (!trip?.itinerary?.length) {
    throw new ItineraryError('Generate an itinerary before replanning for weather.', 409);
  }
  if (!process.env.GEMINI_API_KEY?.trim()) {
    throw new ItineraryError('Gemini is not configured. Set GEMINI_API_KEY in the backend environment.', 503);
  }

  const knownCoords = trip.centerDestination === trip.destination ? trip.centerCoords : [];
  const weatherResult = await getTripWeather({
    destination: trip.destination,
    startDate: trip.startDate,
    endDate: trip.endDate,
    knownCoords,
    ...(todayIso ? { todayIso } : {}),
  });

  if (
    !weatherResult ||
    weatherResult.weatherMeta?.source === 'unavailable' ||
    !Array.isArray(weatherResult.daily) ||
    weatherResult.daily.length === 0
  ) {
    return {
      weather: weatherResult,
      weatherAvailable: false,
      ...describeWeatherBasis(weatherResult?.weatherMeta),
      summary: 'Weather forecast data is currently unavailable for this destination and date range. Your existing itinerary was not modified.',
      suggestions: [],
    };
  }

  let research;
  try {
    const destinationPoint = await geocodeDestination(trip.destination);
    const origin = trip.startingLocation || trip.destination;
    research = await fetchDestinationResearch(trip.destination, origin, destinationPoint);
  } catch (error) {
    if (error instanceof ResearchError) throw new ItineraryError(error.message, error.statusCode);
    throw error;
  }

  const existingSourceIds = new Set(
    (trip.itinerary || []).flatMap((day) => (day.activities || []).map((act) => act.sourceId).filter(Boolean))
  );
  const memberProfiles = (trip.members || [])
    .filter((member) => member.preferencesSubmitted)
    .map((member) => ({
      travelVibe: member.vibe || '',
      interests: member.interests || [],
      foodPreferences: member.foodPreferences || [],
      activityPreferences: member.activityPreferences || [],
    }));

  const availableCandidates = (research.attractions || [])
    .filter((place) => !existingSourceIds.has(place.id) && isVerifiedResearchPlace(place, research.destinationPoint))
    .sort((a, b) => scoreCandidateForPreferences(b, memberProfiles) - scoreCandidateForPreferences(a, memberProfiles))
    .slice(0, 50);

  if (availableCandidates.length === 0) {
    throw new ItineraryError('OpenStreetMap returned no additional verified attractions near this destination for weather replanning.', 422);
  }

  const prompt = buildReplanPrompt(trip, weatherResult, availableCandidates);
  const rawPlan = await requestGemini(prompt, { signal, schema: replanResponseSchema() });

  const candidateIds = [...new Set(
    (Array.isArray(rawPlan?.suggestions) ? rawPlan.suggestions : [])
      .map((s) => s?.alternativePlaceId)
      .filter(Boolean)
  )];
  const selectedPlaces = candidateIds
    .map((id) => availableCandidates.find((place) => place.id === id))
    .filter(Boolean);
  let mediaMap = new Map();
  if (selectedPlaces.length) {
    try {
      mediaMap = await enrichPlacesWithMedia(selectedPlaces);
    } catch {
      mediaMap = new Map();
    }
  }

  const normalized = validateAndNormalizeSuggestions(rawPlan, trip, weatherResult, research, mediaMap);

  return {
    weather: weatherResult,
    weatherAvailable: true,
    ...normalized,
  };
}

async function recalculateAffectedDayRoutes(day, destinationCenter) {
  const activities = day.activities || [];
  const validStops = activities
    .map((act, idx) => ({
      act,
      idx,
      hasCoords: Array.isArray(act.coords) && act.coords.length === 2 &&
        Number.isFinite(Number(act.coords[0])) && Number.isFinite(Number(act.coords[1])),
    }))
    .filter((entry) => entry.hasCoords)
    .map((entry) => ({
      ...entry,
      routeNode: {
        id: entry.act.sourceId || entry.act.id,
        lat: Number(entry.act.coords[0]),
        lon: Number(entry.act.coords[1]),
      },
    }));

  if (validStops.length === 0) return;

  const hasCenter = Array.isArray(destinationCenter) && destinationCenter.length === 2 &&
    Number.isFinite(Number(destinationCenter[0])) && Number.isFinite(Number(destinationCenter[1]));
  const centerNode = hasCenter
    ? { id: 'destination-center', lat: Number(destinationCenter[0]), lon: Number(destinationCenter[1]) }
    : validStops[0].routeNode;

  let routeTimes = new Map();
  try {
    routeTimes = await estimateTravelRoutes([centerNode, ...validStops.map((s) => s.routeNode)]);
  } catch {
    routeTimes = new Map();
  }

  let prevNode = centerNode;
  let prevTitle = '';
  for (const stop of validStops) {
    const leg = routeTimes.get(`${prevNode.id}|${stop.routeNode.id}`);
    if (leg && Number.isFinite(leg.durationMinutes)) {
      stop.act.travelTimeMinutes = leg.durationMinutes;
      stop.act.travelDistanceKm = Number.isFinite(leg.distanceKm) ? leg.distanceKm : 0;
      stop.act.travelEstimateSource = leg.source || 'geographic';
      stop.act.travelFrom = prevTitle;
    }
    prevNode = stop.routeNode;
    prevTitle = stop.act.title;
  }
}

async function applyWeatherReplanChanges(trip, acceptedChanges = [], { actorUserId = null, actorName = '' } = {}) {
  if (!trip?.itinerary?.length) {
    throw new ItineraryError('This trip has no itinerary to update.', 409);
  }
  if (trip.itineraryMeta?.status === 'Finalized') {
    throw new ItineraryError('This itinerary is finalized. Reopen it before applying weather replan changes.', 409);
  }
  if (!Array.isArray(acceptedChanges) || acceptedChanges.length === 0) {
    throw new ItineraryError('Select at least one suggested change to apply.', 400);
  }

  const tripIdStr = trip._id?.toString() || trip.id || '';
  const currentFingerprint = buildItineraryFingerprint(trip);
  const activityLookup = new Map();
  for (const day of trip.itinerary) {
    for (const activity of day.activities || []) {
      activityLookup.set(activity.id, { day, activity });
    }
  }

  const seenActivityIds = new Set();
  const seenPlaceIds = new Set();
  const verifiedChanges = [];

  for (const change of acceptedChanges) {
    if (!change || typeof change !== 'object' || Array.isArray(change)) {
      throw new ItineraryError('Invalid replan change payload.', 400);
    }
    const tokenPayload = verifySuggestionToken(change.suggestionToken);

    if (tokenPayload.tripId !== tripIdStr) {
      throw new ItineraryError('This replan suggestion does not belong to the current trip.', 409);
    }
    if (tokenPayload.itineraryFingerprint !== currentFingerprint) {
      throw new ItineraryError('These replan suggestions are stale because the itinerary changed. Run Replan Itinerary again.', 409);
    }

    const activityId = typeof change.activityId === 'string' ? change.activityId.trim() : '';
    if (!activityId || activityId !== tokenPayload.activityId || seenActivityIds.has(activityId)) {
      throw new ItineraryError('Invalid or duplicate activity reference in replan approval.', 400);
    }
    const match = activityLookup.get(activityId);
    if (!match || match.day.day !== tokenPayload.day) {
      throw new ItineraryError('One or more selected activities could not be found in the current itinerary.', 404);
    }

    // Reject client attempts to alter or fabricate alternative place details
    if (change.suggestedAlternative && typeof change.suggestedAlternative === 'object') {
      const alt = change.suggestedAlternative;
      if (
        (alt.placeId !== undefined && alt.placeId !== tokenPayload.place?.sourceId) ||
        (alt.title !== undefined && alt.title !== tokenPayload.place?.title) ||
        (alt.location !== undefined && alt.location !== tokenPayload.place?.location) ||
        (alt.estimatedCostPerPersonINR !== undefined && Number(alt.estimatedCostPerPersonINR) !== tokenPayload.cost)
      ) {
        throw new ItineraryError('Accepted alternative does not match the verified suggestion generated for this trip.', 400);
      }
    }

    const place = tokenPayload.place;
    if (!place || !place.sourceId || !place.title || !place.sourceUrl) {
      throw new ItineraryError('Replan suggestion is missing verified OpenStreetMap place data.', 400);
    }
    if (seenPlaceIds.has(place.sourceId)) {
      throw new ItineraryError('Cannot apply duplicate replacement places across activities.', 400);
    }

    seenActivityIds.add(activityId);
    seenPlaceIds.add(place.sourceId);
    verifiedChanges.push({
      activityId,
      dayNumber: match.day.day,
      place,
      description: tokenPayload.description,
      cost: tokenPayload.cost,
      visitDurationMinutes: tokenPayload.visitDurationMinutes,
    });
  }

  // Ensure verified replacement places do not collide with untouched activities in the itinerary
  for (const day of trip.itinerary) {
    for (const activity of day.activities || []) {
      if (!seenActivityIds.has(activity.id) && activity.sourceId && seenPlaceIds.has(activity.sourceId)) {
        throw new ItineraryError(`Replacement place (${activity.title}) is already part of your itinerary.`, 409);
      }
    }
  }

  // Validate budget impact before mutating trip (excluding any legacy accommodation values)
  const previousTotalBudget = (trip.itinerary || []).reduce((sum, day) => {
    const b = day?.budgetBreakdown || {};
    const dayActs = (day?.activities || []).reduce((s, a) => s + (Number(a.cost) || 0), 0);
    return sum + (Number(b.food) || 0) + (Number(b.transport) || 0) + dayActs + (Number(b.miscellaneous) || 0);
  }, 0);
  const budgetCap = Number(trip.itineraryMeta?.perPersonBudget) || Number(trip.budgetPerPerson) || 0;
  let costDelta = 0;
  for (const change of verifiedChanges) {
    const existingCost = Number(activityLookup.get(change.activityId).activity.cost) || 0;
    costDelta += change.cost - existingCost;
  }
  const projectedTotalBudget = previousTotalBudget + costDelta;
  if (budgetCap > 0 && projectedTotalBudget > budgetCap && projectedTotalBudget > previousTotalBudget) {
    throw new ItineraryError('Selected weather replan alternatives would exceed your per-person itinerary budget.', 422);
  }

  // Preserve previous itinerary version in version history before applying updates
  snapshotCurrent(trip, 'Saved before applying weather replan updates');

  const affectedDays = new Set();
  for (const change of verifiedChanges) {
    const { day, activity } = activityLookup.get(change.activityId);
    affectedDays.add(day);
    activity.id = `replan-${crypto.randomUUID()}`;
    activity.title = change.place.title;
    activity.location = change.place.location;
    activity.address = change.place.address || change.place.location;
    activity.description = change.description;
    activity.cost = change.cost;
    activity.priceStatus = change.place.priceStatus || (change.cost > 0 ? 'estimated' : 'verified');
    activity.priceNote = change.place.priceNote || (change.cost > 0 ? 'Estimated per-person cost (weather replan)' : 'Free / ₹0 estimated (weather replan)');
    activity.visitDurationMinutes = change.visitDurationMinutes;
    activity.duration = durationLabel(change.visitDurationMinutes);
    activity.openingHours = change.place.openingHours || 'Hours not verified';
    activity.operatingDays = change.place.operatingDays || '';
    activity.aiRecommended = true;
    activity.image = change.place.image || '';
    activity.imageAttribution = change.place.imageAttribution || '';
    activity.imageLicense = change.place.imageLicense || '';
    activity.imageSourceUrl = change.place.imageSourceUrl || '';
    activity.coords = Array.isArray(change.place.coords) ? change.place.coords : [];
    activity.sourceId = change.place.sourceId;
    activity.sourceUrl = change.place.sourceUrl;
  }

  for (const day of affectedDays) {
    await recalculateAffectedDayRoutes(day, trip.centerCoords);
  }

  let totalFoodCost = 0;
  let totalTransportCost = 0;
  let totalActivitiesCost = 0;
  let totalMiscCost = 0;
  let totalTripCost = 0;
  for (const day of trip.itinerary) {
    const dayActivitiesCost = (day.activities || []).reduce((sum, act) => sum + (Number(act.cost) || 0), 0);
    const foodCost = Number(day.budgetBreakdown?.food) || 0;
    const transportCost = Number(day.budgetBreakdown?.transport) || 0;
    const miscCost = Number(day.budgetBreakdown?.miscellaneous) || 0;
    const dayTotal = foodCost + transportCost + dayActivitiesCost + miscCost;
    day.budgetBreakdown = {
      food: foodCost,
      transport: transportCost,
      activities: dayActivitiesCost,
      miscellaneous: miscCost,
      total: dayTotal,
    };
    day.aiNote = `Estimated per-person spend: ₹${dayTotal.toLocaleString('en-IN')}. Prices are estimates, not live rates.`;
    totalFoodCost += foodCost;
    totalTransportCost += transportCost;
    totalActivitiesCost += dayActivitiesCost;
    totalMiscCost += miscCost;
    totalTripCost += dayTotal;
  }

  if (!trip.itineraryMeta) trip.itineraryMeta = {};
  const nextVersion = (Number(trip.itineraryMeta.version) || 0) + 1;
  trip.itineraryMeta.version = nextVersion;
  trip.itineraryMeta.budgetBreakdown = {
    food: totalFoodCost,
    transport: totalTransportCost,
    activities: totalActivitiesCost,
    miscellaneous: totalMiscCost,
    total: totalTripCost,
  };
  trip.itineraryMeta.totalBudget = totalTripCost;
  trip.itineraryMeta.modifiedAt = new Date();
  trip.itineraryMeta.approvedBy = [];

  if ((trip.members?.length || 0) > 1) {
    appendTripNotifications(trip, {
      actorUserId: actorUserId || trip.createdBy,
      actorName,
      type: 'itinerary_review',
      title: `Itinerary v${nextVersion} updated for weather`,
      message: `Weather replan updates were applied to ${trip.destination} (v${nextVersion}). Previous approvals were cleared—please review and approve.`,
      version: nextVersion,
      dedupePrefix: `weather-replan-v${nextVersion}`,
      sendEmail: false,
    });
  }

  return {
    trip,
    updatedCount: verifiedChanges.length,
    version: nextVersion,
  };
}

module.exports = {
  analyzeWeatherImpact,
  generateWeatherReplanSuggestions,
  applyWeatherReplanChanges,
  _testOnly: {
    IMPACT_LEVELS,
    describeWeatherBasis,
    buildItineraryFingerprint,
    signSuggestionPayload,
    verifySuggestionToken,
    impactAnalysisResponseSchema,
    buildImpactAnalysisPrompt,
    validateAndNormalizeImpactAnalysis,
    replanResponseSchema,
    buildReplanPrompt,
    validateAndNormalizeSuggestions,
  },
};

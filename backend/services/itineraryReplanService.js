const crypto = require('crypto');
const { getTripWeather } = require('./weatherService');
const { ItineraryError, requestGemini, durationLabel } = require('./itineraryService');

const MAX_SUGGESTIONS = 25;
const IMPACT_LEVELS = ['High', 'Medium', 'Low', 'No Impact'];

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
      budgetINR: member.budget || null,
    }));

  return { weatherByDate, daysContext, memberPreferences };
}

function buildImpactAnalysisPrompt(trip, weatherResult) {
  const { daysContext } = buildWeatherDaysContext(trip, weatherResult);

  return [
    'You are a travel weather-impact analyst evaluating every planned activity in an itinerary against Open-Meteo weather data.',
    'Analyze EVERY activity in itineraryDays using its activity type (e.g., indoor museum/cafe vs. exposed outdoor waterfall/trail/viewpoint/beach), scheduled date, time slot, location, and the exact weatherForecast provided for that date.',
    'NEVER invent weather data or new attractions. Only cite weather numbers/conditions from the supplied weatherForecast.',
    'Do NOT automatically classify all outdoor activities as affected. If the forecast for that date is clear, mild, and safe (low rain risk, comfortable temperatures, calm winds), classify an outdoor activity as "No Impact" (or "Low" only if minor precautions like sunscreen or hydration are warranted).',
    'Classify each activity strictly as one of: "High", "Medium", "Low", or "No Impact":\n- "High": Severe or hazardous disruption (heavy rain, thunderstorm, high wind, extreme heat/cold) making the activity unsafe or infeasible.\n- "Medium": Noticeable discomfort or partial disruption (moderate rain, strong wind, high UV/heat) where rescheduling, shifting indoors, or backup planning is advisable.\n- "Low": Minor weather consideration (light drizzle, brisk breeze, warm sun) manageable with simple preparation.\n- "No Impact": Weather is compatible with the activity (either indoor/covered or fair outdoor conditions).',
    'Include every single activityId from itineraryDays exactly once with its exact dayNumber, concise weatherCondition from the supplied forecast, a short explanation (under 240 chars), and a clear recommendedAction (under 200 chars, e.g., "Keep as planned" for No Impact, or specific preparation/indoor swap advice for affected activities). Return valid JSON only.',
    JSON.stringify({
      destination: trip.destination,
      dates: { start: trip.startDate, end: trip.endDate },
      weatherOverview: {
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
      dayForecast: dayWeather,
      explanation,
      recommendedAction,
    });
  }

  if (normalizedById.size !== activityLookup.size) {
    throw new ItineraryError('Gemini did not analyze every planned activity. Please try again.', 502);
  }

  // Preserve original itinerary day/activity ordering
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

  return { summary, activities, impactCounts };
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
      summary: 'Weather forecast data is currently unavailable for this destination and date range. Your existing itinerary was not modified.',
      activities: [],
      impactCounts: { high: 0, medium: 0, low: 0, noImpact: 0 },
    };
  }

  const prompt = buildImpactAnalysisPrompt(trip, weatherResult);
  const rawAnalysis = await requestGemini(prompt, { signal, schema: impactAnalysisResponseSchema() });
  const { summary, activities, impactCounts } = validateAndNormalizeImpactAnalysis(rawAnalysis, trip, weatherResult);

  return {
    weather: weatherResult,
    weatherAvailable: true,
    summary,
    activities,
    impactCounts,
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
            alternativeTitle: { type: 'string' },
            alternativeLocation: { type: 'string' },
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
            'alternativeTitle',
            'alternativeLocation',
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

function buildReplanPrompt(trip, weatherResult) {
  const { daysContext, memberPreferences } = buildWeatherDaysContext(trip, weatherResult);

  return [
    'You are an intelligent travel itinerary replanner evaluating an existing trip against weather forecast data.',
    'Identify ONLY activities in the current itinerary that are negatively affected by the weather on their scheduled date (such as heavy rain, thunderstorms, high precipitation probability, extreme heat/UV, strong winds, or severe cold at exposed outdoor venues).',
    'Leave indoor or weather-compatible activities unchanged and do NOT include unaffected activities in suggestions. If no activities are adversely affected, return an empty suggestions array.',
    'For each weather-affected activity, reference its exact activityId and dayNumber from the input, state the weatherCondition and reasonForChange, and suggest a realistic, weather-appropriate alternative in the same destination (for example indoor museums, covered markets, cultural centers, aquariums, workshops, or scenic indoor experiences) matching the trip preferences and budget.',
    'Keep alternativeTitle and alternativeLocation concise (under 140 chars), alternativeDescription and explanation clear and helpful (under 350 chars), estimatedCostPerPersonINR as a realistic whole-rupee integer >= 0, and visitDurationMinutes between 30 and 300. Return valid JSON only.',
    JSON.stringify({
      destination: trip.destination,
      dates: { start: trip.startDate, end: trip.endDate },
      perPersonBudgetINR: Number(trip.itineraryMeta?.perPersonBudget) || Number(trip.budgetPerPerson) || null,
      weatherOverview: {
        summary: weatherResult.weatherSummary,
        source: weatherResult.weatherMeta?.label || '',
        dailyForecast: weatherResult.daily || [],
      },
      groupPreferences: memberPreferences,
      itineraryDays: daysContext,
    }),
  ].join('\n\n');
}

function validateAndNormalizeSuggestions(rawPlan, trip) {
  if (!rawPlan || typeof rawPlan !== 'object' || Array.isArray(rawPlan) || !Array.isArray(rawPlan.suggestions)) {
    throw new ItineraryError('Gemini returned an invalid replan response. No changes were saved; try again.', 502);
  }

  const activityLookup = new Map();
  for (const day of trip.itinerary || []) {
    for (const activity of day.activities || []) {
      activityLookup.set(activity.id, { day, activity });
    }
  }

  const seenIds = new Set();
  const normalized = [];

  for (const item of rawPlan.suggestions.slice(0, MAX_SUGGESTIONS)) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new ItineraryError('Gemini returned a malformed activity suggestion. No changes were saved; try again.', 502);
    }
    const activityId = typeof item.activityId === 'string' ? item.activityId.trim() : '';
    const match = activityLookup.get(activityId);
    if (!match || seenIds.has(activityId) || Number(item.dayNumber) !== match.day.day) {
      throw new ItineraryError('Gemini referenced an unknown or duplicate itinerary activity. No changes were saved; try again.', 502);
    }

    const weatherCondition = typeof item.weatherCondition === 'string' ? item.weatherCondition.trim().slice(0, 160) : '';
    const reasonForChange = typeof item.reasonForChange === 'string' ? item.reasonForChange.trim().slice(0, 300) : '';
    const alternativeTitle = typeof item.alternativeTitle === 'string' ? item.alternativeTitle.trim().slice(0, 160) : '';
    const alternativeLocation = typeof item.alternativeLocation === 'string' ? item.alternativeLocation.trim().slice(0, 160) : '';
    const alternativeDescription = typeof item.alternativeDescription === 'string' ? item.alternativeDescription.trim().slice(0, 400) : '';
    const explanation = typeof item.explanation === 'string' ? item.explanation.trim().slice(0, 400) : '';
    const cost = Number(item.estimatedCostPerPersonINR);
    const durationMinutes = Number(item.visitDurationMinutes);

    if (
      !weatherCondition ||
      !reasonForChange ||
      !alternativeTitle ||
      !alternativeLocation ||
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

    seenIds.add(activityId);
    const { day, activity } = match;
    const origDurationMinutes = Number(activity.visitDurationMinutes) || 90;

    normalized.push({
      activityId: activity.id,
      day: day.day,
      date: day.date,
      slot: activity.slot,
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
      reasonForChange,
      suggestedAlternative: {
        title: alternativeTitle,
        location: alternativeLocation,
        description: alternativeDescription,
        estimatedCostPerPersonINR: cost,
        visitDurationMinutes: durationMinutes,
        duration: durationLabel(durationMinutes),
      },
      explanation,
    });
  }

  const summary = typeof rawPlan.summary === 'string' && rawPlan.summary.trim()
    ? rawPlan.summary.trim().slice(0, 500)
    : normalized.length
      ? `Found ${normalized.length} weather-affected activit${normalized.length === 1 ? 'y' : 'ies'} with suggested alternatives.`
      : 'No weather-affected activities found for the current forecast.';

  return { summary, suggestions: normalized };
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
      summary: 'Weather forecast data is currently unavailable for this destination and date range. Your existing itinerary was not modified.',
      suggestions: [],
    };
  }

  const prompt = buildReplanPrompt(trip, weatherResult);
  const rawPlan = await requestGemini(prompt, { signal, schema: replanResponseSchema() });
  const { summary, suggestions } = validateAndNormalizeSuggestions(rawPlan, trip);

  return {
    weather: weatherResult,
    weatherAvailable: true,
    summary,
    suggestions,
  };
}

function applyWeatherReplanChanges(trip, acceptedChanges = []) {
  if (!trip?.itinerary?.length) {
    throw new ItineraryError('This trip has no itinerary to update.', 409);
  }
  if (trip.itineraryMeta?.status === 'Finalized') {
    throw new ItineraryError('This itinerary is finalized. Reopen it before applying weather replan changes.', 409);
  }
  if (!Array.isArray(acceptedChanges) || acceptedChanges.length === 0) {
    throw new ItineraryError('Select at least one suggested change to apply.', 400);
  }

  const activityLookup = new Map();
  for (const day of trip.itinerary) {
    for (const activity of day.activities || []) {
      activityLookup.set(activity.id, { day, activity });
    }
  }

  const seenIds = new Set();
  const validatedChanges = [];

  for (const change of acceptedChanges) {
    if (!change || typeof change !== 'object' || Array.isArray(change)) {
      throw new ItineraryError('Invalid replan change payload.', 400);
    }
    const activityId = typeof change.activityId === 'string' ? change.activityId.trim() : '';
    const alt = change.suggestedAlternative;
    if (!activityId || seenIds.has(activityId) || !activityLookup.has(activityId)) {
      throw new ItineraryError('One or more selected activities could not be found in the current itinerary.', 404);
    }
    if (!alt || typeof alt !== 'object' || Array.isArray(alt)) {
      throw new ItineraryError('Each accepted change must include a valid suggestedAlternative.', 400);
    }

    const title = typeof alt.title === 'string' ? alt.title.trim() : '';
    const location = typeof alt.location === 'string' ? alt.location.trim() : '';
    const description = typeof alt.description === 'string' ? alt.description.trim() : '';
    const cost = Number(alt.estimatedCostPerPersonINR);
    const visitDurationMinutes = Number(alt.visitDurationMinutes || 90);

    if (
      !title || title.length > 160 ||
      !location || location.length > 160 ||
      description.length > 400 ||
      !Number.isSafeInteger(cost) || cost < 0 || cost > 1000000 ||
      !Number.isInteger(visitDurationMinutes) || visitDurationMinutes < 15 || visitDurationMinutes > 600
    ) {
      throw new ItineraryError('Invalid alternative activity details provided.', 400);
    }

    seenIds.add(activityId);
    validatedChanges.push({
      activityId,
      title,
      location,
      description,
      cost,
      visitDurationMinutes,
    });
  }

  for (const change of validatedChanges) {
    const { activity } = activityLookup.get(change.activityId);
    activity.id = `replan-${crypto.randomUUID()}`;
    activity.title = change.title;
    activity.location = change.location;
    activity.address = change.location;
    activity.description = change.description;
    activity.cost = change.cost;
    activity.priceStatus = change.cost > 0 ? 'estimated' : 'verified';
    activity.priceNote = change.cost > 0
      ? 'Estimated per-person cost (weather replan)'
      : 'Free / ₹0 estimated (weather replan)';
    activity.visitDurationMinutes = change.visitDurationMinutes;
    activity.duration = durationLabel(change.visitDurationMinutes);
    activity.openingHours = 'Hours not verified';
    activity.operatingDays = '';
    activity.aiRecommended = true;
    activity.image = '';
    activity.imageAttribution = '';
    activity.imageLicense = '';
    activity.imageSourceUrl = '';
    activity.coords = [];
    activity.sourceId = '';
    activity.sourceUrl = '';
  }

  let totalActivitiesCost = 0;
  let totalTripCost = 0;

  for (const day of trip.itinerary) {
    const dayActivitiesCost = (day.activities || []).reduce((sum, act) => sum + (Number(act.cost) || 0), 0);
    if (!day.budgetBreakdown) day.budgetBreakdown = {};
    day.budgetBreakdown.activities = dayActivitiesCost;
    const dayTotal =
      (Number(day.budgetBreakdown.accommodation) || 0) +
      (Number(day.budgetBreakdown.food) || 0) +
      (Number(day.budgetBreakdown.transport) || 0) +
      dayActivitiesCost +
      (Number(day.budgetBreakdown.miscellaneous) || 0);
    day.budgetBreakdown.total = dayTotal;
    day.aiNote = `Estimated per-person spend: ₹${dayTotal.toLocaleString('en-IN')}. Prices are estimates, not live rates.`;
    totalActivitiesCost += dayActivitiesCost;
    totalTripCost += dayTotal;
  }

  if (!trip.itineraryMeta) trip.itineraryMeta = {};
  if (!trip.itineraryMeta.budgetBreakdown) trip.itineraryMeta.budgetBreakdown = {};
  trip.itineraryMeta.budgetBreakdown.activities = totalActivitiesCost;
  trip.itineraryMeta.budgetBreakdown.total = totalTripCost;
  trip.itineraryMeta.totalBudget = totalTripCost;
  trip.itineraryMeta.modifiedAt = new Date();
  trip.itineraryMeta.approvedBy = [];

  return {
    trip,
    updatedCount: validatedChanges.length,
  };
}

module.exports = {
  analyzeWeatherImpact,
  generateWeatherReplanSuggestions,
  applyWeatherReplanChanges,
  _testOnly: {
    IMPACT_LEVELS,
    impactAnalysisResponseSchema,
    buildImpactAnalysisPrompt,
    validateAndNormalizeImpactAnalysis,
    replanResponseSchema,
    buildReplanPrompt,
    validateAndNormalizeSuggestions,
  },
};

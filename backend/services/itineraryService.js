const crypto = require('crypto');
const Trip = require('../models/Trip');
const { ResearchError, geocodeDestination, fetchDestinationResearch, estimateTravelRoutes, validateCandidate } = require('./itineraryResearchService');
const { appendTripNotifications } = require('./notificationService');

const DAY_SLOTS = ['Morning', 'Afternoon', 'Evening'];
const MAX_VERSION_HISTORY = 10;
const GEMINI_TIMEOUT_MS = 50000;

class ItineraryError extends Error {
  constructor(message, statusCode = 502) {
    super(message);
    this.statusCode = statusCode;
    this.code = 'ITINERARY_GENERATION_ERROR';
  }
}

class BudgetExceededError extends ItineraryError {
  constructor(perPersonBudget, estimatedTotal, durationDays, breakdown = {}) {
    const estimate = Number(estimatedTotal) || 0;
    const recommendation = Math.min(1000000, Math.ceil((estimate * 1.2) / 500) * 500);
    super(
      `We tried a lower-cost itinerary, but its estimated total is ₹${estimate.toLocaleString('en-IN')} per person for ${durationDays} days, above your ₹${perPersonBudget.toLocaleString('en-IN')} budget.`,
      422
    );
    this.code = 'TRIP_BUDGET_EXCEEDED';
    this.budgetRecommendation = {
      enteredBudgetINR: perPersonBudget,
      estimatedMinimumRequiredBudgetINR: estimate,
      recommendedBudgetINR: Math.max(perPersonBudget, recommendation),
      durationDays,
      breakdownPerPersonINR: breakdown,
      explanation: `The most affordable itinerary generated still estimates ₹${estimate.toLocaleString('en-IN')} per person across ${durationDays} days. This includes accommodation, food, transport, activities, and miscellaneous costs. Estimates are indicative and may change with live prices.`,
    };
  }
}

function isMemberPreferenceSubmitted(member, trip) {
  if (member.preferencesSubmitted === true) return true;
  const isCreator = member.userId?.toString() === trip.createdBy?.toString() ||
    member.id === trip.createdBy?.toString();
  return Boolean(
    isCreator && trip.status !== 'Draft' && Number.isSafeInteger(member.budget) && member.budget > 0 &&
    member.vibe && Array.isArray(member.interests)
  );
}

function selectPreferences(trip, mode) {
  const members = trip.members || [];
  const creator = members.find((member) =>
    member.userId?.toString() === trip.createdBy?.toString() || member.id === trip.createdBy?.toString()
  );
  if (!creator || !isMemberPreferenceSubmitted(creator, trip)) {
    throw new ItineraryError('The trip creator must submit preferences before generating an itinerary.', 409);
  }
  const available = members.filter((member) => isMemberPreferenceSubmitted(member, trip));
  const considered = mode === 'preliminary' ? [creator] : available;
  const budgets = considered.map((member) => Number(member.budget)).filter((budget) => Number.isSafeInteger(budget) && budget > 0);
  const perPersonBudget = budgets.length ? Math.min(...budgets) : Number(trip.budgetPerPerson);
  if (!Number.isSafeInteger(perPersonBudget) || perPersonBudget < 1) {
    throw new ItineraryError('A valid per-person budget is required to generate an itinerary.', 400);
  }
  return {
    considered,
    perPersonBudget,
    groupSize: Math.max(1, members.length),
  };
}

function generationFingerprint(trip, mode) {
  const available = selectPreferences(trip, mode).considered;
  return JSON.stringify({
    trip: [
      trip.destination,
      trip.startingLocation || '',
      trip.startDate,
      trip.endDate,
      trip.description || '',
      Number(trip.expectedMembers) || 1,
    ],
    itinerary: [
      trip.itineraryMeta?.version || 0,
      trip.itineraryMeta?.status || '',
      trip.itineraryMeta?.modifiedAt ? new Date(trip.itineraryMeta.modifiedAt).toISOString() : '',
      trip.itineraryMeta?.voteCount || 0,
      [...(trip.itineraryMeta?.approvedBy || [])].sort(),
    ],
    members: (trip.members || []).map((member) => ({
      id: member.userId?.toString() || member.id,
      submitted: isMemberPreferenceSubmitted(member, trip),
      considered: available.some((item) => (item.userId?.toString() || item.id) === (member.userId?.toString() || member.id)),
      budget: member.budget || null,
      vibe: member.vibe || '',
      interests: member.interests || [],
      foodPreferences: member.foodPreferences || [],
      accommodationPreferences: member.accommodationPreferences || [],
      activityPreferences: member.activityPreferences || [],
    })),
  });
}

function currentReviewMembers(trip) {
  return (trip.members || []).map((member) => {
    const submitted = isMemberPreferenceSubmitted(member, trip);
    return {
      memberId: member.userId?.toString() || member.id,
      submitted,
      budget: submitted ? member.budget : null,
      vibe: submitted ? member.vibe || '' : '',
      interests: submitted ? member.interests || [] : [],
    };
  }).sort((left, right) => left.memberId.localeCompare(right.memberId));
}

function verifyReviewSnapshot(trip, expectedReview) {
  if (!expectedReview || !Array.isArray(expectedReview.members)) {
    throw new ItineraryError('Review the current group preferences before regenerating the itinerary.', 409);
  }
  if (expectedReview.members.length > 31 || expectedReview.members.some((member) =>
    !member || typeof member.memberId !== 'string' || typeof member.submitted !== 'boolean' ||
    (member.submitted && (!Array.isArray(member.interests) || !Number.isSafeInteger(member.budget)))
  )) {
    throw new ItineraryError('The group preference review is invalid. Refresh the trip and review again.', 409);
  }
  const meta = trip.itineraryMeta || {};
  const currentModifiedAt = meta.modifiedAt ? new Date(meta.modifiedAt).toISOString() : null;
  if (Number(expectedReview.version) !== (Number(meta.version) || 0) ||
      Number(expectedReview.voteCount) !== (Number(meta.voteCount) || 0) ||
      (expectedReview.modifiedAt || null) !== currentModifiedAt ||
      expectedReview.status !== (meta.status || 'Preliminary')) {
    throw new ItineraryError('The itinerary changed after your review. Refresh the member list and review again before generating.', 409);
  }
  const normalizedExpected = expectedReview.members.map((member) => ({
    memberId: String(member.memberId || ''),
    submitted: member.submitted === true,
    budget: member.submitted === true ? member.budget : null,
    vibe: member.submitted === true ? String(member.vibe || '') : '',
    interests: member.submitted === true && Array.isArray(member.interests) ? member.interests : [],
  })).sort((left, right) => left.memberId.localeCompare(right.memberId));
  if (JSON.stringify(normalizedExpected) !== JSON.stringify(currentReviewMembers(trip))) {
    throw new ItineraryError('Group membership or preferences changed after your review. Refresh the member list and review again before generating.', 409);
  }
}

function responseSchema() {
  const int = { type: 'integer', minimum: 0 };
  return {
    type: 'object',
    additionalProperties: false,
    properties: {
      summary: { type: 'string' },
      days: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          properties: {
            dayNumber: { type: 'integer', minimum: 1 },
            date: { type: 'string' },
            title: { type: 'string' },
            activities: {
              type: 'array',
              items: {
                type: 'object',
                additionalProperties: false,
                properties: {
                  placeId: { type: 'string' },
                  slot: { type: 'string', enum: DAY_SLOTS },
                  description: { type: 'string' },
                  visitDurationMinutes: { type: 'integer', minimum: 30, maximum: 300 },
                  estimatedCostPerPersonINR: int,
                },
                required: ['placeId', 'slot', 'description', 'visitDurationMinutes', 'estimatedCostPerPersonINR'],
              },
            },
            foodRecommendations: {
              type: 'array',
              items: {
                type: 'object',
                additionalProperties: false,
                properties: {
                  placeId: { type: 'string' },
                  recommendation: { type: 'string' },
                },
                required: ['placeId', 'recommendation'],
              },
            },
            foodCostPerPersonINR: int,
            accommodationCostPerPersonINR: int,
            transportCostPerPersonINR: int,
            miscellaneousCostPerPersonINR: int,
          },
          required: [
            'dayNumber', 'date', 'title', 'activities', 'foodRecommendations', 'foodCostPerPersonINR',
            'accommodationCostPerPersonINR', 'transportCostPerPersonINR', 'miscellaneousCostPerPersonINR',
          ],
        },
      },
    },
    required: ['summary', 'days'],
  };
}

function promptFor(trip, mode, preferences, research, optimizationFeedback = '') {
  const candidates = [
    ...research.attractions.map((place) => ({
      id: place.id, name: place.name, kind: place.kind, category: place.category,
      location: place.location, latitude: place.lat, longitude: place.lon, source: place.sourceUrl,
    })),
    ...research.food.map((place) => ({
      id: place.id, name: place.name, kind: place.kind, category: place.category,
      location: place.location, latitude: place.lat, longitude: place.lon, source: place.sourceUrl,
    })),
  ];
  const memberProfiles = preferences.considered.map((member) => ({
    member: member.name,
    perPersonBudgetINR: member.budget,
    travelVibe: member.vibe,
    interests: member.interests || [],
    foodPreferences: member.foodPreferences || [],
    accommodationPreferences: member.accommodationPreferences || [],
    activityPreferences: member.activityPreferences || [],
  }));
  const duration = Math.round((Date.parse(`${trip.endDate}T00:00:00Z`) - Date.parse(`${trip.startDate}T00:00:00Z`)) / 86400000) + 1;
  const dailyCaps = Array.from({ length: duration }, (_, index) =>
    Math.floor(preferences.perPersonBudget / duration) + (index < preferences.perPersonBudget % duration ? 1 : 0)
  );

  return [
    'Create a realistic, source-constrained, day-wise travel itinerary as JSON.',
    'Attractions and food venues MUST be selected only by exact id from the supplied OpenStreetMap candidate list. Never invent, rename, or add any attraction or venue. Do not return coordinates or locations; the server will attach source data.',
    'Use exactly three distinct attraction candidates per day, one for each of Morning, Afternoon, Evening. Choose nearby places on the same day. Keep total planned visit time plus travel within about 10 hours/day. Use at least one verified food venue per day and no more than two.',
    'The per-person budget is a hard maximum for the complete trip, not a per-day budget. Estimate the full trip total across every date and keep its sum at or below perPersonBudgetINR. Daily allocations are planning targets that sum to the whole-trip budget; costs may be higher on some days and lower on others as long as the complete trip total stays within the cap.',
    'Include per-person estimates in Indian Rupees for accommodation, food, local in-destination transport only, activity fees, and miscellaneous expenses. Do not include travel from the starting location to the destination, airport/station transfers for that main journey, or the return journey; those costs are planned separately by Wanderly transportation options. Divide shared group expenses by accepted group size. These are estimates, not live prices. Prefer free attractions, affordable local food, and public transport when needed to fit the whole-trip cap. Avoid costly activities. Use zero only for genuinely free costs, not to hide unknown costs; make a reasonable conservative estimate for unknown local expenses.',
    'For group plans balance the supplied members interests, travel vibes, foodPreferences, accommodationPreferences, and activityPreferences, as well as the trip description when provided. Consider only the supplied member profiles; do not infer preferences for other accepted members or invitees.',
    'Return exactly one day for every date, in order, from the trip start through end date. Use short, useful activity descriptions and meal guidance. No markdown.',
    JSON.stringify({
      trip: {
        destination: trip.destination,
        startingLocation: trip.startingLocation || trip.destination,
        description: trip.description || '',
        startingLocationCoordinates: research.originPoint
          ? { latitude: research.originPoint.lat, longitude: research.originPoint.lon }
          : null,
        dates: { start: trip.startDate, end: trip.endDate, durationDays: duration },
        mode,
        expectedTravellers: Number(trip.expectedMembers) || preferences.groupSize,
        acceptedGroupSize: preferences.groupSize,
        perPersonBudgetINR: preferences.perPersonBudget,
        dailyBudgetTargetsINR: dailyCaps,
      },
      consideredMemberPreferences: memberProfiles,
      verifiedOpenStreetMapCandidates: candidates,
      optimizationFeedback,
    }),
  ].join('\n\n');
}

async function verifyGeminiConfiguration() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new ItineraryError('Gemini is not configured. Set GEMINI_API_KEY in the backend environment.', 503);
  }
  const model = (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim();
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(endpoint, {
      method: 'GET',
      signal: controller.signal,
      headers: { 'x-goog-api-key': apiKey },
    });
    if (!response.ok) {
      const errorPayload = await response.json().catch(() => null);
      const detail = typeof errorPayload?.error?.message === 'string'
        ? errorPayload.error.message.slice(0, 200)
        : '';
      if (response.status === 401 || response.status === 403 || /api key/i.test(detail)) {
        throw new ItineraryError('Gemini API authentication failed. Check GEMINI_API_KEY in the backend environment.', 502);
      }
      if (response.status === 404) {
        throw new ItineraryError(`Configured Gemini model "${model}" is not supported or unavailable.`, 502);
      }
      throw new ItineraryError(`Gemini model check failed (HTTP ${response.status}).`, 502);
    }
    const payload = await response.json().catch(() => null);
    const methods = Array.isArray(payload?.supportedGenerationMethods) ? payload.supportedGenerationMethods : [];
    if (methods.length && !methods.includes('generateContent')) {
      throw new ItineraryError(`Configured Gemini model "${model}" does not support generateContent.`, 502);
    }
    return { model, supported: true };
  } catch (error) {
    if (error instanceof ItineraryError) throw error;
    if (error.name === 'AbortError') {
      throw new ItineraryError('Gemini model check timed out.', 504);
    }
    throw new ItineraryError('Gemini service could not be reached for model verification.', 503);
  } finally {
    clearTimeout(timer);
  }
}

async function requestGeminiOnce(prompt, model, apiKey, signal) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const controller = new AbortController();
  const abortFromCaller = () => controller.abort();
  if (signal?.aborted) controller.abort();
  else signal?.addEventListener('abort', abortFromCaller, { once: true });
  const timer = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);
  let response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 8192,
          responseMimeType: 'application/json',
          responseJsonSchema: responseSchema(),
        },
      }),
    });
  } catch (error) {
    if (error.name === 'AbortError') {
      if (signal?.aborted) {
        const cancelled = new ItineraryError('Itinerary generation was cancelled.', 499);
        cancelled.code = 'GENERATION_CANCELLED';
        throw cancelled;
      }
      const timeoutError = new ItineraryError('Gemini took too long to respond. Try generating the itinerary again.', 504);
      timeoutError.retryable = true;
      throw timeoutError;
    }
    const networkDetail = String(error.cause?.code || error.name || 'network error').slice(0, 120);
    console.warn(`[Itinerary generation] Gemini network request failed for model ${model}: ${networkDetail}`);
    const networkError = new ItineraryError('Gemini is temporarily unavailable. Try generating the itinerary again.', 503);
    networkError.retryable = true;
    throw networkError;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abortFromCaller);
  }

  if (!response.ok) {
    const errorPayload = await response.json().catch(() => null);
    const detail = typeof errorPayload?.error?.message === 'string'
      ? errorPayload.error.message.slice(0, 400)
      : 'No error details returned.';
    console.warn(`[Itinerary generation] Gemini HTTP ${response.status} for model ${model}: ${detail}`);
    if (response.status === 429) {
      const rateError = new ItineraryError('Gemini rate limit reached. Please wait a moment and try again.', 429);
      rateError.retryable = true;
      const retryAfter = Number(response.headers.get('retry-after'));
      if (Number.isFinite(retryAfter) && retryAfter >= 0) rateError.retryAfterMs = Math.min(2500, retryAfter * 1000);
      throw rateError;
    }
    if (response.status >= 500) {
      const serverError = new ItineraryError(`Gemini is temporarily unavailable (HTTP ${response.status}). Try again shortly.`, 503);
      serverError.retryable = true;
      throw serverError;
    }
    if (response.status === 401 || response.status === 403 || (response.status === 400 && /api[_ ]key/i.test(detail))) {
      throw new ItineraryError('Gemini API authentication failed. Check GEMINI_API_KEY in the backend environment.', 502);
    }
    if (response.status === 404) {
      throw new ItineraryError(`Configured Gemini model "${model}" is not supported or unavailable.`, 502);
    }
    throw new ItineraryError(`Gemini rejected the itinerary request (HTTP ${response.status}). Check the backend model and API configuration.`, 502);
  }
  const payload = await response.json().catch(() => null);
  const text = payload?.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('');
  if (!text) {
    const emptyError = new ItineraryError('Gemini returned an empty itinerary. No changes were saved.', 502);
    emptyError.retryable = true;
    throw emptyError;
  }
  try {
    return JSON.parse(text);
  } catch {
    const parseError = new ItineraryError('Gemini returned invalid JSON. No changes were saved; try again.', 502);
    parseError.retryable = true;
    throw parseError;
  }
}

async function requestGemini(prompt, { signal } = {}) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) throw new ItineraryError('Gemini is not configured. Set GEMINI_API_KEY in the backend environment.', 503);
  const model = (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim();
  const configuredRetries = Number(process.env.GEMINI_RETRIES);
  const maxRetries = Number.isFinite(configuredRetries) ? Math.max(0, Math.min(2, configuredRetries)) : 1;

  let lastError;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    if (signal?.aborted) {
      const cancelled = new ItineraryError('Itinerary generation was cancelled.', 499);
      cancelled.code = 'GENERATION_CANCELLED';
      throw cancelled;
    }
    try {
      return await requestGeminiOnce(prompt, model, apiKey, signal);
    } catch (error) {
      lastError = error;
      if (signal?.aborted || !error.retryable || attempt >= maxRetries) throw error;
      const delayMs = Number.isFinite(error.retryAfterMs) ? error.retryAfterMs : 800 * (attempt + 1);
      if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

function isoDateAt(startDate, dayIndex) {
  const [year, month, day] = startDate.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + dayIndex)).toISOString().slice(0, 10);
}

function ensureNonNegativeWhole(value, label) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new ItineraryError(`Gemini returned an invalid ${label} estimate. No changes were saved.`, 502);
  }
  return value;
}

function durationLabel(minutes) {
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  if (!hours) return `${minutes} min`;
  return remaining ? `${hours} hr ${remaining} min` : `${hours} hr`;
}

function geographicDistanceKm(from, to) {
  const radians = (degrees) => degrees * Math.PI / 180;
  const dLat = radians(to.lat - from.lat);
  const dLon = radians(to.lon - from.lon);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(radians(from.lat)) * Math.cos(radians(to.lat)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function isVerifiedResearchPlace(place, destinationPoint) {
  if (!place || !/^(node|way|relation)\/[1-9]\d*$/.test(place.id || '')) return false;
  let sourceUrl;
  try { sourceUrl = new URL(place.sourceUrl); } catch { return false; }
  if (sourceUrl.protocol !== 'https:' || sourceUrl.hostname !== 'www.openstreetmap.org') return false;
  const configuredRadius = Number(process.env.OSM_SEARCH_RADIUS_METERS);
  const radiusMeters = Math.min(30000, Math.max(12000, Number.isFinite(configuredRadius) && configuredRadius > 0 ? configuredRadius : 18000));
  return validateCandidate(place, destinationPoint, radiusMeters, place.countryBoundaryVerified === true).ok;
}

function validateAndNormalize(plan, trip, mode, preferences, research, routeTimes) {
  const durationDays = Math.round((Date.parse(`${trip.endDate}T00:00:00Z`) - Date.parse(`${trip.startDate}T00:00:00Z`)) / 86400000) + 1;
  if (!plan || !Array.isArray(plan.days) || plan.days.length !== durationDays) {
    throw new ItineraryError('Gemini returned an incomplete itinerary. No changes were saved; try again.', 502);
  }
  const attractionById = new Map(research.attractions.map((place) => [place.id, place]));
  const foodById = new Map(research.food.map((place) => [place.id, place]));
  const budgetBreakdown = { accommodation: 0, food: 0, transport: 0, activities: 0, miscellaneous: 0, total: 0 };
  const days = [];
  const allSelectedAttractions = [];

  plan.days.forEach((plannedDay, index) => {
    const expectedDate = isoDateAt(trip.startDate, index);
    if (!plannedDay || typeof plannedDay !== 'object' || Array.isArray(plannedDay) ||
        plannedDay.dayNumber !== index + 1 || plannedDay.date !== expectedDate ||
        !Array.isArray(plannedDay.activities) || plannedDay.activities.length !== 3 ||
        !Array.isArray(plannedDay.foodRecommendations) || plannedDay.foodRecommendations.length < 1 ||
        plannedDay.foodRecommendations.length > 2) {
      throw new ItineraryError(`Gemini returned an invalid plan for day ${index + 1}. No changes were saved.`, 502);
    }
    const activitySlots = new Set();
    const dayPlaceIds = new Set();
    const dayAttractions = [];
    let dayActivitiesCost = 0;
    for (const activity of plannedDay.activities) {
      if (!activity || typeof activity !== 'object' || Array.isArray(activity)) {
        throw new ItineraryError(`Gemini returned invalid activity data for day ${index + 1}. No changes were saved.`, 502);
      }
      const place = attractionById.get(activity.placeId);
      if (!isVerifiedResearchPlace(place, research.destinationPoint) || !DAY_SLOTS.includes(activity.slot) || activitySlots.has(activity.slot) || dayPlaceIds.has(place.id)) {
        throw new ItineraryError(`Gemini selected an unknown or duplicate place for day ${index + 1}. No changes were saved.`, 502);
      }
      if (typeof activity.description !== 'string' || activity.description.trim().length < 8 ||
          activity.description.length > 400 || !Number.isInteger(activity.visitDurationMinutes) ||
          activity.visitDurationMinutes < 30 || activity.visitDurationMinutes > 300) {
        throw new ItineraryError(`Gemini returned invalid activity details for day ${index + 1}. No changes were saved.`, 502);
      }
      const cost = ensureNonNegativeWhole(activity.estimatedCostPerPersonINR, 'activity cost');
      activitySlots.add(activity.slot);
      dayPlaceIds.add(place.id);
      dayActivitiesCost += cost;
      dayAttractions.push({ source: activity, place, cost });
    }
    if (activitySlots.size !== 3) {
      throw new ItineraryError(`Gemini omitted a time slot on day ${index + 1}. No changes were saved.`, 502);
    }
    const foodRecommendations = plannedDay.foodRecommendations.map((item) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        throw new ItineraryError(`Gemini returned invalid food data for day ${index + 1}. No changes were saved.`, 502);
      }
      const place = foodById.get(item.placeId);
      if (!isVerifiedResearchPlace(place, research.destinationPoint) || typeof item.recommendation !== 'string' || item.recommendation.trim().length < 3 || item.recommendation.length > 180) {
        throw new ItineraryError(`Gemini selected an unknown food venue for day ${index + 1}. No changes were saved.`, 502);
      }
      return {
        name: place.name,
        location: place.location || trip.destination,
        recommendation: item.recommendation.trim(),
        sourceId: place.id,
        sourceUrl: place.sourceUrl,
        coords: [place.lat, place.lon],
      };
    });

    const categoryCosts = {
      accommodation: ensureNonNegativeWhole(plannedDay.accommodationCostPerPersonINR, 'accommodation'),
      food: ensureNonNegativeWhole(plannedDay.foodCostPerPersonINR, 'food'),
      transport: ensureNonNegativeWhole(plannedDay.transportCostPerPersonINR, 'transport'),
      activities: dayActivitiesCost,
      miscellaneous: ensureNonNegativeWhole(plannedDay.miscellaneousCostPerPersonINR, 'miscellaneous'),
    };
    const total = Object.values(categoryCosts).reduce((sum, amount) => sum + amount, 0);
    Object.entries(categoryCosts).forEach(([category, amount]) => { budgetBreakdown[category] += amount; });
    budgetBreakdown.total += total;

    const dayTitle = typeof plannedDay.title === 'string' && plannedDay.title.trim()
      ? plannedDay.title.trim().slice(0, 100)
      : `Day ${index + 1} in ${trip.destination}`;
    days.push({
      day: index + 1,
      date: expectedDate,
      title: `Day ${index + 1}: ${dayTitle.replace(/^Day\s+\d+\s*:?\s*/i, '')}`,
      aiNote: `Estimated per-person spend: ₹${total.toLocaleString('en-IN')}. Prices are estimates, not live rates.`,
      activities: dayAttractions.map(({ source, place, cost }) => ({
        id: `osm-${crypto.randomUUID()}`,
        slot: source.slot,
        title: place.name,
        location: place.location || trip.destination,
        description: source.description.trim(),
        cost,
        duration: durationLabel(source.visitDurationMinutes),
        visitDurationMinutes: source.visitDurationMinutes,
        travelTimeMinutes: 0,
      travelFrom: '',
        aiRecommended: true,
        image: '',
        coords: [place.lat, place.lon],
        sourceId: place.id,
        sourceUrl: place.sourceUrl,
      })),
      foodRecommendations,
      budgetBreakdown: { ...categoryCosts, total },
    });
    allSelectedAttractions.push(...dayAttractions.map(({ place }) => place));
  });

  if (budgetBreakdown.total > preferences.perPersonBudget) {
    throw new BudgetExceededError(
      preferences.perPersonBudget,
      budgetBreakdown.total,
      durationDays,
      Object.fromEntries(Object.entries(budgetBreakdown).filter(([category]) => category !== 'total'))
    );
  }

  const center = { id: 'destination-center', lat: research.destinationPoint.lat, lon: research.destinationPoint.lon };
  const routing = new Map(routeTimes);
  const allRoutePoints = [center, ...allSelectedAttractions];
  const legMetric = (from, to) => {
    const routed = routing.get(`${from.id}|${to.id}`);
    if (routed && typeof routed === 'object' && Number.isFinite(routed.durationMinutes)) {
      return routed;
    }
    if (Number.isFinite(routed)) {
      return {
        durationMinutes: routed,
        distanceKm: Number((geographicDistanceKm(from, to) * 1.3).toFixed(1)),
        source: 'osrm',
      };
    }
    const km = geographicDistanceKm(from, to);
    return {
      durationMinutes: Math.max(5, Math.ceil(km * 1.3 / 22 * 60)),
      distanceKm: Number((km * 1.3).toFixed(1)),
      source: 'geographic',
    };
  };

  days.forEach((day) => {
    const ordered = [];
    const pending = day.activities.map((activity) => ({
      activity,
      place: research.attractions.find((item) => item.id === activity.sourceId),
    }));
    // The journey from the actual trip origin is planned separately in the
    // transportation comparison. Daily itinerary routing starts in-destination
    // so a long-distance origin never distorts day-one pacing.
    let previous = center;
    while (pending.length) {
      pending.sort((left, right) => legMetric(previous, left.place).durationMinutes - legMetric(previous, right.place).durationMinutes);
      const next = pending.shift();
      const leg = legMetric(previous, next.place);
      next.activity.travelTimeMinutes = leg.durationMinutes;
      next.activity.travelDistanceKm = leg.distanceKm;
      next.activity.travelEstimateSource = leg.source;
      next.activity.travelFrom = ordered.length === 0
        ? 'Destination center'
        : ordered[ordered.length - 1].title;
      next.activity.slot = DAY_SLOTS[ordered.length];
      ordered.push(next.activity);
      previous = next.place;
    }
    day.activities = ordered;
    const dayHours = ordered.reduce((sum, activity) => sum + activity.visitDurationMinutes + activity.travelTimeMinutes, 0);
    if (dayHours > 600) {
      throw new ItineraryError(`The route for day ${day.day} is too long to be realistic. No changes were saved; try again.`, 422);
    }
  });

  return {
    days,
    budgetBreakdown,
    summary: typeof plan.summary === 'string' ? plan.summary.trim().slice(0, 600) : '',
    durationDays,
    routePointCount: allRoutePoints.length,
  };
}

function snapshotCurrent(trip, reason) {
  if (!trip.itinerary?.length) return;
  const meta = trip.itineraryMeta || {};
  const version = Number(meta.version) || trip.itineraryVersions.length + 1;
  const status = meta.status || 'Preliminary';
  if (trip.itineraryVersions.some((item) => Number(item.version) === version)) {
    return;
  }
  trip.itineraryVersions.push({
    version,
    status,
    generatedAt: meta.generatedAt || new Date(),
    savedAt: new Date(),
    reason,
    preferenceMemberIds: meta.preferenceMemberIds || [],
    preferenceMemberNames: meta.preferenceMemberNames || [],
    preferenceMemberCount: meta.preferenceMemberCount || 0,
    groupSize: meta.groupSize || Math.max(1, trip.members?.length || 1),
    perPersonBudget: meta.perPersonBudget || 0,
    totalBudget: meta.totalBudget || 0,
    budgetBreakdown: meta.budgetBreakdown || {},
    sourceAttribution: meta.sourceAttribution || 'OpenStreetMap contributors',
    days: trip.itinerary.map((day) => day.toObject ? day.toObject() : day),
  });
  if (trip.itineraryVersions.length > MAX_VERSION_HISTORY) trip.itineraryVersions.shift();
}

function reopenFinalizedItinerary(trip, reason = 'Reopened from finalized itinerary for updates') {
  if (!trip || trip.itineraryMeta?.status !== 'Finalized') return false;
  snapshotCurrent(trip, reason);
  trip.itineraryMeta.status = (trip.members?.length || 1) > 1 ? 'Group Personalized' : 'Preliminary';
  trip.itineraryMeta.approvedBy = [];
  trip.itineraryMeta.modifiedAt = new Date();
  return true;
}

async function generateAndSaveItinerary(trip, {
  mode = 'group',
  preserveCurrentVersion = false,
  reopenFinalized = false,
  expectedReview,
  actorUserId = null,
  actorName = '',
  signal,
} = {}) {
  if (expectedReview) verifyReviewSnapshot(trip, expectedReview);
  if (!['preliminary', 'group'].includes(mode)) throw new ItineraryError('Choose a valid itinerary generation mode.', 400);
  const currentMeta = trip.itineraryMeta || {};
  if (currentMeta.status === 'Finalized' && !reopenFinalized) {
    throw new ItineraryError('This itinerary is finalized. Confirm reopening it before generating another version.', 409);
  }
  const protectedItinerary = Boolean(
    currentMeta.modifiedAt || Number(currentMeta.voteCount) > 0 || currentMeta.approvedBy?.length > 0
  );
  if (protectedItinerary && !preserveCurrentVersion && !reopenFinalized) {
    throw new ItineraryError('The group has edited or voted on this itinerary. Confirm that you want to save it as a previous version before generating another.', 409);
  }
  if (!process.env.GEMINI_API_KEY?.trim()) {
    throw new ItineraryError('Gemini is not configured. Set GEMINI_API_KEY in the backend environment.', 503);
  }

  const preferenceData = selectPreferences(trip, mode);
  const startingFingerprint = generationFingerprint(trip, mode);
  const origin = trip.startingLocation || trip.destination;
  let research;
  try {
    const destinationPoint = await geocodeDestination(trip.destination);
    const centerCoords = [destinationPoint.lat, destinationPoint.lon];
    trip.centerCoords = centerCoords;
    trip.centerDestination = trip.destination;
    // Persist the verified center before place research/Gemini so a later provider failure
    // cannot leave a new trip centered on a hard-coded sample city.
    await Trip.updateOne(
      { _id: trip._id, destination: trip.destination },
      { $set: { centerCoords, centerDestination: trip.destination } },
      { runValidators: true }
    );
    console.info(`[Itinerary research] Verified destination center=${destinationPoint.lat.toFixed(5)},${destinationPoint.lon.toFixed(5)} country=${destinationPoint.countryCode || 'unknown'}`);
    research = await fetchDestinationResearch(trip.destination, origin, destinationPoint);
  } catch (error) {
    if (error instanceof ResearchError) throw new ItineraryError(error.message, error.statusCode);
    throw error;
  }
  let normalized;
  let previousBudgetFailure = null;
  const durationDays = Math.round((Date.parse(`${trip.endDate}T00:00:00Z`) - Date.parse(`${trip.startDate}T00:00:00Z`)) / 86400000) + 1;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (signal?.aborted) {
      const cancelled = new ItineraryError('Itinerary generation was cancelled.', 499);
      cancelled.code = 'GENERATION_CANCELLED';
      throw cancelled;
    }
    const optimizationFeedback = previousBudgetFailure
      ? `The prior plan estimated ${previousBudgetFailure.budgetRecommendation.estimatedMinimumRequiredBudgetINR} INR per person, which exceeded the hard total cap of ${preferenceData.perPersonBudget} INR. Regenerate the complete trip with cheaper/free attractions, lower-cost meals and public transport. Reduce total costs across all days; do not merely move them between days.`
      : '';
    const plan = await requestGemini(promptFor(trip, mode, preferenceData, research, optimizationFeedback), { signal });
    const planDays = Array.isArray(plan?.days) ? plan.days : [];
    const selectedActivityIds = [...new Set(planDays.flatMap((day) =>
      Array.isArray(day?.activities) ? day.activities.map((activity) => activity?.placeId) : []
    ).filter(Boolean))];
    const selectedIds = [...new Set(planDays.flatMap((day) => [
      ...(Array.isArray(day?.activities) ? day.activities.map((activity) => activity?.placeId) : []),
      ...(Array.isArray(day?.foodRecommendations) ? day.foodRecommendations.map((recommendation) => recommendation?.placeId) : []),
    ]).filter(Boolean))];
    const selectedPlaces = selectedActivityIds.map((id) => research.attractions.find((place) => place.id === id)).filter(Boolean);
    const placeById = new Map([...research.attractions, ...research.food].map((place) => [place.id, place]));
    console.info(`[Itinerary generation] Gemini selected OSM candidates=${JSON.stringify(selectedIds.map((id) => {
      const place = placeById.get(id);
      return { id, lat: place?.lat ?? null, lon: place?.lon ?? null, verified: Boolean(place) };
    }))}`);
    const destinationCenter = {
      id: 'destination-center',
      lat: research.destinationPoint.lat,
      lon: research.destinationPoint.lon,
    };
    const routePlaces = [
      destinationCenter,
      ...selectedPlaces,
    ];
    const routeTimes = await estimateTravelRoutes(routePlaces);
    if (signal?.aborted) {
      const cancelled = new ItineraryError('Itinerary generation was cancelled.', 499);
      cancelled.code = 'GENERATION_CANCELLED';
      throw cancelled;
    }
    try {
      normalized = validateAndNormalize(plan, trip, mode, preferenceData, research, routeTimes);
      break;
    } catch (error) {
      if (!(error instanceof BudgetExceededError)) throw error;
      if (!previousBudgetFailure || error.budgetRecommendation.estimatedMinimumRequiredBudgetINR < previousBudgetFailure.budgetRecommendation.estimatedMinimumRequiredBudgetINR) {
        previousBudgetFailure = error;
      }
      if (attempt === 1) throw previousBudgetFailure;
    }
  }
  if (!normalized) throw previousBudgetFailure || new ItineraryError('Unable to build a valid itinerary. Try again.', 502);

  if (signal?.aborted) {
    const cancelled = new ItineraryError('Itinerary generation was cancelled.', 499);
    cancelled.code = 'GENERATION_CANCELLED';
    throw cancelled;
  }
  const latestTrip = await Trip.findById(trip._id);
  if (!latestTrip || generationFingerprint(latestTrip, mode) !== startingFingerprint) {
    throw new ItineraryError('Trip preferences or itinerary changed while this version was being generated. Reload the trip and try again.', 409);
  }

  const latestMeta = latestTrip.itineraryMeta || {};
  const snapshotReason = latestMeta.status === 'Finalized'
    ? 'Reopened from finalized itinerary for regeneration'
    : 'Replaced by a newly generated itinerary';
  snapshotCurrent(latestTrip, snapshotReason);
  const version = (Number(latestMeta.version) || 0) + 1;
  const status = mode === 'group' && latestTrip.members.length > 1 ? 'Group Personalized' : 'Preliminary';
  const considered = preferenceData.considered;
  latestTrip.centerCoords = [research.destinationPoint.lat, research.destinationPoint.lon];
  latestTrip.centerDestination = latestTrip.destination;
  latestTrip.itinerary = normalized.days;
  latestTrip.itineraryMeta = {
    status,
    generatedAt: new Date(),
    preferenceMemberIds: considered.map((member) => member.userId?.toString() || member.id),
    preferenceMemberNames: considered.map((member) => member.name),
    preferenceMemberCount: considered.length,
    groupSize: preferenceData.groupSize,
    perPersonBudget: preferenceData.perPersonBudget,
    totalBudget: normalized.budgetBreakdown.total,
    budgetBreakdown: normalized.budgetBreakdown,
    transportCostBasis: 'local_only',
    priceBasis: 'Estimated only; prices are not live.',
    sourceAttribution: 'Place names, locations, and coordinates from OpenStreetMap contributors.',
    version,
    modifiedAt: null,
    needsRegeneration: false,
    staleReason: '',
    voteCount: 0,
    approvedBy: [],
  };
  if (latestTrip.members.length > 1 && (version > 1 || mode === 'group')) {
    appendTripNotifications(latestTrip, {
      actorUserId: actorUserId || latestTrip.createdBy,
      actorName,
      type: 'itinerary_review',
      title: `Itinerary v${version} ready for review`,
      message: `A new ${status.toLowerCase()} itinerary (v${version}) was generated for ${latestTrip.destination}. Previous approvals were cleared—please review and approve.`,
      version,
      dedupePrefix: `itinerary-review-v${version}`,
      sendEmail: true,
    });
  }
  await latestTrip.save();
  return { trip: latestTrip, summary: normalized.summary };
}

module.exports = {
  ItineraryError,
  BudgetExceededError,
  generateAndSaveItinerary,
  reopenFinalizedItinerary,
  snapshotCurrent,
  verifyGeminiConfiguration,
  durationLabel,
  _testOnly: {
    validateAndNormalize,
    BudgetExceededError,
    selectPreferences,
    verifyReviewSnapshot,
    requestGemini,
    generationFingerprint,
    promptFor,
  },
};

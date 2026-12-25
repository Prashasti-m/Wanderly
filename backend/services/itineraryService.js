const crypto = require('crypto');
const Trip = require('../models/Trip');
const { ResearchError, geocodeDestination, fetchDestinationResearch, estimateTravelRoutes, validateCandidate } = require('./itineraryResearchService');
const { enrichPlacesWithMedia } = require('./placeMediaService');
const { selectDiverseStateCandidates, findCuratedCityLandmarks } = require('../data/indiaDestinations');
const { appendTripNotifications } = require('./notificationService');
const {
  parseOpeningHours,
  formatMinutes12h,
  getWeekdayName,
  isOpenOnDate,
  fitVisitInOpeningHours,
} = require('../utils/openingHours');

const DAY_SLOTS = ['Morning', 'Afternoon', 'Evening'];
const MAX_VERSION_HISTORY = 10;
const GEMINI_TIMEOUT_MS = 50000;
const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
const DEFAULT_GEMINI_FALLBACK_MODELS = ['gemini-3.5-flash', 'gemini-3.1-flash-lite', 'gemini-flash-latest'];

class ItineraryError extends Error {
  constructor(message, statusCode = 502) {
    super(message);
    this.statusCode = statusCode;
    this.code = 'ITINERARY_GENERATION_ERROR';
  }
}

class ItineraryValidationError extends ItineraryError {
  constructor(message, details = {}) {
    super(message, 502);
    this.code = 'ITINERARY_PLAN_VALIDATION_ERROR';
    this.details = details;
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

const PREFERENCE_STOPWORDS = new Set([
  'and', 'the', 'for', 'with', 'from', 'into', 'trip', 'best', 'top',
  'all', 'local', 'places', 'spots', 'things', 'time', 'fun', 'day',
]);

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Scores a destination candidate for a group's preferences using a clear, consistent policy:
 *  - Fame base: popularityScore * 3 (10 -> 30, 9 -> 27, 8 -> 24). NEVER proximity-based.
 *  - Iconic flagships: mustVisit adds +6 (so pop=10+mustVisit starts at 36 vs 30 for pop=10).
 *  - Word-boundary token matching (stopwords excluded) adds +3 per unique matched token (capped at +6 per member).
 *  - Theme category matching adds +8 per matching preference theme (so strong pop=9 matches
 *    can outrank non-matching pop=10 flagships, while non-matching pop=10 flagships still
 *    outrank weaker pop<=8 non-mustVisit matches and all non-matching stops).
 */
function scoreCandidateForPreferences(place, memberProfiles) {
  const categoryList = Array.isArray(place.categories) ? place.categories : [];
  const haystack = [
    place.name,
    place.city,
    place.category,
    ...categoryList,
    place.description,
    place.cuisine,
    ...(place.dietary || []),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  let score = 0;

  // FAMOUS / ICONIC / MUST-VISIT BASE — never penalize distance from center.
  if (Number.isFinite(Number(place.popularityScore))) {
    score += Number(place.popularityScore) * 3;
  }
  if (place.mustVisit) {
    score += 6;
  }

  for (const member of memberProfiles) {
    const tokens = [...new Set(
      [
        member.travelVibe,
        ...(member.interests || []),
        ...(member.foodPreferences || []),
        ...(member.activityPreferences || []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .split(/[\s,/&]+/)
        .filter((t) => t.length >= 3 && !PREFERENCE_STOPWORDS.has(t))
    )];

    let tokenBonus = 0;
    for (const token of tokens) {
      if (new RegExp(`\\b${escapeRegex(token)}\\b`).test(haystack)) {
        tokenBonus += 3;
        if (tokenBonus >= 6) break;
      }
    }
    score += tokenBonus;

    const vibeLower = String(member.travelVibe || '').toLowerCase();
    const interestJoined = [
      ...(member.interests || []),
      ...(member.activityPreferences || []),
    ].join(' ').toLowerCase();
    const combined = `${vibeLower} ${interestJoined}`;

    if (/\b(nature|hill|hills|mountain|scenic|eco|waterfall|valley|backwater|backwaters)\b/.test(combined) &&
        /\b(park|garden|waterfall|peak|valley|nature|viewpoint|hill|hills|backwater|backwaters|lake|hill stations)\b/.test(haystack)) {
      score += 8;
    }
    if (/\b(cultur\w*|food|heritage|histor\w*|museum|art|architect\w*)\b/.test(combined) &&
        /\b(museum|monument|fort|palace|heritage|gallery|archaeological|historical|restaurant|cafe|food|culture)\b/.test(haystack)) {
      score += 8;
    }
    if (/\b(adventure|trek\w*|hike|hiking|raft\w*|paragliding|camp\w*|thrill)\b/.test(combined) &&
        /\b(peak|waterfall|cliff|fort|trail|cave|adventure|pass|trek\w*|rafting)\b/.test(haystack)) {
      score += 8;
    }
    if (/\b(wildlife|safari|animal|bird|jungle|forest|national)\b/.test(combined) &&
        /\b(wildlife|national park|sanctuary|tiger|rhino|lion|elephant|bird|safari)\b/.test(haystack)) {
      score += 8;
    }
    if (/\b(beach\w*|coast\w*|sea|island\w*|ocean|sun)\b/.test(combined) &&
        /\b(beach\w*|coast\w*|island\w*|lagoon|bay|cliff|shore|atoll)\b/.test(haystack)) {
      score += 8;
    }
    if (/\b(shop\w*|market\w*|bazaar\w*|craft\w*|souvenir|handloom\w*)\b/.test(combined) &&
        /\b(shopping|market\w*|bazaar\w*|craft\w*|handloom\w*|flea)\b/.test(haystack)) {
      score += 8;
    }
    if (/\b(religio\w*|spirit\w*|pilgrim\w*|temple\w*|church\w*|monaster\w*|ashram\w*|mosque\w*|shrine\w*)\b/.test(combined) &&
        /\b(religious|temple\w*|monaster\w*|church\w*|shrine\w*|ashram\w*|ghat\w*|stupa\w*|mosque\w*|gurudwara)\b/.test(haystack)) {
      score += 8;
    }
    if (/\b(relax\w*|wellness|yoga|ayurveda|spa|calm|peace)\b/.test(combined) &&
        /\b(park|garden|beach\w*|lake|viewpoint|wellness|backwater\w*|ashram|yoga|ayurveda|relaxation)\b/.test(haystack)) {
      score += 8;
    }
  }
  if (place.wikipediaTag || place.wikidataTag) score += 2;
  if (place.openingHoursVerified) score += 1;
  return score;
}

function promptFor(trip, mode, preferences, research, optimizationFeedback = '') {
  const memberProfiles = preferences.considered.map((member) => ({
    member: member.name,
    perPersonBudgetINR: member.budget,
    travelVibe: member.vibe,
    interests: member.interests || [],
    foodPreferences: member.foodPreferences || [],
    accommodationPreferences: member.accommodationPreferences || [],
    activityPreferences: member.activityPreferences || [],
  }));

  const isStateWide = research.scope === 'state_wide';
  const scoredAttractions = [...research.attractions]
    .sort((a, b) => scoreCandidateForPreferences(b, memberProfiles) - scoreCandidateForPreferences(a, memberProfiles));
  const rankedAttractions = isStateWide
    ? selectDiverseStateCandidates(scoredAttractions, 50)
    : scoredAttractions.slice(0, 50);
  const rankedFood = [...research.food]
    .sort((a, b) => scoreCandidateForPreferences(b, memberProfiles) - scoreCandidateForPreferences(a, memberProfiles))
    .slice(0, 25);

  const candidates = [
    ...rankedAttractions.map((place) => ({
      id: place.id,
      name: place.name,
      kind: place.kind,
      category: place.category,
      ...(place.categories?.length ? { categories: place.categories } : {}),
      ...(place.city ? { city: place.city } : {}),
      ...(place.popularityScore ? { popularityScore: place.popularityScore, mustVisit: Boolean(place.mustVisit) } : {}),
      ...(isStateWide && place.description ? { description: place.description } : {}),
      ...(isStateWide && place.visitDurationMinutes ? { typicalVisitMinutes: place.visitDurationMinutes } : {}),
      ...(isStateWide && Number.isFinite(place.estimatedCostINR) ? { estimatedCostINR: place.estimatedCostINR } : {}),
      location: place.location,
      latitude: place.lat,
      longitude: place.lon,
      openingHours: place.openingHours || 'Hours not verified',
      operatingDays: place.operatingDays || '',
      feeTag: place.feeTag || '',
      chargeTag: place.chargeTag || '',
      distanceFromCenterKm: isStateWide ? null : (place.distanceFromDestinationKm ?? null),
      source: place.sourceUrl,
    })),
    ...rankedFood.map((place) => ({
      id: place.id,
      name: place.name,
      kind: place.kind,
      category: place.category,
      ...(place.city ? { city: place.city } : {}),
      location: place.location,
      cuisine: place.cuisine || '',
      dietary: place.dietary || [],
      openingHours: place.openingHours || 'Hours not verified',
      latitude: place.lat,
      longitude: place.lon,
      source: place.sourceUrl,
    })),
  ];

  const duration = Math.round((Date.parse(`${trip.endDate}T00:00:00Z`) - Date.parse(`${trip.startDate}T00:00:00Z`)) / 86400000) + 1;
  const dailyCaps = Array.from({ length: duration }, (_, index) =>
    Math.floor(preferences.perPersonBudget / duration) + (index < preferences.perPersonBudget % duration ? 1 : 0)
  );
  const dateScheduleContext = Array.from({ length: duration }, (_, index) => {
    const iso = isoDateAt(trip.startDate, index);
    return {
      dayNumber: index + 1,
      date: iso,
      weekday: getWeekdayName(iso),
      dayType: duration === 1 ? 'single_day' : index === 0 ? 'arrival_day' : index === duration - 1 ? 'departure_day' : 'full_day',
    };
  });
  const relaxedMode = memberProfiles.some((m) => /relax/i.test(String(m.travelVibe || '')));

  const selectionInstruction = isStateWide
    ? `THIS IS A STATE-WIDE TRIP ACROSS ${research.regionName || trip.destination}. Prioritize FAMOUS, ICONIC, MUST-VISIT tourist destinations (especially popularityScore=10 / mustVisit=true flagship icons) spread ACROSS DIFFERENT CITIES of ${research.regionName || trip.destination} — DO NOT recommend places just because they are close to one point or hotel. Route optimization comes SECOND: once you select the famous destinations matching the user preferences, group stops in the same city onto the same day when practical and match each day's food venue to that city when available. Use ${rankedAttractions.length >= duration * 3 ? 'three distinct attraction candidates per day (Morning, Afternoon, Evening) and NEVER repeat an attraction across different days' : 'up to three distinct attraction candidates per day without inventing places when candidates are limited'}. Name each day after the featured city/region (e.g., "Munnar Tea Hills" or "Alleppey Backwaters").`
    : `Use ${rankedAttractions.length >= duration * 3 ? 'three distinct attraction candidates per day (Morning, Afternoon, Evening) and NEVER repeat an attraction across different days' : 'up to three distinct attraction candidates per day without inventing places when candidates are limited'}. Prioritize flagship iconic must-visit landmarks (popularityScore=10 / mustVisit=true, e.g., Charminar in Hyderabad) when present in the candidate list. Choose nearby places on the same day. Respect each place's openingHours and operatingDays for the exact weekday of that date—never schedule a place on a day it is closed. Keep total planned visit time plus travel within about ${relaxedMode ? '7–8' : '9–10'} hours/day, accounting for arrival on Day 1 and departure on the final day. Use 1 to 2 verified food venues per day matching foodPreferences when available.`;

  return [
    'Create a realistic, source-constrained, day-wise travel itinerary as JSON.',
    `Attractions and food venues MUST be selected only by exact id from the supplied ${isStateWide ? 'verified curated Indian tourism' : 'OpenStreetMap'} candidate list. Never invent, rename, or add any attraction or venue. Do not return coordinates or locations; the server will attach source data.`,
    selectionInstruction,
    'The per-person budget is a hard maximum for the complete trip, not a per-day budget. Estimate the full trip total across every date and keep its sum at or below perPersonBudgetINR. Daily allocations are planning targets that sum to the whole-trip budget; costs may be higher on some days and lower on others as long as the complete trip total stays within the cap.',
    'Include per-person estimates in Indian Rupees for accommodation, food, local in-destination transport only, activity fees, and miscellaneous expenses. Do not include travel from the starting location to the destination, airport/station transfers for that main journey, or the return journey; those costs are planned separately by Wanderly transportation options. Divide shared group expenses by accepted group size. These are estimates, not live prices. Prefer free attractions (feeTag="no"), affordable local food, and public transport when needed to fit the whole-trip cap.',
    'For group plans balance all supplied members\' interests, travel vibes, foodPreferences, accommodationPreferences, and activityPreferences, as well as the trip description and weather summary when provided. Consider only the supplied member profiles; do not infer preferences for other accepted members or invitees.',
    'Return exactly one day for every date, in order, from the trip start through end date. Use short, useful activity descriptions and meal guidance. No markdown.',
    JSON.stringify({
      trip: {
        destination: trip.destination,
        ...(isStateWide ? { scope: 'state_wide', regionName: research.regionName, planningPriority: 'famous_destinations_across_entire_state_first_route_second' } : {}),
        startingLocation: trip.startingLocation || trip.destination,
        description: trip.description || '',
        weatherSummary: trip.weatherSummary || '',
        startingLocationCoordinates: research.originPoint
          ? { latitude: research.originPoint.lat, longitude: research.originPoint.lon }
          : null,
        dates: { start: trip.startDate, end: trip.endDate, durationDays: duration },
        dateScheduleContext,
        mode,
        expectedTravellers: Number(trip.expectedMembers) || preferences.groupSize,
        acceptedGroupSize: preferences.groupSize,
        perPersonBudgetINR: preferences.perPersonBudget,
        dailyBudgetTargetsINR: dailyCaps,
      },
      consideredMemberPreferences: memberProfiles,
      [isStateWide ? 'verifiedFamousDestinationsAcrossState' : 'verifiedOpenStreetMapCandidates']: candidates,
      optimizationFeedback,
    }),
  ].join('\n\n');
}

function configuredGeminiModels() {
  const primary = (process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL).trim();
  const rawFallbacks = process.env.GEMINI_FALLBACK_MODELS;
  const fallbacks = rawFallbacks !== undefined
    ? String(rawFallbacks).split(',').map((item) => item.trim()).filter(Boolean)
    : DEFAULT_GEMINI_FALLBACK_MODELS;
  return [...new Set([primary, ...fallbacks].filter(Boolean))];
}

function backoffDelayMs(error, attempt) {
  if (Number.isFinite(error.retryAfterMs)) return Math.max(0, error.retryAfterMs);
  const configuredBase = Number(process.env.GEMINI_RETRY_BASE_MS);
  const baseMs = Number.isFinite(configuredBase) && configuredBase >= 0 ? Math.min(5000, configuredBase) : 800;
  if (baseMs === 0) return 0;
  const expMs = Math.min(8000, baseMs * (2 ** attempt));
  const jitterMs = Math.floor(Math.random() * 150);
  return expMs + jitterMs;
}

async function checkSingleGeminiModel(model, apiKey) {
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
        const authError = new ItineraryError('Gemini API authentication failed. Check GEMINI_API_KEY in the backend environment.', 502);
        authError.authFailed = true;
        throw authError;
      }
      if (response.status === 404) {
        const missingError = new ItineraryError(`Configured Gemini model "${model}" is not supported or unavailable.`, 502);
        missingError.modelUnavailable = true;
        throw missingError;
      }
      const statusError = new ItineraryError(`Gemini model check failed (HTTP ${response.status}).`, response.status >= 500 ? 503 : 502);
      statusError.retryable = response.status === 429 || response.status >= 500;
      throw statusError;
    }
    const payload = await response.json().catch(() => null);
    const methods = Array.isArray(payload?.supportedGenerationMethods) ? payload.supportedGenerationMethods : [];
    if (methods.length && !methods.includes('generateContent')) {
      const unsupportedError = new ItineraryError(`Configured Gemini model "${model}" does not support generateContent.`, 502);
      unsupportedError.modelUnavailable = true;
      throw unsupportedError;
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

async function verifyGeminiConfiguration() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new ItineraryError('Gemini is not configured. Set GEMINI_API_KEY in the backend environment.', 503);
  }
  const models = configuredGeminiModels();
  const availableModels = [];
  let lastError = null;
  for (const model of models) {
    try {
      await checkSingleGeminiModel(model, apiKey);
      availableModels.push(model);
    } catch (error) {
      lastError = error;
      if (error.authFailed) throw error;
    }
  }
  if (!availableModels.length) {
    throw lastError || new ItineraryError('No configured Gemini models are available.', 502);
  }
  return {
    model: availableModels[0],
    supported: true,
    availableModels,
    configuredModels: models,
  };
}

async function requestGeminiOnce(prompt, model, apiKey, signal, schema = responseSchema()) {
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
          responseJsonSchema: schema,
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
      timeoutError.skipModelRetries = true;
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
      const authError = new ItineraryError('Gemini API authentication failed. Check GEMINI_API_KEY in the backend environment.', 502);
      authError.authFailed = true;
      throw authError;
    }
    if (response.status === 404) {
      const missingError = new ItineraryError(`Configured Gemini model "${model}" is not supported or unavailable.`, 502);
      missingError.modelUnavailable = true;
      throw missingError;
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

async function requestGemini(prompt, { signal, schema } = {}) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) throw new ItineraryError('Gemini is not configured. Set GEMINI_API_KEY in the backend environment.', 503);
  const models = configuredGeminiModels();
  const configuredRetries = Number(process.env.GEMINI_RETRIES);
  const primaryMaxRetries = Number.isFinite(configuredRetries) ? Math.max(0, Math.min(3, configuredRetries)) : 2;
  let lastError;

  for (let modelIndex = 0; modelIndex < models.length; modelIndex += 1) {
    const model = models[modelIndex];
    const maxRetries = modelIndex === 0
      ? primaryMaxRetries
      : Math.min(1, primaryMaxRetries);

    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      if (signal?.aborted) {
        const cancelled = new ItineraryError(
          'Itinerary generation was cancelled.',
          499
        );
        cancelled.code = 'GENERATION_CANCELLED';
        throw cancelled;
      }

      try {
        const result = await requestGeminiOnce(prompt, model, apiKey, signal, schema);
        if (modelIndex > 0) {
          console.info(
            `[Itinerary generation] Succeeded with fallback Gemini model ${model}.`
          );
        }

        return result;
      } catch (error) {
        lastError = error;

        if (
          signal?.aborted ||
          error.code === 'GENERATION_CANCELLED' ||
          error.authFailed
        ) {
          throw error;
        }

        if (error.modelUnavailable) {
          break;
        }

        if (!error.retryable) {
          throw error;
        }

        if (error.skipModelRetries || attempt >= maxRetries) {
          break;
        }

        const delayMs = backoffDelayMs(error, attempt);

        if (delayMs > 0) {
          await new Promise((resolve) => setTimeout(resolve, delayMs));
        }
      }
    }
    if (modelIndex < models.length - 1) {
      console.warn(`[Itinerary generation] Model ${model} failed (${lastError?.statusCode || 'ERROR'}); trying fallback model ${models[modelIndex + 1]}.`);
    }
  }

  throw lastError || new ItineraryError(
    'All configured Gemini models failed. Try again later.',
    502
  );
}

function isoDateAt(startDate, dayIndex) {
  const [year, month, day] = startDate.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + dayIndex)).toISOString().slice(0, 10);
}

function ensureNonNegativeWhole(value, label) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new ItineraryValidationError(`Gemini returned an invalid ${label} estimate. No changes were saved.`, {
      reason: 'invalid_cost_estimate',
      field: label,
    });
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

function isVerifiedResearchPlace(place, destinationPoint, research = null) {
  if (!place) return false;
  // Curated famous Indian state-wide destinations do NOT get filtered by a small center radius.
  if (
    /^curated\/[a-z0-9-]+$/.test(place.id || '') &&
    (place.source === 'curated_india' || research?.scope === 'state_wide')
  ) {
    let curatedUrl;
    try { curatedUrl = new URL(place.sourceUrl); } catch { return false; }
    if (curatedUrl.protocol !== 'https:') return false;
    return Number.isFinite(Number(place.lat)) && Number.isFinite(Number(place.lon)) &&
      Number(place.lat) >= -90 && Number(place.lat) <= 90 &&
      Number(place.lon) >= -180 && Number(place.lon) <= 180;
  }
  if (!/^(node|way|relation)\/[1-9]\d*$/.test(place.id || '')) return false;
  let sourceUrl;
  try { sourceUrl = new URL(place.sourceUrl); } catch { return false; }
  if (sourceUrl.protocol !== 'https:' || sourceUrl.hostname !== 'www.openstreetmap.org') return false;
  const configuredRadius = Number(process.env.OSM_SEARCH_RADIUS_METERS);
  const radiusMeters = Math.min(35000, Math.max(12000, Number.isFinite(configuredRadius) && configuredRadius > 0 ? configuredRadius : 25000));
  return validateCandidate(place, destinationPoint, radiusMeters, place.countryBoundaryVerified === true).ok;
}

function buildMealBreaks(dayActivities, isRelaxed) {
  const morningEnd = dayActivities[0]?.endTimeMinutes;
  const lunchStart = Number.isFinite(morningEnd) ? Math.max(12 * 60 + 15, morningEnd + 10) : 12 * 60 + 30;
  const lunchEnd = lunchStart + (isRelaxed ? 75 : 60);
  const eveningEnd = dayActivities[dayActivities.length - 1]?.endTimeMinutes;
  const dinnerStart = Number.isFinite(eveningEnd) ? Math.max(19 * 60, eveningEnd + 20) : 19 * 60 + 30;

  return [
    {
      meal: 'Breakfast',
      timeWindow: isRelaxed ? '08:15 AM – 09:15 AM' : '08:00 AM – 08:45 AM',
      note: 'Start with a relaxed breakfast before heading to your first stop.',
    },
    {
      meal: 'Lunch',
      timeWindow: `${formatMinutes12h(lunchStart)} – ${formatMinutes12h(lunchEnd)}`,
      note: 'Midday meal break near your afternoon attractions.',
    },
    {
      meal: 'Dinner',
      timeWindow: `${formatMinutes12h(dinnerStart)} – ${formatMinutes12h(dinnerStart + 60)}`,
      note: 'Evening dinner break at a verified local spot.',
    },
  ];
}

function resolvePriceMeta(place, cost) {
  if (place?.feeTag === 'no' && cost === 0) {
    return { priceStatus: 'verified', priceNote: 'Free entry (OpenStreetMap)' };
  }
  if (cost > 0) {
    return { priceStatus: 'estimated', priceNote: 'Estimated per-person cost (not live)' };
  }
  return { priceStatus: 'unavailable', priceNote: 'Entry fee not published; check locally' };
}

function validateAndNormalize(plan, trip, mode, preferences, research, routeTimes) {
  const durationDays = Math.round((Date.parse(`${trip.endDate}T00:00:00Z`) - Date.parse(`${trip.startDate}T00:00:00Z`)) / 86400000) + 1;
  if (!plan || !Array.isArray(plan.days) || plan.days.length !== durationDays) {
    throw new ItineraryValidationError(
      `Gemini returned an incomplete itinerary (expected ${durationDays} days, received ${Array.isArray(plan?.days) ? plan.days.length : 0}). No changes were saved; try again.`,
      { reason: 'incomplete_itinerary', expectedDays: durationDays }
    );
  }
  const attractionById = new Map(research.attractions.map((place) => [place.id, place]));
  const foodById = new Map(research.food.map((place) => [place.id, place]));
  const budgetBreakdown = { accommodation: 0, food: 0, transport: 0, activities: 0, miscellaneous: 0, total: 0 };
  const days = [];
  const allSelectedAttractions = [];
  const tripUsedPlaceIds = new Set();
  const enforceUniqueAcrossTrip = research.attractions.length >= durationDays * 3;
  const isRelaxedVibe = (preferences.considered || []).some((m) => /relax/i.test(String(m.vibe || '')));
  const limitedAttractionsNotice = !enforceUniqueAcrossTrip && durationDays > 1
    ? (research.scope === 'state_wide'
      ? `Wanderly curated ${research.attractions.length} iconic destination${research.attractions.length === 1 ? '' : 's'} across ${research.regionName || trip.destination}. Wanderly paced the trip without inventing unverified places.`
      : `OpenStreetMap verified ${research.attractions.length} distinct attraction${research.attractions.length === 1 ? '' : 's'} near ${trip.destination}. Wanderly paced the trip without inventing unverified places.`)
    : '';

  plan.days.forEach((plannedDay, index) => {
    const dayNumber = index + 1;
    const expectedDate = isoDateAt(trip.startDate, index);
    if (!plannedDay || typeof plannedDay !== 'object' || Array.isArray(plannedDay) ||
        plannedDay.dayNumber !== dayNumber || plannedDay.date !== expectedDate ||
        !Array.isArray(plannedDay.activities) || plannedDay.activities.length < 1 || plannedDay.activities.length > 3 ||
        (enforceUniqueAcrossTrip && plannedDay.activities.length !== 3) ||
        !Array.isArray(plannedDay.foodRecommendations) || plannedDay.foodRecommendations.length < 1 ||
        plannedDay.foodRecommendations.length > 2) {
      throw new ItineraryValidationError(
        `Gemini returned an invalid plan for day ${dayNumber}. No changes were saved.`,
        { reason: 'invalid_day_plan', dayNumber }
      );
    }
    const activitySlots = new Set();
    const dayPlaceIds = new Set();
    const dayAttractions = [];
    let dayActivitiesCost = 0;
    for (const activity of plannedDay.activities) {
      if (!activity || typeof activity !== 'object' || Array.isArray(activity)) {
        throw new ItineraryValidationError(
          `Gemini returned invalid activity data for day ${dayNumber}. No changes were saved.`,
          { reason: 'invalid_activity_data', dayNumber }
        );
      }
      const rawPlaceId = typeof activity.placeId === 'string' ? activity.placeId.trim() : '';
      const place = attractionById.get(rawPlaceId);
      if (!place) {
        const usedFoodId = foodById.has(rawPlaceId);
        throw new ItineraryValidationError(
          `Gemini selected an unknown or duplicate place for day ${dayNumber} (unknown attraction placeId "${rawPlaceId || 'empty'}"${usedFoodId ? ', which is a food venue ID' : ''}). No changes were saved.`,
          { reason: 'unknown_place_id', dayNumber, placeId: rawPlaceId, slot: activity.slot }
        );
      }
      if (!isVerifiedResearchPlace(place, research.destinationPoint, research)) {
        throw new ItineraryValidationError(
          `Gemini selected an unknown or duplicate place for day ${dayNumber} (unverified place "${place.id}"). No changes were saved.`,
          { reason: 'unverified_place', dayNumber, placeId: place.id, slot: activity.slot }
        );
      }
      if (!DAY_SLOTS.includes(activity.slot) || activitySlots.has(activity.slot)) {
        const slotIssue = !DAY_SLOTS.includes(activity.slot)
          ? `invalid time slot "${activity.slot}"`
          : `duplicate time slot "${activity.slot}"`;
        throw new ItineraryValidationError(
          `Gemini selected an unknown or duplicate place for day ${dayNumber} (${slotIssue}). No changes were saved.`,
          {
            reason: !DAY_SLOTS.includes(activity.slot) ? 'invalid_slot' : 'duplicate_time_slot',
            dayNumber,
            placeId: place.id,
            slot: activity.slot,
          }
        );
      }
      if (dayPlaceIds.has(place.id)) {
        throw new ItineraryValidationError(
          `Gemini selected an unknown or duplicate place for day ${dayNumber} (duplicate placeId "${place.id}" - "${place.name}"). No changes were saved.`,
          { reason: 'duplicate_place_id', dayNumber, placeId: place.id, slot: activity.slot }
        );
      }
      if (enforceUniqueAcrossTrip && tripUsedPlaceIds.has(place.id)) {
        throw new ItineraryError(`Gemini repeated an attraction across multiple days (${place.name}). No changes were saved; try again.`, 502);
      }
      const parsedHours = parseOpeningHours(place.openingHoursRaw || place.openingHours);
      if (parsedHours.verified && !isOpenOnDate(parsedHours, expectedDate)) {
        throw new ItineraryError(`${place.name} appears closed on ${expectedDate} (${getWeekdayName(expectedDate)}). Regenerating with open stops.`, 502);
      }
      if (typeof activity.description !== 'string' || activity.description.trim().length < 8 ||
          activity.description.length > 400 || !Number.isInteger(activity.visitDurationMinutes) ||
          activity.visitDurationMinutes < 30 || activity.visitDurationMinutes > 300) {
        throw new ItineraryValidationError(
          `Gemini returned invalid activity details for day ${dayNumber}. No changes were saved.`,
          { reason: 'invalid_activity_details', dayNumber, placeId: place.id, slot: activity.slot }
        );
      }
      const cost = ensureNonNegativeWhole(activity.estimatedCostPerPersonINR, 'activity cost');
      activitySlots.add(activity.slot);
      dayPlaceIds.add(place.id);
      tripUsedPlaceIds.add(place.id);
      dayActivitiesCost += cost;
      dayAttractions.push({ source: activity, place, cost, parsedHours });
    }
    if (enforceUniqueAcrossTrip && activitySlots.size !== 3) {
      throw new ItineraryValidationError(
        `Gemini omitted a time slot on day ${dayNumber}. No changes were saved.`,
        { reason: 'omitted_time_slot', dayNumber }
      );
    }
    const dayFoodIds = new Set();
    const foodRecommendations = plannedDay.foodRecommendations.map((item) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        throw new ItineraryValidationError(
          `Gemini returned invalid food data for day ${dayNumber}. No changes were saved.`,
          { reason: 'invalid_food_data', dayNumber }
        );
      }
      const rawFoodId = typeof item.placeId === 'string' ? item.placeId.trim() : '';
      const place = foodById.get(rawFoodId);
      if (!place) {
        throw new ItineraryValidationError(
          `Gemini selected an unknown food venue for day ${dayNumber} (unknown food placeId "${rawFoodId || 'empty'}"). No changes were saved.`,
          { reason: 'unknown_food_venue', dayNumber, placeId: rawFoodId }
        );
      }
      if (!isVerifiedResearchPlace(place, research.destinationPoint, research)) {
        throw new ItineraryValidationError(
          `Gemini selected an unknown food venue for day ${dayNumber} (unverified place "${place.id}"). No changes were saved.`,
          { reason: 'unverified_food_venue', dayNumber, placeId: place.id }
        );
      }
      if (dayFoodIds.has(place.id)) {
        throw new ItineraryValidationError(
          `Gemini selected a duplicate food venue for day ${dayNumber} ("${place.id}"). No changes were saved.`,
          { reason: 'duplicate_food_venue', dayNumber, placeId: place.id }
        );
      }
      if (typeof item.recommendation !== 'string' || item.recommendation.trim().length < 3 || item.recommendation.length > 180) {
        throw new ItineraryValidationError(
          `Gemini returned invalid food recommendation text for day ${dayNumber}. No changes were saved.`,
          { reason: 'invalid_food_recommendation', dayNumber, placeId: place.id }
        );
      }
      dayFoodIds.add(place.id);
      return {
        name: place.name,
        location: place.address || place.location || trip.destination,
        cuisine: place.cuisine || '',
        openingHours: place.openingHours || 'Hours not verified',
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
    const isArrivalDay = durationDays > 1 && index === 0 && Boolean(trip.startingLocation && trip.startingLocation.toLowerCase() !== trip.destination.toLowerCase());
    const isDepartureDay = durationDays > 1 && index === durationDays - 1;
    const paceNote = isArrivalDay
      ? 'Arrival day pacing with extra check-in buffer.'
      : isDepartureDay
      ? 'Departure day pacing with earlier wrap-up for return travel.'
      : isRelaxedVibe
      ? 'Relaxed pace with extra transition and meal breaks.'
      : '';

    days.push({
      day: index + 1,
      date: expectedDate,
      title: `Day ${index + 1}: ${dayTitle.replace(/^Day\s+\d+\s*:?\s*/i, '')}`,
      aiNote: `Estimated per-person spend: ₹${total.toLocaleString('en-IN')}. Prices are estimates, not live rates.`,
      paceNote,
      activities: dayAttractions.map(({ source, place, cost, parsedHours }) => {
        const priceMeta = resolvePriceMeta(place, cost);
        return {
          id: place.source === 'curated_india' ? `curated-${crypto.randomUUID()}` : `osm-${crypto.randomUUID()}`,
          slot: source.slot,
          title: place.name,
          location: place.location || trip.destination,
          address: place.address || place.location || trip.destination,
          description: source.description.trim(),
          startTime: '',
          endTime: '',
          openingHours: parsedHours.verified ? parsedHours.label : 'Hours not verified',
          operatingDays: parsedHours.operatingDays || '',
          cost,
          priceStatus: priceMeta.priceStatus,
          priceNote: priceMeta.priceNote,
          duration: durationLabel(source.visitDurationMinutes),
          visitDurationMinutes: source.visitDurationMinutes,
          travelTimeMinutes: 0,
          travelDistanceKm: 0,
          travelEstimateSource: '',
          travelFrom: '',
          aiRecommended: true,
          image: place.image || '',
          imageAttribution: '',
          imageLicense: '',
          imageSourceUrl: '',
          coords: [place.lat, place.lon],
          sourceId: place.id,
          sourceUrl: place.sourceUrl,
          googlePlaceId: place.googlePlaceId || '',
          _parsedHours: parsedHours,
        };
      }),
      foodRecommendations,
      mealBreaks: [],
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

  days.forEach((day, dayIdx) => {
    const ordered = [];
    const pending = day.activities.map((activity) => ({
      activity,
      place: research.attractions.find((item) => item.id === activity.sourceId),
    }));
    const isArrivalDay = durationDays > 1 && dayIdx === 0 && Boolean(trip.startingLocation && trip.startingLocation.toLowerCase() !== trip.destination.toLowerCase());
    let cursorMinutes = (isArrivalDay || isRelaxedVibe) ? 9 * 60 + 30 : 9 * 60;
    const isStateWideTrip = research.scope === 'state_wide';
    let previous = isStateWideTrip ? null : center;

    while (pending.length) {
      if (previous) {
        pending.sort((left, right) => legMetric(previous, left.place).durationMinutes - legMetric(previous, right.place).durationMinutes);
      }
      const next = pending.shift();
      const leg = previous
        ? legMetric(previous, next.place)
        : { durationMinutes: 0, distanceKm: 0, source: 'osrm' };
      const travelBuffer = ordered.length === 0 ? 10 : (ordered.length === 1 ? (isRelaxedVibe ? 75 : 60) : 20);
      const desiredStart = ordered.length === 0 ? cursorMinutes : cursorMinutes + leg.durationMinutes + travelBuffer;
      const visitMins = next.activity.visitDurationMinutes || 90;
      const fittedStart = fitVisitInOpeningHours(next.activity._parsedHours, day.date, desiredStart, visitMins);
      const startMinutes = fittedStart !== null ? fittedStart : desiredStart;
      const endMinutes = startMinutes + visitMins;

      next.activity.travelTimeMinutes = leg.durationMinutes;
      next.activity.travelDistanceKm = leg.distanceKm;
      next.activity.travelEstimateSource = leg.source;
      next.activity.travelFrom = ordered.length === 0
        ? (isStateWideTrip ? (next.place.city || trip.destination) : 'Destination center')
        : ordered[ordered.length - 1].title;
      next.activity.slot = DAY_SLOTS[ordered.length] || 'Evening';
      next.activity.startTime = formatMinutes12h(startMinutes);
      next.activity.endTime = formatMinutes12h(endMinutes);
      next.activity.endTimeMinutes = endMinutes;
      delete next.activity._parsedHours;

      ordered.push(next.activity);
      cursorMinutes = endMinutes;
      previous = next.place;
    }

    day.mealBreaks = buildMealBreaks(ordered, isRelaxedVibe);
    ordered.forEach((act) => { delete act.endTimeMinutes; });
    day.activities = ordered;

    const dayHours = ordered.reduce((sum, activity) => sum + activity.visitDurationMinutes + activity.travelTimeMinutes, 0);
    const maxDayMinutes = isStateWideTrip ? 960 : 600;
    if (dayHours > maxDayMinutes) {
      throw new ItineraryError(`The route for day ${day.day} is too long to be realistic. No changes were saved; try again.`, 422);
    }
  });

  return {
    days,
    budgetBreakdown,
    summary: typeof plan.summary === 'string' ? plan.summary.trim().slice(0, 600) : '',
    durationDays,
    routePointCount: allRoutePoints.length,
    limitedAttractionsNotice,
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

function buildCorrectiveFeedback(error, research, preferences) {
  const verifiedAttractions = (research.attractions || [])
    .map((place) => `${place.id} (${place.name})`)
    .join('; ');
  const verifiedFood = (research.food || [])
    .map((place) => `${place.id} (${place.name})`)
    .join('; ');

  if (error instanceof BudgetExceededError) {
    return [
      `The prior plan estimated ${error.budgetRecommendation.estimatedMinimumRequiredBudgetINR} INR per person, which exceeded the hard total cap of ${preferences.perPersonBudget} INR.`,
      'Regenerate the complete trip with cheaper/free attractions, lower-cost meals and public transport. Reduce total costs across all days; do not merely move them between days.',
      `Use ONLY exact verified attraction placeIds: ${verifiedAttractions}.`,
      `Use ONLY exact verified food placeIds: ${verifiedFood}.`,
    ].join(' ');
  }

  return [
    `CORRECTION REQUIRED: Your previous itinerary failed validation: ${error.message}`,
    'Regenerate the complete itinerary fixing this failure.',
    'Rules: (1) Use ONLY exact placeId values from the verified OpenStreetMap lists below—never invent, alter, shorten, or mix attraction and food IDs. (2) Within every day, choose 3 distinct attraction placeIds and assign each of Morning, Afternoon, and Evening exactly once with no duplicate places and no duplicate slots. (3) Avoid repeating attractions across days when enough candidates exist. (4) Use 1 to 2 distinct verified food placeIds per day.',
    `Verified attraction placeIds (activities ONLY): ${verifiedAttractions}.`,
    `Verified food placeIds (foodRecommendations ONLY): ${verifiedFood}.`,
  ].join(' ');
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
    console.info(`[Itinerary research] Verified destination center=${destinationPoint.lat.toFixed(5)},${destinationPoint.lon.toFixed(5)} country=${destinationPoint.countryCode || 'unknown'}`);
    research = await fetchDestinationResearch(trip.destination, origin, destinationPoint);
    // For Indian city queries (e.g. "Hyderabad", "Jaipur", "Kochi"), ensure iconic curated
    // landmarks like Charminar are always included alongside OSM venues without dropping OSM data.
    if (research.scope !== 'state_wide' && research.destinationPoint?.countryCode === 'in') {
      const cityIcons = findCuratedCityLandmarks(trip.destination);
      if (cityIcons.length > 0) {
        const existingNames = new Set(
          (research.attractions || []).map((place) => String(place.name || '').toLowerCase().trim())
        );
        const missingIcons = cityIcons.filter((icon) => {
          const iconLower = icon.name.toLowerCase();
          const iconPrimary = iconLower.split(/\s*[&,(]/)[0].trim();
          return !existingNames.has(iconLower) &&
            ![...existingNames].some((name) => iconPrimary.length >= 4 && (name.includes(iconPrimary) || iconPrimary.includes(name)));
        });
        if (missingIcons.length > 0) {
          research = {
            ...research,
            attractions: [...missingIcons, ...(research.attractions || [])],
          };
        }
      }
    }
  } catch (error) {
    if (error instanceof ResearchError) throw new ItineraryError(error.message, error.statusCode);
    throw error;
  }
  const MAX_CORRECTIVE_ATTEMPTS = 2;
  const configuredValidationDelay = Number(process.env.GEMINI_VALIDATION_RETRY_DELAY_MS ?? process.env.GEMINI_RETRY_BASE_MS);
  const validationDelayBaseMs = Number.isFinite(configuredValidationDelay) && configuredValidationDelay >= 0
    ? Math.min(5000, configuredValidationDelay)
    : 600;

  let normalized;
  let previousBudgetFailure = null;
  let lastPlanFailure = null;
  let budgetRetryCount = 0;
  let validationRetryCount = 0;
  for (;;) {
    if (signal?.aborted) {
      const cancelled = new ItineraryError('Itinerary generation was cancelled.', 499);
      cancelled.code = 'GENERATION_CANCELLED';
      throw cancelled;
    }
    const optimizationFeedback = lastPlanFailure
      ? buildCorrectiveFeedback(lastPlanFailure, research, preferenceData)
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
      if (error instanceof BudgetExceededError) {
        if (!previousBudgetFailure || error.budgetRecommendation.estimatedMinimumRequiredBudgetINR < previousBudgetFailure.budgetRecommendation.estimatedMinimumRequiredBudgetINR) {
          previousBudgetFailure = error;
        }
        if (budgetRetryCount >= 1) throw previousBudgetFailure;
        budgetRetryCount += 1;
        lastPlanFailure = error;
        continue;
      }
      if (error instanceof ItineraryValidationError) {
        lastPlanFailure = error;
        console.warn(`[Itinerary generation] Plan validation failed (${error.details?.reason || 'invalid_plan'}, corrective retry ${validationRetryCount}/${MAX_CORRECTIVE_ATTEMPTS}): ${error.message}`);
        if (validationRetryCount >= MAX_CORRECTIVE_ATTEMPTS) throw error;
        validationRetryCount += 1;
        const delayMs = validationDelayBaseMs > 0 ? Math.min(4000, validationDelayBaseMs * validationRetryCount) : 0;
        if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
        continue;
      }
      throw error;
    }
  }
  if (!normalized) throw previousBudgetFailure || lastPlanFailure || new ItineraryError('Unable to build a valid itinerary. Try again.', 502);

  // Enrich finalized attraction cards with verified Wikipedia/Wikimedia photographs
  const selectedPlaceIds = [...new Set(
    normalized.days.flatMap((day) => day.activities.map((act) => act.sourceId).filter(Boolean))
  )];
  const selectedAttractionObjects = selectedPlaceIds
    .map((id) => research.attractions.find((p) => p.id === id))
    .filter(Boolean);
  const mediaMap = await enrichPlacesWithMedia(selectedAttractionObjects);
  normalized.days.forEach((day) => {
    day.activities.forEach((activity) => {
      const media = mediaMap.get(activity.sourceId);
      if (media) {
        if (media.image) activity.image = media.image;
        if (media.imageAttribution) activity.imageAttribution = media.imageAttribution;
        if (media.imageLicense) activity.imageLicense = media.imageLicense;
        if (media.imageSourceUrl) activity.imageSourceUrl = media.imageSourceUrl;
      }
    });
  });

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
    sourceAttribution: research.scope === 'state_wide'
      ? `Curated famous destinations from Incredible India & ${research.regionName} Tourism (${research.tourismSource || 'official tourism'}).${(research.attractions || []).some((p) => p.enrichmentProvider === 'google_places') ? ' Place verification & Place IDs powered by Google Maps.' : (research.attractions || []).some((p) => p.enrichmentProvider === 'geoapify') ? ' Geocoding enriched via Geoapify.' : ''} Routes via OSRM. Images via Wikimedia Commons / Wikipedia.`
      : 'Place names, locations, and coordinates from OpenStreetMap contributors. Attraction images via Wikimedia Commons / Wikipedia.',
    limitedAttractionsNotice: normalized.limitedAttractionsNotice || '',
    weatherNote: latestTrip.weatherSummary || '',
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
  ItineraryValidationError,
  BudgetExceededError,
  generateAndSaveItinerary,
  reopenFinalizedItinerary,
  snapshotCurrent,
  verifyGeminiConfiguration,
  requestGemini,
  durationLabel,
  isVerifiedResearchPlace,
  resolvePriceMeta,
  scoreCandidateForPreferences,
  geographicDistanceKm,
  _testOnly: {
    validateAndNormalize,
    BudgetExceededError,
    ItineraryValidationError,
    buildCorrectiveFeedback,
    selectPreferences,
    verifyReviewSnapshot,
    requestGemini,
    configuredGeminiModels,
    generationFingerprint,
    promptFor,
  },
};

const mongoose = require('mongoose');
const crypto = require('crypto');
const Trip = require('../models/Trip');
const Invitation = require('../models/Invitation');
const { createAndSendInvitation, deliverInvitation, serializeInvitation, INVITATION_TTL_MS } = require('../services/invitationService');
const { generateAndSaveItinerary, reopenFinalizedItinerary } = require('../services/itineraryService');
const { appendTripNotifications } = require('../services/notificationService');
const { applyWeatherAndPacking } = require('../services/packingService');
const { ensureTripNotCompleted, isTripCompleted, isTripMember } = require('../utils/tripStatus');

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const GMAIL_REGEX = /^[a-z0-9](?:[a-z0-9._%+-]*[a-z0-9])?@gmail\.com$/i;
const DEFAULT_COVER_IMAGE =
  'https://images.unsplash.com/photo-1476514525535-07fb3b4ae5f1?auto=format&fit=crop&w=1400&q=80';
const MAX_TEXT_LENGTH = 120;
const MAX_DESCRIPTION_LENGTH = 1000;
const MAX_BUDGET = 1000000;
const MAX_INVITED_EMAILS = 30;
const MAX_INTERESTS = 20;
const MAX_EXTENDED_PREFS = 15;
const MAX_PREF_TAG_LENGTH = 40;
const MAX_COVER_IMAGE_LENGTH = 2048;
const TRAVEL_VIBES = [
  'Adventure',
  'Relaxation',
  'Nature',
  'Food and Culture',
  'Shopping',
  'Luxury',
  'Budget Friendly',
];
const TRAVEL_INTERESTS = [
  'Street Food',
  'Hiking & Trails',
  'Museums & Art',
  'Beaches & Coast',
  'Local Markets',
  'Nightlife',
  'Photography',
  'Architecture',
  'Scenic Trains',
  'Wellness & Spa',
];

const DESTINATION_PRESETS = [
  {
    name: 'Kyoto & Osaka',
    country: 'Japan',
    image:
      'https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=900&q=80',
  },
  {
    name: 'Amalfi Coast',
    country: 'Italy',
    image:
      'https://images.unsplash.com/photo-1533105079780-92b9be482077?auto=format&fit=crop&w=900&q=80',
  },
  {
    name: 'Banff & Lake Louise',
    country: 'Canada',
    image:
      'https://images.unsplash.com/photo-1503614472-8c93d56e92ce?auto=format&fit=crop&w=900&q=80',
  },
  {
    name: 'Bali Island',
    country: 'Indonesia',
    image:
      'https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=900&q=80',
  },
  {
    name: 'Lisbon & Sintra',
    country: 'Portugal',
    image:
      'https://images.unsplash.com/photo-1555881400-74d7acaacd8b?auto=format&fit=crop&w=900&q=80',
  },
  {
    name: 'Queenstown',
    country: 'New Zealand',
    image:
      'https://images.unsplash.com/photo-1507699622108-4be3abd695ad?auto=format&fit=crop&w=900&q=80',
  },
];

function isValidIsoDate(dateStr) {
  if (!DATE_REGEX.test(dateStr)) return false;
  const [year, month, day] = dateStr.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

function utcTodayIsoDate(now = new Date()) {
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-${String(now.getUTCDate()).padStart(2, '0')}`;
}

function validateTripDateRange(startDate, endDate, today = utcTodayIsoDate()) {
  if (!isValidIsoDate(startDate) || !isValidIsoDate(endDate)) return 'Please provide valid start and end dates (YYYY-MM-DD).';
  if (startDate < today) return 'Starting date cannot be in the past.';
  if (endDate < startDate) return 'Ending date cannot be earlier than starting date.';
  return '';
}

// A trip that finished generation but was left as Draft by the old bug:
// real drafts always carry draftExpiresAt and never have itinerary items.
function isStuckFinalizedDraft(trip) {
  return trip.status === 'Draft' && !trip.draftExpiresAt && (trip.itinerary?.length || 0) > 0;
}

// `finalized: true` is passed only after an itinerary was successfully generated and saved.
// Incomplete drafts (no `finalized` flag, no itinerary) always stay Draft.
function dateBasedTripStatus(trip, today = utcTodayIsoDate(), { finalized = false } = {}) {
  if (trip.status === 'Draft' && !finalized && !isStuckFinalizedDraft(trip)) return 'Draft';
  if (trip.archivedManually) return 'Completed';
  if (trip.endDate < today) return 'Completed';
  if (trip.startDate <= today && trip.endDate >= today) return 'Confirmed';
  return 'Planning';
}

async function syncTripDateStatus(trip) {
  const nextStatus = dateBasedTripStatus(trip);
  let dirty = false;
  if (trip.status !== nextStatus) {
    trip.status = nextStatus;
    dirty = true;
  }
  if (nextStatus === 'Completed' && !trip.completedAt) {
    trip.completedAt = new Date();
    dirty = true;
  }
  if (dirty) {
    await trip.save();
  }
  return trip;
}

function watchClientDisconnect(res) {
  const controller = new AbortController();
  if (typeof res.once !== 'function' || typeof res.removeListener !== 'function') {
    return { signal: controller.signal, cleanup: () => {} };
  }
  const onClose = () => {
    if (!res.writableEnded) controller.abort();
  };
  res.once('close', onClose);
  return {
    signal: controller.signal,
    cleanup: () => res.removeListener('close', onClose),
  };
}

const activeGenerations = new Set();
const inFlightJobs = new Set();
const ORPHAN_GRACE_MS = 60 * 1000;
const CLIENT_REQUEST_ID_REGEX = /^[A-Za-z0-9_-]{8,64}$/;

function generationIsLive(trip) {
  return ['pending', 'running'].includes(trip?.generation?.status);
}

function plainGeneration(trip) {
  const current = trip.generation;
  if (!current) return {};
  return typeof current.toObject === 'function' ? current.toObject() : { ...current };
}

function markGenerationPending(trip, mode = 'preliminary') {
  trip.generation = {
    ...plainGeneration(trip),
    status: 'pending',
    mode,
    startedAt: new Date(),
    finishedAt: null,
    error: '',
    errorCode: '',
    budgetRecommendation: null,
  };
}

// A job lives in this Node process. If the server restarted, pending/running can never finish.
async function reconcileGeneration(trip) {
  if (!generationIsLive(trip)) return trip;
  if (activeGenerations.has(String(trip._id))) return trip;
  const startedAt = trip.generation.startedAt ? new Date(trip.generation.startedAt).getTime() : 0;
  if (Date.now() - startedAt < ORPHAN_GRACE_MS) return trip;
  trip.generation = {
    ...plainGeneration(trip),
    status: 'failed',
    finishedAt: new Date(),
    error: 'Generation was interrupted. Please retry.',
    errorCode: 'GENERATION_INTERRUPTED',
  };
  await trip.save();
  return trip;
}

async function dispatchInvitations(tripId, organizer) {
  const claim = await Trip.updateOne(
    { _id: tripId, invitationsDispatchedAt: null },
    { $set: { invitationsDispatchedAt: new Date() } }
  );
  if (claim?.modifiedCount !== 1) return; // already sent: never double-send on retry
  const trip = await Trip.findById(tripId);
  if (!trip?.invitedEmails?.length) return;
  await Promise.all(trip.invitedEmails.map(async (email) => {
    try {
      await createAndSendInvitation({ trip, organizer, email });
    } catch (error) {
      console.warn(`[Invitations] ${email} could not be saved or delivered: ${error.message}`);
    }
  }));
}

async function runGenerationJob(tripId, {
  mode = 'preliminary', organizer = null, sendInvitations = false, isDraftFinalization = false,
} = {}) {
  const key = String(tripId);
  if (activeGenerations.has(key)) return;
  activeGenerations.add(key);
  try {
    await Trip.updateOne({ _id: tripId }, {
      $set: {
        'generation.status': 'running',
        'generation.mode': mode,
        'generation.startedAt': new Date(),
        'generation.finishedAt': null,
        'generation.error': '',
        'generation.errorCode': '',
        'generation.budgetRecommendation': null,
      },
      $inc: { 'generation.attempts': 1 },
    });
    const trip = await Trip.findById(tripId);
    if (!trip) return;

    try {
      // No AbortSignal on purpose: a browser refresh must not cancel generation.
      await generateAndSaveItinerary(trip, { mode });
    } catch (error) {
      console.error(`[Itinerary] Background generation failed (${error.code || error.statusCode || 'ERROR'}): ${error.message}`);
      const $set = {
        'generation.status': 'failed',
        'generation.finishedAt': new Date(),
        'generation.error': String(error.message || 'The itinerary could not be generated. Please retry.').slice(0, 500),
        'generation.errorCode': String(error.code || error.statusCode || 'ERROR'),
        'generation.budgetRecommendation': error.budgetRecommendation || null,
      };
      // Failed drafts stay Draft; refresh the TTL so they are not purged while the user retries.
      if (isDraftFinalization) $set.draftExpiresAt = new Date(Date.now() + INVITATION_TTL_MS);
      await Trip.updateOne({ _id: tripId }, { $set });
      return;
    }

    // Itinerary is persisted. Now move the trip out of Draft (atomic update, no version conflicts).
    const saved = await Trip.findById(tripId);
    if (!saved) return;
    await Trip.updateOne({ _id: tripId }, {
      $set: {
        status: dateBasedTripStatus(saved, undefined, { finalized: true }),
        draftExpiresAt: null,
        'generation.status': 'succeeded',
        'generation.finishedAt': new Date(),
        'generation.error': '',
        'generation.errorCode': '',
        'generation.budgetRecommendation': null,
      },
    });

    try {
      const fresh = await Trip.findById(tripId);
      if (fresh) {
        await applyWeatherAndPacking(fresh, { enrich: true });
        if (typeof fresh.save === 'function') await fresh.save();
      }
    } catch (weatherError) {
      console.warn(`[Packing] Weather packing generation failed: ${weatherError.message}`);
    }
    if (sendInvitations && organizer) await dispatchInvitations(tripId, organizer);
  } catch (error) {
    console.error(`[Itinerary] Generation job crashed: ${error.message}`);
    await Trip.updateOne({ _id: tripId }, { $set: {
      'generation.status': 'failed',
      'generation.finishedAt': new Date(),
      'generation.error': 'Unexpected error while generating the itinerary. Please retry.',
      'generation.errorCode': 'JOB_ERROR',
    } }).catch(() => {});
  } finally {
    activeGenerations.delete(key);
  }
}

function startGenerationJob(tripId, options) {
  const job = new Promise((resolve) => setImmediate(resolve))
    .then(() => runGenerationJob(tripId, options))
    .catch((error) => console.error(`[Itinerary] Job error: ${error.message}`))
    .finally(() => inFlightJobs.delete(job));
  inFlightJobs.add(job);
  return job;
}

async function waitForGenerationJobs() {
  while (inFlightJobs.size) await Promise.all([...inFlightJobs]);
}

function findDestinationPreset(destination) {
  const lower = destination.toLowerCase();
  return (
    DESTINATION_PRESETS.find(
      (d) =>
        lower.includes(d.name.toLowerCase().split(' ')[0]) ||
        lower.includes(d.country.toLowerCase())
    ) || null
  );
}

function sanitizeCoverImageUrl(rawUrl, fallbackUrl) {
  if (typeof rawUrl !== 'string') return fallbackUrl;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > MAX_COVER_IMAGE_LENGTH) {
    return fallbackUrl;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return fallbackUrl;
    }
    return trimmed;
  } catch {
    return fallbackUrl;
  }
}

function ensureDbConnected(res) {
  if (mongoose.connection.readyState !== 1) {
    res.status(503).json({ message: 'Database is unavailable. Please try again.' });
    return false;
  }
  return true;
}

function hasSubmittedPreferences(member, trip) {
  if (member.preferencesSubmitted === true) return true;
  return Boolean(
    trip.status !== 'Draft' &&
      (member.userId?.toString() === trip.createdBy?.toString() || member.id === trip.createdBy?.toString()) &&
      Number.isInteger(member.budget) &&
      member.budget > 0 &&
      member.vibe
  );
}

function normalizeVibeSelection(rawVibe, { presetsOnly = false, fallback = '' } = {}) {
  const rawItems = Array.isArray(rawVibe)
    ? rawVibe
    : typeof rawVibe === 'string'
      ? rawVibe.split(',')
      : [];
  const seen = new Set();
  const values = [];
  for (const item of rawItems) {
    if (typeof item !== 'string') continue;
    const clean = item.replace(/\s+/g, ' ').trim();
    if (!clean) continue;
    if (presetsOnly && !TRAVEL_VIBES.includes(clean)) {
      return { error: 'Choose valid travel vibes.' };
    }
    if (!presetsOnly && (clean.length < 2 || clean.length > MAX_PREF_TAG_LENGTH || /[\x00-\x1f\x7f]/.test(clean))) {
      return { error: 'Choose or enter valid travel styles (2–40 characters each).' };
    }
    const key = clean.toLocaleLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      values.push(clean);
    }
  }
  if (!values.length && fallback) {
    return { value: fallback };
  }
  if (!values.length) {
    return { error: 'Choose at least one preferred travel vibe.' };
  }
  if (values.length > 10) {
    return { error: 'You can select at most 10 travel vibes.' };
  }
  return { value: values.join(', ') };
}

function normalizePreferenceList(raw, { label, min = 0, max = MAX_EXTENDED_PREFS } = {}) {
  if (raw === undefined) {
    if (min > 0) return { error: `Select at least ${min} ${label}.` };
    return { values: [] };
  }
  if (!Array.isArray(raw)) {
    return { error: `${label} must be a list.` };
  }
  const seen = new Set();
  const values = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const clean = item.replace(/\s+/g, ' ').trim();
    if (!clean) continue;
    if (clean.length < 2 || clean.length > MAX_PREF_TAG_LENGTH || /[\x00-\x1f\x7f]/.test(clean)) {
      return { error: `Each ${label} item must be 2–${MAX_PREF_TAG_LENGTH} characters.` };
    }
    const key = clean.toLocaleLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      values.push(clean);
    }
  }
  if (values.length < min) {
    return { error: `Select at least ${min} ${label}.` };
  }
  if (values.length > max) {
    return { error: `You can choose at most ${max} ${label} items.` };
  }
  return { values };
}

function buildGroupPreferences(trip) {
  const members = (trip.members || []).map((member) => {
    const submitted = hasSubmittedPreferences(member, trip);
    return {
      userId: member.userId?.toString() || member.id,
      name: member.name,
      avatarColor: member.avatarColor,
      budget: submitted ? member.budget : null,
      travelVibe: submitted ? member.vibe : null,
      interests: submitted ? member.interests || [] : [],
      foodPreferences: submitted ? member.foodPreferences || [] : [],
      accommodationPreferences: submitted ? member.accommodationPreferences || [] : [],
      activityPreferences: submitted ? member.activityPreferences || [] : [],
      submitted,
      submittedAt: submitted ? member.preferencesSubmittedAt || null : null,
    };
  });
  const submittedMembers = members.filter((member) => member.submitted);
  return {
    tripId: trip._id.toString(),
    destination: trip.destination,
    members,
    submittedCount: submittedMembers.length,
    pendingCount: members.length - submittedMembers.length,
    totalGroupBudget: submittedMembers.reduce((total, member) => total + member.budget, 0),
  };
}

function stripAccommodationBreakdown(breakdown) {
  if (!breakdown || typeof breakdown !== 'object') return undefined;
  const food = Number(breakdown.food) || 0;
  const transport = Number(breakdown.transport) || 0;
  const activities = Number(breakdown.activities) || 0;
  const miscellaneous = Number(breakdown.miscellaneous) || 0;
  return {
    food,
    transport,
    activities,
    miscellaneous,
    total: food + transport + activities + miscellaneous,
  };
}

function normalizeItineraryDaysForResponse(days) {
  if (!Array.isArray(days)) return [];
  return days.map((day) => {
    const cleanBreakdown = stripAccommodationBreakdown(day?.budgetBreakdown);
    const activities = Array.isArray(day?.activities)
      ? day.activities.map((act) => ({
          ...act,
          travelFrom:
            String(act?.travelFrom || '').trim().toLowerCase() === 'destination center'
              ? ''
              : act?.travelFrom || '',
        }))
      : [];
    const updatedDay = {
      ...day,
      activities,
      ...(cleanBreakdown ? { budgetBreakdown: cleanBreakdown } : {}),
    };
    if (cleanBreakdown && typeof day?.aiNote === 'string' && /Estimated per-person spend:/i.test(day.aiNote)) {
      updatedDay.aiNote = `Estimated per-person spend: ₹${cleanBreakdown.total.toLocaleString('en-IN')}. Prices are estimates, not live rates.`;
    }
    return updatedDay;
  });
}

function serializeTrip(trip, currentUserId = null) {
  const result = trip.toJSON();
  result.status = dateBasedTripStatus(trip);
  const origMetaAccommodation = Number(result.itineraryMeta?.budgetBreakdown?.accommodation) || 0;
  if (Array.isArray(result.itinerary) && result.itinerary.length > 0) {
    result.itinerary = normalizeItineraryDaysForResponse(result.itinerary);
    const hasDayBreakdown = result.itinerary.some((d) => {
      const b = d?.budgetBreakdown;
      return b && (b.food > 0 || b.transport > 0 || b.activities > 0 || b.miscellaneous > 0 || b.total > 0);
    });
    if (hasDayBreakdown) {
      const metaBreakdown = {
        food: result.itinerary.reduce((s, d) => s + (Number(d.budgetBreakdown?.food) || 0), 0),
        transport: result.itinerary.reduce((s, d) => s + (Number(d.budgetBreakdown?.transport) || 0), 0),
        activities: result.itinerary.reduce((s, d) => s + (Number(d.budgetBreakdown?.activities) || 0), 0),
        miscellaneous: result.itinerary.reduce((s, d) => s + (Number(d.budgetBreakdown?.miscellaneous) || 0), 0),
        total: result.itinerary.reduce((s, d) => s + (Number(d.budgetBreakdown?.total) || 0), 0),
      };
      if (!result.itineraryMeta) result.itineraryMeta = {};
      result.itineraryMeta.budgetBreakdown = metaBreakdown;
      result.itineraryMeta.totalBudget = metaBreakdown.total;
    } else if (result.itineraryMeta?.budgetBreakdown) {
      const cleanMeta = stripAccommodationBreakdown(result.itineraryMeta.budgetBreakdown);
      result.itineraryMeta.budgetBreakdown = cleanMeta;
      if (origMetaAccommodation > 0) {
        result.itineraryMeta.totalBudget = Math.max(0, (Number(result.itineraryMeta.totalBudget) || 0) - origMetaAccommodation);
      }
    }
  } else if (result.itineraryMeta?.budgetBreakdown) {
    const cleanMeta = stripAccommodationBreakdown(result.itineraryMeta.budgetBreakdown);
    result.itineraryMeta.budgetBreakdown = cleanMeta;
    if (origMetaAccommodation > 0) {
      result.itineraryMeta.totalBudget = Math.max(0, (Number(result.itineraryMeta.totalBudget) || 0) - origMetaAccommodation);
    }
  }
  if (Array.isArray(result.itineraryVersions) && result.itineraryVersions.length > 0) {
    result.itineraryVersions = result.itineraryVersions.map((ver) => {
      const cleanVerDays = normalizeItineraryDaysForResponse(ver.days);
      const cleanVerBreakdown = cleanVerDays.length
        ? {
            food: cleanVerDays.reduce((s, d) => s + (Number(d.budgetBreakdown?.food) || 0), 0),
            transport: cleanVerDays.reduce((s, d) => s + (Number(d.budgetBreakdown?.transport) || 0), 0),
            activities: cleanVerDays.reduce((s, d) => s + (Number(d.budgetBreakdown?.activities) || 0), 0),
            miscellaneous: cleanVerDays.reduce((s, d) => s + (Number(d.budgetBreakdown?.miscellaneous) || 0), 0),
            total: cleanVerDays.reduce((s, d) => s + (Number(d.budgetBreakdown?.total) || 0), 0),
          }
        : stripAccommodationBreakdown(ver.budgetBreakdown);
      return {
        ...ver,
        days: cleanVerDays,
        ...(cleanVerBreakdown ? { budgetBreakdown: cleanVerBreakdown, totalBudget: cleanVerBreakdown.total } : {}),
      };
    });
  }
  const currentUserStr = currentUserId ? currentUserId.toString() : '';
  result.members = (result.members || []).map((member, index) => {
    const submitted = hasSubmittedPreferences(trip.members[index], trip);
    return {
      ...member,
      budget: submitted ? member.budget : null,
      vibe: submitted ? member.vibe : '',
      interests: submitted ? member.interests || [] : [],
      foodPreferences: submitted ? member.foodPreferences || [] : [],
      accommodationPreferences: submitted ? member.accommodationPreferences || [] : [],
      activityPreferences: submitted ? member.activityPreferences || [] : [],
      preferencesSubmitted: submitted,
    };
  });
  result.votingPlaces = (result.votingPlaces || []).map((place, index) => {
    const votes = trip.votingPlaces[index]?.votes || [];
    return {
      ...place,
      userVote: currentUserStr
        ? votes.find((entry) => entry.userId?.toString() === currentUserStr)?.vote || null
        : null,
    };
  });
  const userNotifications = currentUserStr
    ? (result.notifications || [])
        .filter((entry) => entry.recipientUserId?.toString() === currentUserStr)
        .sort((left, right) => new Date(right.createdAt) - new Date(left.createdAt))
    : [];
  result.notifications = userNotifications;
  result.unreadNotificationCount = userNotifications.filter((entry) => !entry.readAt).length;
  result.groupPreferences = buildGroupPreferences(trip);
  return result;
}

/**
 * POST /api/v1/trips
 * Creates a new trip owned by req.user.
 */
async function createTrip(req, res, next, isDraft = false) {
  try {
    const {
      name,
      description,
      destination,
      startingLocation,
      startDate,
      endDate,
      memberCount,
      expectedMembers,
      invitedEmails,
      budgetPerPerson,
      vibe,
      interests,
      coverImage,
      clientRequestId,
    } = req.body || {};

    const trimmedName = typeof name === 'string' ? name.trim() : '';
    const trimmedDescription = typeof description === 'string' ? description.trim() : '';
    const trimmedDestination = typeof destination === 'string' ? destination.trim() : '';
    const trimmedStartingLocation = typeof startingLocation === 'string' ? startingLocation.trim() : '';
    const trimmedStartDate = typeof startDate === 'string' ? startDate.trim() : '';
    const trimmedEndDate = typeof endDate === 'string' ? endDate.trim() : '';

    if (!trimmedName) {
      return res.status(400).json({ message: 'Please enter a trip name.' });
    }
    if (trimmedName.length > MAX_TEXT_LENGTH) {
      return res.status(400).json({ message: `Trip name cannot exceed ${MAX_TEXT_LENGTH} characters.` });
    }
    if (trimmedDescription.length > MAX_DESCRIPTION_LENGTH) {
      return res.status(400).json({ message: `Trip description cannot exceed ${MAX_DESCRIPTION_LENGTH} characters.` });
    }
    if (!trimmedDestination) {
      return res.status(400).json({ message: 'Please choose or type a destination.' });
    }
    if (trimmedDestination.length > MAX_TEXT_LENGTH) {
      return res
        .status(400)
        .json({ message: `Destination cannot exceed ${MAX_TEXT_LENGTH} characters.` });
    }
    if (!trimmedStartingLocation) {
      return res.status(400).json({ message: 'Please enter your starting location.' });
    }
    if (trimmedStartingLocation.length > MAX_TEXT_LENGTH) {
      return res.status(400).json({ message: `Starting location cannot exceed ${MAX_TEXT_LENGTH} characters.` });
    }
    const dateError = validateTripDateRange(trimmedStartDate, trimmedEndDate);
    if (dateError) return res.status(400).json({ message: dateError });

    const rawMemberCount = memberCount !== undefined ? memberCount : expectedMembers;
    const parsedMembers = rawMemberCount !== undefined ? Number(rawMemberCount) : 1;
    if (!Number.isInteger(parsedMembers) || parsedMembers < 1 || parsedMembers > 30) {
      return res.status(400).json({ message: 'Number of members must be between 1 and 30.' });
    }

    const parsedBudget = Number(budgetPerPerson);
    if (!Number.isSafeInteger(parsedBudget) || parsedBudget <= 0 || parsedBudget > MAX_BUDGET) {
      return res
        .status(400)
        .json({ message: 'Enter a whole-rupee budget greater than zero (up to ₹10,00,000).' });
    }

    let normalizedEmails = [];
    if (!isDraft && invitedEmails !== undefined) {
      if (!Array.isArray(invitedEmails)) {
        return res.status(400).json({ message: 'Invited emails must be a list.' });
      }
      if (invitedEmails.length > MAX_INVITED_EMAILS) {
        return res
          .status(400)
          .json({ message: `You can invite at most ${MAX_INVITED_EMAILS} friends.` });
      }
      const seen = new Set();
      for (const rawEmail of invitedEmails) {
        const cleanEmail = typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : '';
        if (!cleanEmail || !GMAIL_REGEX.test(cleanEmail) || cleanEmail.includes('..')) {
          return res.status(400).json({ message: 'All invited friends must have valid @gmail.com addresses.' });
        }
        if (!seen.has(cleanEmail)) {
          seen.add(cleanEmail);
          normalizedEmails.push(cleanEmail);
        }
      }
    }

    const parsedVibe = normalizeVibeSelection(vibe, {
      presetsOnly: true,
      fallback: (vibe === undefined || vibe === '') ? 'Food and Culture' : '',
    });
    if (parsedVibe.error) {
      return res.status(400).json({ message: parsedVibe.error });
    }
    const normalizedVibe = parsedVibe.value;
    if (interests !== undefined && !Array.isArray(interests)) {
      return res.status(400).json({ message: 'Interests must be a list.' });
    }
    const normalizedInterests = Array.isArray(interests)
      ? interests
          .filter((item) => typeof item === 'string' && item.trim())
          .map((item) => item.trim())
      : [];
    if (normalizedInterests.length > MAX_INTERESTS) {
      return res
        .status(400)
        .json({ message: `You can select at most ${MAX_INTERESTS} interests.` });
    }
    if (normalizedInterests.some((interest) => !TRAVEL_INTERESTS.includes(interest))) {
      return res.status(400).json({ message: 'Choose valid travel interests.' });
    }
    if (!isDraft && normalizedInterests.length === 0) {
      return res.status(400).json({ message: 'Select at least one travel interest.' });
    }

    if (!ensureDbConnected(res)) return undefined;

    const preset = findDestinationPreset(trimmedDestination);
    const centerCoords = [];
    const nowSeed = Date.now();

    const organizer = {
      id: req.user._id.toString(),
      userId: req.user._id,
      name: req.user.name,
      email: req.user.email,
      role: 'Organizer',
      avatarColor: req.user.avatarColor || '#087E83',
      budget: isDraft ? undefined : parsedBudget,
      vibe: isDraft ? '' : normalizedVibe,
      interests: isDraft ? [] : normalizedInterests,
      preferencesSubmitted: !isDraft,
      preferencesSubmittedAt: isDraft ? null : new Date(),
    };

    normalizedEmails = normalizedEmails.filter((email) => email !== req.user.email.toLowerCase());
    if (normalizedEmails.length > 0 && req.user?.isEmailVerified === false) {
      return res.status(403).json({
        code: 'EMAIL_VERIFICATION_REQUIRED',
        message: 'Please verify your email address in Account Settings before sending trip invitations.',
      });
    }

    const requestId = !isDraft && typeof clientRequestId === 'string' && CLIENT_REQUEST_ID_REGEX.test(clientRequestId)
      ? clientRequestId
      : undefined;
    const respondExisting = (existing) => res.status(200).json({
      trip: serializeTrip(existing, req.user._id),
      invitations: [],
      invitationWarnings: [],
      itineraryWarning: '',
      duplicate: true,
    });
    if (requestId) {
      const existing = await Trip.findOne({ createdBy: req.user._id, clientRequestId: requestId });
      if (existing) return respondExisting(existing);
    }

    let trip;
    try {
      trip = await Trip.create({
        createdBy: req.user._id,
        clientRequestId: requestId,
        name: trimmedName,
        description: trimmedDescription,
        destination: trimmedDestination,
        startingLocation: trimmedStartingLocation,
        startDate: trimmedStartDate,
        endDate: trimmedEndDate,
        expectedMembers: parsedMembers,
        invitedEmails: normalizedEmails,
        // Real drafts stay Draft. Full creations are saved immediately with their real status,
        // so a later AI failure can never hide or delete them.
        status: isDraft
          ? 'Draft'
          : dateBasedTripStatus({ status: 'Planning', startDate: trimmedStartDate, endDate: trimmedEndDate }),
        budgetPerPerson: isDraft ? undefined : parsedBudget,
        vibe: isDraft ? undefined : normalizedVibe,
        interests: isDraft ? [] : normalizedInterests,
        draftExpiresAt: isDraft ? new Date(Date.now() + INVITATION_TTL_MS) : null,
        generation: isDraft
          ? { status: 'idle' }
          : { status: 'pending', mode: 'preliminary', startedAt: new Date() },
        coverImage: sanitizeCoverImageUrl(coverImage, preset?.image || DEFAULT_COVER_IMAGE),
        weatherSummary: 'Pleasant seasonal weather · 18°C – 24°C · Pack layers',
        centerCoords,
        members: [organizer],
        // Voting places are added by members; never seed fictional locations or coordinates.
        votingPlaces: [],
        expenses: [],
        packingList: [
          {
            id: `p-${nowSeed}-1`,
            name: 'Comfortable walking shoes',
            category: 'Clothing',
            packed: false,
            source: 'default',
            reason: 'Baseline default item',
          },
          {
            id: `p-${nowSeed}-2`,
            name: 'Weather-ready outer jacket',
            category: 'Clothing',
            packed: false,
            source: 'default',
            reason: 'Baseline default item',
          },
          {
            id: `p-${nowSeed}-3`,
            name: 'Universal travel adapter & powerbank',
            category: 'Electronics',
            packed: false,
            source: 'default',
            reason: 'Baseline default item',
          },
          {
            id: `p-${nowSeed}-4`,
            name: 'Reusable water bottle & daypack',
            category: 'Travel Essentials',
            packed: false,
            source: 'default',
            reason: 'Baseline default item',
          },
          {
            id: `p-${nowSeed}-5`,
            name: 'Sunscreen & personal medications',
            category: 'Personal Care',
            packed: false,
            source: 'default',
            reason: 'Baseline default item',
          },
          {
            id: `p-${nowSeed}-6`,
            name: 'Passport / ID & booking confirmations',
            category: 'Documents',
            packed: false,
            source: 'default',
            reason: 'Baseline default item',
          },
        ],
        itinerary: [],
      });
    } catch (error) {
      if (error?.code === 11000 && requestId) {
        const existing = await Trip.findOne({ createdBy: req.user._id, clientRequestId: requestId });
        if (existing) return respondExisting(existing);
      }
      throw error;
    }

    if (isDraft) {
      return res.status(201).json({ trip: serializeTrip(trip), invitations: [] });
    }

    // The trip is already saved. Generate the itinerary in the background so a browser
    // refresh or disconnect can never cancel it or delete the trip.
    startGenerationJob(trip._id, { mode: 'preliminary', organizer: req.user, sendInvitations: true });
    return res.status(201).json({
      trip: serializeTrip(trip, req.user._id),
      invitations: [],
      invitationWarnings: [],
      itineraryWarning: '',
    });
  } catch (error) {
    return next(error);
  }
}

function createTripDraft(req, res, next) {
  return createTrip(req, res, next, true);
}

function parseCoreTripDetails(body, currentTrip) {
  const name = typeof body.name === 'string' ? body.name.trim() : currentTrip.name;
  const description = typeof body.description === 'string'
    ? body.description.trim()
    : (currentTrip.description || '');
  const destination = typeof body.destination === 'string' ? body.destination.trim() : currentTrip.destination;
  const startingLocation = typeof body.startingLocation === 'string'
    ? body.startingLocation.trim()
    : currentTrip.startingLocation;
  const startDate = typeof body.startDate === 'string' ? body.startDate.trim() : currentTrip.startDate;
  const endDate = typeof body.endDate === 'string' ? body.endDate.trim() : currentTrip.endDate;
  const rawMemberCount = body.memberCount !== undefined ? body.memberCount : body.expectedMembers;
  const memberCount = rawMemberCount !== undefined ? Number(rawMemberCount) : currentTrip.expectedMembers;
  const creatorMember = (currentTrip.members || []).find(
    (member) => member.userId?.toString() === currentTrip.createdBy?.toString() || member.id === currentTrip.createdBy?.toString()
  );
  const fallbackBudget = currentTrip.budgetPerPerson ?? creatorMember?.budget;
  const budgetPerPerson = body.budgetPerPerson !== undefined
    ? Number(body.budgetPerPerson)
    : Number(fallbackBudget);

  if (!name || name.length > MAX_TEXT_LENGTH) return { error: 'Trip name is required and must be 120 characters or fewer.' };
  if (description.length > MAX_DESCRIPTION_LENGTH) {
    return { error: `Trip description cannot exceed ${MAX_DESCRIPTION_LENGTH} characters.` };
  }
  if (!destination || destination.length > MAX_TEXT_LENGTH) return { error: 'Destination is required and must be 120 characters or fewer.' };
  if (!startingLocation || startingLocation.length > MAX_TEXT_LENGTH) return { error: 'Starting location is required and must be 120 characters or fewer.' };
  if (!isValidIsoDate(startDate) || !isValidIsoDate(endDate)) return { error: 'Please provide valid trip dates.' };
  if (endDate < startDate) return { error: 'Ending date cannot be earlier than starting date.' };
  if (startDate < utcTodayIsoDate() && (currentTrip.status === 'Draft' || startDate !== currentTrip.startDate)) {
    return { error: 'Starting date cannot be in the past.' };
  }
  if (!Number.isInteger(memberCount) || memberCount < 1 || memberCount > 30) {
    return { error: 'Number of members must be between 1 and 30.' };
  }
  if (!Number.isSafeInteger(budgetPerPerson) || budgetPerPerson <= 0 || budgetPerPerson > MAX_BUDGET) {
    return { error: 'Enter a whole-rupee budget greater than zero (up to ₹10,00,000).' };
  }

  return {
    details: {
      name,
      description,
      destination,
      startingLocation,
      startDate,
      endDate,
      expectedMembers: memberCount,
      budgetPerPerson,
    },
  };
}

function parseTripSettings(body, currentTrip) {
  const core = parseCoreTripDetails(body, currentTrip);
  if (core.error) return core;
  const rawVibe = body.vibes !== undefined ? body.vibes : (body.vibe !== undefined ? body.vibe : currentTrip.vibe);
  const interests = body.interests !== undefined ? body.interests : currentTrip.interests;

  if (!Array.isArray(interests)) return { error: 'Interests must be a list.' };
  const normalizedInterests = interests
    .filter((item) => typeof item === 'string' && item.trim())
    .map((item) => item.trim());
  if (normalizedInterests.length === 0) return { error: 'Select at least one travel interest.' };
  if (normalizedInterests.length > MAX_INTERESTS) return { error: `You can select at most ${MAX_INTERESTS} interests.` };
  if (normalizedInterests.some((interest) => !TRAVEL_INTERESTS.includes(interest))) {
    return { error: 'Choose valid travel interests.' };
  }
  const parsedVibe = normalizeVibeSelection(rawVibe, { presetsOnly: true });
  if (parsedVibe.error) return { error: parsedVibe.error };

  return {
    settings: {
      ...core.details,
      vibe: parsedVibe.value,
      interests: normalizedInterests,
    },
  };
}

function applyTripSettings(trip, settings, submitCreatorPreferences = false) {
  const destinationChanged = trip.destination !== settings.destination;
  const basicDetailsChanged = trip.name !== settings.name ||
    destinationChanged ||
    trip.startingLocation !== settings.startingLocation ||
    trip.startDate !== settings.startDate ||
    trip.endDate !== settings.endDate;

  trip.name = settings.name;
  trip.description = settings.description ?? trip.description ?? '';
  trip.destination = settings.destination;
  trip.startingLocation = settings.startingLocation;
  trip.startDate = settings.startDate;
  trip.endDate = settings.endDate;
  trip.expectedMembers = settings.expectedMembers;
  if (destinationChanged) {
    const preset = findDestinationPreset(settings.destination);
    trip.centerCoords = [];
    trip.centerDestination = '';
    trip.coverImage = sanitizeCoverImageUrl(undefined, preset?.image || DEFAULT_COVER_IMAGE);
  }
  if (submitCreatorPreferences) {
    const creatorMember = trip.members.find(
      (member) => member.userId?.toString() === trip.createdBy.toString() || member.id === trip.createdBy.toString()
    );
    if (creatorMember) {
      creatorMember.budget = settings.budgetPerPerson;
      creatorMember.vibe = settings.vibe;
      creatorMember.interests = settings.interests;
      creatorMember.preferencesSubmitted = true;
      creatorMember.preferencesSubmittedAt = new Date();
    }
  }
  return basicDetailsChanged;
}

async function getOwnedDraft(req, res, { allowFinalized = false } = {}) {
  if (!mongoose.Types.ObjectId.isValid(req.params.tripId)) {
    res.status(400).json({ message: 'Invalid trip ID.' });
    return null;
  }
  const trip = await Trip.findById(req.params.tripId);
  if (!trip) {
    res.status(404).json({ message: 'Trip draft not found.' });
    return null;
  }
  if (trip.createdBy.toString() !== req.user._id.toString()) {
    res.status(403).json({ message: 'Only the trip organizer can update this draft.' });
    return null;
  }
  if (trip.status !== 'Draft' && !allowFinalized) {
    res.status(409).json({ message: 'This trip has already been finalized.' });
    return null;
  }
  return trip;
}

async function updateTripDraft(req, res, next) {
  try {
    if (!ensureDbConnected(res)) return undefined;
    const trip = await getOwnedDraft(req, res);
    if (!trip) return undefined;
    const parsed = parseTripSettings(req.body || {}, trip);
    if (parsed.error) return res.status(400).json({ message: parsed.error });

    const detailsChanged = applyTripSettings(trip, parsed.settings);
    trip.draftExpiresAt = new Date(Date.now() + INVITATION_TTL_MS);
    await trip.save();

    if (detailsChanged) {
      const pendingInvitations = await Invitation.find({ tripId: trip._id, status: 'Pending' }).select('+tokenHash');
      await Promise.all(pendingInvitations.map((invitation) =>
        deliverInvitation({ invitation, trip, organizer: req.user })
      ));
    }
    const invitations = (await Invitation.find({ tripId: trip._id }).sort({ createdAt: 1 })).map(serializeInvitation);
    return res.status(200).json({ trip: serializeTrip(trip, req.user._id), invitations });
  } catch (error) {
    return next(error);
  }
}

async function finalizeTripDraft(req, res, next) {
  try {
    if (!ensureDbConnected(res)) return undefined;
    const trip = await getOwnedDraft(req, res, { allowFinalized: true });
    if (!trip) return undefined;
    await reconcileGeneration(trip);

    if (trip.status !== 'Draft') {
      if (generationIsLive(trip)) {
        return res.status(202).json({ trip: serializeTrip(trip, req.user._id), invitations: [], itineraryWarning: '' });
      }
      if (!trip.itinerary?.length) {
        return res.status(409).json({ message: 'This trip is already finalized. Retry itinerary generation from its trip workspace.' });
      }
      const invitations = (await Invitation.find({ tripId: trip._id }).sort({ createdAt: 1 })).map(serializeInvitation);
      return res.status(200).json({ trip: serializeTrip(trip, req.user._id), invitations, itineraryWarning: '' });
    }

    // Already generating (double click / refresh): do not start a second job.
    if (generationIsLive(trip)) {
      const invitations = (await Invitation.find({ tripId: trip._id }).sort({ createdAt: 1 })).map(serializeInvitation);
      return res.status(202).json({ trip: serializeTrip(trip, req.user._id), invitations, itineraryWarning: '' });
    }

    const parsed = parseTripSettings(req.body || {}, trip);
    if (parsed.error) return res.status(400).json({ message: parsed.error });

    applyTripSettings(trip, parsed.settings, true);
    trip.draftExpiresAt = new Date(Date.now() + INVITATION_TTL_MS);
    markGenerationPending(trip, 'preliminary');
    await trip.save();

    // The status moves from Draft to Planning/Confirmed/Completed inside the job,
    // only after the itinerary has been generated and saved.
    startGenerationJob(trip._id, { mode: 'preliminary', isDraftFinalization: true });
    const invitations = (await Invitation.find({ tripId: trip._id }).sort({ createdAt: 1 })).map(serializeInvitation);
    return res.status(202).json({ trip: serializeTrip(trip, req.user._id), invitations, itineraryWarning: '' });
  } catch (error) {
    return next(error);
  }
}

async function retryTripGeneration(req, res, next) {
  try {
    const { tripId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(tripId)) return res.status(400).json({ message: 'Invalid trip ID.' });
    if (!ensureDbConnected(res)) return undefined;
    const trip = await Trip.findById(tripId);
    if (!trip) return res.status(404).json({ message: 'Trip not found.' });
    if (trip.createdBy.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Only the trip organizer can retry itinerary generation.' });
    }
    if (!ensureTripNotCompleted(trip, res)) return undefined;
    await reconcileGeneration(trip);
    if (generationIsLive(trip)) {
      return res.status(202).json({ trip: serializeTrip(trip, req.user._id) });
    }
    if (trip.itinerary?.length) {
      return res.status(200).json({ trip: serializeTrip(trip, req.user._id) });
    }
    const isRealDraft = trip.status === 'Draft' && !isStuckFinalizedDraft(trip);
    if (isRealDraft && trip.generation?.status !== 'failed') {
      return res.status(409).json({ message: 'Finish creating this draft to generate its itinerary.' });
    }
    markGenerationPending(trip, 'preliminary');
    if (isRealDraft) trip.draftExpiresAt = new Date(Date.now() + INVITATION_TTL_MS);
    await trip.save();
    startGenerationJob(trip._id, {
      mode: 'preliminary',
      organizer: req.user,
      sendInvitations: true,
      isDraftFinalization: isRealDraft,
    });
    return res.status(202).json({ trip: serializeTrip(trip, req.user._id) });
  } catch (error) {
    return next(error);
  }
}

async function deleteTripDraft(req, res, next) {
  try {
    if (!ensureDbConnected(res)) return undefined;
    const trip = await getOwnedDraft(req, res);
    if (!trip) return undefined;
    const acceptedInvitation = await Invitation.exists({ tripId: trip._id, status: 'Accepted' });
    if (acceptedInvitation) {
      return res.status(409).json({ message: 'A friend has accepted an invitation. Finish creating the trip instead of canceling it.' });
    }
    await Invitation.deleteMany({ tripId: trip._id });
    await Trip.deleteOne({ _id: trip._id });
    return res.status(200).json({ message: 'Trip draft and pending invitations removed.' });
  } catch (error) {
    return next(error);
  }
}

async function deleteTrip(req, res, next) {
  try {
    const { tripId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(tripId)) {
      return res.status(400).json({ message: 'Invalid trip ID.' });
    }
    if (!ensureDbConnected(res)) return undefined;

    const trip = await Trip.findById(tripId);
    if (!trip) {
      return res.status(404).json({ message: 'Trip not found.' });
    }
    if (trip.createdBy.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Only the trip organizer can permanently delete this trip.' });
    }

    await Invitation.deleteMany({ tripId: trip._id });
    await Trip.deleteOne({ _id: trip._id });
    return res.status(200).json({ message: 'Trip permanently deleted.', tripId: trip._id.toString() });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/v1/trips
 * Lists trips owned by req.user, newest first.
 */
async function getTrips(req, res, next) {
  try {
    if (!ensureDbConnected(res)) return undefined;

    const membership = {
      $or: [
        { createdBy: req.user._id },
        { 'members.userId': req.user._id },
        { 'members.id': req.user._id.toString() },
      ],
    };
    const includeDrafts = req.query?.includeDrafts === 'true';
    // Wizard drafts (still being filled in) stay hidden. Everything the user already submitted is shown:
    //  - drafts whose finalization is generating/failed (organizer only, so they can retry), and
    //  - trips left in Draft by the old status bug (generated itinerary, no draft expiry), so they heal.
    const draftVisibility = [
      { status: 'Draft', draftExpiresAt: null, 'itinerary.0': { $exists: true } },
      { status: 'Draft', createdBy: req.user._id, 'generation.status': { $in: ['pending', 'running', 'failed'] } },
      { status: 'Draft', createdBy: req.user._id, duplicatedFrom: { $ne: null } },
    ];
    if (includeDrafts) draftVisibility.push({ status: 'Draft', createdBy: req.user._id });
    const visibility = { $or: [{ status: { $ne: 'Draft' } }, ...draftVisibility] };

    const trips = await Trip.find({ $and: [membership, visibility] }).sort({ createdAt: -1 });
    await Promise.all(trips.map(async (trip) => {
      await reconcileGeneration(trip);
      await syncTripDateStatus(trip);
    }));
    return res.status(200).json({ trips: trips.map((trip) => serializeTrip(trip, req.user._id)) });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/v1/trips/:id
 * Fetches a single trip that req.user owns or has joined.
 */
async function getTripById(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid trip ID.' });
    }

    if (!ensureDbConnected(res)) return undefined;

    const trip = await Trip.findById(id);
    if (!trip) {
      return res.status(404).json({ message: 'Trip not found.' });
    }

    const isOrganizer = trip.createdBy.toString() === req.user._id.toString();
    const isMember = trip.members.some(
      (member) => member.userId?.toString() === req.user._id.toString() || member.id === req.user._id.toString()
    );
    if (!isOrganizer && !isMember) {
      return res.status(403).json({ message: 'You do not have permission to access this trip.' });
    }

    await reconcileGeneration(trip);
    await syncTripDateStatus(trip);

    const invitations = isOrganizer
      ? (await Invitation.find({ tripId: trip._id }).sort({ createdAt: 1 })).map(serializeInvitation)
      : [];
    return res.status(200).json({ trip: serializeTrip(trip, req.user._id), invitations });
  } catch (error) {
    return next(error);
  }
}

async function getTripPreferences(req, res, next) {
  try {
    const { tripId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(tripId)) {
      return res.status(400).json({ message: 'Invalid trip ID.' });
    }
    if (!ensureDbConnected(res)) return undefined;

    const trip = await Trip.findById(tripId);
    if (!trip) return res.status(404).json({ message: 'Trip not found.' });
    const isMember = trip.members.some(
      (member) => member.userId?.toString() === req.user._id.toString() || member.id === req.user._id.toString()
    );
    if (!isMember) {
      return res.status(403).json({ message: 'Only trip members can view group preferences.' });
    }
    return res.status(200).json({ preferences: buildGroupPreferences(trip) });
  } catch (error) {
    return next(error);
  }
}

async function updateTripDetails(req, res, next) {
  try {
    const { tripId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(tripId)) {
      return res.status(400).json({ message: 'Invalid trip ID.' });
    }
    if (!ensureDbConnected(res)) return undefined;

    const trip = await Trip.findById(tripId);
    if (!trip) return res.status(404).json({ message: 'Trip not found.' });
    if (trip.createdBy.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Only the trip organizer can edit trip details.' });
    }
    if (!ensureTripNotCompleted(trip, res)) return undefined;

    if (typeof req.body?.expectedUpdatedAt === 'string' && req.body.expectedUpdatedAt.trim()) {
      const currentUpdatedAt = trip.updatedAt ? new Date(trip.updatedAt).toISOString() : '';
      if (currentUpdatedAt && req.body.expectedUpdatedAt.trim() !== currentUpdatedAt) {
        return res.status(409).json({ message: 'This trip was updated elsewhere. Reload the latest trip before saving your changes.' });
      }
    }

    const parsed = parseCoreTripDetails(req.body || {}, trip);
    if (parsed.error) return res.status(400).json({ message: parsed.error });
    const nextDetails = parsed.details;

    const acceptedCount = Math.max(1, (trip.members || []).length);
    if (nextDetails.expectedMembers < acceptedCount) {
      return res.status(400).json({
        message: `Number of travellers cannot be less than the ${acceptedCount} accepted trip member${acceptedCount === 1 ? '' : 's'}.`,
      });
    }

    const creatorMember = (trip.members || []).find(
      (member) => member.userId?.toString() === trip.createdBy.toString() || member.id === trip.createdBy.toString()
    );
    const previousBudget = Number(trip.budgetPerPerson ?? creatorMember?.budget ?? 0);
    const destinationChanged = trip.destination !== nextDetails.destination;
    const budgetChanged = previousBudget !== nextDetails.budgetPerPerson;
    const itineraryAffectingChanged = destinationChanged ||
      trip.startingLocation !== nextDetails.startingLocation ||
      trip.startDate !== nextDetails.startDate ||
      trip.endDate !== nextDetails.endDate ||
      budgetChanged;
    const anyChanged = itineraryAffectingChanged ||
      trip.name !== nextDetails.name ||
      (trip.description || '') !== nextDetails.description ||
      Number(trip.expectedMembers || 1) !== nextDetails.expectedMembers;

    const shouldRegenerate = req.body?.regenerate === true;
    const reopenFinalized = req.body?.reopenFinalized === true;

    if (!anyChanged && !shouldRegenerate) {
      const invitations = (await Invitation.find({ tripId: trip._id }).sort({ createdAt: 1 })).map(serializeInvitation);
      return res.status(200).json({
        trip: serializeTrip(trip, req.user._id),
        invitations,
        itineraryAffectingChanged: false,
        regenerated: false,
      });
    }

    if (trip.itineraryMeta?.status === 'Finalized' && (itineraryAffectingChanged || shouldRegenerate) && !reopenFinalized) {
      return res.status(409).json({
        message: 'This itinerary is finalized. Confirm reopening it to apply itinerary changes while preserving the finalized version.',
      });
    }

    const hasItinerary = Array.isArray(trip.itinerary) && trip.itinerary.length > 0;
    if (trip.itineraryMeta?.status === 'Finalized' && (itineraryAffectingChanged || shouldRegenerate) && reopenFinalized) {
      reopenFinalizedItinerary(trip, 'Reopened from finalized itinerary for trip detail updates');
    }

    const previousStartDate = trip.startDate;
    const previousEndDate = trip.endDate;
    applyTripSettings(trip, nextDetails, false);
    const datesChanged = previousStartDate !== nextDetails.startDate || previousEndDate !== nextDetails.endDate;
    trip.budgetPerPerson = nextDetails.budgetPerPerson;
    if (budgetChanged && creatorMember && creatorMember.preferencesSubmitted) {
      creatorMember.budget = nextDetails.budgetPerPerson;
      creatorMember.preferencesSubmittedAt = new Date();
    }
    const updatedAtStamp = new Date();
    trip.detailsUpdatedAt = updatedAtStamp;

    if (hasItinerary && itineraryAffectingChanged && !shouldRegenerate) {
      trip.itineraryMeta.approvedBy = [];
      trip.itineraryMeta.modifiedAt = updatedAtStamp;
      trip.itineraryMeta.needsRegeneration = true;
      trip.itineraryMeta.staleReason = destinationChanged
        ? 'Destination changed'
        : budgetChanged
          ? 'Trip budget updated'
          : 'Trip dates or starting location updated';
      if (trip.members.length > 1) {
        appendTripNotifications(trip, {
          actorUserId: req.user._id,
          actorName: req.user.name,
          type: 'trip_updated',
          title: 'Trip details updated',
          message: `${req.user.name} updated trip details (${trip.itineraryMeta.staleReason.toLowerCase()}). Previous approvals were cleared and the itinerary needs regeneration.`,
          version: Number(trip.itineraryMeta?.version) || 0,
          dedupePrefix: `trip-updated-${updatedAtStamp.getTime()}`,
          sendEmail: false,
        });
      }
    }

    await trip.save();

    let regenerated = false;
    let itineraryWarning = '';
    let resultTrip = trip;
    if (shouldRegenerate) {
      try {
        const mode = trip.members.length > 1 ? 'group' : 'preliminary';
        const generated = await generateAndSaveItinerary(trip, {
          mode,
          preserveCurrentVersion: true,
          reopenFinalized,
          actorUserId: req.user._id,
          actorName: req.user.name,
        });
        resultTrip = generated.trip;
        regenerated = true;
      } catch (error) {
        const reloaded = await Trip.findById(trip._id);
        if (reloaded) resultTrip = reloaded;
        itineraryWarning = error.message || 'Trip details were saved, but itinerary regeneration failed. You can retry from the itinerary tab.';
      }
    }

    if (destinationChanged || datesChanged) {
      try {
        await applyWeatherAndPacking(resultTrip, { enrich: false });
        if (typeof resultTrip.save === 'function') await resultTrip.save();
      } catch (weatherError) {
        console.warn(`[Packing] Packing refresh after trip edit failed: ${weatherError.message}`);
      }
    }

    const invitations = (await Invitation.find({ tripId: resultTrip._id }).sort({ createdAt: 1 })).map(serializeInvitation);
    return res.status(200).json({
      trip: serializeTrip(resultTrip, req.user._id),
      invitations,
      itineraryAffectingChanged,
      regenerated,
      itineraryWarning,
    });
  } catch (error) {
    if (error.name === 'VersionError') {
      return res.status(409).json({ message: 'This trip was updated concurrently. Reload the latest trip and try again.' });
    }
    return next(error);
  }
}

async function saveTripPreferences(req, res, next) {
  try {
    const { tripId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(tripId)) {
      return res.status(400).json({ message: 'Invalid trip ID.' });
    }

    const rawBudget = req.body?.budget;
    const budget = Number(rawBudget);
    if (
      rawBudget === '' ||
      rawBudget === null ||
      rawBudget === undefined ||
      !Number.isSafeInteger(budget) ||
      budget <= 0 ||
      budget > MAX_BUDGET
    ) {
      return res.status(400).json({ message: 'Enter a whole-rupee budget greater than zero (up to ₹10,00,000).' });
    }

    const rawVibeInput = req.body?.vibes !== undefined ? req.body.vibes : req.body?.vibe;
    const parsedVibe = normalizeVibeSelection(rawVibeInput, { presetsOnly: false });
    if (parsedVibe.error) {
      return res.status(400).json({ message: parsedVibe.error });
    }
    const vibe = parsedVibe.value;
    const parsedInterests = normalizePreferenceList(req.body?.interests, {
      label: 'travel interest',
      min: 1,
      max: MAX_INTERESTS,
    });
    if (parsedInterests.error) return res.status(400).json({ message: parsedInterests.error });

    const parsedFood = normalizePreferenceList(req.body?.foodPreferences, { label: 'food preference' });
    if (parsedFood.error) return res.status(400).json({ message: parsedFood.error });

    const parsedAccommodation = normalizePreferenceList(req.body?.accommodationPreferences, { label: 'accommodation preference' });
    if (parsedAccommodation.error) return res.status(400).json({ message: parsedAccommodation.error });

    const parsedActivities = normalizePreferenceList(req.body?.activityPreferences, { label: 'activity preference' });
    if (parsedActivities.error) return res.status(400).json({ message: parsedActivities.error });

    if (!ensureDbConnected(res)) return undefined;

    const existingTrip = await Trip.findById(tripId);
    if (!existingTrip) return res.status(404).json({ message: 'Trip not found.' });

    const existingMember = existingTrip.members.find(
      (member) => member.userId?.toString() === req.user._id.toString() || member.id === req.user._id.toString()
    );
    if (!existingMember) {
      return res.status(403).json({ message: 'Only trip members can submit or update preferences.' });
    }
    if (!ensureTripNotCompleted(existingTrip, res)) return undefined;

    if (typeof req.body?.expectedUpdatedAt === 'string' && req.body.expectedUpdatedAt.trim()) {
      const currentUpdatedAt = existingTrip.updatedAt ? new Date(existingTrip.updatedAt).toISOString() : '';
      if (currentUpdatedAt && req.body.expectedUpdatedAt.trim() !== currentUpdatedAt) {
        return res.status(409).json({ message: 'The trip changed while you were editing. Reload and try again.' });
      }
    }

    const prefsChanged = !existingMember.preferencesSubmitted ||
      Number(existingMember.budget) !== budget ||
      (existingMember.vibe || '') !== vibe ||
      JSON.stringify(existingMember.interests || []) !== JSON.stringify(parsedInterests.values) ||
      JSON.stringify(existingMember.foodPreferences || []) !== JSON.stringify(parsedFood.values) ||
      JSON.stringify(existingMember.accommodationPreferences || []) !== JSON.stringify(parsedAccommodation.values) ||
      JSON.stringify(existingMember.activityPreferences || []) !== JSON.stringify(parsedActivities.values);

    const submittedAt = new Date();
    const setFields = {
      'members.$.userId': req.user._id,
      'members.$.id': req.user._id.toString(),
      'members.$.budget': budget,
      'members.$.vibe': vibe,
      'members.$.interests': parsedInterests.values,
      'members.$.foodPreferences': parsedFood.values,
      'members.$.accommodationPreferences': parsedAccommodation.values,
      'members.$.activityPreferences': parsedActivities.values,
      'members.$.preferencesSubmitted': true,
      'members.$.preferencesSubmittedAt': submittedAt,
    };
    if (prefsChanged && existingTrip.itinerary?.length > 0 && existingTrip.itineraryMeta?.status !== 'Finalized') {
      setFields['itineraryMeta.needsRegeneration'] = true;
      setFields['itineraryMeta.staleReason'] = 'Member preferences updated';
    }

    const trip = await Trip.findOneAndUpdate(
      {
        _id: tripId,
        members: {
          $elemMatch: {
            $or: [
              { userId: req.user._id },
              { id: req.user._id.toString() },
            ],
          },
        },
      },
      { $set: setFields },
      { new: true, runValidators: true }
    );
    if (!trip) {
      return res.status(403).json({ message: 'Only trip members can submit or update preferences.' });
    }
    if (prefsChanged && Array.isArray(trip.packingList)) {
      try {
        await applyWeatherAndPacking(trip, { enrich: false, reuseExistingWeather: true });
        if (typeof trip.save === 'function') await trip.save();
      } catch (packingError) {
        console.warn(`[Packing] Preference packing sync failed: ${packingError.message}`);
      }
    }
    return res.status(200).json({
      trip: serializeTrip(trip, req.user._id),
      preferences: buildGroupPreferences(trip),
    });
  } catch (error) {
    return next(error);
  }
}

async function markTripNotificationsRead(req, res, next) {
  try {
    const { tripId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(tripId)) {
      return res.status(400).json({ message: 'Invalid trip ID.' });
    }
    if (!ensureDbConnected(res)) return undefined;

    const trip = await Trip.findById(tripId);
    if (!trip) return res.status(404).json({ message: 'Trip not found.' });

    const isMember = trip.members.some(
      (member) => member.userId?.toString() === req.user._id.toString() || member.id === req.user._id.toString()
    );
    if (!isMember) {
      return res.status(403).json({ message: 'Only trip members can manage notifications.' });
    }

    const targetId = typeof req.body?.notificationId === 'string' ? req.body.notificationId.trim() : '';
    const userIdStr = req.user._id.toString();
    const now = new Date();
    let changed = false;
    for (const entry of trip.notifications || []) {
      if (entry.recipientUserId?.toString() !== userIdStr) continue;
      if (targetId && entry.id !== targetId) continue;
      if (!entry.readAt) {
        entry.readAt = now;
        changed = true;
      }
    }
    if (changed) await trip.save();
    return res.status(200).json({ trip: serializeTrip(trip, req.user._id) });
  } catch (error) {
    return next(error);
  }
}

// <<<<<<< HEAD
// function addDaysToIsoDate(isoDate, days) {
//   const [year, month, day] = isoDate.split('-').map(Number);
//   const date = new Date(Date.UTC(year, month - 1, day + days));
//   return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
// }

// function getInclusiveTripDays(startDate, endDate) {
//   if (!DATE_REGEX.test(startDate || '') || !DATE_REGEX.test(endDate || '')) return 1;
//   const [sy, sm, sd] = startDate.split('-').map(Number);
//   const [ey, em, ed] = endDate.split('-').map(Number);
//   const start = Date.UTC(sy, sm - 1, sd);
//   const end = Date.UTC(ey, em - 1, ed);
//   return Math.max(1, Math.round((end - start) / (1000 * 60 * 60 * 24)) + 1);
// }

// /**
//  * POST /api/v1/trips/:tripId/archive
//  * Manually marks a trip as Completed / Archived (organizer only).
//  */
// async function archiveTrip(req, res, next) {
//   try {
//     const { tripId } = req.params;
//     if (!mongoose.Types.ObjectId.isValid(tripId)) {
//       return res.status(400).json({ message: 'Invalid trip ID.' });
//     }
//     if (!ensureDbConnected(res)) return undefined;

//     const trip = await Trip.findById(tripId);
//     if (!trip) return res.status(404).json({ message: 'Trip not found.' });
//     if (trip.createdBy.toString() !== req.user._id.toString()) {
//       return res.status(403).json({ message: 'Only the trip organizer can archive this trip.' });
//     }
//     if (trip.status === 'Draft' && !isStuckFinalizedDraft(trip)) {
//       return res.status(409).json({ message: 'Draft trips cannot be archived. Launch or delete the draft instead.' });
//     }

//     if (trip.status === 'Completed' && trip.archivedManually && trip.completedAt) {
//       return res.status(200).json({ trip: serializeTrip(trip, req.user._id), alreadyArchived: true });
//     }

//     trip.status = 'Completed';
//     trip.archivedManually = true;
//     trip.completedAt = trip.completedAt || new Date();
//     trip.draftExpiresAt = null;
//     await trip.save();

//     return res.status(200).json({ trip: serializeTrip(trip, req.user._id), alreadyArchived: false });
//   } catch (error) {
//     return next(error);
//   }
// }

// /**
//  * POST /api/v1/trips/:tripId/duplicate
//  * Creates a brand-new Draft trip reusing destination, user preferences, and relevant itinerary.
//  * Never copies expenses, old members, or invitations.
//  */
// async function duplicateTrip(req, res, next) {
//   try {
//     const { tripId } = req.params;
//     if (!mongoose.Types.ObjectId.isValid(tripId)) {
//       return res.status(400).json({ message: 'Invalid trip ID.' });
//     }
//     if (!ensureDbConnected(res)) return undefined;

//     const source = await Trip.findById(tripId);
//     if (!source) return res.status(404).json({ message: 'Trip not found.' });
//     if (!isTripMember(source, req.user._id)) {
//       return res.status(403).json({ message: 'Only trip members can duplicate this trip.' });
//     }

//     const originalDuration = getInclusiveTripDays(source.startDate, source.endDate);
//     const rawStartDate = typeof req.body?.startDate === 'string' ? req.body.startDate.trim() : '';
//     const rawEndDate = typeof req.body?.endDate === 'string' ? req.body.endDate.trim() : '';
//     const startDate = rawStartDate || utcTodayIsoDate();
//     const endDate = rawEndDate || addDaysToIsoDate(startDate, originalDuration - 1);

//     const dateError = validateTripDateRange(startDate, endDate);
//     if (dateError) {
//       return res.status(400).json({ message: dateError });
//     }

//     const rawName = typeof req.body?.name === 'string' ? req.body.name.replace(/\s+/g, ' ').trim() : '';
//     const defaultName = `${source.name} (Copy)`.slice(0, MAX_TEXT_LENGTH);
//     const name = rawName ? rawName.slice(0, MAX_TEXT_LENGTH) : defaultName;

//     const sourceMember = (source.members || []).find(
//       (member) => member.userId?.toString() === req.user._id.toString() || member.id === req.user._id.toString()
//     );
//     const userBudget = Number.isInteger(sourceMember?.budget) && sourceMember.budget > 0
//       ? sourceMember.budget
//       : (Number.isInteger(source.budgetPerPerson) && source.budgetPerPerson > 0 ? source.budgetPerPerson : undefined);
//     const userVibe = sourceMember?.vibe || source.vibe || '';
//     const userInterests = Array.isArray(sourceMember?.interests) && sourceMember.interests.length > 0
//       ? [...sourceMember.interests]
//       : (Array.isArray(source.interests) ? [...source.interests] : []);
//     const userFood = Array.isArray(sourceMember?.foodPreferences) ? [...sourceMember.foodPreferences] : [];
//     const userStay = Array.isArray(sourceMember?.accommodationPreferences) ? [...sourceMember.accommodationPreferences] : [];
//     const userActivity = Array.isArray(sourceMember?.activityPreferences) ? [...sourceMember.activityPreferences] : [];
//     const hasPrefs = Boolean(userBudget && userVibe && userInterests.length > 0);

//     const organizerMember = {
//       id: req.user._id.toString(),
//       userId: req.user._id,
//       name: req.user.name,
//       email: req.user.email,
//       role: 'Organizer',
//       avatarColor: req.user.avatarColor || '#087E83',
//       budget: hasPrefs ? userBudget : undefined,
//       vibe: userVibe,
//       interests: userInterests,
//       foodPreferences: userFood,
//       accommodationPreferences: userStay,
//       activityPreferences: userActivity,
//       preferencesSubmitted: hasPrefs,
//       preferencesSubmittedAt: hasPrefs ? new Date() : null,
//     };

//     const newDuration = getInclusiveTripDays(startDate, endDate);
//     const copiedItinerary = (source.itinerary || [])
//       .slice(0, newDuration)
//       .map((day, index) => {
//         const plainDay = typeof day.toObject === 'function' ? day.toObject() : { ...day };
//         return {
//           ...plainDay,
//           day: index + 1,
//           date: addDaysToIsoDate(startDate, index),
//         };
//       });

//     const newTrip = await Trip.create({
//       createdBy: req.user._id,
//       name,
//       description: source.description || '',
//       destination: source.destination,
//       startingLocation: source.startingLocation || '',
//       startDate,
//       endDate,
//       expectedMembers: Math.max(1, source.expectedMembers || 1),
//       invitedEmails: [],
//       status: 'Draft',
//       archivedManually: false,
//       completedAt: null,
//       duplicatedFrom: source._id,
//       draftExpiresAt: new Date(Date.now() + INVITATION_TTL_MS),
//       generation: { status: 'idle' },
//       budgetPerPerson: userBudget,
//       vibe: userVibe || undefined,
//       interests: userInterests,
//       coverImage: source.coverImage || '',
//       centerCoords: Array.isArray(source.centerCoords) ? [...source.centerCoords] : [],
//       centerDestination: source.centerDestination || '',
//       members: [organizerMember],
//       itinerary: copiedItinerary,
//       itineraryMeta: {
//         status: 'Preliminary',
//         generatedAt: copiedItinerary.length > 0 ? new Date() : null,
//         preferenceMemberIds: hasPrefs ? [req.user._id.toString()] : [],
//         preferenceMemberNames: hasPrefs ? [req.user.name] : [],
//         preferenceMemberCount: hasPrefs ? 1 : 0,
//         groupSize: 1,
//         perPersonBudget: hasPrefs ? userBudget : 0,
//         totalBudget: hasPrefs ? userBudget : 0,
//         version: copiedItinerary.length > 0 ? 1 : 0,
//         modifiedAt: null,
//         needsRegeneration: false,
//         staleReason: '',
//         voteCount: 0,
//         approvedBy: [],
//       },
//       itineraryVersions: [],
//       notifications: [],
//       votingPlaces: [],
//       expenses: [],
//       packingList: [],
//     });

//     return res.status(201).json({
//       trip: serializeTrip(newTrip, req.user._id),
//       sourceTripId: source._id.toString(),
//     });
// =======
// async function findTripForExpense(req, res) {
//   if (!mongoose.Types.ObjectId.isValid(req.params.tripId)) {
//     res.status(400).json({ message: 'Invalid trip ID.' });
//     return null;
//   }
//   const trip = await Trip.findById(req.params.tripId);
//   if (!trip) {
//     res.status(404).json({ message: 'Trip not found.' });
//     return null;
//   }
//   const currentUserId = req.user._id.toString();
//   const isMember = trip.members.some((member) =>
//     member.userId?.toString() === currentUserId || member.id === currentUserId
//   );
//   if (!isMember) {
//     res.status(403).json({ message: 'Only trip members can manage expenses.' });
//     return null;
//   }
//   return trip;
// }

// function validateExpensePayload(payload, trip) {
//   const title = typeof payload?.title === 'string' ? payload.title.trim() : '';
//   const category = typeof payload?.category === 'string' ? payload.category.trim() : 'Other';
//   const amount = Number(payload?.amount);
//   const paidById = typeof payload?.paidById === 'string' ? payload.paidById.trim() : '';
//   const splitAmongIds = Array.isArray(payload?.splitAmongIds)
//     ? [...new Set(payload.splitAmongIds.map((id) => String(id)))]
//     : [];
//   const date = typeof payload?.date === 'string' ? payload.date.trim() : '';

//   if (!title || title.length > 160) return 'Enter an expense description up to 160 characters.';
//   if (!category || category.length > 80) return 'Enter a valid expense category.';
//   if (!Number.isSafeInteger(amount) || amount <= 0 || amount > 1000000) {
//     return 'Enter a whole-rupee amount greater than zero (up to ₹10,00,000).';
//   }
//   const memberIds = new Set(trip.members.map((member) => member.id));
//   if (!paidById || !memberIds.has(paidById)) return 'Select a valid trip member who paid.';
//   if (!splitAmongIds.length || splitAmongIds.some((id) => !memberIds.has(id))) {
//     return 'Select at least one valid trip member to split this expense with.';
//   }
//   if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return 'Enter a valid expense date.';
//   return '';
// }

// async function addTripExpense(req, res, next) {
//   try {
//     if (!ensureDbConnected(res)) return undefined;
//     const trip = await findTripForExpense(req, res);
//     if (!trip) return undefined;
//     const validationError = validateExpensePayload(req.body, trip);
//     if (validationError) return res.status(400).json({ message: validationError });

//     const expense = {
//       id: `exp-${crypto.randomUUID()}`,
//       title: req.body.title.trim(),
//       category: req.body.category.trim() || 'Other',
//       amount: Number(req.body.amount),
//       paidById: req.body.paidById.trim(),
//       splitAmongIds: [...new Set(req.body.splitAmongIds.map((id) => String(id)))],
//       date: typeof req.body.date === 'string' ? req.body.date.trim() : '',
//     };
//     trip.expenses.unshift(expense);
//     await trip.save();
//     return res.status(201).json({ trip: serializeTrip(trip, req.user._id), expense });
//   } catch (error) {
//     return next(error);
//   }
// }

// async function updateTripExpense(req, res, next) {
//   try {
//     if (!ensureDbConnected(res)) return undefined;
//     const trip = await findTripForExpense(req, res);
//     if (!trip) return undefined;
//     const expenseIndex = trip.expenses.findIndex((expense) => expense.id === req.params.expenseId);
//     if (expenseIndex < 0) return res.status(404).json({ message: 'Expense not found.' });

//     const existingExpense = trip.expenses[expenseIndex].toObject
//       ? trip.expenses[expenseIndex].toObject()
//       : trip.expenses[expenseIndex];
//     const mergedPayload = { ...existingExpense, ...req.body };
//     const validationError = validateExpensePayload(mergedPayload, trip);
//     if (validationError) return res.status(400).json({ message: validationError });
//     const existing = trip.expenses[expenseIndex];
//     existing.title = mergedPayload.title.trim();
//     existing.category = mergedPayload.category.trim() || 'Other';
//     existing.amount = Number(mergedPayload.amount);
//     existing.paidById = mergedPayload.paidById.trim();
//     existing.splitAmongIds = [...new Set(mergedPayload.splitAmongIds.map((id) => String(id)))];
//     existing.date = typeof mergedPayload.date === 'string' ? mergedPayload.date.trim() : '';
//     await trip.save();
//     return res.status(200).json({ trip: serializeTrip(trip, req.user._id), expense: existing });
//   } catch (error) {
//     return next(error);
//   }
// }

// async function deleteTripExpense(req, res, next) {
//   try {
//     if (!ensureDbConnected(res)) return undefined;
//     const trip = await findTripForExpense(req, res);
//     if (!trip) return undefined;
//     const expenseIndex = trip.expenses.findIndex((expense) => expense.id === req.params.expenseId);
//     if (expenseIndex < 0) return res.status(404).json({ message: 'Expense not found.' });
//     trip.expenses.splice(expenseIndex, 1);
//     await trip.save();
//     return res.status(200).json({ trip: serializeTrip(trip, req.user._id) });
// >>>>>>> origin/wanderly-ui-redesign
//   } catch (error) {
//     return next(error);
//   }
// }
function addDaysToIsoDate(isoDate, days) {
  const [year, month, day] = isoDate.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));

  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
}

function getInclusiveTripDays(startDate, endDate) {
  if (
    !DATE_REGEX.test(startDate || '') ||
    !DATE_REGEX.test(endDate || '')
  ) {
    return 1;
  }

  const [sy, sm, sd] = startDate.split('-').map(Number);
  const [ey, em, ed] = endDate.split('-').map(Number);

  const start = Date.UTC(sy, sm - 1, sd);
  const end = Date.UTC(ey, em - 1, ed);

  return Math.max(
    1,
    Math.round((end - start) / (1000 * 60 * 60 * 24)) + 1
  );
}

/**
 * POST /api/v1/trips/:tripId/archive
 * Manually marks a trip as Completed / Archived (organizer only).
 */
async function archiveTrip(req, res, next) {
  try {
    const { tripId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(tripId)) {
      return res.status(400).json({ message: 'Invalid trip ID.' });
    }

    if (!ensureDbConnected(res)) return undefined;

    const trip = await Trip.findById(tripId);

    if (!trip) {
      return res.status(404).json({ message: 'Trip not found.' });
    }

    if (trip.createdBy.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        message: 'Only the trip organizer can archive this trip.',
      });
    }

    if (trip.status === 'Draft' && !isStuckFinalizedDraft(trip)) {
      return res.status(409).json({
        message: 'Draft trips cannot be archived. Launch or delete the draft instead.',
      });
    }

    if (
      trip.status === 'Completed' &&
      trip.archivedManually &&
      trip.completedAt
    ) {
      return res.status(200).json({
        trip: serializeTrip(trip, req.user._id),
        alreadyArchived: true,
      });
    }

    trip.status = 'Completed';
    trip.archivedManually = true;
    trip.completedAt = trip.completedAt || new Date();
    trip.draftExpiresAt = null;

    await trip.save();

    return res.status(200).json({
      trip: serializeTrip(trip, req.user._id),
      alreadyArchived: false,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/v1/trips/:tripId/duplicate
 * Creates a brand-new Draft trip reusing destination,
 * user preferences, and relevant itinerary.
 * Never copies expenses, old members, or invitations.
 */
async function duplicateTrip(req, res, next) {
  try {
    const { tripId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(tripId)) {
      return res.status(400).json({ message: 'Invalid trip ID.' });
    }

    if (!ensureDbConnected(res)) return undefined;

    const source = await Trip.findById(tripId);

    if (!source) {
      return res.status(404).json({ message: 'Trip not found.' });
    }

    if (!isTripMember(source, req.user._id)) {
      return res.status(403).json({
        message: 'Only trip members can duplicate this trip.',
      });
    }

    const originalDuration = getInclusiveTripDays(
      source.startDate,
      source.endDate
    );

    const rawStartDate =
      typeof req.body?.startDate === 'string'
        ? req.body.startDate.trim()
        : '';

    const rawEndDate =
      typeof req.body?.endDate === 'string'
        ? req.body.endDate.trim()
        : '';

    const startDate = rawStartDate || utcTodayIsoDate();

    const endDate =
      rawEndDate ||
      addDaysToIsoDate(startDate, originalDuration - 1);

    const dateError = validateTripDateRange(startDate, endDate);

    if (dateError) {
      return res.status(400).json({ message: dateError });
    }

    const rawName =
      typeof req.body?.name === 'string'
        ? req.body.name.replace(/\s+/g, ' ').trim()
        : '';

    const defaultName = `${source.name} (Copy)`.slice(
      0,
      MAX_TEXT_LENGTH
    );

    const name = rawName
      ? rawName.slice(0, MAX_TEXT_LENGTH)
      : defaultName;

    const sourceMember = (source.members || []).find(
      (member) =>
        member.userId?.toString() === req.user._id.toString() ||
        member.id === req.user._id.toString()
    );

    const userBudget =
      Number.isInteger(sourceMember?.budget) &&
      sourceMember.budget > 0
        ? sourceMember.budget
        : Number.isInteger(source.budgetPerPerson) &&
            source.budgetPerPerson > 0
          ? source.budgetPerPerson
          : undefined;

    const userVibe = sourceMember?.vibe || source.vibe || '';

    const userInterests =
      Array.isArray(sourceMember?.interests) &&
      sourceMember.interests.length > 0
        ? [...sourceMember.interests]
        : Array.isArray(source.interests)
          ? [...source.interests]
          : [];

    const userFood = Array.isArray(sourceMember?.foodPreferences)
      ? [...sourceMember.foodPreferences]
      : [];

    const userStay = Array.isArray(
      sourceMember?.accommodationPreferences
    )
      ? [...sourceMember.accommodationPreferences]
      : [];

    const userActivity = Array.isArray(
      sourceMember?.activityPreferences
    )
      ? [...sourceMember.activityPreferences]
      : [];

    const hasPrefs = Boolean(
      userBudget && userVibe && userInterests.length > 0
    );

    const organizerMember = {
      id: req.user._id.toString(),
      userId: req.user._id,
      name: req.user.name,
      email: req.user.email,
      role: 'Organizer',
      avatarColor: req.user.avatarColor || '#087E83',
      budget: hasPrefs ? userBudget : undefined,
      vibe: userVibe,
      interests: userInterests,
      foodPreferences: userFood,
      accommodationPreferences: userStay,
      activityPreferences: userActivity,
      preferencesSubmitted: hasPrefs,
      preferencesSubmittedAt: hasPrefs ? new Date() : null,
    };

    const newDuration = getInclusiveTripDays(startDate, endDate);

    const copiedItinerary = (source.itinerary || [])
      .slice(0, newDuration)
      .map((day, index) => {
        const plainDay =
          typeof day.toObject === 'function'
            ? day.toObject()
            : { ...day };

        return {
          ...plainDay,
          day: index + 1,
          date: addDaysToIsoDate(startDate, index),
        };
      });

    const newTrip = await Trip.create({
      createdBy: req.user._id,
      name,
      description: source.description || '',
      destination: source.destination,
      startingLocation: source.startingLocation || '',
      startDate,
      endDate,
      expectedMembers: Math.max(1, source.expectedMembers || 1),
      invitedEmails: [],
      status: 'Draft',
      archivedManually: false,
      completedAt: null,
      duplicatedFrom: source._id,
      draftExpiresAt: new Date(Date.now() + INVITATION_TTL_MS),
      generation: { status: 'idle' },
      budgetPerPerson: userBudget,
      vibe: userVibe || undefined,
      interests: userInterests,
      coverImage: source.coverImage || '',
      centerCoords: Array.isArray(source.centerCoords)
        ? [...source.centerCoords]
        : [],
      centerDestination: source.centerDestination || '',
      members: [organizerMember],
      itinerary: copiedItinerary,
      itineraryMeta: {
        status: 'Preliminary',
        generatedAt: copiedItinerary.length > 0 ? new Date() : null,
        preferenceMemberIds: hasPrefs
          ? [req.user._id.toString()]
          : [],
        preferenceMemberNames: hasPrefs
          ? [req.user.name]
          : [],
        preferenceMemberCount: hasPrefs ? 1 : 0,
        groupSize: 1,
        perPersonBudget: hasPrefs ? userBudget : 0,
        totalBudget: hasPrefs ? userBudget : 0,
        version: copiedItinerary.length > 0 ? 1 : 0,
        modifiedAt: null,
        needsRegeneration: false,
        staleReason: '',
        voteCount: 0,
        approvedBy: [],
      },
      itineraryVersions: [],
      notifications: [],
      votingPlaces: [],
      expenses: [],
      packingList: [],
    });

    return res.status(201).json({
      trip: serializeTrip(newTrip, req.user._id),
      sourceTripId: source._id.toString(),
    });
  } catch (error) {
    return next(error);
  }
}

// ==========================================
// TRIP EXPENSE MANAGEMENT
// ==========================================

async function findTripForExpense(req, res) {
  if (!mongoose.Types.ObjectId.isValid(req.params.tripId)) {
    res.status(400).json({ message: 'Invalid trip ID.' });
    return null;
  }

  const trip = await Trip.findById(req.params.tripId);

  if (!trip) {
    res.status(404).json({ message: 'Trip not found.' });
    return null;
  }

  const currentUserId = req.user._id.toString();

  const isMember = trip.members.some(
    (member) =>
      member.userId?.toString() === currentUserId ||
      member.id === currentUserId
  );

  if (!isMember) {
    res.status(403).json({
      message: 'Only trip members can manage expenses.',
    });
    return null;
  }

  return trip;
}

function validateExpensePayload(payload, trip) {
  const title =
    typeof payload?.title === 'string'
      ? payload.title.trim()
      : '';

  const category =
    typeof payload?.category === 'string'
      ? payload.category.trim()
      : 'Other';

  const amount = Number(payload?.amount);

  const paidById =
    typeof payload?.paidById === 'string'
      ? payload.paidById.trim()
      : '';

  const splitAmongIds = Array.isArray(payload?.splitAmongIds)
    ? [...new Set(payload.splitAmongIds.map((id) => String(id)))]
    : [];

  const date =
    typeof payload?.date === 'string'
      ? payload.date.trim()
      : '';

  if (!title || title.length > 160) {
    return 'Enter an expense description up to 160 characters.';
  }

  if (!category || category.length > 80) {
    return 'Enter a valid expense category.';
  }

  if (
    !Number.isSafeInteger(amount) ||
    amount <= 0 ||
    amount > 1000000
  ) {
    return 'Enter a whole-rupee amount greater than zero (up to ₹10,00,000).';
  }

  const memberIds = new Set(
    trip.members.map((member) => member.id)
  );

  if (!paidById || !memberIds.has(paidById)) {
    return 'Select a valid trip member who paid.';
  }

  if (
    !splitAmongIds.length ||
    splitAmongIds.some((id) => !memberIds.has(id))
  ) {
    return 'Select at least one valid trip member to split this expense with.';
  }

  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return 'Enter a valid expense date.';
  }

  return '';
}

// Add expense
async function addTripExpense(req, res, next) {
  try {
    if (!ensureDbConnected(res)) return undefined;

    const trip = await findTripForExpense(req, res);

    if (!trip) return undefined;

    const validationError = validateExpensePayload(
      req.body,
      trip
    );

    if (validationError) {
      return res.status(400).json({
        message: validationError,
      });
    }

    const expense = {
      id: `exp-${crypto.randomUUID()}`,
      title: req.body.title.trim(),
      category: req.body.category.trim() || 'Other',
      amount: Number(req.body.amount),
      paidById: req.body.paidById.trim(),
      splitAmongIds: [
        ...new Set(
          req.body.splitAmongIds.map((id) => String(id))
        ),
      ],
      date:
        typeof req.body.date === 'string'
          ? req.body.date.trim()
          : '',
    };

    trip.expenses.unshift(expense);

    await trip.save();

    return res.status(201).json({
      trip: serializeTrip(trip, req.user._id),
      expense,
    });
  } catch (error) {
    return next(error);
  }
}

// Update expense
async function updateTripExpense(req, res, next) {
  try {
    if (!ensureDbConnected(res)) return undefined;

    const trip = await findTripForExpense(req, res);

    if (!trip) return undefined;

    const expenseIndex = trip.expenses.findIndex(
      (expense) => expense.id === req.params.expenseId
    );

    if (expenseIndex < 0) {
      return res.status(404).json({
        message: 'Expense not found.',
      });
    }

    const existingExpense = trip.expenses[expenseIndex].toObject
      ? trip.expenses[expenseIndex].toObject()
      : trip.expenses[expenseIndex];

    const mergedPayload = {
      ...existingExpense,
      ...req.body,
    };

    const validationError = validateExpensePayload(
      mergedPayload,
      trip
    );

    if (validationError) {
      return res.status(400).json({
        message: validationError,
      });
    }

    const existing = trip.expenses[expenseIndex];

    existing.title = mergedPayload.title.trim();
    existing.category = mergedPayload.category.trim() || 'Other';
    existing.amount = Number(mergedPayload.amount);
    existing.paidById = mergedPayload.paidById.trim();

    existing.splitAmongIds = [
      ...new Set(
        mergedPayload.splitAmongIds.map((id) => String(id))
      ),
    ];

    existing.date =
      typeof mergedPayload.date === 'string'
        ? mergedPayload.date.trim()
        : '';

    await trip.save();

    return res.status(200).json({
      trip: serializeTrip(trip, req.user._id),
      expense: existing,
    });
  } catch (error) {
    return next(error);
  }
}

// Delete expense
async function deleteTripExpense(req, res, next) {
  try {
    if (!ensureDbConnected(res)) return undefined;

    const trip = await findTripForExpense(req, res);

    if (!trip) return undefined;

    const expenseIndex = trip.expenses.findIndex(
      (expense) => expense.id === req.params.expenseId
    );

    if (expenseIndex < 0) {
      return res.status(404).json({
        message: 'Expense not found.',
      });
    }

    trip.expenses.splice(expenseIndex, 1);

    await trip.save();

    return res.status(200).json({
      trip: serializeTrip(trip, req.user._id),
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  createTrip,
  createTripDraft,
  updateTripDraft,
  updateTripDetails,
  finalizeTripDraft,
  retryTripGeneration,
  deleteTripDraft,
  deleteTrip,
  getTrips,
  getTripById,
  getTripPreferences,
  saveTripPreferences,
  markTripNotificationsRead,

  // Archive and duplicate
  archiveTrip,
  duplicateTrip,

  // Expense management
  addTripExpense,
  updateTripExpense,
  deleteTripExpense,

  serializeTrip,
  watchClientDisconnect,

  _testOnly: {
    utcTodayIsoDate,
    validateTripDateRange,
    dateBasedTripStatus,
    syncTripDateStatus,
    isStuckFinalizedDraft,
    isTripCompleted,
    waitForGenerationJobs,
    runGenerationJob,
  },
};
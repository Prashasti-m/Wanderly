const mongoose = require('mongoose');
const Trip = require('../models/Trip');
const Invitation = require('../models/Invitation');
const { createAndSendInvitation, deliverInvitation, serializeInvitation, INVITATION_TTL_MS } = require('../services/invitationService');
const { generateAndSaveItinerary } = require('../services/itineraryService');

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const GMAIL_REGEX = /^[a-z0-9](?:[a-z0-9._%+-]*[a-z0-9])?@gmail\.com$/i;
const DEFAULT_COVER_IMAGE =
  'https://images.unsplash.com/photo-1476514525535-07fb3b4ae5f1?auto=format&fit=crop&w=1400&q=80';
const MAX_TEXT_LENGTH = 120;
const MAX_BUDGET = 1000000;
const MAX_INVITED_EMAILS = 30;
const MAX_INTERESTS = 20;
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
    coords: [35.0116, 135.7681],
  },
  {
    name: 'Amalfi Coast',
    country: 'Italy',
    image:
      'https://images.unsplash.com/photo-1533105079780-92b9be482077?auto=format&fit=crop&w=900&q=80',
    coords: [40.6333, 14.6029],
  },
  {
    name: 'Banff & Lake Louise',
    country: 'Canada',
    image:
      'https://images.unsplash.com/photo-1503614472-8c93d56e92ce?auto=format&fit=crop&w=900&q=80',
    coords: [51.1784, -115.5708],
  },
  {
    name: 'Bali Island',
    country: 'Indonesia',
    image:
      'https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=900&q=80',
    coords: [-8.4095, 115.1889],
  },
  {
    name: 'Lisbon & Sintra',
    country: 'Portugal',
    image:
      'https://images.unsplash.com/photo-1555881400-74d7acaacd8b?auto=format&fit=crop&w=900&q=80',
    coords: [38.7223, -9.1393],
  },
  {
    name: 'Queenstown',
    country: 'New Zealand',
    image:
      'https://images.unsplash.com/photo-1507699622108-4be3abd695ad?auto=format&fit=crop&w=900&q=80',
    coords: [-45.0312, 168.6626],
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

function serializeTrip(trip, currentUserId = null) {
  const result = trip.toJSON();
  result.members = (result.members || []).map((member, index) => {
    const submitted = hasSubmittedPreferences(trip.members[index], trip);
    return {
      ...member,
      budget: submitted ? member.budget : null,
      vibe: submitted ? member.vibe : '',
      interests: submitted ? member.interests || [] : [],
      preferencesSubmitted: submitted,
    };
  });
  result.votingPlaces = (result.votingPlaces || []).map((place, index) => {
    const votes = trip.votingPlaces[index]?.votes || [];
    return {
      ...place,
      userVote: currentUserId
        ? votes.find((entry) => entry.userId?.toString() === currentUserId.toString())?.vote || null
        : null,
    };
  });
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
    } = req.body || {};

    const trimmedName = typeof name === 'string' ? name.trim() : '';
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
    if (!isValidIsoDate(trimmedStartDate) || !isValidIsoDate(trimmedEndDate)) {
      return res.status(400).json({ message: 'Please provide valid start and end dates (YYYY-MM-DD).' });
    }
    if (trimmedEndDate < trimmedStartDate) {
      return res.status(400).json({ message: 'Ending date cannot be earlier than starting date.' });
    }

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

    const normalizedVibe = typeof vibe === 'string' && vibe.trim() ? vibe.trim() : 'Food and Culture';
    if (!TRAVEL_VIBES.includes(normalizedVibe)) {
      return res.status(400).json({ message: 'Choose a valid travel vibe.' });
    }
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
    const centerCoords = preset?.coords || [48.8566, 2.3522];
    const destShort = trimmedDestination.split(',')[0].trim();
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

    let trip = await Trip.create({
      createdBy: req.user._id,
      name: trimmedName,
      destination: trimmedDestination,
      startingLocation: trimmedStartingLocation,
      startDate: trimmedStartDate,
      endDate: trimmedEndDate,
      expectedMembers: parsedMembers,
      invitedEmails: normalizedEmails,
      status: isDraft ? 'Draft' : 'Planning',
      budgetPerPerson: isDraft ? undefined : parsedBudget,
      vibe: isDraft ? undefined : normalizedVibe,
      interests: isDraft ? [] : normalizedInterests,
      draftExpiresAt: isDraft ? new Date(Date.now() + INVITATION_TTL_MS) : null,
      coverImage: sanitizeCoverImageUrl(coverImage, preset?.image || DEFAULT_COVER_IMAGE),
      weatherSummary: 'Pleasant seasonal weather · 18°C – 24°C · Pack layers',
      centerCoords,
      members: [organizer],
      votingPlaces: [
        {
          id: `v-${nowSeed}-1`,
          name: `${destShort} Historic Walking & Food Tour`,
          category: 'Food & Culture',
          description: `Curated small-group tasting walk through ${destShort}'s iconic culinary quarters.`,
          estimatedCost: 4800,
          image:
            'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=700&q=80',
          likes: 2,
          dislikes: 0,
          userVote: null,
          coords: [centerCoords[0] + 0.01, centerCoords[1] + 0.012],
        },
        {
          id: `v-${nowSeed}-2`,
          name: `${destShort} Panoramic Sunset Overlook`,
          category: 'Nature & Views',
          description: 'Golden-hour viewpoint popular for group photos and relaxed evening drinks.',
          estimatedCost: 2000,
          image:
            'https://images.unsplash.com/photo-1501785888041-af3ef285b470?auto=format&fit=crop&w=700&q=80',
          likes: 1,
          dislikes: 0,
          userVote: null,
          coords: [centerCoords[0] - 0.012, centerCoords[1] + 0.015],
        },
      ],
      expenses: [],
      packingList: [
        {
          id: `p-${nowSeed}-1`,
          name: 'Comfortable walking shoes',
          category: 'Clothing',
          packed: false,
        },
        {
          id: `p-${nowSeed}-2`,
          name: 'Weather-ready outer jacket',
          category: 'Clothing',
          packed: false,
        },
        {
          id: `p-${nowSeed}-3`,
          name: 'Universal travel adapter & powerbank',
          category: 'Electronics',
          packed: false,
        },
        {
          id: `p-${nowSeed}-4`,
          name: 'Reusable water bottle & daypack',
          category: 'Travel Essentials',
          packed: false,
        },
        {
          id: `p-${nowSeed}-5`,
          name: 'Sunscreen & personal medications',
          category: 'Personal Care',
          packed: false,
        },
        {
          id: `p-${nowSeed}-6`,
          name: 'Passport / ID & booking confirmations',
          category: 'Documents',
          packed: false,
        },
      ],
      itinerary: [],
    });

    if (isDraft) {
      return res.status(201).json({ trip: serializeTrip(trip), invitations: [] });
    }

    let itineraryWarning = '';
    try {
      await generateAndSaveItinerary(trip, { mode: 'preliminary' });
    } catch (error) {
      const persistedTrip = await Trip.findById(trip._id);
      if (persistedTrip) trip = persistedTrip;
      itineraryWarning = error.message || 'The preliminary itinerary could not be generated. You can retry from the itinerary tab.';
      console.error(`[Itinerary] Preliminary generation failed (${error.code || error.statusCode || 'ERROR'}).`);
    }

    const invitationResults = await Promise.all(normalizedEmails.map(async (email) => {
      try {
        const invitation = await createAndSendInvitation({ trip, organizer: req.user, email });
        return { email, invitation };
      } catch {
        return { email, error: true };
      }
    }));
    const invitations = [];
    const invitationWarnings = [];
    for (const { email, invitation, error } of invitationResults) {
      if (error) {
        invitationWarnings.push(`The invitation to ${email} could not be saved or delivered.`);
      } else {
        invitations.push(invitation);
        if (invitation.deliveryStatus === 'failed') {
          invitationWarnings.push(`The invitation to ${email} was saved, but the email could not be delivered.`);
        }
      }
    }

    return res.status(201).json({ trip: serializeTrip(trip, req.user._id), invitations, invitationWarnings, itineraryWarning });
  } catch (error) {
    return next(error);
  }
}

function createTripDraft(req, res, next) {
  return createTrip(req, res, next, true);
}

function parseTripSettings(body, currentTrip) {
  const name = typeof body.name === 'string' ? body.name.trim() : currentTrip.name;
  const destination = typeof body.destination === 'string' ? body.destination.trim() : currentTrip.destination;
  const startingLocation = typeof body.startingLocation === 'string'
    ? body.startingLocation.trim()
    : currentTrip.startingLocation;
  const startDate = typeof body.startDate === 'string' ? body.startDate.trim() : currentTrip.startDate;
  const endDate = typeof body.endDate === 'string' ? body.endDate.trim() : currentTrip.endDate;
  const memberCount = body.memberCount !== undefined ? Number(body.memberCount) : currentTrip.expectedMembers;
  const budgetPerPerson = body.budgetPerPerson !== undefined
    ? Number(body.budgetPerPerson)
    : currentTrip.budgetPerPerson;
  const vibe = typeof body.vibe === 'string' && body.vibe.trim() ? body.vibe.trim() : currentTrip.vibe;
  const interests = body.interests !== undefined ? body.interests : currentTrip.interests;

  if (!name || name.length > MAX_TEXT_LENGTH) return { error: 'Trip name is required and must be 120 characters or fewer.' };
  if (!destination || destination.length > MAX_TEXT_LENGTH) return { error: 'Destination is required and must be 120 characters or fewer.' };
  if (!startingLocation || startingLocation.length > MAX_TEXT_LENGTH) return { error: 'Starting location is required and must be 120 characters or fewer.' };
  if (!isValidIsoDate(startDate) || !isValidIsoDate(endDate)) return { error: 'Please provide valid trip dates.' };
  if (endDate < startDate) return { error: 'Ending date cannot be earlier than starting date.' };
  if (!Number.isInteger(memberCount) || memberCount < 1 || memberCount > 30) {
    return { error: 'Number of members must be between 1 and 30.' };
  }
  if (!Number.isSafeInteger(budgetPerPerson) || budgetPerPerson <= 0 || budgetPerPerson > MAX_BUDGET) {
    return { error: 'Enter a whole-rupee budget greater than zero (up to ₹10,00,000).' };
  }
  if (!Array.isArray(interests)) return { error: 'Interests must be a list.' };
  const normalizedInterests = interests
    .filter((item) => typeof item === 'string' && item.trim())
    .map((item) => item.trim());
  if (normalizedInterests.length === 0) return { error: 'Select at least one travel interest.' };
  if (normalizedInterests.length > MAX_INTERESTS) return { error: `You can select at most ${MAX_INTERESTS} interests.` };
  if (normalizedInterests.some((interest) => !TRAVEL_INTERESTS.includes(interest))) {
    return { error: 'Choose valid travel interests.' };
  }
  const normalizedVibe = typeof vibe === 'string' && vibe.trim() ? vibe.trim() : '';
  if (!TRAVEL_VIBES.includes(normalizedVibe)) return { error: 'Choose a valid travel vibe.' };

  return {
    settings: {
      name,
      destination,
      startingLocation,
      startDate,
      endDate,
      expectedMembers: memberCount,
      budgetPerPerson,
      vibe: normalizedVibe,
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
  trip.destination = settings.destination;
  trip.startingLocation = settings.startingLocation;
  trip.startDate = settings.startDate;
  trip.endDate = settings.endDate;
  trip.expectedMembers = settings.expectedMembers;
  if (destinationChanged) {
    const preset = findDestinationPreset(settings.destination);
    trip.centerCoords = preset?.coords || [48.8566, 2.3522];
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

async function getOwnedDraft(req, res) {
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
  if (trip.status !== 'Draft') {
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
    let trip = await getOwnedDraft(req, res);
    if (!trip) return undefined;
    const parsed = parseTripSettings(req.body || {}, trip);
    if (parsed.error) return res.status(400).json({ message: parsed.error });

    applyTripSettings(trip, parsed.settings, true);
    trip.status = 'Planning';
    trip.draftExpiresAt = null;
    await trip.save();
    let itineraryWarning = '';
    try {
      await generateAndSaveItinerary(trip, { mode: 'preliminary' });
    } catch (error) {
      const persistedTrip = await Trip.findById(trip._id);
      if (persistedTrip) trip = persistedTrip;
      itineraryWarning = error.message || 'The preliminary itinerary could not be generated. You can retry from the itinerary tab.';
      console.error(`[Itinerary] Draft finalization generation failed (${error.code || error.statusCode || 'ERROR'}).`);
    }
    const invitations = (await Invitation.find({ tripId: trip._id }).sort({ createdAt: 1 })).map(serializeInvitation);
    return res.status(200).json({ trip: serializeTrip(trip, req.user._id), invitations, itineraryWarning });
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

/**
 * GET /api/v1/trips
 * Lists trips owned by req.user, newest first.
 */
async function getTrips(req, res, next) {
  try {
    if (!ensureDbConnected(res)) return undefined;

    const trips = await Trip.find({
      status: { $ne: 'Draft' },
      $or: [
        { createdBy: req.user._id },
        { 'members.userId': req.user._id },
        { 'members.id': req.user._id.toString() },
      ],
    }).sort({ createdAt: -1 });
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

    const vibe = typeof req.body?.vibe === 'string' ? req.body.vibe.trim() : '';
    if (!TRAVEL_VIBES.includes(vibe)) {
      return res.status(400).json({ message: 'Choose a valid travel vibe.' });
    }
    if (!Array.isArray(req.body?.interests)) {
      return res.status(400).json({ message: 'Select at least one travel interest.' });
    }
    const interests = [...new Set(req.body.interests
      .filter((item) => typeof item === 'string')
      .map((item) => item.trim())
      .filter(Boolean))];
    if (!interests.length || interests.length > MAX_INTERESTS ||
        interests.some((interest) => !TRAVEL_INTERESTS.includes(interest))) {
      return res.status(400).json({ message: 'Choose one or more valid travel interests.' });
    }
    if (!ensureDbConnected(res)) return undefined;

    const submittedAt = new Date();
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
      {
        $set: {
          'members.$.userId': req.user._id,
          'members.$.id': req.user._id.toString(),
          'members.$.budget': budget,
          'members.$.vibe': vibe,
          'members.$.interests': interests,
          'members.$.preferencesSubmitted': true,
          'members.$.preferencesSubmittedAt': submittedAt,
        },
      },
      { new: true, runValidators: true }
    );
    if (!trip) {
      const exists = await Trip.exists({ _id: tripId });
      if (!exists) return res.status(404).json({ message: 'Trip not found.' });
      return res.status(403).json({ message: 'Only trip members can submit or update preferences.' });
    }
    return res.status(200).json({
      trip: serializeTrip(trip, req.user._id),
      preferences: buildGroupPreferences(trip),
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  createTrip,
  createTripDraft,
  updateTripDraft,
  finalizeTripDraft,
  deleteTripDraft,
  getTrips,
  getTripById,
  getTripPreferences,
  saveTripPreferences,
};

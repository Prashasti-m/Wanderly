const mongoose = require('mongoose');
const crypto = require('crypto');
const Trip = require('../models/Trip');
const { ensureTripNotCompleted } = require('../utils/tripStatus');
const {
  ItineraryError,
  generateAndSaveItinerary,
  reopenFinalizedItinerary,
  durationLabel,
} = require('../services/itineraryService');
const { verifyActivityLocation } = require('../services/googlePlacesService');
const {
  analyzeWeatherImpact,
  generateWeatherReplanSuggestions,
  applyWeatherReplanChanges,
} = require('../services/itineraryReplanService');
const { serializeTrip, watchClientDisconnect } = require('./tripController');

function ensureDbConnected(res) {
  if (mongoose.connection.readyState !== 1) {
    res.status(503).json({ message: 'Database is unavailable. Please try again.' });
    return false;
  }
  return true;
}

async function findTrip(req, res) {
  if (!mongoose.Types.ObjectId.isValid(req.params.tripId)) {
    res.status(400).json({ message: 'Invalid trip ID.' });
    return null;
  }
  const trip = await Trip.findById(req.params.tripId);
  if (!trip) {
    res.status(404).json({ message: 'Trip not found.' });
    return null;
  }
  const isMember = trip.members.some((member) =>
    member.userId?.toString() === req.user._id.toString() || member.id === req.user._id.toString()
  );
  if (!isMember) {
    res.status(403).json({ message: 'Only trip members can update the itinerary.' });
    return null;
  }
  return trip;
}

async function generateItinerary(req, res, next) {
  try {
    if (!ensureDbConnected(res)) return undefined;
    const trip = await findTrip(req, res);
    if (!trip) return undefined;
    if (trip.createdBy.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Only the trip creator can generate an itinerary.' });
    }
    if (!ensureTripNotCompleted(trip, res)) return undefined;
    if (['pending', 'running'].includes(trip.generation?.status)) {
      return res.status(409).json({ message: 'Itinerary generation is already in progress for this trip. Please wait for it to finish.' });
    }
    const mode = req.body?.mode === 'preliminary' ? 'preliminary' : 'group';
    if (mode === 'group' && !req.body?.expectedReview) {
      return res.status(409).json({ message: 'Review current accepted-member preferences before regenerating this itinerary.' });
    }
    const preserveCurrentVersion = req.body?.preserveCurrentVersion === true;
    const reopenFinalized = req.body?.reopenFinalized === true;
    const generationRequest = watchClientDisconnect(res);
    let generated;
    try {
      generated = await generateAndSaveItinerary(trip, {
        mode,
        preserveCurrentVersion,
        reopenFinalized,
        expectedReview: req.body?.expectedReview,
        actorUserId: req.user._id,
        actorName: req.user.name,
        signal: generationRequest.signal,
      });
    } catch (error) {
      generationRequest.cleanup();
      if (generationRequest.signal.aborted || res.destroyed) return undefined;
      throw error;
    }
    generationRequest.cleanup();
    return res.status(200).json({
      trip: serializeTrip(generated.trip, req.user._id),
      summary: generated.summary,
    });
  } catch (error) {
    if (error instanceof ItineraryError) {
      return res.status(error.statusCode).json({ message: error.message });
    }
    return next(error);
  }
}

async function reopenItinerary(req, res, next) {
  try {
    if (!ensureDbConnected(res)) return undefined;
    const trip = await findTrip(req, res);
    if (!trip) return undefined;
    if (trip.createdBy.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Only the trip creator can reopen a finalized itinerary.' });
    }
    if (!ensureTripNotCompleted(trip, res)) return undefined;
    if (trip.itineraryMeta?.status !== 'Finalized') {
      return res.status(409).json({ message: 'This itinerary is not finalized.' });
    }
    reopenFinalizedItinerary(trip, 'Reopened from finalized itinerary for further updates');
    await trip.save();
    return res.status(200).json({ trip: serializeTrip(trip, req.user._id) });
  } catch (error) {
    return next(error);
  }
}

async function approveItinerary(req, res, next) {
  try {
    if (!ensureDbConnected(res)) return undefined;
    const trip = await findTrip(req, res);
    if (!trip) return undefined;
    if (!ensureTripNotCompleted(trip, res)) return undefined;
    if (!trip.itinerary.length) return res.status(409).json({ message: 'Generate a valid itinerary before finalizing it.' });
    if (trip.itineraryMeta.status === 'Finalized') {
      return res.status(200).json({ trip: serializeTrip(trip, req.user._id) });
    }
    const memberId = req.user._id.toString();
    const approvals = new Set(trip.itineraryMeta.approvedBy || []);
    approvals.add(memberId);
    trip.itineraryMeta.approvedBy = [...approvals];
    const acceptedMemberIds = new Set(trip.members.map((member) => member.userId?.toString() || member.id));
    trip.itineraryMeta.approvedBy = trip.itineraryMeta.approvedBy.filter((id) => acceptedMemberIds.has(id));
    if (trip.itineraryMeta.approvedBy.length >= acceptedMemberIds.size) {
      trip.itineraryMeta.status = 'Finalized';
    }
    const now = new Date();
    for (const entry of trip.notifications || []) {
      if (entry.recipientUserId?.toString() === memberId && !entry.readAt) {
        entry.readAt = now;
      }
    }
    await trip.save();
    return res.status(200).json({ trip: serializeTrip(trip, req.user._id) });
  } catch (error) {
    return next(error);
  }
}

async function addItineraryActivity(req, res, next) {
  try {
    if (!ensureDbConnected(res)) return undefined;
    const trip = await findTrip(req, res);
    if (!trip) return undefined;
    if (!ensureTripNotCompleted(trip, res)) return undefined;
    if (trip.itineraryMeta.status === 'Finalized') {
      return res.status(409).json({ message: 'This itinerary is finalized and can no longer be edited.' });
    }
    const dayNumber = Number(req.body?.day);
    const slot = typeof req.body?.slot === 'string' ? req.body.slot.trim() : '';
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const location = typeof req.body?.location === 'string' ? req.body.location.trim() : '';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    const cost = Number(req.body?.cost);
    const visitDurationMinutes = Number(req.body?.visitDurationMinutes || 120);
    if (!Number.isInteger(dayNumber) || !['Morning', 'Afternoon', 'Evening'].includes(slot) ||
        !title || title.length > 160 || !location || location.length > 160 || description.length > 400 ||
        !Number.isSafeInteger(cost) || cost < 0 || cost > 1000000 ||
        !Number.isInteger(visitDurationMinutes) || visitDurationMinutes < 15 || visitDurationMinutes > 600) {
      return res.status(400).json({ message: 'Enter a valid activity name, location, time slot, duration, and estimated cost.' });
    }
    const day = trip.itinerary.find((entry) => entry.day === dayNumber);
    if (!day) return res.status(404).json({ message: 'Itinerary day not found.' });
    const nextTotalBudget = (trip.itineraryMeta.totalBudget || 0) + cost;
    const budgetCap = Number(trip.itineraryMeta.perPersonBudget) || Number(trip.budgetPerPerson) || 0;
    if (budgetCap > 0 && nextTotalBudget > budgetCap) {
      return res.status(422).json({ message: 'This activity would exceed the itinerary per-person budget.' });
    }
    const verifiedLocation = await verifyActivityLocation({
      title,
      location,
      destination: trip.destination,
      centerCoords: trip.centerCoords,
    });
    day.activities.push({
      id: `manual-${crypto.randomUUID()}`,
      slot,
      title,
      location,
      address: location,
      description,
      startTime: '',
      endTime: '',
      openingHours: 'Hours not verified',
      operatingDays: '',
      cost,
      priceStatus: cost > 0 ? 'estimated' : 'verified',
      priceNote: cost > 0 ? 'Manual estimated cost' : 'Free / ₹0 entered',
      duration: durationLabel(visitDurationMinutes),
      visitDurationMinutes,
      travelTimeMinutes: 0,
      travelDistanceKm: 0,
      travelEstimateSource: '',
      travelFrom: '',
      aiRecommended: false,
      image: '',
      coords: verifiedLocation?.coords || [],
      sourceId: verifiedLocation?.sourceId || '',
      sourceUrl: verifiedLocation?.sourceUrl || '',
      googlePlaceId: verifiedLocation?.googlePlaceId || '',
      googleMapsUri: verifiedLocation?.googleMapsUri || '',
      rating: verifiedLocation?.rating ?? null,
      userRatingCount: verifiedLocation?.userRatingCount || 0,
    });
    trip.itineraryMeta.modifiedAt = new Date();
    trip.itineraryMeta.approvedBy = [];
    const budget = trip.itineraryMeta.budgetBreakdown;
    if (budget) {
      budget.activities = (budget.activities || 0) + cost;
      budget.total = (budget.total || 0) + cost;
    }
    day.budgetBreakdown.activities = (day.budgetBreakdown.activities || 0) + cost;
    day.budgetBreakdown.total = (day.budgetBreakdown.total || 0) + cost;
    day.aiNote = `Estimated per-person spend: ₹${day.budgetBreakdown.total.toLocaleString('en-IN')}. Prices are estimates, not live rates.`;
    trip.itineraryMeta.totalBudget = nextTotalBudget;
    await trip.save();
    return res.status(200).json({ trip: serializeTrip(trip, req.user._id) });
  } catch (error) {
    return next(error);
  }
}

async function addVotingPlace(req, res, next) {
  try {
    if (!ensureDbConnected(res)) return undefined;
    const trip = await findTrip(req, res);
    if (!trip) return undefined;
    if (!ensureTripNotCompleted(trip, res)) return undefined;
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const category = typeof req.body?.category === 'string' ? req.body.category.trim() : 'Activity';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    const estimatedCost = Number(req.body?.estimatedCost);
    if (!name || name.length > 160 || !category || category.length > 80 || !description || description.length > 500 ||
        !Number.isSafeInteger(estimatedCost) || estimatedCost < 0 || estimatedCost > 1000000) {
      return res.status(400).json({ message: 'Enter a valid place name, category, description, and estimated cost.' });
    }
    const placeId = `vote-${crypto.randomUUID()}`;
    trip.votingPlaces.unshift({
      id: placeId,
      name,
      category,
      description,
      estimatedCost,
      image: '',
      likes: 1,
      dislikes: 0,
      coords: [],
      votes: [{ userId: req.user._id, vote: 'like' }],
    });
    if (trip.itinerary.length) trip.itineraryMeta.voteCount = (trip.itineraryMeta.voteCount || 0) + 1;
    await trip.save();
    return res.status(201).json({ trip: serializeTrip(trip, req.user._id) });
  } catch (error) {
    return next(error);
  }
}

async function voteOnPlace(req, res, next) {
  try {
    if (!ensureDbConnected(res)) return undefined;
    const trip = await findTrip(req, res);
    if (!trip) return undefined;
    if (!ensureTripNotCompleted(trip, res)) return undefined;
    const place = trip.votingPlaces.find((item) => item.id === req.params.placeId);
    if (!place) return res.status(404).json({ message: 'Suggested place not found.' });
    const rawVote = req.body?.vote;
    if (![null, 'like', 'dislike'].includes(rawVote)) {
      return res.status(400).json({ message: 'Vote must be like, dislike, or null.' });
    }
    const previousIndex = place.votes.findIndex((entry) => entry.userId.toString() === req.user._id.toString());
    const previousVote = previousIndex >= 0 ? place.votes[previousIndex].vote : null;
    if (previousVote === rawVote) return res.status(200).json({ trip: serializeTrip(trip, req.user._id) });

    if (previousVote === 'like') place.likes = Math.max(0, place.likes - 1);
    if (previousVote === 'dislike') place.dislikes = Math.max(0, place.dislikes - 1);
    if (previousIndex >= 0) place.votes.splice(previousIndex, 1);
    if (rawVote === 'like') {
      place.likes += 1;
      place.votes.push({ userId: req.user._id, vote: 'like' });
    }
    if (rawVote === 'dislike') {
      place.dislikes += 1;
      place.votes.push({ userId: req.user._id, vote: 'dislike' });
    }
    if (trip.itinerary.length) trip.itineraryMeta.voteCount = (trip.itineraryMeta.voteCount || 0) + 1;
    await trip.save();
    return res.status(200).json({ trip: serializeTrip(trip, req.user._id) });
  } catch (error) {
    return next(error);
  }
}

async function runAbortableItineraryAction(res, fn) {
  const trackedRequest = watchClientDisconnect(res);
  try {
    return await fn(trackedRequest.signal);
  } catch (error) {
    if (trackedRequest.signal.aborted || res.destroyed) return undefined;
    throw error;
  } finally {
    trackedRequest.cleanup();
  }
}

async function analyzeItineraryWeatherImpact(req, res, next) {
  try {
    if (!ensureDbConnected(res)) return undefined;
    const trip = await findTrip(req, res);
    if (!trip) return undefined;
    if (!trip.itinerary?.length) {
      return res.status(409).json({ message: 'Generate an itinerary before checking weather impact.' });
    }
    const result = await runAbortableItineraryAction(res, (signal) =>
      analyzeWeatherImpact(trip, { signal })
    );
    if (!result) return undefined;
    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof ItineraryError) {
      return res.status(error.statusCode).json({ message: error.message });
    }
    return next(error);
  }
}

async function replanItinerary(req, res, next) {
  try {
    if (!ensureDbConnected(res)) return undefined;
    const trip = await findTrip(req, res);
    if (!trip) return undefined;
    if (!trip.itinerary?.length) {
      return res.status(409).json({ message: 'Generate an itinerary before replanning for weather.' });
    }
    if (trip.itineraryMeta?.status === 'Finalized') {
      return res.status(409).json({ message: 'This itinerary is finalized. Reopen it before replanning.' });
    }
    const result = await runAbortableItineraryAction(res, (signal) =>
      generateWeatherReplanSuggestions(trip, { signal })
    );
    if (!result) return undefined;
    return res.status(200).json(result);
  } catch (error) {
    if (error instanceof ItineraryError) {
      return res.status(error.statusCode).json({ message: error.message });
    }
    return next(error);
  }
}

async function applyItineraryReplan(req, res, next) {
  try {
    if (!ensureDbConnected(res)) return undefined;
    const trip = await findTrip(req, res);
    if (!trip) return undefined;
    if (!ensureTripNotCompleted(trip, res)) return undefined;
    const { updatedCount } = await applyWeatherReplanChanges(trip, req.body?.acceptedChanges, {
      actorUserId: req.user._id,
      actorName: req.user.name,
    });
    await trip.save();
    return res.status(200).json({
      trip: serializeTrip(trip, req.user._id),
      updatedCount,
    });
  } catch (error) {
    if (error instanceof ItineraryError) {
      return res.status(error.statusCode).json({ message: error.message });
    }
    return next(error);
  }
}

module.exports = {
  generateItinerary,
  reopenItinerary,
  approveItinerary,
  addItineraryActivity,
  analyzeItineraryWeatherImpact,
  replanItinerary,
  applyItineraryReplan,
  addVotingPlace,
  voteOnPlace,
};
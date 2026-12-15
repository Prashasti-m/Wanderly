const mongoose = require('mongoose');
const Trip = require('../models/Trip');
const { serializeTrip } = require('./tripController');
const {
  TransportationError,
  generateTransportationPlan,
  getItineraryAnchors,
  planNeedsRefresh,
  calculateBudgetSummary,
} = require('../services/transportationService');

function ensureDbConnected(res) {
  if (mongoose.connection.readyState !== 1) {
    res.status(503).json({ message: 'Database is unavailable. Please try again.' });
    return false;
  }
  return true;
}

async function findMemberTrip(req, res) {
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
    res.status(403).json({ message: 'Only trip members can view or select transportation.' });
    return null;
  }
  return trip;
}

async function searchTransportation(req, res, next) {
  try {
    if (!ensureDbConnected(res)) return undefined;
    const trip = await findMemberTrip(req, res);
    if (!trip) return undefined;
    const anchors = getItineraryAnchors(trip);
    if (!req.body?.refresh && !planNeedsRefresh(trip.transportationPlan, anchors)) {
      return res.status(200).json({ transportationPlan: trip.transportationPlan, trip: serializeTrip(trip, req.user._id) });
    }
    trip.transportationPlan = await generateTransportationPlan(trip);
    await trip.save();
    return res.status(200).json({ transportationPlan: trip.transportationPlan, trip: serializeTrip(trip, req.user._id) });
  } catch (error) {
    if (error instanceof TransportationError) return res.status(error.statusCode).json({ message: error.message });
    return next(error);
  }
}

async function selectTransportationOption(req, res, next) {
  try {
    if (!ensureDbConnected(res)) return undefined;
    const trip = await findMemberTrip(req, res);
    if (!trip) return undefined;
    const direction = req.body?.direction;
    const optionId = String(req.body?.optionId || '').trim();
    if (!['outbound', 'return'].includes(direction) || !optionId) {
      return res.status(400).json({ message: 'Choose an outbound or return option to save.' });
    }
    const plan = trip.transportationPlan;
    if (!plan?.generatedAt) {
      return res.status(409).json({ message: 'Search for transportation options before selecting one.' });
    }
    const optionsKey = direction === 'outbound' ? 'outboundOptions' : 'returnOptions';
    const selectionKey = direction === 'outbound' ? 'selectedOutboundOptionId' : 'selectedReturnOptionId';
    if (!(plan[optionsKey] || []).some((option) => option.id === optionId)) {
      return res.status(404).json({ message: 'That transportation option is no longer available. Refresh the route options.' });
    }
    plan[selectionKey] = optionId;
    plan.budgetSummary = calculateBudgetSummary(trip, plan);
    await trip.save();
    return res.status(200).json({ transportationPlan: plan, trip: serializeTrip(trip, req.user._id) });
  } catch (error) {
    return next(error);
  }
}

module.exports = { searchTransportation, selectTransportationOption };

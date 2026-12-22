const crypto = require('crypto');
const mongoose = require('mongoose');
const Trip = require('../models/Trip');
const { getTripWeather } = require('../services/weatherService');
const {
  PACKING_CATEGORIES,
  normalizeItemKey,
  generateSmartPackingList,
} = require('../services/packingService');
const { serializeTrip } = require('./tripController');
const { ensureTripNotCompleted } = require('../utils/tripStatus');

function ensureDbConnected(res) {
  if (mongoose.connection.readyState !== 1) {
    res.status(503).json({ message: 'Database is unavailable. Please try again.' });
    return false;
  }
  return true;
}

function memberMatchFilter(userId) {
  return {
    members: {
      $elemMatch: {
        $or: [
          { userId },
          { id: userId.toString() },
        ],
      },
    },
  };
}

async function addPackingItem(req, res, next) {
  try {
    const { tripId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(tripId)) {
      return res.status(400).json({ message: 'Invalid trip ID.' });
    }
    const name = typeof req.body?.name === 'string' ? req.body.name.replace(/\s+/g, ' ').trim() : '';
    const category = typeof req.body?.category === 'string' ? req.body.category.trim() : 'Travel Essentials';
    if (!name || name.length < 2 || name.length > 140) {
      return res.status(400).json({ message: 'Enter a packing item name between 2 and 140 characters.' });
    }
    if (!PACKING_CATEGORIES.includes(category)) {
      return res.status(400).json({ message: 'Choose a valid packing category.' });
    }
    if (!ensureDbConnected(res)) return undefined;

    const trip = await Trip.findById(tripId);
    if (!trip) return res.status(404).json({ message: 'Trip not found.' });
    const isMember = trip.members.some(
      (member) => member.userId?.toString() === req.user._id.toString() || member.id === req.user._id.toString()
    );
    if (!isMember) {
      return res.status(403).json({ message: 'Only trip members can update the packing list.' });
    }
    if (!ensureTripNotCompleted(trip, res)) return undefined;

    const itemKey = normalizeItemKey(name);
    if ((trip.packingList || []).some((entry) => normalizeItemKey(entry.name) === itemKey)) {
      return res.status(409).json({ message: 'This item is already on the packing list.' });
    }

    const newItem = {
      id: `pack-${crypto.randomUUID()}`,
      name,
      category,
      packed: false,
      source: 'user',
      reason: 'Added by member',
      addedBy: req.user._id,
      updatedAt: new Date(),
    };

    const updated = await Trip.findOneAndUpdate(
      { _id: tripId, ...memberMatchFilter(req.user._id) },
      { $push: { packingList: newItem } },
      { returnDocument: 'after', runValidators: true }
    );
    if (!updated) {
      return res.status(403).json({ message: 'Only trip members can update the packing list.' });
    }
    return res.status(201).json({ trip: serializeTrip(updated, req.user._id), item: newItem });
  } catch (error) {
    return next(error);
  }
}

async function togglePackingItem(req, res, next) {
  try {
    const { tripId, itemId } = req.params;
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
      return res.status(403).json({ message: 'Only trip members can update the packing list.' });
    }
    if (!ensureTripNotCompleted(trip, res)) return undefined;

    const currentItem = (trip.packingList || []).find((entry) => entry.id === itemId);
    if (!currentItem) {
      return res.status(404).json({ message: 'Packing item not found.' });
    }
    const nextPacked = typeof req.body?.packed === 'boolean' ? req.body.packed : !currentItem.packed;

    const updated = await Trip.findOneAndUpdate(
      { _id: tripId, ...memberMatchFilter(req.user._id), 'packingList.id': itemId },
      {
        $set: {
          'packingList.$.packed': nextPacked,
          'packingList.$.updatedAt': new Date(),
        },
      },
      { returnDocument: 'after' }
    );
    if (!updated) {
      return res.status(404).json({ message: 'Packing item not found.' });
    }
    return res.status(200).json({ trip: serializeTrip(updated, req.user._id) });
  } catch (error) {
    return next(error);
  }
}

async function removePackingItem(req, res, next) {
  try {
    const { tripId, itemId } = req.params;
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
      return res.status(403).json({ message: 'Only trip members can update the packing list.' });
    }
    if (!ensureTripNotCompleted(trip, res)) return undefined;
    if (!(trip.packingList || []).some((entry) => entry.id === itemId)) {
      return res.status(404).json({ message: 'Packing item not found.' });
    }

    const updated = await Trip.findOneAndUpdate(
      { _id: tripId, ...memberMatchFilter(req.user._id) },
      { $pull: { packingList: { id: itemId } } },
      { returnDocument: 'after' }
    );
    if (!updated) {
      return res.status(404).json({ message: 'Trip not found.' });
    }
    return res.status(200).json({ trip: serializeTrip(updated, req.user._id) });
  } catch (error) {
    return next(error);
  }
}

async function refreshTripPacking(req, res, next) {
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
      return res.status(403).json({ message: 'Only trip members can refresh the packing list.' });
    }
    if (!ensureTripNotCompleted(trip, res)) return undefined;

    const knownCoords = trip.centerDestination === trip.destination ? trip.centerCoords : [];
    const weatherResult = await getTripWeather({
      destination: trip.destination,
      startDate: trip.startDate,
      endDate: trip.endDate,
      knownCoords,
    });

    const enrich = req.body?.enrich !== false;
    // Re-read latest trip before saving and retry once on VersionError so concurrent member edits aren't lost.
    let savedTrip = null;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const latest = await Trip.findById(tripId);
      if (!latest) return res.status(404).json({ message: 'Trip not found.' });
      latest.weatherSummary = weatherResult.weatherSummary;
      latest.weatherMeta = weatherResult.weatherMeta;
      if ((!latest.centerCoords || !latest.centerCoords.length || latest.centerDestination !== latest.destination) && weatherResult.coords?.length === 2) {
        latest.centerCoords = weatherResult.coords;
        latest.centerDestination = latest.destination;
      }
      latest.packingList = await generateSmartPackingList(latest, weatherResult.weatherMeta, { enrich });
      try {
        savedTrip = await latest.save();
        break;
      } catch (saveError) {
        if (saveError.name !== 'VersionError' || attempt === 1) throw saveError;
      }
    }

    return res.status(200).json({ trip: serializeTrip(savedTrip, req.user._id) });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  addPackingItem,
  togglePackingItem,
  removePackingItem,
  refreshTripPacking,
};

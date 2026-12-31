const express = require('express');
const { protect } = require('../middleware/authMiddleware');
const { stationSearchLimiter } = require('../middleware/rateLimitMiddleware');
const { findNearbyStations } = require('../services/stationFinderService');

const router = express.Router();

router.use(protect);

/**
 * GET /api/v1/stations/nearby?lat=<lat>&lng=<lng>&type=fuel|ev&radius=5000
 */
router.get('/nearby', stationSearchLimiter, async (req, res, next) => {
  try {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);

    if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
      return res.status(400).json({ message: 'Valid latitude (lat) between -90 and 90 is required.' });
    }
    if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
      return res.status(400).json({ message: 'Valid longitude (lng) between -180 and 180 is required.' });
    }

    const result = await findNearbyStations({
      lat,
      lng,
      type: req.query.type,
      radiusMeters: req.query.radius,
    });

    return res.status(200).json(result);
  } catch (error) {
    if (error && error.statusCode) {
      res.status(error.statusCode);
    }
    return next(error);
  }
});

module.exports = router;

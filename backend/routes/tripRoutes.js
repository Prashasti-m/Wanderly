const express = require('express');
const { createTrip, getTrips, getTripById } = require('../controllers/tripController');
const { protect } = require('../middleware/authMiddleware');
const { createTripLimiter } = require('../middleware/rateLimitMiddleware');

const router = express.Router();

router.use(protect);

router.post('/', createTripLimiter, createTrip);
router.get('/', getTrips);
router.get('/:id', getTripById);

module.exports = router;

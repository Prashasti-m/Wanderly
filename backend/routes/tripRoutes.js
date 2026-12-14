const express = require('express');
const {
  createTrip,
  createTripDraft,
  updateTripDraft,
  finalizeTripDraft,
  deleteTripDraft,
  getTrips,
  getTripById,
} = require('../controllers/tripController');
const {
  listTripInvitations,
  addTripInvitation,
  removeTripInvitation,
  resendTripInvitation,
} = require('../controllers/invitationController');
const { protect } = require('../middleware/authMiddleware');
const { createTripLimiter, invitationLimiter } = require('../middleware/rateLimitMiddleware');

const router = express.Router();

router.use(protect);

router.post('/drafts', createTripLimiter, createTripDraft);
router.post('/', createTripLimiter, createTrip);
router.get('/', getTrips);
router.patch('/:tripId/draft', updateTripDraft);
router.post('/:tripId/finalize', finalizeTripDraft);
router.delete('/:tripId/draft', deleteTripDraft);
router.get('/:tripId/invitations', listTripInvitations);
router.post('/:tripId/invitations', invitationLimiter, addTripInvitation);
router.post('/:tripId/invitations/:invitationId/resend', invitationLimiter, resendTripInvitation);
router.delete('/:tripId/invitations/:invitationId', removeTripInvitation);
router.get('/:id', getTripById);

module.exports = router;

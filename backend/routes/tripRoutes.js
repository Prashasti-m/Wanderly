const express = require('express');
const {
  createTrip,
  createTripDraft,
  updateTripDraft,
  finalizeTripDraft,
  deleteTripDraft,
  getTrips,
  getTripById,
  getTripPreferences,
  saveTripPreferences,
} = require('../controllers/tripController');
const {
  listTripInvitations,
  addTripInvitation,
  removeTripInvitation,
  resendTripInvitation,
} = require('../controllers/invitationController');
const { protect } = require('../middleware/authMiddleware');
const { createTripLimiter, invitationLimiter, itineraryGenerationLimiter } = require('../middleware/rateLimitMiddleware');
const {
  generateItinerary,
  approveItinerary,
  addItineraryActivity,
  addVotingPlace,
  voteOnPlace,
} = require('../controllers/itineraryController');

const router = express.Router();

router.use(protect);

router.post('/drafts', createTripLimiter, createTripDraft);
router.post('/', createTripLimiter, itineraryGenerationLimiter, createTrip);
router.get('/', getTrips);
router.patch('/:tripId/draft', updateTripDraft);
router.post('/:tripId/finalize', itineraryGenerationLimiter, finalizeTripDraft);
router.delete('/:tripId/draft', deleteTripDraft);
router.get('/:tripId/preferences', getTripPreferences);
router.put('/:tripId/preferences', saveTripPreferences);
router.post('/:tripId/itinerary/generate', itineraryGenerationLimiter, generateItinerary);
router.post('/:tripId/itinerary/approve', approveItinerary);
router.post('/:tripId/itinerary/activities', addItineraryActivity);
router.post('/:tripId/voting-places', addVotingPlace);
router.post('/:tripId/voting-places/:placeId/vote', voteOnPlace);
router.get('/:tripId/invitations', listTripInvitations);
router.post('/:tripId/invitations', invitationLimiter, addTripInvitation);
router.post('/:tripId/invitations/:invitationId/resend', invitationLimiter, resendTripInvitation);
router.delete('/:tripId/invitations/:invitationId', removeTripInvitation);
router.get('/:id', getTripById);

module.exports = router;

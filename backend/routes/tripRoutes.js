const express = require('express');
const {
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
  archiveTrip,
  duplicateTrip,
  addTripExpense,
  updateTripExpense,
  deleteTripExpense,
} = require('../controllers/tripController');
const {
  listExpenses,
  addExpense,
  updateExpense,
  deleteExpense,
} = require('../controllers/expenseController');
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
  reopenItinerary,
  approveItinerary,
  addItineraryActivity,
  analyzeItineraryWeatherImpact,
  replanItinerary,
  applyItineraryReplan,
  addVotingPlace,
  voteOnPlace,
} = require('../controllers/itineraryController');
const {
  searchTransportation,
  selectTransportationOption,
  updateVehicleSettings,
  findFuelStations,
} = require('../controllers/transportationController');
const {
  addPackingItem,
  togglePackingItem,
  removePackingItem,
  refreshTripPacking,
} = require('../controllers/packingController');

const router = express.Router();

router.use(protect);

router.post('/drafts', createTripLimiter, createTripDraft);
router.post('/', createTripLimiter, itineraryGenerationLimiter, createTrip);
router.get('/', getTrips);
router.patch('/:tripId/draft', updateTripDraft);
router.patch('/:tripId', updateTripDetails);
router.post('/:tripId/finalize', itineraryGenerationLimiter, finalizeTripDraft);
router.post('/:tripId/generation/retry', itineraryGenerationLimiter, retryTripGeneration);
router.delete('/:tripId/draft', deleteTripDraft);
router.delete('/:tripId', deleteTrip);
router.get('/:tripId/preferences', getTripPreferences);
router.put('/:tripId/preferences', saveTripPreferences);
router.post('/:tripId/notifications/read', markTripNotificationsRead);
router.post('/:tripId/expenses', addTripExpense);
router.patch('/:tripId/expenses/:expenseId', updateTripExpense);
router.delete('/:tripId/expenses/:expenseId', deleteTripExpense);
router.post('/:tripId/itinerary/generate', itineraryGenerationLimiter, generateItinerary);
router.post('/:tripId/itinerary/weather-impact', itineraryGenerationLimiter, analyzeItineraryWeatherImpact);
router.post('/:tripId/itinerary/replan', itineraryGenerationLimiter, replanItinerary);
router.post('/:tripId/itinerary/replan/apply', applyItineraryReplan);
router.post('/:tripId/itinerary/reopen', reopenItinerary);
router.post('/:tripId/itinerary/approve', approveItinerary);
router.post('/:tripId/itinerary/activities', addItineraryActivity);
router.post('/:tripId/transportation/search', itineraryGenerationLimiter, searchTransportation);
router.put('/:tripId/transportation/selection', selectTransportationOption);
router.put('/:tripId/transportation/vehicle-settings', updateVehicleSettings);
router.post('/:tripId/transportation/fuel-stations', itineraryGenerationLimiter, findFuelStations);
router.post('/:tripId/voting-places', addVotingPlace);
router.post('/:tripId/voting-places/:placeId/vote', voteOnPlace);
router.post('/:tripId/packing', addPackingItem);
router.patch('/:tripId/packing/:itemId', togglePackingItem);
router.delete('/:tripId/packing/:itemId', removePackingItem);
router.post('/:tripId/packing/refresh', refreshTripPacking);
router.post('/:tripId/archive', archiveTrip);
router.post('/:tripId/duplicate', createTripLimiter, duplicateTrip);
router.get('/:tripId/expenses', listExpenses);
router.post('/:tripId/expenses', addExpense);
router.patch('/:tripId/expenses/:expenseId', updateExpense);
router.delete('/:tripId/expenses/:expenseId', deleteExpense);
router.get('/:tripId/invitations', listTripInvitations);
router.post('/:tripId/invitations', invitationLimiter, addTripInvitation);
router.post('/:tripId/invitations/:invitationId/resend', invitationLimiter, resendTripInvitation);
router.delete('/:tripId/invitations/:invitationId', removeTripInvitation);
router.get('/:id', getTripById);

module.exports = router;
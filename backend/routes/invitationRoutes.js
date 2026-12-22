const express = require('express');
const {
  listMyInvitations,
  getInvitation,
  acceptInvitation,
  acceptMyInvitation,
  declineMyInvitation,
} = require('../controllers/invitationController');
const { protect } = require('../middleware/authMiddleware');
const { invitationLimiter } = require('../middleware/rateLimitMiddleware');

const router = express.Router();

router.use(protect);
router.get('/', listMyInvitations);
router.post('/me/:invitationId/accept', invitationLimiter, acceptMyInvitation);
router.post('/me/:invitationId/decline', invitationLimiter, declineMyInvitation);
router.get('/:token', getInvitation);
router.post('/:token/accept', invitationLimiter, acceptInvitation);

module.exports = router;

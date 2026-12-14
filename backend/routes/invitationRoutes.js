const express = require('express');
const { getInvitation, acceptInvitation } = require('../controllers/invitationController');
const { protect } = require('../middleware/authMiddleware');
const { invitationLimiter } = require('../middleware/rateLimitMiddleware');

const router = express.Router();

router.use(protect);
router.get('/:token', getInvitation);
router.post('/:token/accept', invitationLimiter, acceptInvitation);

module.exports = router;

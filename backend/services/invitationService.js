const crypto = require('crypto');
const Invitation = require('../models/Invitation');
const { sendTripInvitation } = require('./emailService');

const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function createInvitationToken() {
  const token = crypto.randomBytes(32).toString('base64url');
  return { token, tokenHash: crypto.createHash('sha256').update(token).digest('hex') };
}

function hashInvitationToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function serializeInvitation(invitation) {
  return {
    id: invitation._id.toString(),
    email: invitation.email,
    status: invitation.status,
    deliveryStatus: invitation.deliveryStatus,
    expiresAt: invitation.expiresAt,
    createdAt: invitation.createdAt,
    acceptedAt: invitation.acceptedAt,
  };
}

async function deliverInvitation({ invitation, trip, organizer, generatedToken }) {
  const { token, tokenHash } = generatedToken || createInvitationToken();
  invitation.tokenHash = tokenHash;
  invitation.expiresAt = new Date(Date.now() + INVITATION_TTL_MS);
  invitation.deliveryStatus = 'queued';
  invitation.deliveryError = '';
  await invitation.save();
  try {
    const clientUrl = (process.env.CLIENT_URL || 'http://localhost:5173')
      .split(',')[0]
      .trim()
      .replace(/\/+$/, '');
    await sendTripInvitation({
      to: invitation.email,
      organizerName: organizer.name,
      trip,
      acceptUrl: `${clientUrl}/invitations/${token}`,
    });
    invitation.deliveryStatus = 'sent';
    invitation.deliveryError = '';
  } catch (error) {
    invitation.deliveryStatus = 'failed';
    invitation.deliveryError = error.code === 'EMAIL_NOT_CONFIGURED'
      ? 'Email service is not configured.'
      : 'Email delivery failed.';
    console.error(`[Invitations] Email delivery failed (${error.code || 'SMTP_ERROR'}).`);
  }

  await invitation.save();
  return serializeInvitation(invitation);
}

async function createAndSendInvitation({ trip, organizer, email }) {
  const generatedToken = createInvitationToken();
  const invitation = await Invitation.create({
    tripId: trip._id,
    invitedBy: organizer._id,
    email,
    tokenHash: generatedToken.tokenHash,
    expiresAt: new Date(Date.now() + INVITATION_TTL_MS),
    status: 'Pending',
    deliveryStatus: 'queued',
  });
  return deliverInvitation({ invitation, trip, organizer, generatedToken });
}

module.exports = {
  INVITATION_TTL_MS,
  createInvitationToken,
  hashInvitationToken,
  serializeInvitation,
  deliverInvitation,
  createAndSendInvitation,
};

const mongoose = require('mongoose');
const Trip = require('../models/Trip');
const Invitation = require('../models/Invitation');
const User = require('../models/User');
const { sendTripInvitation } = require('../services/emailService');
const {
  INVITATION_TTL_MS,
  createInvitationToken,
  hashInvitationToken,
  serializeInvitation,
  createAndSendInvitation,
} = require('../services/invitationService');
const { ensureTripNotCompleted } = require('../utils/tripStatus');

const GMAIL_REGEX = /^[a-z0-9](?:[a-z0-9._%+-]*[a-z0-9])?@gmail\.com$/i;
const TOKEN_REGEX = /^[A-Za-z0-9_-]{43}$/;
const AVATAR_COLORS = ['#087E83', '#49A2BD', '#F08E35', '#3B5998', '#6D597A', '#2A9D8F'];

function ensureDbConnected(res) {
  if (mongoose.connection.readyState !== 1) {
    res.status(503).json({ message: 'Database is unavailable. Please try again.' });
    return false;
  }
  return true;
}

async function getOwnedTrip(req, res) {
  if (!mongoose.Types.ObjectId.isValid(req.params.tripId)) {
    res.status(400).json({ message: 'Invalid trip ID.' });
    return null;
  }
  const trip = await Trip.findById(req.params.tripId);
  if (!trip) {
    res.status(404).json({ message: 'Trip not found.' });
    return null;
  }
  if (trip.createdBy.toString() !== req.user._id.toString()) {
    res.status(403).json({ message: 'Only the trip organizer can manage invitations.' });
    return null;
  }
  return trip;
}

async function ensureTripMembership(trip, user) {
  const email = user.email.trim().toLowerCase();
  const existingMember = trip.members.find(
    (member) => member.userId?.toString() === user._id.toString() || member.email.toLowerCase() === email
  );
  if (existingMember) {
    if (!existingMember.userId) {
      await Trip.updateOne(
        { _id: trip._id, 'members.email': email },
        {
          $set: {
            'members.$.userId': user._id,
            'members.$.id': user._id.toString(),
            'members.$.role': 'Member',
            'members.$.budget': null,
            'members.$.vibe': '',
            'members.$.interests': [],
            'members.$.foodPreferences': [],
            'members.$.accommodationPreferences': [],
            'members.$.activityPreferences': [],
            'members.$.preferencesSubmitted': false,
            'members.$.preferencesSubmittedAt': null,
          },
        }
      );
    }
    return;
  }

  const newMember = {
    id: user._id.toString(),
    userId: user._id,
    name: user.name || email.split('@')[0],
    email,
    role: 'Member',
    avatarColor: user.avatarColor || AVATAR_COLORS[1],
    preferencesSubmitted: false,
    preferencesSubmittedAt: null,
  };
  await Trip.updateOne(
    { _id: trip._id, 'members.email': { $ne: email }, 'members.userId': { $ne: user._id } },
    { $push: { members: newMember } }
  );
}

function invitationTokenFromRequest(rawToken) {
  const token = typeof rawToken === 'string' ? rawToken.trim() : '';
  return TOKEN_REGEX.test(token) ? token : '';
}

async function listTripInvitations(req, res, next) {
  try {
    if (!ensureDbConnected(res)) return undefined;
    const trip = await getOwnedTrip(req, res);
    if (!trip) return undefined;
    const invitations = await Invitation.find({ tripId: trip._id }).sort({ createdAt: 1 });
    return res.status(200).json({ invitations: invitations.map(serializeInvitation) });
  } catch (error) {
    return next(error);
  }
}

async function addTripInvitation(req, res, next) {
  try {
    if (req.user?.isEmailVerified === false) {
      return res.status(403).json({
        code: 'EMAIL_VERIFICATION_REQUIRED',
        message: 'Please verify your email address in Account Settings before sending trip invitations.',
      });
    }
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!email || !GMAIL_REGEX.test(email) || email.includes('..')) {
      return res.status(400).json({ message: 'Enter a valid @gmail.com email address.' });
    }
    if (email === req.user.email.toLowerCase()) {
      return res.status(400).json({ message: 'You cannot invite your own email address.' });
    }
    if (!ensureDbConnected(res)) return undefined;

    const trip = await getOwnedTrip(req, res);
    if (!trip) return undefined;
    if (!ensureTripNotCompleted(trip, res)) return undefined;

    const existingMember = trip.members.some((member) => member.email.toLowerCase() === email);
    const existingInvitation = await Invitation.findOne({ tripId: trip._id, email });
    if (existingMember || existingInvitation) {
      return res.status(409).json({ message: 'This email already belongs to or has been invited to this trip.' });
    }

    if (trip.status === 'Draft') {
      trip.draftExpiresAt = new Date(Date.now() + INVITATION_TTL_MS);
      await trip.save();
    }
    const invitation = await createAndSendInvitation({ trip, organizer: req.user, email });
    await Trip.updateOne(
      { _id: trip._id },
      { $addToSet: { invitedEmails: email } }
    );
    return res.status(201).json({ invitation });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'This email has already been invited to this trip.' });
    }
    return next(error);
  }
}

async function removeTripInvitation(req, res, next) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.invitationId)) {
      return res.status(400).json({ message: 'Invalid invitation ID.' });
    }
    if (!ensureDbConnected(res)) return undefined;
    const trip = await getOwnedTrip(req, res);
    if (!trip) return undefined;
    if (!ensureTripNotCompleted(trip, res)) return undefined;

    const invitation = await Invitation.findOneAndDelete({
      _id: req.params.invitationId,
      tripId: trip._id,
      status: 'Pending',
    });
    if (!invitation) {
      return res.status(404).json({ message: 'Pending invitation not found.' });
    }
    await Trip.updateOne({ _id: trip._id }, { $pull: { invitedEmails: invitation.email } });
    return res.status(200).json({ message: 'Pending invitation removed.' });
  } catch (error) {
    return next(error);
  }
}

async function resendTripInvitation(req, res, next) {
  try {
    if (req.user?.isEmailVerified === false) {
      return res.status(403).json({
        code: 'EMAIL_VERIFICATION_REQUIRED',
        message: 'Please verify your email address in Account Settings before resending trip invitations.',
      });
    }
    if (!mongoose.Types.ObjectId.isValid(req.params.invitationId)) {
      return res.status(400).json({ message: 'Invalid invitation ID.' });
    }
    if (!ensureDbConnected(res)) return undefined;
    const trip = await getOwnedTrip(req, res);
    if (!trip) return undefined;
    if (!ensureTripNotCompleted(trip, res)) return undefined;

    const invitation = await Invitation.findOne({
      _id: req.params.invitationId,
      tripId: trip._id,
      status: 'Pending',
    }).select('+tokenHash');
    if (!invitation) {
      return res.status(404).json({ message: 'Pending invitation not found.' });
    }

    const { token, tokenHash } = createInvitationToken();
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
      const organizer = await User.findById(trip.createdBy);
      await sendTripInvitation({
        to: invitation.email,
        organizerName: organizer?.name || 'Your trip organizer',
        trip,
        acceptUrl: `${clientUrl}/invitations/${token}`,
      });
      invitation.deliveryStatus = 'sent';
    } catch (error) {
      invitation.deliveryStatus = 'failed';
      invitation.deliveryError = error.code === 'EMAIL_NOT_CONFIGURED'
        ? 'Email service is not configured.'
        : 'Email delivery failed.';
    }
    await invitation.save();
    return res.status(200).json({ invitation: serializeInvitation(invitation) });
  } catch (error) {
    return next(error);
  }
}

function serializeUserInvitation(invitation) {
  const trip = invitation.tripId;
  const inviter = invitation.invitedBy;
  return {
    id: invitation._id.toString(),
    tripId: trip._id.toString(),
    tripName: trip.name,
    destination: trip.destination,
    startDate: trip.startDate,
    endDate: trip.endDate,
    coverImage: trip.coverImage || '',
    invitedBy: inviter?.name || 'Trip organizer',
    invitedByEmail: inviter?.email || '',
    membersCount: Array.isArray(trip.members) ? trip.members.length : 1,
    email: invitation.email,
    status: invitation.status,
    expiresAt: invitation.expiresAt,
    createdAt: invitation.createdAt,
  };
}

async function listMyInvitations(req, res, next) {
  try {
    if (!ensureDbConnected(res)) return undefined;
    const email = req.user.email.trim().toLowerCase();
    const invitations = await Invitation.find({
      email,
      status: 'Pending',
      expiresAt: { $gt: new Date() },
    })
      .sort({ createdAt: -1 })
      .populate('tripId', 'name destination startDate endDate coverImage members status')
      .populate('invitedBy', 'name email');

    const active = invitations.filter((invitation) => Boolean(invitation.tripId));
    return res.status(200).json({ invitations: active.map(serializeUserInvitation) });
  } catch (error) {
    return next(error);
  }
}

async function acceptInvitationDocument(invitation, req, res) {
  if (invitation.email !== req.user.email.trim().toLowerCase()) {
    return res.status(403).json({ message: 'This invitation was sent to a different Gmail address.' });
  }
  if (invitation.status === 'Rejected') {
    return res.status(410).json({ message: 'This invitation was declined. Ask the organizer to send a new one.' });
  }
  if (invitation.status === 'Accepted') {
    if (invitation.acceptedBy?.toString() === req.user._id.toString()) {
      let acceptedTrip = await Trip.findById(invitation.tripId);
      if (acceptedTrip) {
        await ensureTripMembership(acceptedTrip, req.user);
        acceptedTrip = await Trip.findById(invitation.tripId);
      }
      const member = acceptedTrip?.members.find(
        (item) => item.userId?.toString() === req.user._id.toString()
      );
      return res.status(200).json({
        tripId: invitation.tripId.toString(),
        alreadyAccepted: true,
        preferencesSubmitted: Boolean(member?.preferencesSubmitted),
      });
    }
    return res.status(409).json({ message: 'This invitation has already been accepted.' });
  }
  if (invitation.expiresAt <= new Date()) {
    return res.status(410).json({ message: 'This invitation has expired. Ask the organizer to send a new one.' });
  }

  const trip = await Trip.findById(invitation.tripId);
  if (!trip) return res.status(404).json({ message: 'The trip for this invitation is no longer available.' });
  if (!ensureTripNotCompleted(trip, res)) return undefined;

  const accepted = await Invitation.findOneAndUpdate(
    { _id: invitation._id, status: 'Pending', expiresAt: { $gt: new Date() } },
    { $set: { status: 'Accepted', acceptedBy: req.user._id, acceptedAt: new Date() } },
    { new: true }
  );
  if (!accepted) {
    const current = await Invitation.findById(invitation._id);
    if (current?.status === 'Accepted' && current.acceptedBy?.toString() === req.user._id.toString()) {
      await ensureTripMembership(trip, req.user);
      const latestTrip = await Trip.findById(invitation.tripId);
      const member = latestTrip?.members.find(
        (item) => item.userId?.toString() === req.user._id.toString()
      );
      return res.status(200).json({
        tripId: invitation.tripId.toString(),
        alreadyAccepted: true,
        preferencesSubmitted: Boolean(member?.preferencesSubmitted),
      });
    }
    return res.status(409).json({ message: 'This invitation is no longer available.' });
  }

  try {
    await ensureTripMembership(trip, req.user);
  } catch (error) {
    await Invitation.updateOne(
      { _id: invitation._id, status: 'Accepted', acceptedBy: req.user._id },
      { $set: { status: 'Pending', acceptedBy: null, acceptedAt: null } }
    );
    throw error;
  }

  const member = (await Trip.findById(trip._id))?.members.find(
    (item) => item.userId?.toString() === req.user._id.toString()
  );
  return res.status(200).json({
    tripId: trip._id.toString(),
    alreadyAccepted: false,
    preferencesSubmitted: Boolean(member?.preferencesSubmitted),
  });
}

async function getInvitation(req, res, next) {
  try {
    const token = invitationTokenFromRequest(req.params.token);
    if (!token) return res.status(404).json({ message: 'Invitation link is invalid or has expired.' });
    if (!ensureDbConnected(res)) return undefined;

    const tokenHash = hashInvitationToken(token);
    const invitation = await Invitation.findOne({ tokenHash });
    if (!invitation) return res.status(404).json({ message: 'Invitation link is invalid or has expired.' });
    if (invitation.email !== req.user.email.trim().toLowerCase()) {
      return res.status(403).json({ message: 'Sign in with the Gmail address this invitation was sent to.' });
    }
    if (invitation.status === 'Rejected') {
      return res.status(410).json({ message: 'You declined this invitation. Ask the organizer to send a new one if you change your mind.' });
    }
    if (invitation.status === 'Accepted' && invitation.acceptedBy?.toString() !== req.user._id.toString()) {
      return res.status(409).json({ message: 'This invitation has already been accepted by another account.' });
    }
    if (invitation.status === 'Pending' && invitation.expiresAt <= new Date()) {
      return res.status(410).json({ message: 'This invitation has expired. Ask the organizer to send a new one.' });
    }

    const trip = await Trip.findById(invitation.tripId);
    if (!trip) return res.status(404).json({ message: 'The trip for this invitation is no longer available.' });
    if (invitation.status === 'Accepted') await ensureTripMembership(trip, req.user);
    return res.status(200).json({
      invitation: {
        status: invitation.status,
        expiresAt: invitation.expiresAt,
        email: invitation.email,
        preferencesSubmitted: trip.members.some(
          (member) => member.userId?.toString() === req.user._id.toString() && member.preferencesSubmitted
        ),
      },
      trip: {
        id: trip._id.toString(),
        name: trip.name,
        destination: trip.destination,
        startDate: trip.startDate,
        endDate: trip.endDate,
        coverImage: trip.coverImage,
      },
    });
  } catch (error) {
    return next(error);
  }
}

async function acceptInvitation(req, res, next) {
  try {
    const token = invitationTokenFromRequest(req.params.token);
    if (!token) return res.status(404).json({ message: 'Invitation link is invalid or has expired.' });
    if (!ensureDbConnected(res)) return undefined;

    const tokenHash = hashInvitationToken(token);
    const invitation = await Invitation.findOne({ tokenHash });
    if (!invitation) return res.status(404).json({ message: 'Invitation link is invalid or has expired.' });
    return await acceptInvitationDocument(invitation, req, res);
  } catch (error) {
    return next(error);
  }
}

async function acceptMyInvitation(req, res, next) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.invitationId)) {
      return res.status(400).json({ message: 'Invalid invitation ID.' });
    }
    if (!ensureDbConnected(res)) return undefined;

    const invitation = await Invitation.findById(req.params.invitationId);
    if (!invitation) return res.status(404).json({ message: 'Invitation not found.' });
    return await acceptInvitationDocument(invitation, req, res);
  } catch (error) {
    return next(error);
  }
}

async function declineMyInvitation(req, res, next) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.invitationId)) {
      return res.status(400).json({ message: 'Invalid invitation ID.' });
    }
    if (!ensureDbConnected(res)) return undefined;

    const email = req.user.email.trim().toLowerCase();
    const invitation = await Invitation.findById(req.params.invitationId);
    if (!invitation) return res.status(404).json({ message: 'Invitation not found.' });
    if (invitation.email !== email) {
      return res.status(403).json({ message: 'This invitation was sent to a different Gmail address.' });
    }
    if (invitation.status === 'Accepted') {
      return res.status(409).json({ message: 'You have already accepted this invitation.' });
    }
    if (invitation.status === 'Rejected') {
      return res.status(200).json({ invitationId: invitation._id.toString(), status: 'Rejected', alreadyDeclined: true });
    }

    const updated = await Invitation.findOneAndUpdate(
      { _id: invitation._id, email, status: 'Pending' },
      { $set: { status: 'Rejected' } },
      { new: true }
    );
    if (!updated) {
      return res.status(409).json({ message: 'This invitation is no longer available.' });
    }
    return res.status(200).json({ invitationId: updated._id.toString(), status: 'Rejected', alreadyDeclined: false });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  listTripInvitations,
  addTripInvitation,
  removeTripInvitation,
  resendTripInvitation,
  listMyInvitations,
  getInvitation,
  acceptInvitation,
  acceptMyInvitation,
  declineMyInvitation,
};

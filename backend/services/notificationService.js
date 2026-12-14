const crypto = require('crypto');
const { sendItineraryReviewNotification } = require('./emailService');

const MAX_TRIP_NOTIFICATIONS = 100;

function hasSmtpConfigured() {
  return Boolean(
    process.env.SMTP_HOST?.trim() &&
    process.env.SMTP_USER?.trim() &&
    process.env.SMTP_PASS
  );
}

/**
 * Appends deduplicated in-app notifications for accepted trip members other than the actor.
 * Optionally dispatches best-effort email alerts when SMTP is configured.
 */
function appendTripNotifications(trip, {
  actorUserId = null,
  actorName = '',
  type = 'itinerary_review',
  title,
  message,
  version = 0,
  dedupePrefix,
  sendEmail = false,
} = {}) {
  if (!trip || !Array.isArray(trip.members) || !title || !message || !dedupePrefix) return [];

  if (!Array.isArray(trip.notifications)) trip.notifications = [];
  const actorIdStr = actorUserId ? actorUserId.toString() : '';
  const created = [];
  const emailTargets = [];

  for (const member of trip.members) {
    const recipientId = member.userId?.toString() || member.id;
    if (!member.userId || !recipientId || recipientId === actorIdStr) continue;
    const dedupeKey = `${dedupePrefix}:${recipientId}`;
    if (trip.notifications.some((existing) => existing.dedupeKey === dedupeKey)) continue;

    const entry = {
      id: `notif-${crypto.randomUUID()}`,
      recipientUserId: member.userId,
      type,
      title: String(title).slice(0, 160),
      message: String(message).slice(0, 400),
      version: Number(version) || 0,
      dedupeKey,
      readAt: null,
      createdAt: new Date(),
    };
    trip.notifications.push(entry);
    created.push(entry);
    if (sendEmail && member.email) emailTargets.push(member.email);
  }

  if (trip.notifications.length > MAX_TRIP_NOTIFICATIONS) {
    trip.notifications = trip.notifications.slice(-MAX_TRIP_NOTIFICATIONS);
  }

  if (emailTargets.length && hasSmtpConfigured()) {
    const clientUrl = (process.env.CLIENT_URL || 'http://localhost:5173')
      .split(',')[0]
      .trim()
      .replace(/\/+$/, '');
    const tripUrl = `${clientUrl}/trips/${trip._id.toString()}`;
    void Promise.allSettled(
      emailTargets.map((to) =>
        sendItineraryReviewNotification({
          to,
          organizerName: actorName,
          trip,
          version,
          reason: message,
          tripUrl,
        })
      )
    );
  }

  return created;
}

module.exports = { appendTripNotifications };

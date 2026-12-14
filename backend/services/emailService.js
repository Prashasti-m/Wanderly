const nodemailer = require('nodemailer');
let cachedTransport = null;
let cachedConfig = null;

function escapeHtml(value) {
  return String(value || '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[char]);
}

function formatDate(date) {
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return date;
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(parsed);
}

function getTransport() {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS;
  const port = Number(process.env.SMTP_PORT || 587);
  if (!host || !user || !pass || !Number.isInteger(port) || port < 1) {
    const error = new Error('Invitation email is not configured. Set SMTP_HOST, SMTP_USER, and SMTP_PASS.');
    error.code = 'EMAIL_NOT_CONFIGURED';
    throw error;
  }
  const secure = process.env.SMTP_SECURE === 'true' || port === 465;
  const from = process.env.SMTP_FROM?.trim() || user;
  if (!cachedTransport || !cachedConfig ||
      cachedConfig.host !== host || cachedConfig.port !== port || cachedConfig.user !== user ||
      cachedConfig.pass !== pass || cachedConfig.secure !== secure || cachedConfig.from !== from) {
    cachedTransport = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: { user, pass },
      pool: true,
      maxConnections: 3,
      maxMessages: 100,
    });
    cachedConfig = { host, port, user, pass, secure, from };
  }
  return { transport: cachedTransport, from };
}

async function sendTripInvitation({ to, organizerName, trip, acceptUrl }) {
  const { transport, from } = getTransport();
  const tripName = escapeHtml(trip.name);
  const destination = escapeHtml(trip.destination);
  const organizer = escapeHtml(organizerName);
  const dates = `${formatDate(trip.startDate)} – ${formatDate(trip.endDate)}`;
  const safeDates = escapeHtml(dates);
  const safeUrl = escapeHtml(acceptUrl);

  const cleanSubject = `${organizerName} invited you to ${trip.name}`.replace(/[\r\n]+/g, ' ').slice(0, 200);
  const result = await transport.sendMail({
    from: `Wanderly <${from}>`,
    to,
    subject: cleanSubject,
    text: `${organizerName} invited you to join ${trip.name} on Wanderly.\n\nDestination: ${trip.destination}\nDates: ${dates}\n\nAccept your invitation: ${acceptUrl}\n\nThis link expires in 7 days.`,
    html: `
      <div style="margin:0;background:#f8fafc;padding:36px 16px;font-family:Arial,Helvetica,sans-serif;color:#172b4d">
        <div style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:20px;overflow:hidden">
          <div style="padding:24px 28px;background:#087e83;color:#fff;font-size:24px;font-weight:700">Wander<span style="color:#ffaa5c">ly</span></div>
          <div style="padding:28px">
            <p style="margin:0 0 12px;font-size:16px">Hi there,</p>
            <h1 style="margin:0 0 12px;font-size:24px;line-height:1.3">${organizer} invited you along!</h1>
            <p style="margin:0 0 22px;color:#475569;line-height:1.6">Join the Wanderly trip workspace and plan this adventure together.</p>
            <div style="padding:18px;border-radius:14px;background:#f8fafc;margin-bottom:24px">
              <p style="margin:0 0 8px;font-size:18px;font-weight:700">${tripName}</p>
              <p style="margin:0 0 6px;color:#087e83;font-weight:600">${destination}</p>
              <p style="margin:0;color:#64748b">${safeDates}</p>
            </div>
            <p style="margin:0 0 24px;text-align:center"><a href="${safeUrl}" style="display:inline-block;padding:14px 24px;border-radius:12px;background:#087e83;color:#fff;text-decoration:none;font-weight:700">Accept Invitation</a></p>
            <p style="margin:0;color:#64748b;font-size:12px;line-height:1.5">This invitation link expires in 7 days. If you did not expect this email, you can ignore it.</p>
          </div>
        </div>
      </div>`,
  });

  if (!result.accepted?.length) {
    const error = new Error('The mail server did not accept the invitation recipient.');
    error.code = 'EMAIL_RECIPIENT_REJECTED';
    throw error;
  }
}

async function sendItineraryReviewNotification({ to, organizerName, trip, version, reason, tripUrl }) {
  const { transport, from } = getTransport();
  const tripName = escapeHtml(trip.name);
  const destination = escapeHtml(trip.destination);
  const organizer = escapeHtml(organizerName || 'Your trip organizer');
  const dates = `${formatDate(trip.startDate)} – ${formatDate(trip.endDate)}`;
  const safeDates = escapeHtml(dates);
  const safeReason = escapeHtml(reason || 'A new itinerary version is ready for your review.');
  const safeUrl = escapeHtml(tripUrl);
  const cleanSubject = `New itinerary v${version} ready for ${trip.name}`.replace(/[\r\n]+/g, ' ').slice(0, 200);

  await transport.sendMail({
    from: `Wanderly <${from}>`,
    to,
    subject: cleanSubject,
    text: `${organizerName || 'Your trip organizer'} updated ${trip.name} (${trip.destination}, ${dates}).\n\n${reason || 'A new itinerary version is ready for your review.'}\n\nReview and approve here: ${tripUrl}`,
    html: `
      <div style="margin:0;background:#f8fafc;padding:32px 16px;font-family:Arial,Helvetica,sans-serif;color:#172b4d">
        <div style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:20px;overflow:hidden">
          <div style="padding:22px 26px;background:#087e83;color:#fff;font-size:22px;font-weight:700">Wander<span style="color:#ffaa5c">ly</span></div>
          <div style="padding:26px">
            <h1 style="margin:0 0 10px;font-size:20px;line-height:1.3">Itinerary v${Number(version) || 1} ready for review</h1>
            <p style="margin:0 0 16px;color:#475569;line-height:1.6">${organizer} updated the plan for <strong>${tripName}</strong>. ${safeReason}</p>
            <div style="padding:16px;border-radius:14px;background:#f8fafc;margin-bottom:20px">
              <p style="margin:0 0 4px;font-weight:700">${destination}</p>
              <p style="margin:0;color:#64748b;font-size:13px">${safeDates}</p>
            </div>
            <p style="margin:0;text-align:center"><a href="${safeUrl}" style="display:inline-block;padding:12px 22px;border-radius:12px;background:#087e83;color:#fff;text-decoration:none;font-weight:700">Review &amp; Approve</a></p>
          </div>
        </div>
      </div>`,
  });
}

module.exports = { sendTripInvitation, sendItineraryReviewNotification };

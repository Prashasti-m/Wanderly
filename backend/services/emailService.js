const https = require('https');

const BREVO_API_URL = 'https://api.brevo.com/v3/smtp/email';
const BREVO_REQUEST_TIMEOUT_MS = 15000;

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

function getBrevoConfig() {
  const apiKey = process.env.BREVO_API_KEY?.trim();
  const senderEmail = process.env.BREVO_SENDER_EMAIL?.trim();
  if (!apiKey || !senderEmail) {
    const error = new Error('Email service is not configured. Set BREVO_API_KEY and BREVO_SENDER_EMAIL.');
    error.code = 'EMAIL_NOT_CONFIGURED';
    throw error;
  }
  return {
    apiKey,
    sender: {
      email: senderEmail,
      name: process.env.BREVO_SENDER_NAME?.trim() || 'Wanderly',
    },
  };
}

function isEmailConfigured() {
  return Boolean(process.env.BREVO_API_KEY?.trim() && process.env.BREVO_SENDER_EMAIL?.trim());
}

function safeProviderCode(value) {
  return typeof value === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(value) ? value : '';
}

function logEmailFailure(error) {
  const details = [error.code || 'EMAIL_ERROR'];
  if (Number.isInteger(error.statusCode)) details.push(`HTTP ${error.statusCode}`);
  if (error.providerCode) details.push(`Brevo ${error.providerCode}`);
  console.error(`[Email] Brevo delivery failed (${details.join(', ')}).`);
}

function sendBrevoEmail({ to, subject, text, html }) {
  let config;
  try {
    config = getBrevoConfig();
  } catch (error) {
    logEmailFailure(error);
    return Promise.reject(error);
  }
  const { apiKey, sender } = config;
  const body = Buffer.from(JSON.stringify({
    sender,
    to: [{ email: to }],
    subject,
    textContent: text,
    htmlContent: html,
  }));

  return new Promise((resolve, reject) => {
    let settled = false;
    let timeoutHandle;
    const fail = (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutHandle);
      logEmailFailure(error);
      reject(error);
    };

    const request = https.request(BREVO_API_URL, {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'api-key': apiKey,
        'content-type': 'application/json',
        'content-length': body.length,
      },
    }, (response) => {
      const chunks = [];
      let responseLength = 0;
      response.on('data', (chunk) => {
        responseLength += chunk.length;
        if (responseLength <= 64 * 1024) chunks.push(chunk);
      });
      response.on('aborted', () => {
        const error = new Error('Brevo closed the email request before responding.');
        error.code = 'EMAIL_PROVIDER_RESPONSE_ABORTED';
        fail(error);
      });
      response.on('error', () => {
        const error = new Error('Could not read the Brevo email response.');
        error.code = 'EMAIL_PROVIDER_RESPONSE_FAILED';
        fail(error);
      });
      response.on('end', () => {
        if (settled) return;
        const statusCode = response.statusCode || 0;
        if (statusCode < 200 || statusCode >= 300) {
          let responseBody = {};
          if (responseLength <= 64 * 1024) {
            try {
              const parsedBody = JSON.parse(Buffer.concat(chunks).toString('utf8'));
              if (parsedBody && typeof parsedBody === 'object') responseBody = parsedBody;
            } catch {
              responseBody = {};
            }
          }
          const error = new Error(`Brevo rejected the email request (HTTP ${statusCode}).`);
          error.code = 'EMAIL_PROVIDER_REJECTED';
          error.statusCode = statusCode;
          error.providerCode = safeProviderCode(responseBody.code);
          fail(error);
          return;
        }
        settled = true;
        clearTimeout(timeoutHandle);
        resolve({ statusCode });
      });
    });

    timeoutHandle = setTimeout(() => {
      const error = new Error('Brevo email request timed out.');
      error.code = 'EMAIL_PROVIDER_TIMEOUT';
      fail(error);
      request.destroy(error);
    }, BREVO_REQUEST_TIMEOUT_MS);
    request.on('error', (cause) => {
      const error = new Error(
        cause.code === 'EMAIL_PROVIDER_TIMEOUT'
          ? cause.message
          : 'Could not connect to the Brevo email API.'
      );
      error.code = cause.code === 'EMAIL_PROVIDER_TIMEOUT'
        ? 'EMAIL_PROVIDER_TIMEOUT'
        : 'EMAIL_PROVIDER_REQUEST_FAILED';
      fail(error);
    });
    request.end(body);
  });
}

async function sendTripInvitation({ to, organizerName, trip, acceptUrl }) {
  const tripName = escapeHtml(trip.name);
  const destination = escapeHtml(trip.destination);
  const organizer = escapeHtml(organizerName);
  const dates = `${formatDate(trip.startDate)} – ${formatDate(trip.endDate)}`;
  const safeDates = escapeHtml(dates);
  const safeUrl = escapeHtml(acceptUrl);

  const cleanSubject = `${organizerName} invited you to ${trip.name}`.replace(/[\r\n]+/g, ' ').slice(0, 200);
  await sendBrevoEmail({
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
}

async function sendItineraryReviewNotification({ to, organizerName, trip, version, reason, tripUrl }) {
  const tripName = escapeHtml(trip.name);
  const destination = escapeHtml(trip.destination);
  const organizer = escapeHtml(organizerName || 'Your trip organizer');
  const dates = `${formatDate(trip.startDate)} – ${formatDate(trip.endDate)}`;
  const safeDates = escapeHtml(dates);
  const safeReason = escapeHtml(reason || 'A new itinerary version is ready for your review.');
  const safeUrl = escapeHtml(tripUrl);
  const cleanSubject = `New itinerary v${version} ready for ${trip.name}`.replace(/[\r\n]+/g, ' ').slice(0, 200);

  await sendBrevoEmail({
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

async function sendVerificationEmail({ to, name, verifyUrl, expiresHours = 24 }) {
  const safeName = escapeHtml(name || 'Traveler');
  const safeUrl = escapeHtml(verifyUrl);

  await sendBrevoEmail({
    to,
    subject: 'Verify your Wanderly email address',
    text: `Hi ${name || 'there'},\n\nWelcome to Wanderly! Please verify your email address to activate your account:\n${verifyUrl}\n\nThis verification link expires in ${expiresHours} hours. If you did not create a Wanderly account, you can ignore this email.`,
    html: `
      <div style="margin:0;background:#f8fafc;padding:36px 16px;font-family:Arial,Helvetica,sans-serif;color:#172b4d">
        <div style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:20px;overflow:hidden">
          <div style="padding:24px 28px;background:#087e83;color:#fff;font-size:24px;font-weight:700">Wander<span style="color:#ffaa5c">ly</span></div>
          <div style="padding:28px">
            <p style="margin:0 0 12px;font-size:16px">Hi ${safeName},</p>
            <h1 style="margin:0 0 12px;font-size:22px;line-height:1.3">Confirm your email address</h1>
            <p style="margin:0 0 22px;color:#475569;line-height:1.6">Thanks for signing up for Wanderly! Click the button below to verify that you own this email address and unlock your trip planning workspace.</p>
            <p style="margin:0 0 24px;text-align:center"><a href="${safeUrl}" style="display:inline-block;padding:14px 26px;border-radius:12px;background:#087e83;color:#fff;text-decoration:none;font-weight:700">Verify Email Address</a></p>
            <p style="margin:0;color:#64748b;font-size:12px;line-height:1.5">This verification link expires in ${expiresHours} hours and can only be used once. If you did not create a Wanderly account, you can safely ignore this message.</p>
          </div>
        </div>
      </div>`,
  });
}

async function sendEmailChangeAuthorizationEmail({
  to,
  name,
  pendingEmail,
  verifyUrl,
  expiresHours = 24,
}) {
  const safeName = escapeHtml(name || 'Traveler');
  const safePendingEmail = escapeHtml(pendingEmail);
  const safeUrl = escapeHtml(verifyUrl);

  await sendBrevoEmail({
    to,
    subject: 'Confirm your Wanderly email change',
    text: `Hi ${name || 'there'},\n\nA request was made to change your Wanderly email address to ${pendingEmail}. Confirm that you made this request:\n${verifyUrl}\n\nThis link expires in ${expiresHours} hours. If you did not request this change, ignore this email; your current address will remain unchanged.`,
    html: `
      <div style="margin:0;background:#f8fafc;padding:36px 16px;font-family:Arial,Helvetica,sans-serif;color:#172b4d">
        <div style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:20px;overflow:hidden">
          <div style="padding:24px 28px;background:#087e83;color:#fff;font-size:24px;font-weight:700">Wander<span style="color:#ffaa5c">ly</span></div>
          <div style="padding:28px">
            <p style="margin:0 0 12px;font-size:16px">Hi ${safeName},</p>
            <h1 style="margin:0 0 12px;font-size:22px;line-height:1.3">Confirm your email change</h1>
            <p style="margin:0 0 12px;color:#475569;line-height:1.6">A request was made to change your Wanderly email address to:</p>
            <p style="margin:0 0 22px;font-weight:700">${safePendingEmail}</p>
            <p style="margin:0 0 24px;text-align:center"><a href="${safeUrl}" style="display:inline-block;padding:14px 26px;border-radius:12px;background:#087e83;color:#fff;text-decoration:none;font-weight:700">Confirm This Request</a></p>
            <p style="margin:0;color:#64748b;font-size:12px;line-height:1.5">This link expires in ${expiresHours} hours. If you did not request this change, ignore this email; your current address will remain unchanged.</p>
          </div>
        </div>
      </div>`,
  });
}

async function sendEmailChangeVerificationEmail({ to, name, verifyUrl, expiresHours = 24 }) {
  const safeName = escapeHtml(name || 'Traveler');
  const safeUrl = escapeHtml(verifyUrl);

  await sendBrevoEmail({
    to,
    subject: 'Verify your new Wanderly email address',
    text: `Hi ${name || 'there'},\n\nConfirm that you own this email address to finish changing the email on your Wanderly account:\n${verifyUrl}\n\nThis link expires in ${expiresHours} hours. If you did not request this change, ignore this email.`,
    html: `
      <div style="margin:0;background:#f8fafc;padding:36px 16px;font-family:Arial,Helvetica,sans-serif;color:#172b4d">
        <div style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:20px;overflow:hidden">
          <div style="padding:24px 28px;background:#087e83;color:#fff;font-size:24px;font-weight:700">Wander<span style="color:#ffaa5c">ly</span></div>
          <div style="padding:28px">
            <p style="margin:0 0 12px;font-size:16px">Hi ${safeName},</p>
            <h1 style="margin:0 0 12px;font-size:22px;line-height:1.3">Verify your new email address</h1>
            <p style="margin:0 0 22px;color:#475569;line-height:1.6">Confirm that you own this address to finish changing the email on your Wanderly account.</p>
            <p style="margin:0 0 24px;text-align:center"><a href="${safeUrl}" style="display:inline-block;padding:14px 26px;border-radius:12px;background:#087e83;color:#fff;text-decoration:none;font-weight:700">Verify New Address</a></p>
            <p style="margin:0;color:#64748b;font-size:12px;line-height:1.5">This link expires in ${expiresHours} hours. If you did not request this change, ignore this email.</p>
          </div>
        </div>
      </div>`,
  });
}

async function sendPasswordResetEmail({ to, name, resetUrl, expiresMinutes = 20 }) {
  const safeName = escapeHtml(name || 'Traveler');
  const safeUrl = escapeHtml(resetUrl);

  await sendBrevoEmail({
    to,
    subject: 'Reset your Wanderly password',
    text: `Hi ${name || 'there'},\n\nWe received a request to reset your Wanderly account password.\n\nUse this link within ${expiresMinutes} minutes to set a new password:\n${resetUrl}\n\nThis link can only be used once. If you did not request a password reset, you can ignore this email and your password will remain unchanged.`,
    html: `
      <div style="margin:0;background:#f8fafc;padding:36px 16px;font-family:Arial,Helvetica,sans-serif;color:#172b4d">
        <div style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:20px;overflow:hidden">
          <div style="padding:24px 28px;background:#087e83;color:#fff;font-size:24px;font-weight:700">Wander<span style="color:#ffaa5c">ly</span></div>
          <div style="padding:28px">
            <p style="margin:0 0 12px;font-size:16px">Hi ${safeName},</p>
            <h1 style="margin:0 0 12px;font-size:22px;line-height:1.3">Reset your password</h1>
            <p style="margin:0 0 22px;color:#475569;line-height:1.6">We received a request to reset your Wanderly password. Click the button below within <strong>${expiresMinutes} minutes</strong> to choose a new password.</p>
            <p style="margin:0 0 24px;text-align:center"><a href="${safeUrl}" style="display:inline-block;padding:14px 26px;border-radius:12px;background:#087e83;color:#fff;text-decoration:none;font-weight:700">Reset Password</a></p>
            <p style="margin:0;color:#64748b;font-size:12px;line-height:1.5">This reset link expires in ${expiresMinutes} minutes and can only be used once. If you didn’t request this, you can safely ignore this email.</p>
          </div>
        </div>
      </div>`,
  });
}

module.exports = {
  sendTripInvitation,
  sendItineraryReviewNotification,
  sendVerificationEmail,
  sendEmailChangeAuthorizationEmail,
  sendEmailChangeVerificationEmail,
  sendPasswordResetEmail,
  isEmailConfigured,
};

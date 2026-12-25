const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

const User = require('../models/User');
const authController = require('../controllers/authController');
const invitationController = require('../controllers/invitationController');
const tripController = require('../controllers/tripController');
const { protect } = require('../middleware/authMiddleware');
const emailService = require('../services/emailService');
const {
  isValidEmailFormat,
  validatePasswordStrength,
} = require('../utils/authValidation');

function mockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

function createInMemoryUserStore() {
  const records = [];

  const toDoc = (row) => {
    const doc = {
      ...row,
      async save() {
        const idx = records.findIndex((r) => r._id.toString() === doc._id.toString());
        if (idx !== -1) {
          records[idx] = { ...records[idx], ...doc };
        }
        return doc;
      },
      toJSON() {
        return new User(doc).toJSON();
      },
    };
    return doc;
  };

  const wrapQuery = (matched) => ({
    select() {
      return Promise.resolve(matched ? toDoc(matched) : null);
    },
    then(onFulfilled, onRejected) {
      return Promise.resolve(matched ? toDoc(matched) : null).then(onFulfilled, onRejected);
    },
  });

  return {
    records,
    async seed(data) {
      const id = data._id || new mongoose.Types.ObjectId();
      const row = {
        _id: id,
        name: data.name || 'Test User',
        email: String(data.email).toLowerCase(),
        passwordHash: data.passwordHash,
        authProvider: data.authProvider || 'local',
        googleId: data.googleId,
        isEmailVerified: data.isEmailVerified ?? false,
        emailVerificationTokenHash: data.emailVerificationTokenHash,
        emailVerificationExpiresAt: data.emailVerificationExpiresAt,
        passwordResetTokenHash: data.passwordResetTokenHash,
        passwordResetExpiresAt: data.passwordResetExpiresAt,
        tokenVersion: data.tokenVersion ?? 0,
        avatarColor: '#087E83',
        homeCity: '',
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      records.push(row);
      return row;
    },
    patches() {
      return [
        [
          User,
          'findOne',
          (query) => {
            const matched = records.find((row) => {
              if (query.email && row.email !== query.email) return false;
              if (
                query.emailVerificationTokenHash &&
                row.emailVerificationTokenHash !== query.emailVerificationTokenHash
              ) {
                return false;
              }
              if (
                query.emailVerificationExpiresAt?.$gt &&
                !(row.emailVerificationExpiresAt && row.emailVerificationExpiresAt > query.emailVerificationExpiresAt.$gt)
              ) {
                return false;
              }
              if (
                query.passwordResetTokenHash &&
                row.passwordResetTokenHash !== query.passwordResetTokenHash
              ) {
                return false;
              }
              if (
                query.passwordResetExpiresAt?.$gt &&
                !(row.passwordResetExpiresAt && row.passwordResetExpiresAt > query.passwordResetExpiresAt.$gt)
              ) {
                return false;
              }
              if (query.googleId && row.googleId !== query.googleId) return false;
              return true;
            });
            return wrapQuery(matched);
          },
        ],
        [
          User,
          'findById',
          (id) => {
            const matched = records.find((row) => row._id.toString() === String(id));
            return wrapQuery(matched);
          },
        ],
        [
          User,
          'exists',
          async (query) => {
            const matched = records.find((row) => {
              if (query._id && row._id.toString() !== String(query._id)) return false;
              if (query.passwordHash?.$exists && !row.passwordHash) return false;
              return true;
            });
            return matched ? { _id: matched._id } : null;
          },
        ],
        [
          User,
          'create',
          async (payload) => {
            const modelInstance = new User(payload);
            const validationErr = modelInstance.validateSync();
            if (validationErr) throw validationErr;
            const row = {
              _id: new mongoose.Types.ObjectId(),
              isEmailVerified: modelInstance.isEmailVerified,
              tokenVersion: modelInstance.tokenVersion,
              ...payload,
              createdAt: new Date(),
              updatedAt: new Date(),
            };
            records.push(row);
            return toDoc(row);
          },
        ],
      ];
    },
  };
}

function withPatched(overrides, fn) {
  const originals = overrides.map(([target, key, replacement]) => {
    const descriptor = Object.getOwnPropertyDescriptor(target, key);
    target[key] = replacement;
    return [target, key, descriptor];
  });
  return Promise.resolve()
    .then(fn)
    .finally(() => {
      for (const [target, key, descriptor] of originals.reverse()) {
        if (descriptor) {
          Object.defineProperty(target, key, descriptor);
        } else {
          delete target[key];
        }
      }
    });
}

test('Auth validation, non-blocking verification, resend, reset, change-password, and invite gate', async (t) => {
  const prevSecret = process.env.JWT_SECRET;
  const prevReadyState = mongoose.connection.readyState;
  process.env.JWT_SECRET = 'wanderly-test-jwt-secret-key-for-security-suite';
  Object.defineProperty(mongoose.connection, 'readyState', { value: 1, configurable: true });
  t.after(() => {
    if (prevSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prevSecret;
    Object.defineProperty(mongoose.connection, 'readyState', {
      value: prevReadyState,
      configurable: true,
    });
  });

  // New User schema defaults isEmailVerified to false
  const schemaUser = new User({ name: 'Default User', email: 'default@gmail.com', passwordHash: 'hash' });
  assert.equal(schemaUser.isEmailVerified, false);

  const store = createInMemoryUserStore();
  const sentEmails = [];
  let shouldFailVerificationEmail = false;

  await withPatched(
    [
      ...store.patches(),
      [emailService, 'isEmailConfigured', () => true],
      [
        emailService,
        'sendVerificationEmail',
        async (payload) => {
          if (shouldFailVerificationEmail) {
            const err = new Error('Brevo unavailable');
            err.code = 'EMAIL_PROVIDER_REQUEST_FAILED';
            throw err;
          }
          sentEmails.push({ type: 'verify', ...payload });
          return { statusCode: 201 };
        },
      ],
      [
        emailService,
        'sendPasswordResetEmail',
        async (payload) => {
          sentEmails.push({ type: 'reset', ...payload });
          return { statusCode: 201 };
        },
      ],
    ],
    async () => {
      // Weak password rejections (short, no uppercase, no number, no special, no lowercase)
      for (const badPassword of ['Abc@1', 'password1!', 'Password!', 'Password123', 'PASSWORD1!']) {
        const res = mockRes();
        await authController.register(
          { body: { name: 'Asha', email: 'asha@gmail.com', password: badPassword }, headers: {} },
          res,
          (e) => { throw e; }
        );
        assert.equal(res.statusCode, 400);
      }

      // Invalid email formats rejected
      for (const badEmail of [
        'notanemail',
        'missingdomain@',
        '@gmail.com',
        'user@localhost',
        'user..name@gmail.com',
        'user name@outlook.com',
        'user@domain..com',
        'user@domain.1',
      ]) {
        assert.equal(isValidEmailFormat(badEmail), false);
        const res = mockRes();
        await authController.register(
          { body: { name: 'Asha', email: badEmail, password: 'Strong@Password1' }, headers: {} },
          res,
          (e) => { throw e; }
        );
        assert.equal(res.statusCode, 400);
      }

      // Non-blocking signup: issues JWT immediately, keeps isEmailVerified=false, sends email
      {
        const res = mockRes();
        await authController.register(
          { body: { name: 'Asha', email: '  Asha.Travel@Gmail.com ', password: 'Strong@Password1' }, headers: {} },
          res,
          (e) => { throw e; }
        );
        assert.equal(res.statusCode, 201);
        assert.ok(res.body.token, 'JWT issued immediately for non-blocking dashboard access');
        assert.equal(res.body.verificationEmailSent, true);
        assert.equal(res.body.user.email, 'asha.travel@gmail.com');
        assert.equal(res.body.user.isEmailVerified, false);
        assert.match(res.body.message, /Your account is ready! Please verify your email/i);
      }

      // Verification email delivery failure does NOT block account creation or auto-login
      shouldFailVerificationEmail = true;
      {
        const res = mockRes();
        await authController.register(
          { body: { name: 'Student', email: '22071A0501@vnrvjiet.in', password: 'Strong@Password1' }, headers: {} },
          res,
          (e) => { throw e; }
        );
        assert.equal(res.statusCode, 201);
        assert.ok(res.body.token, 'User still logged in when Brevo delivery fails');
        assert.equal(res.body.verificationEmailSent, false);
        assert.equal(res.body.user.email, '22071a0501@vnrvjiet.in');
        assert.equal(res.body.user.isEmailVerified, false);
      }
      shouldFailVerificationEmail = false;

      // Custom domain accepted and auto-logged in
      {
        const res = mockRes();
        await authController.register(
          { body: { name: 'Organizer', email: 'team@wanderly-trips.co.in', password: 'Strong@Password1' }, headers: {} },
          res,
          (e) => { throw e; }
        );
        assert.equal(res.statusCode, 201);
        assert.ok(res.body.token);
      }

      // Unverified user CAN log in and pass auth middleware for normal platform features
      let unverifiedToken;
      {
        const res = mockRes();
        await authController.login(
          { body: { email: 'asha.travel@gmail.com', password: 'Strong@Password1' } },
          res,
          (e) => { throw e; }
        );
        assert.equal(res.statusCode, 200);
        assert.ok(res.body.token);
        assert.equal(res.body.user.isEmailVerified, false);
        unverifiedToken = res.body.token;
      }

      const ashaRecord = store.records.find((r) => r.email === 'asha.travel@gmail.com');
      {
        const protectRes = mockRes();
        let nextCalled = false;
        await protect(
          { headers: { authorization: `Bearer ${unverifiedToken}` } },
          protectRes,
          () => { nextCalled = true; }
        );
        assert.equal(nextCalled, true, 'Unverified user can access protected trip/dashboard APIs');
      }

      // Unverified user is blocked specifically when attempting to send trip invitations
      {
        const res = mockRes();
        await invitationController.addTripInvitation(
          { user: ashaRecord, params: { tripId: new mongoose.Types.ObjectId().toString() }, body: { email: 'friend@gmail.com' } },
          res,
          (e) => { throw e; }
        );
        assert.equal(res.statusCode, 403);
        assert.equal(res.body.code, 'EMAIL_VERIFICATION_REQUIRED');
      }
      {
        const futureStart = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
        const futureEnd = new Date(Date.now() + 13 * 86400000).toISOString().slice(0, 10);
        const res = mockRes();
        await tripController.createTrip(
          {
            user: ashaRecord,
            body: {
              name: 'Goa Trip',
              startingLocation: 'Hyderabad',
              destination: 'Goa',
              startDate: futureStart,
              endDate: futureEnd,
              expectedMembers: 2,
              budgetPerPerson: 15000,
              vibe: 'Relaxation',
              interests: ['Beaches & Coast'],
              invitedEmails: ['friend@gmail.com'],
            },
          },
          res,
          (e) => { throw e; }
        );
        assert.equal(res.statusCode, 403);
        assert.equal(res.body.code, 'EMAIL_VERIFICATION_REQUIRED');
      }

      // Resend verification email works for unverified user
      {
        const res = mockRes();
        await authController.resendVerification(
          { body: { email: '22071a0501@vnrvjiet.in' }, headers: {} },
          res,
          (e) => { throw e; }
        );
        assert.equal(res.statusCode, 200);
        assert.ok(sentEmails.some((e) => e.type === 'verify' && e.to === '22071a0501@vnrvjiet.in'));
      }

      // Valid verification link sets isEmailVerified = true, hashed & single-use
      const ashaVerifyMail = sentEmails.find((e) => e.type === 'verify' && e.to === 'asha.travel@gmail.com');
      const verifyToken = ashaVerifyMail.verifyUrl.split('/verify-email/')[1];
      assert.equal(
        ashaRecord.emailVerificationTokenHash,
        crypto.createHash('sha256').update(verifyToken).digest('hex')
      );
      {
        const res = mockRes();
        await authController.verifyEmail({ body: { token: verifyToken } }, res, (e) => { throw e; });
        assert.equal(res.statusCode, 200);
        assert.equal(res.body.user.isEmailVerified, true);
      }

      // Already-used or expired verification links rejected
      {
        const resUsed = mockRes();
        await authController.verifyEmail({ body: { token: verifyToken } }, resUsed, (e) => { throw e; });
        assert.equal(resUsed.statusCode, 400);

        const expiredVerifyRaw = crypto.randomBytes(32).toString('base64url');
        const studentRow = store.records.find((r) => r.email === '22071a0501@vnrvjiet.in');
        studentRow.emailVerificationTokenHash = crypto.createHash('sha256').update(expiredVerifyRaw).digest('hex');
        studentRow.emailVerificationExpiresAt = new Date(Date.now() - 60000);
        const resExpired = mockRes();
        await authController.verifyEmail({ body: { token: expiredVerifyRaw } }, resExpired, (e) => { throw e; });
        assert.equal(resExpired.statusCode, 400);
      }

      // Existing verified users retain verification status on login & forgot/reset/change password
      {
        const verifiedHash = await bcrypt.hash('old123', 10);
        const existingVerified = await store.seed({
          name: 'Verified Traveler',
          email: 'verified.user@outlook.com',
          passwordHash: verifiedHash,
          authProvider: 'local',
          isEmailVerified: true,
          tokenVersion: 0,
        });

        const res = mockRes();
        await authController.login(
          { body: { email: 'verified.user@outlook.com', password: 'old123' } },
          res,
          (e) => { throw e; }
        );
        assert.equal(res.statusCode, 200);
        assert.equal(res.body.user.isEmailVerified, true);

        const legacyJwt = jwt.sign({ sub: existingVerified._id.toString() }, process.env.JWT_SECRET, { algorithm: 'HS256' });
        const protectRes = mockRes();
        let nextCalled = false;
        await protect(
          { headers: { authorization: `Bearer ${legacyJwt}` } },
          protectRes,
          () => { nextCalled = true; }
        );
        assert.equal(nextCalled, true);
      }

      // Forgot password + Reset password + Change password session rotation still work cleanly
      {
        const forgotRes = mockRes();
        await authController.forgotPassword(
          { body: { email: 'asha.travel@gmail.com' }, headers: {} },
          forgotRes,
          (e) => { throw e; }
        );
        assert.equal(forgotRes.statusCode, 200);
        assert.match(forgotRes.body.message, /if an account exists/i);

        const unknownForgotRes = mockRes();
        await authController.forgotPassword(
          { body: { email: 'nobody@unknown-domain.org' }, headers: {} },
          unknownForgotRes,
          (e) => { throw e; }
        );
        assert.equal(unknownForgotRes.statusCode, 200);

        const resetMail = sentEmails.find((e) => e.type === 'reset' && e.to === 'asha.travel@gmail.com');
        const resetToken = resetMail.resetUrl.split('/reset-password/')[1];
        const resetRes = mockRes();
        await authController.resetPassword(
          { body: { token: resetToken, password: 'Reset@Password2', confirmPassword: 'Reset@Password2' } },
          resetRes,
          (e) => { throw e; }
        );
        assert.equal(resetRes.statusCode, 200);

        const wrongChangeRes = mockRes();
        await authController.changePassword(
          {
            user: { _id: ashaRecord._id },
            body: { currentPassword: 'Wrong@12', newPassword: 'Changed@Password3', confirmNewPassword: 'Changed@Password3' },
          },
          wrongChangeRes,
          (e) => { throw e; }
        );
        assert.equal(wrongChangeRes.statusCode, 401);

        const changeRes = mockRes();
        await authController.changePassword(
          {
            user: { _id: ashaRecord._id },
            body: { currentPassword: 'Reset@Password2', newPassword: 'Changed@Password3', confirmNewPassword: 'Changed@Password3' },
          },
          changeRes,
          (e) => { throw e; }
        );
        assert.equal(changeRes.statusCode, 200);
        assert.ok(changeRes.body.token);
        assert.equal(changeRes.body.user.isEmailVerified, true);
      }
    }
  );
});

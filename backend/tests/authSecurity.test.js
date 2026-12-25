const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

const User = require('../models/User');
const authController = require('../controllers/authController');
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
        isEmailVerified: data.isEmailVerified,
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

test('Auth validation & lifecycle covers all 16 password, email, verification, reset, and change-password scenarios', async (t) => {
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

  const store = createInMemoryUserStore();
  const sentEmails = [];

  await withPatched(
    [
      ...store.patches(),
      [emailService, 'isEmailConfigured', () => true],
      [
        emailService,
        'sendVerificationEmail',
        async (payload) => {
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
      // 1. Signup with a 6-character password -> Reject
      {
        const res = mockRes();
        await authController.register(
          { body: { name: 'Asha', email: 'asha@gmail.com', password: 'Abc@1' }, headers: {} },
          res,
          (e) => { throw e; }
        );
        assert.equal(res.statusCode, 400);
        assert.match(res.body.message, /8 characters/i);
      }

      // 2. Signup with a password missing an uppercase letter -> Reject
      {
        const res = mockRes();
        await authController.register(
          { body: { name: 'Asha', email: 'asha@gmail.com', password: 'password1!' }, headers: {} },
          res,
          (e) => { throw e; }
        );
        assert.equal(res.statusCode, 400);
        assert.match(res.body.message, /uppercase/i);
      }

      // 3. Signup with a password missing a number -> Reject
      {
        const res = mockRes();
        await authController.register(
          { body: { name: 'Asha', email: 'asha@gmail.com', password: 'Password!' }, headers: {} },
          res,
          (e) => { throw e; }
        );
        assert.equal(res.statusCode, 400);
        assert.match(res.body.message, /number/i);
      }

      // Also reject missing special char & missing lowercase
      assert.equal(validatePasswordStrength('Password123').valid, false);
      assert.equal(validatePasswordStrength('PASSWORD1!').valid, false);

      // 8. Signup with invalid email formats -> Reject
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
        assert.equal(isValidEmailFormat(badEmail), false, `Expected invalid email: ${badEmail}`);
        const res = mockRes();
        await authController.register(
          { body: { name: 'Asha', email: badEmail, password: 'Strong@Password1' }, headers: {} },
          res,
          (e) => { throw e; }
        );
        assert.equal(res.statusCode, 400);
      }

      // 4 & 5. Signup with valid Gmail address & strong password -> Accept + sends verification email
      {
        const res = mockRes();
        await authController.register(
          { body: { name: 'Asha', email: '  Asha.Travel@Gmail.com ', password: 'Strong@Password1' }, headers: {} },
          res,
          (e) => { throw e; }
        );
        assert.equal(res.statusCode, 201);
        assert.equal(res.body.requiresEmailVerification, true);
        assert.equal(res.body.verificationEmailSent, true);
        assert.equal(res.body.user.email, 'asha.travel@gmail.com');
        assert.equal(res.body.token, undefined);
      }

      // 6. Signup with a valid @vnrvjiet.in address -> Accept
      {
        const res = mockRes();
        await authController.register(
          { body: { name: 'Student', email: '22071A0501@vnrvjiet.in', password: 'Strong@Password1' }, headers: {} },
          res,
          (e) => { throw e; }
        );
        assert.equal(res.statusCode, 201);
        assert.equal(res.body.user.email, '22071a0501@vnrvjiet.in');
      }

      // 7. Signup with a valid custom-domain email (Outlook, custom org, etc.) -> Accept
      {
        const res = mockRes();
        await authController.register(
          { body: { name: 'Organizer', email: 'team@wanderly-trips.co.in', password: 'Strong@Password1' }, headers: {} },
          res,
          (e) => { throw e; }
        );
        assert.equal(res.statusCode, 201);
        assert.equal(res.body.user.email, 'team@wanderly-trips.co.in');
      }

      // Unverified account cannot log in until email verification link is clicked
      {
        const res = mockRes();
        await authController.login(
          { body: { email: 'asha.travel@gmail.com', password: 'Strong@Password1' } },
          res,
          (e) => { throw e; }
        );
        assert.equal(res.statusCode, 403);
        assert.equal(res.body.code, 'EMAIL_NOT_VERIFIED');
      }

      // Verify email token is hashed in DB & single-use works
      const ashaVerifyMail = sentEmails.find((e) => e.type === 'verify' && e.to === 'asha.travel@gmail.com');
      assert.ok(ashaVerifyMail);
      const verifyToken = ashaVerifyMail.verifyUrl.split('/verify-email/')[1];
      assert.ok(verifyToken.length >= 32);
      const ashaRecord = store.records.find((r) => r.email === 'asha.travel@gmail.com');
      assert.equal(
        ashaRecord.emailVerificationTokenHash,
        crypto.createHash('sha256').update(verifyToken).digest('hex'),
        'Verification token stored only as SHA-256 hash'
      );
      assert.equal(ashaRecord.toJSON ? ashaRecord.toJSON().emailVerificationTokenHash : undefined, undefined);

      {
        const res = mockRes();
        await authController.verifyEmail({ body: { token: verifyToken } }, res, (e) => { throw e; });
        assert.equal(res.statusCode, 200);
        assert.ok(res.body.token);
        assert.equal(res.body.user.isEmailVerified, true);
      }

      // Reusing verification token fails
      {
        const res = mockRes();
        await authController.verifyEmail({ body: { token: verifyToken } }, res, (e) => { throw e; });
        assert.equal(res.statusCode, 400);
      }

      // 9. Forgot password with a registered email -> Send reset link + generic message
      {
        const res = mockRes();
        await authController.forgotPassword(
          { body: { email: 'asha.travel@gmail.com' }, headers: {} },
          res,
          (e) => { throw e; }
        );
        assert.equal(res.statusCode, 200);
        assert.match(res.body.message, /if an account exists/i);
      }

      // 10. Forgot password with an unregistered email -> Exact same generic response, no email sent
      const mailCountBeforeUnknown = sentEmails.length;
      {
        const res = mockRes();
        await authController.forgotPassword(
          { body: { email: 'nobody@unknown-domain.org' }, headers: {} },
          res,
          (e) => { throw e; }
        );
        assert.equal(res.statusCode, 200);
        assert.match(res.body.message, /if an account exists/i);
        assert.equal(sentEmails.length, mailCountBeforeUnknown);
      }

      // Login BEFORE reset to capture an active session JWT that should become invalidated on reset
      let oldSessionJwt;
      {
        const res = mockRes();
        await authController.login(
          { body: { email: 'asha.travel@gmail.com', password: 'Strong@Password1' } },
          res,
          (e) => { throw e; }
        );
        assert.equal(res.statusCode, 200);
        oldSessionJwt = res.body.token;
      }

      // 11. Reset password using a valid token -> Success
      const resetMail = sentEmails.find((e) => e.type === 'reset' && e.to === 'asha.travel@gmail.com');
      assert.ok(resetMail);
      const resetToken = resetMail.resetUrl.split('/reset-password/')[1];
      assert.notEqual(
        ashaRecord.passwordResetTokenHash,
        resetToken,
        'Reset token must be hashed in DB'
      );

      {
        const res = mockRes();
        await authController.resetPassword(
          {
            body: {
              token: resetToken,
              password: 'Reset@Password2',
              confirmPassword: 'Reset@Password2',
            },
          },
          res,
          (e) => { throw e; }
        );
        assert.equal(res.statusCode, 200);
      }

      // Old JWT before reset is now rejected by protect middleware due to tokenVersion increment
      {
        const res = mockRes();
        let nextCalled = false;
        await protect(
          { headers: { authorization: `Bearer ${oldSessionJwt}` } },
          res,
          () => { nextCalled = true; }
        );
        assert.equal(nextCalled, false);
        assert.equal(res.statusCode, 401);
      }

      // 12a. Reset password using already-used token -> Reject
      {
        const res = mockRes();
        await authController.resetPassword(
          {
            body: {
              token: resetToken,
              password: 'Reset@Password3',
              confirmPassword: 'Reset@Password3',
            },
          },
          res,
          (e) => { throw e; }
        );
        assert.equal(res.statusCode, 400);
      }

      // 12b. Reset password using an expired token -> Reject
      {
        const expiredRaw = crypto.randomBytes(32).toString('base64url');
        ashaRecord.passwordResetTokenHash = crypto.createHash('sha256').update(expiredRaw).digest('hex');
        ashaRecord.passwordResetExpiresAt = new Date(Date.now() - 60000);
        const res = mockRes();
        await authController.resetPassword(
          {
            body: {
              token: expiredRaw,
              password: 'Reset@Password3',
              confirmPassword: 'Reset@Password3',
            },
          },
          res,
          (e) => { throw e; }
        );
        assert.equal(res.statusCode, 400);
      }

      // Log in with reset password to get an active session for Change Password tests
      let activeSessionToken;
      let otherDeviceToken;
      {
        const res1 = mockRes();
        await authController.login(
          { body: { email: 'asha.travel@gmail.com', password: 'Reset@Password2' } },
          res1,
          (e) => { throw e; }
        );
        assert.equal(res1.statusCode, 200);
        activeSessionToken = res1.body.token;
        otherDeviceToken = res1.body.token;
      }

      // 13. Change password with an incorrect current password -> Reject
      {
        const res = mockRes();
        await authController.changePassword(
          {
            user: { _id: ashaRecord._id },
            body: {
              currentPassword: 'WrongCurrent@1',
              newPassword: 'Changed@Password3',
              confirmNewPassword: 'Changed@Password3',
            },
          },
          res,
          (e) => { throw e; }
        );
        assert.equal(res.statusCode, 401);
      }

      // Change password with identical password -> Reject
      {
        const res = mockRes();
        await authController.changePassword(
          {
            user: { _id: ashaRecord._id },
            body: {
              currentPassword: 'Reset@Password2',
              newPassword: 'Reset@Password2',
              confirmNewPassword: 'Reset@Password2',
            },
          },
          res,
          (e) => { throw e; }
        );
        assert.equal(res.statusCode, 400);
      }

      // 14. Change password with valid current password and strong new password -> Success + rotates tokenVersion
      let refreshedToken;
      {
        const res = mockRes();
        await authController.changePassword(
          {
            user: { _id: ashaRecord._id },
            body: {
              currentPassword: 'Reset@Password2',
              newPassword: 'Changed@Password3',
              confirmNewPassword: 'Changed@Password3',
            },
          },
          res,
          (e) => { throw e; }
        );
        assert.equal(res.statusCode, 200);
        assert.ok(res.body.token);
        refreshedToken = res.body.token;
        assert.notEqual(refreshedToken, activeSessionToken);
      }

      // Previous session token is invalidated; newly returned session token remains valid
      {
        const resOld = mockRes();
        let oldPassed = false;
        await protect({ headers: { authorization: `Bearer ${otherDeviceToken}` } }, resOld, () => { oldPassed = true; });
        assert.equal(oldPassed, false);
        assert.equal(resOld.statusCode, 401);

        const resNew = mockRes();
        let newPassed = false;
        await protect({ headers: { authorization: `Bearer ${refreshedToken}` } }, resNew, () => { newPassed = true; });
        assert.equal(newPassed, true);
      }

      // 15. Login using updated password -> Success (old password fails)
      {
        const failRes = mockRes();
        await authController.login(
          { body: { email: 'asha.travel@gmail.com', password: 'Reset@Password2' } },
          failRes,
          (e) => { throw e; }
        );
        assert.equal(failRes.statusCode, 401);

        const okRes = mockRes();
        await authController.login(
          { body: { email: 'asha.travel@gmail.com', password: 'Changed@Password3' } },
          okRes,
          (e) => { throw e; }
        );
        assert.equal(okRes.statusCode, 200);
        assert.ok(okRes.body.token);
      }

      // 16. Existing legacy user (6-char password, no isEmailVerified / tokenVersion stored) still logs in cleanly
      {
        const legacyHash = await bcrypt.hash('old123', 10);
        const legacyRow = await store.seed({
          name: 'Legacy Traveler',
          email: 'legacy.user@outlook.com',
          passwordHash: legacyHash,
          authProvider: 'local',
          isEmailVerified: undefined,
          tokenVersion: 0,
        });

        const res = mockRes();
        await authController.login(
          { body: { email: 'legacy.user@outlook.com', password: 'old123' } },
          res,
          (e) => { throw e; }
        );
        assert.equal(res.statusCode, 200);
        assert.ok(res.body.token);

        // Legacy JWT without `tv` claim still works with protect middleware
        const legacyJwt = jwt.sign({ sub: legacyRow._id.toString() }, process.env.JWT_SECRET, { algorithm: 'HS256' });
        const protectRes = mockRes();
        let nextCalled = false;
        await protect(
          { headers: { authorization: `Bearer ${legacyJwt}` } },
          protectRes,
          () => { nextCalled = true; }
        );
        assert.equal(nextCalled, true);
      }
    }
  );
});

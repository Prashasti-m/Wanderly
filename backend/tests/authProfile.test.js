const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const User = require('../models/User');
const Trip = require('../models/Trip');
const authController = require('../controllers/authController');
const emailService = require('../services/emailService');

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
        if (descriptor) Object.defineProperty(target, key, descriptor);
        else delete target[key];
      }
    });
}

function createStore() {
  const records = [];
  const makeDocument = (record) => {
    const document = { ...record };
    document.save = async () => {
      Object.assign(record, Object.fromEntries(
        Object.entries(document).filter(([key]) => key !== 'save')
      ));
      return document;
    };
    return document;
  };
  const matches = (record, query) => Object.entries(query).every(([key, value]) => {
    if (key === 'emailChangeExpiresAt') {
      return record.emailChangeExpiresAt && record.emailChangeExpiresAt > value.$gt;
    }
    return record[key] === value;
  });
  const query = (record) => ({
    select() {
      return Promise.resolve(record ? makeDocument(record) : null);
    },
    then(resolve, reject) {
      return Promise.resolve(record ? makeDocument(record) : null).then(resolve, reject);
    },
  });

  const record = {
    _id: new mongoose.Types.ObjectId(),
    name: 'Wanderly Traveler',
    email: 'traveler@example.com',
    pendingEmail: undefined,
    emailChangeTokenHash: undefined,
    emailChangeTokenStage: undefined,
    emailChangeExpiresAt: undefined,
    emailVerificationTokenHash: undefined,
    emailVerificationExpiresAt: undefined,
    isEmailVerified: true,
    authProvider: 'local',
    tokenVersion: 0,
    avatarColor: '#087E83',
    homeCity: '',
    phoneNumber: '',
    bio: '',
    pronouns: '',
    dateOfBirth: '',
    travelInterests: [],
    foodPreferences: [],
    emergencyContactName: '',
    emergencyContactPhone: '',
  };
  records.push(record);

  return {
    record,
    patches() {
      return [
        [User, 'findOne', (filter) => query(records.find((item) => matches(item, filter)))],
      ];
    },
    makeDocument: () => makeDocument(record),
  };
}

test('profile updates validate and save personal details', async (t) => {
  const previousReadyState = mongoose.connection.readyState;
  Object.defineProperty(mongoose.connection, 'readyState', { value: 1, configurable: true });
  t.after(() => {
    Object.defineProperty(mongoose.connection, 'readyState', {
      value: previousReadyState,
      configurable: true,
    });
  });

  const store = createStore();
  await withPatched(store.patches(), async () => {
    const response = mockRes();
    await authController.updateProfile({
      user: store.makeDocument(),
      body: {
        name: '  Casey Traveler  ',
        homeCity: 'Reykjavik',
        phoneNumber: '+354 555 1234',
        bio: 'Always looking for a good trail.',
        pronouns: 'they/them',
        dateOfBirth: '1995-02-14',
        travelInterests: ['Hiking', 'Museums', 'hiking'],
        foodPreferences: ['Vegetarian'],
        emergencyContactName: 'Alex Traveler',
        emergencyContactPhone: '+354 555 4321',
        avatarColor: '#2764D7',
      },
    }, response, (error) => { throw error; });

    assert.equal(response.statusCode, 200);
    assert.equal(store.record.name, 'Casey Traveler');
    assert.deepEqual(store.record.travelInterests, ['Hiking', 'Museums']);
    assert.equal(response.body.user.emergencyContactPhone, '+354 555 4321');

    const invalidResponse = mockRes();
    await authController.updateProfile({
      user: store.makeDocument(),
      body: { phoneNumber: 'abc' },
    }, invalidResponse, (error) => { throw error; });
    assert.equal(invalidResponse.statusCode, 400);
    assert.equal(store.record.phoneNumber, '+354 555 1234');
  });
});

test('email change requires confirmation at both old and new addresses', async (t) => {
  const previousReadyState = mongoose.connection.readyState;
  const previousClientUrl = process.env.CLIENT_URL;
  process.env.CLIENT_URL = 'http://localhost:5173';
  Object.defineProperty(mongoose.connection, 'readyState', { value: 1, configurable: true });
  t.after(() => {
    if (previousClientUrl === undefined) delete process.env.CLIENT_URL;
    else process.env.CLIENT_URL = previousClientUrl;
    Object.defineProperty(mongoose.connection, 'readyState', {
      value: previousReadyState,
      configurable: true,
    });
  });

  const store = createStore();
  const sentEmails = [];
  const tripUpdates = [];
  await withPatched([
    ...store.patches(),
    [emailService, 'isEmailConfigured', () => true],
    [emailService, 'sendEmailChangeAuthorizationEmail', async (email) => sentEmails.push({ type: 'authorize', ...email })],
    [emailService, 'sendEmailChangeVerificationEmail', async (email) => sentEmails.push({ type: 'verify', ...email })],
    [Trip, 'updateMany', async (...args) => { tripUpdates.push(args); return { modifiedCount: 1 }; }],
  ], async () => {
    const requestResponse = mockRes();
    await authController.requestEmailChange({
      user: store.makeDocument(),
      body: { email: 'new-address@example.com' },
      headers: { origin: 'http://localhost:5173' },
    }, requestResponse, (error) => { throw error; });

    assert.equal(requestResponse.statusCode, 200);
    assert.equal(store.record.email, 'traveler@example.com');
    assert.equal(sentEmails[0].to, 'traveler@example.com');

    const authorizationToken = sentEmails[0].verifyUrl.split('/').pop();
    const authorizeResponse = mockRes();
    await authController.verifyEmailChange({
      body: { token: authorizationToken },
      headers: { origin: 'http://localhost:5173' },
    }, authorizeResponse, (error) => { throw error; });
    assert.equal(authorizeResponse.body.stage, 'current-confirmed');
    assert.equal(store.record.email, 'traveler@example.com');
    assert.equal(sentEmails[1].to, 'new-address@example.com');

    const newAddressToken = sentEmails[1].verifyUrl.split('/').pop();
    const verifyResponse = mockRes();
    await authController.verifyEmailChange({
      body: { token: newAddressToken },
      headers: { origin: 'http://localhost:5173' },
    }, verifyResponse, (error) => { throw error; });
    assert.equal(verifyResponse.statusCode, 200);
    assert.equal(verifyResponse.body.stage, 'updated');
    assert.equal(store.record.email, 'new-address@example.com');
    assert.equal(store.record.pendingEmail, undefined);
    assert.equal(tripUpdates.length, 1);
    assert.equal(tripUpdates[0][1].$set['members.$[member].email'], 'new-address@example.com');
    assert.equal(store.record.emailChangeTokenHash, undefined);
    const reusedTokenResponse = mockRes();
    await authController.verifyEmailChange({
      body: { token: newAddressToken },
      headers: { origin: 'http://localhost:5173' },
    }, reusedTokenResponse, (error) => { throw error; });
    assert.equal(reusedTokenResponse.statusCode, 400);
  });
});

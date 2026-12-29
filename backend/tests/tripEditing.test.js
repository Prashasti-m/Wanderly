const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const Trip = require('../models/Trip');
const Invitation = require('../models/Invitation');
const {
  createTrip,
  finalizeTripDraft,
  updateTripDraft,
  updateTripDetails,
  deleteTrip,
  saveTripPreferences,
  markTripNotificationsRead,
  serializeTrip,
} = require('../controllers/tripController');
const {
  reopenItinerary,
  approveItinerary,
} = require('../controllers/itineraryController');
const { _testOnly: itineraryInternals } = require('../services/itineraryService');
const { resetGoogleMapsState } = require('../services/googleMapsService');
const { appendTripNotifications } = require('../services/notificationService');
const { _testOnly: tripDateInternals } = require('../controllers/tripController');
const { retryTripGeneration } = require('../controllers/tripController');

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

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

test('trip dates reject past starts and inverted ranges, and derive active/completed status from date-only values', () => {
  assert.equal(
    tripDateInternals.validateTripDateRange('2027-01-09', '2027-01-12', '2027-01-10'),
    'Starting date cannot be in the past.'
  );
  assert.equal(
    tripDateInternals.validateTripDateRange('2027-01-10', '2027-01-09', '2027-01-10'),
    'Ending date cannot be earlier than starting date.'
  );
  assert.equal(tripDateInternals.validateTripDateRange('2027-01-10', '2027-01-10', '2027-01-10'), '');

  assert.equal(tripDateInternals.dateBasedTripStatus({ status: 'Planning', startDate: '2027-01-10', endDate: '2027-01-12' }, '2027-01-10'), 'Confirmed');
  assert.equal(tripDateInternals.dateBasedTripStatus({ status: 'Planning', startDate: '2027-01-01', endDate: '2027-01-09' }, '2027-01-10'), 'Completed');
  assert.equal(tripDateInternals.dateBasedTripStatus({ status: 'Draft', startDate: '2027-01-01', endDate: '2027-01-09' }, '2027-01-10'), 'Draft');
  // Incomplete drafts (draft expiry set, no itinerary) stay Draft.
  assert.equal(tripDateInternals.dateBasedTripStatus({ status: 'Draft', draftExpiresAt: new Date(), itinerary: [], startDate: '2027-01-12', endDate: '2027-01-15' }, '2027-01-10'), 'Draft');
  // Successfully finalized drafts transition by date.
  const finalizedFuture = { status: 'Draft', startDate: '2027-01-12', endDate: '2027-01-15' };
  assert.equal(tripDateInternals.dateBasedTripStatus(finalizedFuture, '2027-01-10', { finalized: true }), 'Planning');
  assert.equal(tripDateInternals.dateBasedTripStatus({ ...finalizedFuture, startDate: '2027-01-10' }, '2027-01-10', { finalized: true }), 'Confirmed');
  assert.equal(tripDateInternals.dateBasedTripStatus({ ...finalizedFuture, startDate: '2027-01-01', endDate: '2027-01-09' }, '2027-01-10', { finalized: true }), 'Completed');
  // Trips left in Draft by the old bug (itinerary saved, draft expiry cleared) self-heal.
  assert.equal(tripDateInternals.dateBasedTripStatus({ status: 'Draft', draftExpiresAt: null, itinerary: [{}], startDate: '2027-01-12', endDate: '2027-01-15' }, '2027-01-10'), 'Planning');
  assert.equal(tripDateInternals.utcTodayIsoDate(new Date('2027-01-01T02:00:00+05:30')), '2026-12-31');
});

function makeTripDoc({ creatorId, friendId, status = 'Planning', itineraryStatus = 'Preliminary' } = {}) {
  const doc = new Trip({
    _id: new mongoose.Types.ObjectId(),
    createdBy: creatorId,
    name: 'Weekend Getaway',
    description: 'Initial trip notes',
    destination: 'Hyderabad',
    startingLocation: 'Hyderabad',
    startDate: '2027-06-10',
    endDate: '2027-06-10',
    expectedMembers: 3,
    invitedEmails: ['pending@gmail.com'],
    status,
    budgetPerPerson: 2000,
    vibe: 'Food and Culture',
    interests: ['Street Food'],
    centerCoords: [17.385, 78.4867],
    centerDestination: 'Hyderabad',
    members: [
      {
        id: creatorId.toString(),
        userId: creatorId,
        name: 'Creator',
        email: 'creator@gmail.com',
        role: 'Organizer',
        budget: 2000,
        vibe: 'Food and Culture',
        interests: ['Street Food'],
        foodPreferences: ['Local Street Food'],
        accommodationPreferences: ['Boutique Hotel'],
        activityPreferences: ['Heritage Walks'],
        preferencesSubmitted: true,
        preferencesSubmittedAt: new Date(),
      },
      {
        id: friendId.toString(),
        userId: friendId,
        name: 'Friend',
        email: 'friend@gmail.com',
        role: 'Member',
        budget: 1800,
        vibe: 'Nature',
        interests: ['Photography'],
        preferencesSubmitted: true,
        preferencesSubmittedAt: new Date(),
      },
    ],
    itineraryMeta: {
      status: itineraryStatus,
      version: 1,
      perPersonBudget: 1800,
      totalBudget: 1200,
      budgetBreakdown: { accommodation: 400, food: 400, transport: 150, activities: 200, miscellaneous: 50, total: 1200 },
      approvedBy: [creatorId.toString(), friendId.toString()],
    },
    itinerary: [{
      day: 1,
      date: '2027-06-10',
      title: 'Day 1: Old City',
      activities: [
        { id: 'a1', slot: 'Morning', title: 'Charminar', location: 'Hyderabad', cost: 100, visitDurationMinutes: 90, sourceId: 'node/101', sourceUrl: 'https://www.openstreetmap.org/node/101' },
        { id: 'a2', slot: 'Afternoon', title: 'Museum', location: 'Hyderabad', cost: 100, visitDurationMinutes: 90, sourceId: 'way/102', sourceUrl: 'https://www.openstreetmap.org/way/102' },
        { id: 'a3', slot: 'Evening', title: 'Park', location: 'Hyderabad', cost: 0, visitDurationMinutes: 60, sourceId: 'node/103', sourceUrl: 'https://www.openstreetmap.org/node/103' },
      ],
      foodRecommendations: [{ name: 'Spice House', location: 'Hyderabad', recommendation: 'Biryani', sourceId: 'node/201', sourceUrl: 'https://www.openstreetmap.org/node/201' }],
      budgetBreakdown: { accommodation: 400, food: 400, transport: 150, activities: 200, miscellaneous: 50, total: 1200 },
    }],
  });
  doc.updatedAt = new Date('2027-01-01T00:00:00.000Z');
  doc.save = async () => {
    doc.updatedAt = new Date(doc.updatedAt.getTime() + 1000);
    return doc;
  };
  return doc;
}

test('trip editing, extended preferences, reopen, and accepted-member notifications', async (t) => {
  const realFetch = global.fetch;
  const realTripFindById = Trip.findById;
  const realTripFindOneAndUpdate = Trip.findOneAndUpdate;
  const realTripUpdateOne = Trip.updateOne;
  const realTripDeleteOne = Trip.deleteOne;
  const realInvitationFind = Invitation.find;
  const realInvitationDeleteMany = Invitation.deleteMany;
  const realReadyStateDescriptor = Object.getOwnPropertyDescriptor(mongoose.connection, 'readyState');

  const envKeys = [
    'GEMINI_API_KEY', 'GEMINI_MODEL', 'GOOGLE_MAPS_API_KEY',
  ];
  const savedEnv = Object.fromEntries(envKeys.map((k) => [k, process.env[k]]));

  process.env.GEMINI_API_KEY = 'test-key';
  process.env.GEMINI_MODEL = 'gemini-3.5-flash-lite';
  process.env.GOOGLE_MAPS_API_KEY = 'test-gmaps-key';

  Object.defineProperty(mongoose.connection, 'readyState', { configurable: true, value: 1 });
  Invitation.find = () => ({ sort: async () => [] });

  try {
    await t.test('edits draft trips cleanly while blocking launched trips on draft route', async () => {
      const creatorId = new mongoose.Types.ObjectId();
      const friendId = new mongoose.Types.ObjectId();
      const draftDoc = makeTripDoc({ creatorId, friendId, status: 'Draft' });
      draftDoc.itinerary = [];
      Trip.findById = async () => draftDoc;
      Invitation.find = () => ({
        select: async () => [],
        sort: async () => [],
      });

      const res = mockRes();
      await updateTripDraft({
        params: { tripId: draftDoc._id.toString() },
        user: { _id: creatorId, name: 'Creator' },
        body: {
          name: 'Updated Draft Name',
          description: 'Updated draft notes',
          destination: 'Coorg',
          startingLocation: 'Mysuru',
          startDate: '2027-07-01',
          endDate: '2027-07-02',
          memberCount: 4,
          budgetPerPerson: 3000,
          vibe: 'Nature',
          interests: ['Hiking & Trails'],
        },
      }, res, (err) => { throw err; });

      assert.equal(res.statusCode, 200);
      assert.equal(res.body.trip.name, 'Updated Draft Name');
      assert.equal(res.body.trip.destination, 'Coorg');
      assert.equal(res.body.trip.description, 'Updated draft notes');
      assert.equal(res.body.trip.centerCoords.length, 0);

      draftDoc.status = 'Planning';
      const conflictRes = mockRes();
      await updateTripDraft({
        params: { tripId: draftDoc._id.toString() },
        user: { _id: creatorId, name: 'Creator' },
        body: { name: 'Should fail' },
      }, conflictRes, (err) => { throw err; });
      assert.equal(conflictRes.statusCode, 409);
    });

    await t.test('edits active trip details, enforces validations & concurrency, preserves accepted members', async () => {
      const creatorId = new mongoose.Types.ObjectId();
      const friendId = new mongoose.Types.ObjectId();
      const doc = makeTripDoc({ creatorId, friendId, status: 'Planning', itineraryStatus: 'Group Personalized' });
      Trip.findById = async () => doc;

      // Non-organizer rejected
      const forbidden = mockRes();
      await updateTripDetails({
        params: { tripId: doc._id.toString() },
        user: { _id: friendId, name: 'Friend' },
        body: { name: 'Hacked' },
      }, forbidden, (err) => { throw err; });
      assert.equal(forbidden.statusCode, 403);

      // Cannot set fewer travellers than accepted members
      const shrinkRes = mockRes();
      await updateTripDetails({
        params: { tripId: doc._id.toString() },
        user: { _id: creatorId, name: 'Creator' },
        body: { expectedMembers: 1 },
      }, shrinkRes, (err) => { throw err; });
      assert.equal(shrinkRes.statusCode, 400);
      assert.equal(doc.members.length, 2);

      // Concurrency conflict check
      const staleRes = mockRes();
      await updateTripDetails({
        params: { tripId: doc._id.toString() },
        user: { _id: creatorId, name: 'Creator' },
        body: { name: 'New Title', expectedUpdatedAt: '2026-01-01T00:00:00.000Z' },
      }, staleRes, (err) => { throw err; });
      assert.equal(staleRes.statusCode, 409);

      // Metadata-only edit does NOT invalidate approvals or trigger regeneration
      const metaRes = mockRes();
      await updateTripDetails({
        params: { tripId: doc._id.toString() },
        user: { _id: creatorId, name: 'Creator' },
        body: {
          name: 'Hyderabad Food Crawl',
          description: 'Focus on historic cafes and street markets',
          expectedMembers: 4,
          expectedUpdatedAt: doc.updatedAt.toISOString(),
        },
      }, metaRes, (err) => { throw err; });
      assert.equal(metaRes.statusCode, 200);
      assert.equal(metaRes.body.itineraryAffectingChanged, false);
      assert.equal(metaRes.body.trip.description, 'Focus on historic cafes and street markets');
      assert.equal(doc.itineraryMeta.approvedBy.length, 2);
      assert.equal(doc.itineraryMeta.needsRegeneration, false);

      // Itinerary-affecting edit (dates/budget) invalidates approvals, marks needsRegeneration, notifies accepted members
      const editRes = mockRes();
      await updateTripDetails({
        params: { tripId: doc._id.toString() },
        user: { _id: creatorId, name: 'Creator' },
        body: {
          startDate: '2027-06-11',
          endDate: '2027-06-11',
          budgetPerPerson: 1600,
        },
      }, editRes, (err) => { throw err; });
      assert.equal(editRes.statusCode, 200);
      assert.equal(editRes.body.itineraryAffectingChanged, true);
      assert.equal(doc.itineraryMeta.approvedBy.length, 0);
      assert.equal(doc.itineraryMeta.needsRegeneration, true);
      assert.equal(doc.members.length, 2);
      // Creator doesn't get self-notification; Friend gets 1 notification
      assert.equal(editRes.body.trip.notifications.length, 0);
      const friendView = serializeTrip(doc, friendId);
      assert.equal(friendView.notifications.length, 1);
      assert.equal(friendView.unreadNotificationCount, 1);
    });

    await t.test('saves extended customizable member preferences and updates fingerprint & prompt', async () => {
      const creatorId = new mongoose.Types.ObjectId();
      const friendId = new mongoose.Types.ObjectId();
      const doc = makeTripDoc({ creatorId, friendId, status: 'Planning', itineraryStatus: 'Group Personalized' });
      Trip.findById = async () => doc;
      Trip.findOneAndUpdate = async (_query, update) => {
        const set = update.$set || {};
        doc.members[1].budget = set['members.$.budget'];
        doc.members[1].vibe = set['members.$.vibe'];
        doc.members[1].interests = set['members.$.interests'];
        doc.members[1].foodPreferences = set['members.$.foodPreferences'];
        doc.members[1].accommodationPreferences = set['members.$.accommodationPreferences'];
        doc.members[1].activityPreferences = set['members.$.activityPreferences'];
        doc.members[1].preferencesSubmitted = true;
        if (set['itineraryMeta.needsRegeneration'] !== undefined) {
          doc.itineraryMeta.needsRegeneration = set['itineraryMeta.needsRegeneration'];
          doc.itineraryMeta.staleReason = set['itineraryMeta.staleReason'];
        }
        return doc;
      };

      const fpBefore = itineraryInternals.generationFingerprint(doc, 'group');
      const res = mockRes();
      await saveTripPreferences({
        params: { tripId: doc._id.toString() },
        user: { _id: friendId, name: 'Friend' },
        body: {
          budget: 1700,
          vibe: 'Food and Culture, Slow Backpacker',
          interests: ['Photography', 'Sunrise Views'],
          foodPreferences: ['Vegetarian', 'South Indian Filter Coffee'],
          accommodationPreferences: ['Heritage Homestay'],
          activityPreferences: ['Morning Walks', 'Boat Tours'],
        },
      }, res, (err) => { throw err; });

      assert.equal(res.statusCode, 200);
      assert.equal(res.body.trip.members[1].vibe, 'Food and Culture, Slow Backpacker');
      assert.deepEqual(res.body.trip.members[1].foodPreferences, ['Vegetarian', 'South Indian Filter Coffee']);
      assert.deepEqual(res.body.trip.members[1].accommodationPreferences, ['Heritage Homestay']);
      assert.deepEqual(res.body.trip.members[1].activityPreferences, ['Morning Walks', 'Boat Tours']);
      assert.equal(doc.itineraryMeta.needsRegeneration, true);

      const fpAfter = itineraryInternals.generationFingerprint(doc, 'group');
      assert.notEqual(fpBefore, fpAfter);

      const prompt = itineraryInternals.promptFor(
        doc,
        'group',
        { considered: doc.members, perPersonBudget: 1700, groupSize: 2 },
        {
          destinationPoint: { lat: 17.385, lon: 78.4867 },
          originPoint: null,
          attractions: [],
          food: [],
        }
      );
      assert.ok(prompt.includes('South Indian Filter Coffee'));
      assert.ok(prompt.includes('Heritage Homestay'));
      assert.ok(prompt.includes('Morning Walks'));
    });

    await t.test('Save & Regenerate on finalized trip preserves finalized history, clears approvals, and deduplicates notifications', async () => {
      const creatorId = new mongoose.Types.ObjectId();
      const friendId = new mongoose.Types.ObjectId();
      const doc = makeTripDoc({ creatorId, friendId, status: 'Planning', itineraryStatus: 'Finalized' });
      Trip.findById = async () => doc;
      Trip.updateOne = async () => ({ acknowledged: true });
      resetGoogleMapsState();

      global.fetch = async (input, init = {}) => {
        const url = new URL(String(input));
        if (url.hostname === 'places.googleapis.com') {
          const body = JSON.parse(init.body || '{}');
          if (url.pathname.endsWith('/v1/places:searchText') && body.textQuery === 'Coorg') {
            return jsonResponse({
              places: [{
                id: 'center_Coorg',
                displayName: { text: 'Coorg' },
                addressComponents: [{ longText: 'India', shortText: 'IN', types: ['country'] }],
                location: { latitude: 12.3375, longitude: 75.8069 },
                types: ['locality'],
              }],
            });
          }
          if (url.pathname.endsWith('/v1/places:searchNearby')) {
            if (body.includedTypes.includes('restaurant')) {
              return jsonResponse({
                places: [{
                  id: '401', displayName: { text: 'Coorg Spice' }, formattedAddress: 'Madikeri',
                  addressComponents: [{ longText: 'India', shortText: 'IN', types: ['country'] }],
                  location: { latitude: 12.339, longitude: 75.808 }, types: ['restaurant'], primaryType: 'restaurant',
                  googleMapsUri: 'https://maps.google.com/?cid=401',
                }],
              });
            }
            return jsonResponse({
              places: [
                { id: '301', displayName: { text: 'Raja Seat' }, formattedAddress: 'Madikeri', addressComponents: [{ longText: 'India', shortText: 'IN', types: ['country'] }], location: { latitude: 12.34, longitude: 75.81 }, types: ['tourist_attraction'], primaryType: 'tourist_attraction', googleMapsUri: 'https://maps.google.com/?cid=301' },
                { id: '302', displayName: { text: 'Madikeri Museum' }, formattedAddress: 'Madikeri', addressComponents: [{ longText: 'India', shortText: 'IN', types: ['country'] }], location: { latitude: 12.35, longitude: 75.82 }, types: ['museum'], primaryType: 'museum', googleMapsUri: 'https://maps.google.com/?cid=302' },
                { id: '303', displayName: { text: 'Coorg Park' }, formattedAddress: 'Madikeri', addressComponents: [{ longText: 'India', shortText: 'IN', types: ['country'] }], location: { latitude: 12.33, longitude: 75.8 }, types: ['park'], primaryType: 'park', googleMapsUri: 'https://maps.google.com/?cid=303' },
              ],
            });
          }
          return jsonResponse({ places: [] });
        }
        if (url.hostname === 'routes.googleapis.com') {
          return jsonResponse([
            { originIndex: 0, destinationIndex: 1, condition: 'ROUTE_EXISTS', distanceMeters: 2200, duration: '300s' },
            { originIndex: 1, destinationIndex: 2, condition: 'ROUTE_EXISTS', distanceMeters: 1800, duration: '240s' },
            { originIndex: 2, destinationIndex: 3, condition: 'ROUTE_EXISTS', distanceMeters: 1500, duration: '180s' },
          ]);
        }
        return jsonResponse({
          candidates: [{
            content: {
              parts: [{
                text: JSON.stringify({
                  summary: 'Coorg nature & coffee trip.',
                  days: [{
                    dayNumber: 1,
                    date: '2027-08-05',
                    title: 'Misty Hills',
                    activities: [
                      { placeId: 'gplace_301', slot: 'Morning', description: 'Valley sunrise viewpoints.', visitDurationMinutes: 90, estimatedCostPerPersonINR: 100 },
                      { placeId: 'gplace_302', slot: 'Afternoon', description: 'Regional history exhibits.', visitDurationMinutes: 90, estimatedCostPerPersonINR: 100 },
                      { placeId: 'gplace_303', slot: 'Evening', description: 'Stroll through botanical gardens.', visitDurationMinutes: 90, estimatedCostPerPersonINR: 0 },
                    ],
                    foodRecommendations: [{ placeId: 'gplace_401', recommendation: 'Try local Coorg curry.' }],
                    foodCostPerPersonINR: 400,
                    accommodationCostPerPersonINR: 0,
                    transportCostPerPersonINR: 200,
                    miscellaneousCostPerPersonINR: 100,
                  }],
                }),
              }],
            },
          }],
        });
      };

      // Editing a finalized trip without reopenFinalized=true is blocked (409)
      const blocked = mockRes();
      await updateTripDetails({
        params: { tripId: doc._id.toString() },
        user: { _id: creatorId, name: 'Creator' },
        body: { destination: 'Coorg', startDate: '2027-08-05', endDate: '2027-08-05', regenerate: true },
      }, blocked, (err) => { throw err; });
      assert.equal(blocked.statusCode, 409);

      // Save & Regenerate with reopenFinalized=true succeeds and archives Finalized v1
      const regenRes = mockRes();
      await updateTripDetails({
        params: { tripId: doc._id.toString() },
        user: { _id: creatorId, name: 'Creator' },
        body: {
          destination: 'Coorg',
          startDate: '2027-08-05',
          endDate: '2027-08-05',
          budgetPerPerson: 2200,
          reopenFinalized: true,
          regenerate: true,
        },
      }, regenRes, (err) => { throw err; });

      assert.equal(regenRes.statusCode, 200);
      assert.equal(regenRes.body.regenerated, true);
      assert.equal(doc.destination, 'Coorg');
      assert.equal(doc.itineraryMeta.version, 2);
      assert.equal(doc.itineraryMeta.status, 'Group Personalized');
      assert.equal(doc.itineraryMeta.approvedBy.length, 0);
      assert.equal(doc.itineraryMeta.needsRegeneration, false);
      assert.equal(doc.itineraryVersions.length, 1);
      assert.equal(doc.itineraryVersions[0].status, 'Finalized');
      assert.equal(doc.itineraryVersions[0].version, 1);

      // Deduplication prevents duplicate notifications for same version
      const dupes = appendTripNotifications(doc, {
        actorUserId: creatorId,
        type: 'itinerary_review',
        title: 'Duplicate',
        message: 'Should be ignored',
        version: 2,
        dedupePrefix: 'itinerary-review-v2',
      });
      assert.equal(dupes.length, 0);

      // Friend sees unread v2 notification, then marks it read
      const friendBefore = serializeTrip(doc, friendId);
      assert.equal(friendBefore.unreadNotificationCount, 1);
      assert.equal(friendBefore.notifications[0].version, 2);

      const readRes = mockRes();
      await markTripNotificationsRead({
        params: { tripId: doc._id.toString() },
        user: { _id: friendId, name: 'Friend' },
        body: {},
      }, readRes, (err) => { throw err; });
      assert.equal(readRes.statusCode, 200);
      assert.equal(readRes.body.trip.unreadNotificationCount, 0);

      // Deliberate standalone reopen endpoint also preserves finalized version cleanly
      await approveItinerary({ params: { tripId: doc._id.toString() }, user: { _id: creatorId } }, mockRes(), (err) => { throw err; });
      await approveItinerary({ params: { tripId: doc._id.toString() }, user: { _id: friendId } }, mockRes(), (err) => { throw err; });
      assert.equal(doc.itineraryMeta.status, 'Finalized');

      const reopenRes = mockRes();
      await reopenItinerary({ params: { tripId: doc._id.toString() }, user: { _id: creatorId } }, reopenRes, (err) => { throw err; });
      assert.equal(reopenRes.statusCode, 200);
      assert.equal(doc.itineraryMeta.status, 'Group Personalized');
      assert.equal(doc.itineraryMeta.approvedBy.length, 0);
      assert.equal(doc.itineraryVersions.length, 2);
      assert.equal(doc.itineraryVersions[1].status, 'Finalized');
      assert.equal(doc.itineraryVersions[1].version, 2);
    });

    await t.test('createTrip and finalizeTripDraft return the generated itinerary in the HTTP response', async () => {
      const creatorId = new mongoose.Types.ObjectId();
      const friendId = new mongoose.Types.ObjectId();
      const createdDoc = makeTripDoc({ creatorId, friendId, status: 'Planning', itineraryStatus: 'Preliminary' });
      createdDoc.startDate = '2027-08-05';
      createdDoc.endDate = '2027-08-05';
      createdDoc.destination = 'Coorg';
      createdDoc.startingLocation = 'Coorg';
      createdDoc.members = [createdDoc.members[0]];
      createdDoc.itinerary = [];
      createdDoc.itineraryMeta = { status: 'Preliminary', version: 0, approvedBy: [] };
      const realTripCreate = Trip.create;
      let capturedCreatePayload = null;
      Trip.create = async (payload) => {
        capturedCreatePayload = payload;
        return createdDoc;
      };
      Trip.findById = async () => {
        const persisted = makeTripDoc({ creatorId, friendId, status: 'Planning', itineraryStatus: 'Preliminary' });
        persisted._id = createdDoc._id;
        persisted.startDate = '2027-08-05';
        persisted.endDate = '2027-08-05';
        persisted.destination = 'Coorg';
        persisted.startingLocation = 'Coorg';
        persisted.members = [createdDoc.members[0]];
        persisted.itinerary = [];
        persisted.itineraryMeta = { status: 'Preliminary', version: 0, approvedBy: [] };
        persisted.save = async () => persisted;
        return persisted;
      };
      const updateCalls = [];
      Trip.updateOne = async (filter, update) => { updateCalls.push(update); return { acknowledged: true }; };
      Invitation.find = () => ({ sort: async () => [] });
      resetGoogleMapsState();

      global.fetch = async (input, init = {}) => {
        const url = new URL(String(input));
        if (url.hostname === 'places.googleapis.com') {
          const body = JSON.parse(init.body || '{}');
          if (url.pathname.endsWith('/v1/places:searchText') && body.textQuery === 'Coorg') {
            return jsonResponse({
              places: [{
                id: 'center_Coorg', displayName: { text: 'Coorg' },
                addressComponents: [{ longText: 'India', shortText: 'IN', types: ['country'] }],
                location: { latitude: 12.3375, longitude: 75.8069 }, types: ['locality'],
              }],
            });
          }
          if (url.pathname.endsWith('/v1/places:searchNearby')) {
            if (body.includedTypes.includes('restaurant')) {
              return jsonResponse({
                places: [{
                  id: '401', displayName: { text: 'Coorg Spice' }, formattedAddress: 'Madikeri',
                  addressComponents: [{ longText: 'India', shortText: 'IN', types: ['country'] }],
                  location: { latitude: 12.339, longitude: 75.808 }, types: ['restaurant'], primaryType: 'restaurant',
                  googleMapsUri: 'https://maps.google.com/?cid=401',
                }],
              });
            }
            return jsonResponse({
              places: [
                { id: '301', displayName: { text: 'Raja Seat' }, formattedAddress: 'Madikeri', addressComponents: [{ longText: 'India', shortText: 'IN', types: ['country'] }], location: { latitude: 12.34, longitude: 75.81 }, types: ['tourist_attraction'], primaryType: 'tourist_attraction', googleMapsUri: 'https://maps.google.com/?cid=301' },
                { id: '302', displayName: { text: 'Madikeri Museum' }, formattedAddress: 'Madikeri', addressComponents: [{ longText: 'India', shortText: 'IN', types: ['country'] }], location: { latitude: 12.35, longitude: 75.82 }, types: ['museum'], primaryType: 'museum', googleMapsUri: 'https://maps.google.com/?cid=302' },
                { id: '303', displayName: { text: 'Coorg Park' }, formattedAddress: 'Madikeri', addressComponents: [{ longText: 'India', shortText: 'IN', types: ['country'] }], location: { latitude: 12.33, longitude: 75.8 }, types: ['park'], primaryType: 'park', googleMapsUri: 'https://maps.google.com/?cid=303' },
              ],
            });
          }
          return jsonResponse({ places: [] });
        }
        if (url.hostname === 'routes.googleapis.com') {
          return jsonResponse([
            { originIndex: 0, destinationIndex: 1, condition: 'ROUTE_EXISTS', distanceMeters: 2200, duration: '300s' },
            { originIndex: 1, destinationIndex: 2, condition: 'ROUTE_EXISTS', distanceMeters: 1800, duration: '240s' },
          ]);
        }
        return jsonResponse({
          candidates: [{
            content: {
              parts: [{
                text: JSON.stringify({
                  summary: 'Coorg initial itinerary.',
                  days: [{
                    dayNumber: 1,
                    date: '2027-08-05',
                    title: 'Misty Hills',
                    activities: [
                      { placeId: 'gplace_301', slot: 'Morning', description: 'Valley sunrise viewpoints.', visitDurationMinutes: 90, estimatedCostPerPersonINR: 100 },
                      { placeId: 'gplace_302', slot: 'Afternoon', description: 'Regional history exhibits.', visitDurationMinutes: 90, estimatedCostPerPersonINR: 100 },
                      { placeId: 'gplace_303', slot: 'Evening', description: 'Stroll through botanical gardens.', visitDurationMinutes: 90, estimatedCostPerPersonINR: 0 },
                    ],
                    foodRecommendations: [{ placeId: 'gplace_401', recommendation: 'Try local Coorg curry.' }],
                    foodCostPerPersonINR: 400,
                    accommodationCostPerPersonINR: 0,
                    transportCostPerPersonINR: 200,
                    miscellaneousCostPerPersonINR: 100,
                  }],
                }),
              }],
            },
          }],
        });
      };

      try {
        const createRes = mockRes();
        await createTrip({
          user: { _id: creatorId, name: 'Creator', email: 'creator@gmail.com' },
          body: {
            name: 'Coorg Solo',
            destination: 'Coorg',
            startingLocation: 'Coorg',
            startDate: '2027-08-05',
            endDate: '2027-08-05',
            memberCount: 1,
            budgetPerPerson: 2000,
            vibe: 'Nature, Adventure',
            interests: ['Photography'],
          },
        }, createRes, (err) => { throw err; });
        // Trip is saved immediately with its real (non-Draft) status; generation runs in the background.
        assert.equal(createRes.statusCode, 201);
        assert.equal(createRes.body.itineraryWarning, '');
        assert.equal(capturedCreatePayload.vibe, 'Nature, Adventure');
        assert.equal(capturedCreatePayload.members[0].vibe, 'Nature, Adventure');
        assert.notEqual(capturedCreatePayload.status, 'Draft');
        assert.equal(capturedCreatePayload.draftExpiresAt, null);
        assert.equal(capturedCreatePayload.generation.status, 'pending');
        await tripDateInternals.waitForGenerationJobs();
        const createSuccess = updateCalls.find((call) => call.$set?.['generation.status'] === 'succeeded');
        assert.ok(createSuccess, 'background job marks generation succeeded');
        assert.equal(createSuccess.$set.draftExpiresAt, null);
        assert.notEqual(createSuccess.$set.status, 'Draft');
        updateCalls.length = 0;

        const draftDoc = makeTripDoc({ creatorId, friendId, status: 'Draft' });
        draftDoc.members = [draftDoc.members[0]];
        draftDoc.itinerary = [];
        draftDoc.itineraryMeta = { status: 'Preliminary', version: 0, approvedBy: [] };
        Trip.findById = async () => draftDoc;
        const finRes = mockRes();
        await finalizeTripDraft({
          params: { tripId: draftDoc._id.toString() },
          user: { _id: creatorId, name: 'Creator', email: 'creator@gmail.com' },
          body: {
            name: 'Coorg Finalized Draft',
            destination: 'Coorg',
            startingLocation: 'Coorg',
            startDate: '2027-08-05',
            endDate: '2027-08-05',
            memberCount: 1,
            budgetPerPerson: 2000,
            vibe: 'Nature',
            interests: ['Photography'],
          },
        }, finRes, (err) => { throw err; });
        assert.equal(finRes.statusCode, 202);
        assert.equal(finRes.body.itineraryWarning, '');
        assert.equal(finRes.body.trip.status, 'Draft');
        assert.equal(finRes.body.trip.generation.status, 'pending');
        await tripDateInternals.waitForGenerationJobs();
        const finSuccess = updateCalls.find((call) => call.$set?.['generation.status'] === 'succeeded');
        assert.ok(finSuccess, 'finalization job marks generation succeeded');
        assert.equal(finSuccess.$set.status, 'Planning');
        assert.equal(finSuccess.$set.draftExpiresAt, null);
      } finally {
        Trip.create = realTripCreate;
      }
    });

    await t.test('failed background generation keeps the saved trip and can be retried', async () => {
      const creatorId = new mongoose.Types.ObjectId();
      const friendId = new mongoose.Types.ObjectId();
      const doc = makeTripDoc({ creatorId, friendId, status: 'Planning', itineraryStatus: 'Preliminary' });
      doc.itinerary = [];
      doc.generation = { status: 'running', startedAt: new Date() };
      const updates = [];
      let deleted = false;
      Trip.findById = async () => doc;
      Trip.updateOne = async (filter, update) => { updates.push(update); return { acknowledged: true }; };
      Trip.deleteOne = async () => { deleted = true; return { deletedCount: 1 }; };
      const previousGeminiKey = process.env.GEMINI_API_KEY;
      delete process.env.GEMINI_API_KEY;

      try {
        await tripDateInternals.runGenerationJob(doc._id, { mode: 'preliminary' });
      } finally {
        if (previousGeminiKey !== undefined) process.env.GEMINI_API_KEY = previousGeminiKey;
      }
      const failed = updates.find((call) => call.$set?.['generation.status'] === 'failed');
      assert.ok(failed, 'generation is marked failed');
      assert.ok(failed.$set['generation.error']);
      assert.equal(deleted, false, 'the saved trip is never deleted');
      assert.equal(updates.some((call) => call.$set?.status), false, 'trip status is not changed on failure');

      doc.generation = { status: 'failed' };
      doc.save = async () => doc;
      const retryRes = mockRes();
      await retryTripGeneration({ params: { tripId: doc._id.toString() }, user: { _id: creatorId, name: 'Creator' } }, retryRes, (err) => { throw err; });
      assert.equal(retryRes.statusCode, 202);
      assert.equal(doc.generation.status, 'pending');
      await tripDateInternals.waitForGenerationJobs();

      const otherRes = mockRes();
      await retryTripGeneration({ params: { tripId: doc._id.toString() }, user: { _id: friendId } }, otherRes, (err) => { throw err; });
      assert.equal(otherRes.statusCode, 403);
    });

    await t.test('permanently deletes a trip and its invitations only when requested by the organizer', async () => {
      const creatorId = new mongoose.Types.ObjectId();
      const friendId = new mongoose.Types.ObjectId();
      const doc = makeTripDoc({ creatorId, friendId, status: 'Planning', itineraryStatus: 'Group Personalized' });
      let storedTrip = doc;
      const deletedFilters = { trips: [], invitations: [] };
      Trip.findById = async (id) => (storedTrip && id === storedTrip._id.toString() ? storedTrip : null);
      Trip.deleteOne = async (filter) => {
        deletedFilters.trips.push(filter);
        if (storedTrip && filter?._id?.toString() === storedTrip._id.toString()) {
          storedTrip = null;
        }
        return { deletedCount: 1 };
      };
      Invitation.deleteMany = async (filter) => {
        deletedFilters.invitations.push(filter);
        return { deletedCount: 1 };
      };

      const invalidIdRes = mockRes();
      await deleteTrip({ params: { tripId: 'not-an-id' }, user: { _id: creatorId } }, invalidIdRes, (err) => { throw err; });
      assert.equal(invalidIdRes.statusCode, 400);

      const forbiddenRes = mockRes();
      await deleteTrip({ params: { tripId: doc._id.toString() }, user: { _id: friendId } }, forbiddenRes, (err) => { throw err; });
      assert.equal(forbiddenRes.statusCode, 403);
      assert.equal(deletedFilters.trips.length, 0);
      assert.equal(deletedFilters.invitations.length, 0);

      const deleteRes = mockRes();
      await deleteTrip({ params: { tripId: doc._id.toString() }, user: { _id: creatorId } }, deleteRes, (err) => { throw err; });
      assert.equal(deleteRes.statusCode, 200);
      assert.equal(deleteRes.body.tripId, doc._id.toString());
      assert.equal(deletedFilters.invitations.length, 1);
      assert.equal(deletedFilters.invitations[0].tripId.toString(), doc._id.toString());
      assert.equal(deletedFilters.trips.length, 1);
      assert.equal(deletedFilters.trips[0]._id.toString(), doc._id.toString());

      const notFoundRes = mockRes();
      await deleteTrip({ params: { tripId: doc._id.toString() }, user: { _id: creatorId } }, notFoundRes, (err) => { throw err; });
      assert.equal(notFoundRes.statusCode, 404);
    });
  } finally {
    global.fetch = realFetch;
    Trip.findById = realTripFindById;
    Trip.findOneAndUpdate = realTripFindOneAndUpdate;
    Trip.updateOne = realTripUpdateOne;
    Trip.deleteOne = realTripDeleteOne;
    Invitation.find = realInvitationFind;
    Invitation.deleteMany = realInvitationDeleteMany;
    if (realReadyStateDescriptor) {
      Object.defineProperty(mongoose.connection, 'readyState', realReadyStateDescriptor);
    }
    for (const k of envKeys) {
      if (savedEnv[k] === undefined) delete process.env[k];
      else process.env[k] = savedEnv[k];
    }
    resetGoogleMapsState();
  }
});
const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const Trip = require('../models/Trip');
const {
  listExpenses,
  addExpense,
  updateExpense,
  deleteExpense,
  calculateExpenseSummary,
} = require('../controllers/expenseController');
const {
  archiveTrip,
  duplicateTrip,
  updateTripDetails,
  _testOnly: tripInternals,
} = require('../controllers/tripController');
const { addPackingItem } = require('../controllers/packingController');
const { addVotingPlace } = require('../controllers/itineraryController');
const { addTripInvitation } = require('../controllers/invitationController');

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

function makeTripDoc({
  creatorId = new mongoose.Types.ObjectId(),
  memberId = new mongoose.Types.ObjectId(),
  status = 'Planning',
  archivedManually = false,
  startDate = '2027-02-01',
  endDate = '2027-02-05',
  expenses = [],
  itinerary = [],
} = {}) {
  const _id = new mongoose.Types.ObjectId();
  const doc = {
    _id,
    createdBy: creatorId,
    name: 'Goa Escape',
    description: 'Beach & cafes',
    destination: 'Goa',
    startingLocation: 'Hyderabad',
    startDate,
    endDate,
    expectedMembers: 2,
    invitedEmails: ['friend@gmail.com'],
    status,
    archivedManually,
    completedAt: status === 'Completed' ? new Date() : null,
    duplicatedFrom: null,
    draftExpiresAt: null,
    budgetPerPerson: 15000,
    vibe: 'Relaxation',
    interests: ['Beaches', 'Cafes'],
    coverImage: 'https://example.com/goa.jpg',
    centerCoords: [15.2993, 74.124],
    centerDestination: 'Goa',
    members: [
      {
        id: creatorId.toString(),
        userId: creatorId,
        name: 'Asha',
        email: 'asha@gmail.com',
        role: 'Organizer',
        avatarColor: '#087E83',
        budget: 15000,
        vibe: 'Relaxation',
        interests: ['Beaches', 'Cafes'],
        foodPreferences: ['Seafood'],
        accommodationPreferences: ['Resort'],
        activityPreferences: ['Sunset'],
        preferencesSubmitted: true,
      },
      {
        id: memberId.toString(),
        userId: memberId,
        name: 'Ravi',
        email: 'ravi@gmail.com',
        role: 'Member',
        avatarColor: '#49A2BD',
        budget: 12000,
        vibe: 'Adventure',
        interests: ['Water Sports'],
        preferencesSubmitted: true,
      },
    ],
    itinerary,
    expenses,
    votingPlaces: [],
    packingList: [],
    notifications: [],
    itineraryVersions: [],
    itineraryMeta: { status: 'Preliminary', version: 1, approvedBy: [creatorId.toString()], voteCount: 2 },
    async save() {
      return this;
    },
    toJSON() {
      const { save, toJSON, _id: id, ...rest } = this;
      return { ...rest, id: id.toString() };
    },
  };
  return doc;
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

test('expense CRUD persists add, edit, delete, and calculates splits', async () => {
  const creatorId = new mongoose.Types.ObjectId();
  const memberId = new mongoose.Types.ObjectId();
  const tripDoc = makeTripDoc({ creatorId, memberId });

  await withPatched(
    [
      [mongoose.connection, 'readyState', 1],
      [Trip, 'findById', async () => tripDoc],
      [Trip, 'findOneAndUpdate', async (filter, update) => {
        if (filter.status?.$ne === 'Completed' && tripDoc.status === 'Completed') return null;
        if (update.$push?.expenses) {
          const items = update.$push.expenses.$each || [update.$push.expenses];
          tripDoc.expenses.unshift(...items);
        }
        if (update.$set) {
          const targetId = filter['expenses.id'];
          const target = tripDoc.expenses.find((item) => item.id === targetId);
          if (!target) return null;
          if (update.$set['expenses.$.title'] !== undefined) target.title = update.$set['expenses.$.title'];
          if (update.$set['expenses.$.category'] !== undefined) target.category = update.$set['expenses.$.category'];
          if (update.$set['expenses.$.amount'] !== undefined) target.amount = update.$set['expenses.$.amount'];
          if (update.$set['expenses.$.paidById'] !== undefined) target.paidById = update.$set['expenses.$.paidById'];
          if (update.$set['expenses.$.splitAmongIds'] !== undefined) target.splitAmongIds = update.$set['expenses.$.splitAmongIds'];
          if (update.$set['expenses.$.date'] !== undefined) target.date = update.$set['expenses.$.date'];
        }
        if (update.$pull?.expenses?.id) {
          tripDoc.expenses = tripDoc.expenses.filter((item) => item.id !== update.$pull.expenses.id);
        }
        return tripDoc;
      }],
    ],
    async () => {
      const user = { _id: memberId, name: 'Ravi', email: 'ravi@gmail.com' };

      // Add
      const addRes = mockRes();
      await addExpense(
        {
          params: { tripId: tripDoc._id.toString() },
          user,
          body: {
            title: 'Beach Shack Dinner',
            category: 'Food & Dining',
            amount: 1200,
            paidById: creatorId.toString(),
            splitAmongIds: [creatorId.toString(), memberId.toString()],
            date: '2027-02-02',
          },
        },
        addRes,
        (err) => { throw err; }
      );
      assert.equal(addRes.statusCode, 201);
      assert.equal(tripDoc.expenses.length, 1);
      const expenseId = addRes.body.expense.id;

      // View & summary
      const listRes = mockRes();
      await listExpenses({ params: { tripId: tripDoc._id.toString() }, user }, listRes, (err) => { throw err; });
      assert.equal(listRes.statusCode, 200);
      assert.equal(listRes.body.summary.totalSpent, 1200);
      assert.equal(listRes.body.summary.settlements.length, 1);
      assert.equal(listRes.body.summary.settlements[0].fromId, memberId.toString());
      assert.equal(listRes.body.summary.settlements[0].toId, creatorId.toString());
      assert.equal(listRes.body.summary.settlements[0].amount, 600);

      // Edit
      const editRes = mockRes();
      await updateExpense(
        {
          params: { tripId: tripDoc._id.toString(), expenseId },
          user,
          body: {
            title: 'Beach Shack Dinner & Drinks',
            category: 'Food & Dining',
            amount: 1600,
            paidById: creatorId.toString(),
            splitAmongIds: [creatorId.toString(), memberId.toString()],
            date: '2027-02-02',
          },
        },
        editRes,
        (err) => { throw err; }
      );
      assert.equal(editRes.statusCode, 200);
      assert.equal(editRes.body.expense.amount, 1600);
      assert.equal(editRes.body.expense.title, 'Beach Shack Dinner & Drinks');

      const summaryAfterEdit = calculateExpenseSummary(tripDoc.members, tripDoc.expenses);
      assert.equal(summaryAfterEdit.settlements[0].amount, 800);

      // Delete
      const delRes = mockRes();
      await deleteExpense(
        { params: { tripId: tripDoc._id.toString(), expenseId }, user },
        delRes,
        (err) => { throw err; }
      );
      assert.equal(delRes.statusCode, 200);
      assert.equal(tripDoc.expenses.length, 0);
    }
  );
});

test('archiveTrip enforces organizer-only permission and keeps trip Completed', async () => {
  const creatorId = new mongoose.Types.ObjectId();
  const memberId = new mongoose.Types.ObjectId();
  const tripDoc = makeTripDoc({ creatorId, memberId, status: 'Planning', startDate: '2027-06-01', endDate: '2027-06-05' });

  await withPatched(
    [
      [mongoose.connection, 'readyState', 1],
      [Trip, 'findById', async () => tripDoc],
    ],
    async () => {
      // Non-organizer blocked
      const memberRes = mockRes();
      await archiveTrip(
        { params: { tripId: tripDoc._id.toString() }, user: { _id: memberId } },
        memberRes,
        (err) => { throw err; }
      );
      assert.equal(memberRes.statusCode, 403);
      assert.equal(tripDoc.status, 'Planning');

      // Organizer succeeds
      const ownerRes = mockRes();
      await archiveTrip(
        { params: { tripId: tripDoc._id.toString() }, user: { _id: creatorId } },
        ownerRes,
        (err) => { throw err; }
      );
      assert.equal(ownerRes.statusCode, 200);
      assert.equal(tripDoc.status, 'Completed');
      assert.equal(tripDoc.archivedManually, true);
      assert.ok(tripDoc.completedAt instanceof Date);

      // Date status sync does NOT revert manually archived future trips
      assert.equal(tripInternals.dateBasedTripStatus(tripDoc, '2027-05-01'), 'Completed');

      // Automatic completion still works for past end dates
      const pastTrip = makeTripDoc({ status: 'Planning', startDate: '2026-01-01', endDate: '2026-01-05' });
      assert.equal(tripInternals.dateBasedTripStatus(pastTrip, '2026-12-22'), 'Completed');
    }
  );
});

test('completed trips are read-only across all mutating endpoints', async () => {
  const creatorId = new mongoose.Types.ObjectId();
  const memberId = new mongoose.Types.ObjectId();
  const completedTrip = makeTripDoc({
    creatorId,
    memberId,
    status: 'Completed',
    archivedManually: true,
    expenses: [
      {
        id: 'exp-1',
        title: 'Hotel',
        category: 'Accommodation',
        amount: 5000,
        paidById: creatorId.toString(),
        splitAmongIds: [creatorId.toString(), memberId.toString()],
        date: '2026-11-01',
      },
    ],
  });

  await withPatched(
    [
      [mongoose.connection, 'readyState', 1],
      [Trip, 'findById', async () => completedTrip],
    ],
    async () => {
      const owner = { _id: creatorId, name: 'Asha', email: 'asha@gmail.com' };

      const editTripRes = mockRes();
      await updateTripDetails({ params: { tripId: completedTrip._id.toString() }, user: owner, body: { name: 'Renamed' } }, editTripRes, (err) => { throw err; });
      assert.equal(editTripRes.statusCode, 403);

      const addExpRes = mockRes();
      await addExpense({ params: { tripId: completedTrip._id.toString() }, user: owner, body: { title: 'Snack', category: 'Food & Dining', amount: 100, paidById: creatorId.toString() } }, addExpRes, (err) => { throw err; });
      assert.equal(addExpRes.statusCode, 403);

      const updExpRes = mockRes();
      await updateExpense({ params: { tripId: completedTrip._id.toString(), expenseId: 'exp-1' }, user: owner, body: { title: 'Hotel Updated', category: 'Accommodation', amount: 6000, paidById: creatorId.toString() } }, updExpRes, (err) => { throw err; });
      assert.equal(updExpRes.statusCode, 403);

      const delExpRes = mockRes();
      await deleteExpense({ params: { tripId: completedTrip._id.toString(), expenseId: 'exp-1' }, user: owner }, delExpRes, (err) => { throw err; });
      assert.equal(delExpRes.statusCode, 403);

      const packRes = mockRes();
      await addPackingItem({ params: { tripId: completedTrip._id.toString() }, user: owner, body: { name: 'Umbrella', category: 'Travel Essentials' } }, packRes, (err) => { throw err; });
      assert.equal(packRes.statusCode, 403);

      const voteRes = mockRes();
      await addVotingPlace({ params: { tripId: completedTrip._id.toString() }, user: owner, body: { name: 'Fort', category: 'Adventure', description: 'Great view', estimatedCost: 500 } }, voteRes, (err) => { throw err; });
      assert.equal(voteRes.statusCode, 403);

      const inviteRes = mockRes();
      await addTripInvitation({ params: { tripId: completedTrip._id.toString() }, user: owner, body: { email: 'newfriend@gmail.com' } }, inviteRes, (err) => { throw err; });
      assert.equal(inviteRes.statusCode, 403);

      // View remains allowed
      const listRes = mockRes();
      await listExpenses({ params: { tripId: completedTrip._id.toString() }, user: { _id: memberId } }, listRes, (err) => { throw err; });
      assert.equal(listRes.statusCode, 200);
      assert.equal(listRes.body.expenses.length, 1);
    }
  );
});

test('duplicateTrip creates separate Draft without expenses, old members, or invitations', async () => {
  const creatorId = new mongoose.Types.ObjectId();
  const memberId = new mongoose.Types.ObjectId();
  const source = makeTripDoc({
    creatorId,
    memberId,
    status: 'Completed',
    archivedManually: true,
    startDate: '2026-10-01',
    endDate: '2026-10-03',
    expenses: [{ id: 'exp-1', title: 'Flight', amount: 10000, paidById: creatorId.toString() }],
    itinerary: [
      { day: 1, date: '2026-10-01', title: 'Arrival', activities: [{ id: 'a1', slot: 'Morning', title: 'Baga Beach', location: 'Goa', cost: 0 }] },
      { day: 2, date: '2026-10-02', title: 'South Goa', activities: [{ id: 'a2', slot: 'Afternoon', title: 'Palolem Beach', location: 'Goa', cost: 500 }] },
      { day: 3, date: '2026-10-03', title: 'Departure', activities: [{ id: 'a3', slot: 'Morning', title: 'Market', location: 'Goa', cost: 300 }] },
    ],
  });

  let createdPayload = null;

  await withPatched(
    [
      [mongoose.connection, 'readyState', 1],
      [Trip, 'findById', async () => source],
      [Trip, 'create', async (payload) => {
        createdPayload = payload;
        const createdId = new mongoose.Types.ObjectId();
        return {
          ...payload,
          _id: createdId,
          toJSON() {
            return { ...payload, id: createdId.toString() };
          },
        };
      }],
    ],
    async () => {
      const res = mockRes();
      await duplicateTrip(
        {
          params: { tripId: source._id.toString() },
          user: { _id: creatorId, name: 'Asha', email: 'asha@gmail.com', avatarColor: '#087E83' },
          body: {
            name: 'Goa Redux',
            startDate: '2027-03-10',
            endDate: '2027-03-11',
          },
        },
        res,
        (err) => { throw err; }
      );

      assert.equal(res.statusCode, 201);
      assert.equal(createdPayload.status, 'Draft');
      assert.equal(createdPayload.archivedManually, false);
      assert.equal(createdPayload.completedAt, null);
      assert.ok(createdPayload.draftExpiresAt instanceof Date);
      assert.equal(createdPayload.duplicatedFrom.toString(), source._id.toString());
      assert.equal(createdPayload.name, 'Goa Redux');
      assert.equal(createdPayload.destination, 'Goa');
      assert.equal(createdPayload.startDate, '2027-03-10');
      assert.equal(createdPayload.endDate, '2027-03-11');
      // Only duplicating user as member, no old members/invitations/expenses
      assert.equal(createdPayload.members.length, 1);
      assert.equal(createdPayload.members[0].id, creatorId.toString());
      assert.deepEqual(createdPayload.invitedEmails, []);
      assert.deepEqual(createdPayload.expenses, []);
      assert.deepEqual(createdPayload.itineraryVersions, []);
      assert.deepEqual(createdPayload.notifications, []);
      // Itinerary remapped to new dates & capped to new 2-day duration
      assert.equal(createdPayload.itinerary.length, 2);
      assert.equal(createdPayload.itinerary[0].date, '2027-03-10');
      assert.equal(createdPayload.itinerary[1].date, '2027-03-11');
      // Original completed trip stays untouched
      assert.equal(source.status, 'Completed');
      assert.equal(source.expenses.length, 1);
      assert.equal(source.members.length, 2);
    }
  );
});

const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const Trip = require('../models/Trip');
const Invitation = require('../models/Invitation');
const {
  listMyInvitations,
  getInvitation,
  acceptMyInvitation,
  declineMyInvitation,
} = require('../controllers/invitationController');
const { hashInvitationToken } = require('../services/invitationService');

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
  const restore = () => {
    for (const [target, key, descriptor] of originals.reverse()) {
      if (descriptor) {
        Object.defineProperty(target, key, descriptor);
      } else {
        delete target[key];
      }
    }
  };
  return Promise.resolve()
    .then(fn)
    .finally(restore);
}

test('listMyInvitations returns populated pending invitations without tokenHash', async () => {
  const tripId = new mongoose.Types.ObjectId();
  const inviterId = new mongoose.Types.ObjectId();
  const invitationId = new mongoose.Types.ObjectId();
  const futureDate = new Date(Date.now() + 86400000);
  let capturedQuery = null;

  const mockDocs = [
    {
      _id: invitationId,
      tripId: {
        _id: tripId,
        name: 'Goa Beach Trip',
        destination: 'Goa',
        startDate: '2026-12-28',
        endDate: '2027-01-02',
        coverImage: 'https://example.com/goa.jpg',
        members: [{ id: inviterId.toString() }, { id: 'm2' }],
        status: 'Planning',
      },
      invitedBy: {
        _id: inviterId,
        name: 'Asha',
        email: 'asha@gmail.com',
      },
      email: 'friend@gmail.com',
      status: 'Pending',
      expiresAt: futureDate,
      createdAt: new Date('2026-12-20T10:00:00Z'),
    },
    {
      // Deleted trip should be filtered out
      _id: new mongoose.Types.ObjectId(),
      tripId: null,
      invitedBy: null,
      email: 'friend@gmail.com',
      status: 'Pending',
      expiresAt: futureDate,
    },
  ];

  await withPatched(
    [
      [mongoose.connection, 'readyState', 1],
      [Invitation, 'find', (query) => {
        capturedQuery = query;
        return {
          sort() {
            return {
              populate() {
                return {
                  populate: async () => mockDocs,
                };
              },
            };
          },
        };
      }],
    ],
    async () => {
      const req = { user: { _id: new mongoose.Types.ObjectId(), email: 'Friend@Gmail.com ' } };
      const res = mockRes();
      await listMyInvitations(req, res, (err) => { throw err; });

      assert.equal(res.statusCode, 200);
      assert.equal(capturedQuery.email, 'friend@gmail.com');
      assert.equal(capturedQuery.status, 'Pending');
      assert.ok(capturedQuery.expiresAt.$gt instanceof Date);
      assert.equal(res.body.invitations.length, 1);

      const item = res.body.invitations[0];
      assert.equal(item.id, invitationId.toString());
      assert.equal(item.tripId, tripId.toString());
      assert.equal(item.tripName, 'Goa Beach Trip');
      assert.equal(item.destination, 'Goa');
      assert.equal(item.invitedBy, 'Asha');
      assert.equal(item.membersCount, 2);
      assert.equal('tokenHash' in item, false);
    }
  );
});

test('acceptMyInvitation adds matching user to trip and returns preferencesSubmitted=false', async () => {
  const tripId = new mongoose.Types.ObjectId();
  const invitationId = new mongoose.Types.ObjectId();
  const userId = new mongoose.Types.ObjectId();
  const invitation = {
    _id: invitationId,
    tripId,
    email: 'friend@gmail.com',
    status: 'Pending',
    expiresAt: new Date(Date.now() + 86400000),
  };
  const tripState = { _id: tripId, members: [] };
  let membershipUpdate = null;

  await withPatched(
    [
      [mongoose.connection, 'readyState', 1],
      [Invitation, 'findById', async () => invitation],
      [Invitation, 'findOneAndUpdate', async () => ({ ...invitation, status: 'Accepted', acceptedBy: userId })],
      [Trip, 'findById', async () => tripState],
      [Trip, 'updateOne', async (filter, update) => {
        membershipUpdate = { filter, update };
        tripState.members.push(update.$push.members);
        return { modifiedCount: 1 };
      }],
    ],
    async () => {
      const req = {
        params: { invitationId: invitationId.toString() },
        user: { _id: userId, name: 'Friend', email: 'friend@gmail.com', avatarColor: '#49A2BD' },
      };
      const res = mockRes();
      await acceptMyInvitation(req, res, (err) => { throw err; });

      assert.equal(res.statusCode, 200);
      assert.deepEqual(res.body, {
        tripId: tripId.toString(),
        alreadyAccepted: false,
        preferencesSubmitted: false,
      });
      assert.equal(membershipUpdate.update.$push.members.email, 'friend@gmail.com');
      assert.equal(membershipUpdate.update.$push.members.role, 'Member');
    }
  );
});

test('acceptMyInvitation rejects mismatched email with 403', async () => {
  const invitationId = new mongoose.Types.ObjectId();
  const invitation = {
    _id: invitationId,
    tripId: new mongoose.Types.ObjectId(),
    email: 'owner-invitee@gmail.com',
    status: 'Pending',
    expiresAt: new Date(Date.now() + 86400000),
  };

  await withPatched(
    [
      [mongoose.connection, 'readyState', 1],
      [Invitation, 'findById', async () => invitation],
    ],
    async () => {
      const req = {
        params: { invitationId: invitationId.toString() },
        user: { _id: new mongoose.Types.ObjectId(), email: 'other@gmail.com' },
      };
      const res = mockRes();
      await acceptMyInvitation(req, res, (err) => { throw err; });

      assert.equal(res.statusCode, 403);
    }
  );
});

test('declineMyInvitation marks pending invitation Rejected and blocks later accept', async () => {
  const invitationId = new mongoose.Types.ObjectId();
  const tripId = new mongoose.Types.ObjectId();
  let storedStatus = 'Pending';
  const rawToken = 'a'.repeat(43);

  await withPatched(
    [
      [mongoose.connection, 'readyState', 1],
      [Invitation, 'findById', async () => ({
        _id: invitationId,
        tripId,
        email: 'friend@gmail.com',
        status: storedStatus,
        expiresAt: new Date(Date.now() + 86400000),
      })],
      [Invitation, 'findOneAndUpdate', async (filter, update) => {
        if (filter.status !== storedStatus) return null;
        storedStatus = update.$set.status;
        return { _id: invitationId, status: storedStatus };
      }],
      [Invitation, 'findOne', async (filter) => {
        if (filter.tokenHash !== hashInvitationToken(rawToken)) return null;
        return {
          _id: invitationId,
          tripId,
          email: 'friend@gmail.com',
          status: storedStatus,
          expiresAt: new Date(Date.now() + 86400000),
        };
      }],
    ],
    async () => {
      const user = { _id: new mongoose.Types.ObjectId(), email: 'friend@gmail.com' };

      const declineRes = mockRes();
      await declineMyInvitation({ params: { invitationId: invitationId.toString() }, user }, declineRes, (err) => { throw err; });
      assert.equal(declineRes.statusCode, 200);
      assert.equal(declineRes.body.status, 'Rejected');
      assert.equal(storedStatus, 'Rejected');

      const acceptRes = mockRes();
      await acceptMyInvitation({ params: { invitationId: invitationId.toString() }, user }, acceptRes, (err) => { throw err; });
      assert.equal(acceptRes.statusCode, 410);

      const getRes = mockRes();
      await getInvitation({ params: { token: rawToken }, user }, getRes, (err) => { throw err; });
      assert.equal(getRes.statusCode, 410);
    }
  );
});

test('declineMyInvitation rejects mismatched email with 403', async () => {
  const invitationId = new mongoose.Types.ObjectId();

  await withPatched(
    [
      [mongoose.connection, 'readyState', 1],
      [Invitation, 'findById', async () => ({
        _id: invitationId,
        tripId: new mongoose.Types.ObjectId(),
        email: 'friend@gmail.com',
        status: 'Pending',
        expiresAt: new Date(Date.now() + 86400000),
      })],
    ],
    async () => {
      const res = mockRes();
      await declineMyInvitation(
        {
          params: { invitationId: invitationId.toString() },
          user: { _id: new mongoose.Types.ObjectId(), email: 'someoneelse@gmail.com' },
        },
        res,
        (err) => { throw err; }
      );
      assert.equal(res.statusCode, 403);
    }
  );
});

test('acceptMyInvitation is idempotent when already accepted by same user', async () => {
  const invitationId = new mongoose.Types.ObjectId();
  const tripId = new mongoose.Types.ObjectId();
  const userId = new mongoose.Types.ObjectId();

  await withPatched(
    [
      [mongoose.connection, 'readyState', 1],
      [Invitation, 'findById', async () => ({
        _id: invitationId,
        tripId,
        email: 'friend@gmail.com',
        status: 'Accepted',
        acceptedBy: userId,
        expiresAt: new Date(Date.now() + 86400000),
      })],
      [Trip, 'findById', async () => ({
        _id: tripId,
        members: [{ userId, email: 'friend@gmail.com', preferencesSubmitted: true }],
      })],
    ],
    async () => {
      const res = mockRes();
      await acceptMyInvitation(
        {
          params: { invitationId: invitationId.toString() },
          user: { _id: userId, email: 'friend@gmail.com' },
        },
        res,
        (err) => { throw err; }
      );
      assert.equal(res.statusCode, 200);
      assert.deepEqual(res.body, {
        tripId: tripId.toString(),
        alreadyAccepted: true,
        preferencesSubmitted: true,
      });
    }
  );
});

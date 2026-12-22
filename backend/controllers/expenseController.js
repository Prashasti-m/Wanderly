const crypto = require('crypto');
const mongoose = require('mongoose');
const Trip = require('../models/Trip');
const { serializeTrip } = require('./tripController');
const { ensureTripNotCompleted, isTripMember, utcTodayIsoDate } = require('../utils/tripStatus');

const EXPENSE_CATEGORIES = [
  'Accommodation',
  'Food & Dining',
  'Transport',
  'Activities',
  'Shopping',
  'Other',
];
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const MAX_EXPENSE_AMOUNT = 100_000_000;

function ensureDbConnected(res) {
  if (mongoose.connection.readyState !== 1) {
    res.status(503).json({ message: 'Database is unavailable. Please try again.' });
    return false;
  }
  return true;
}

function memberMatchFilter(userId) {
  return {
    $or: [
      { createdBy: userId },
      { 'members.userId': userId },
      { 'members.id': userId.toString() },
    ],
  };
}

function validMemberIds(trip) {
  return new Set(
    (trip.members || [])
      .map((member) => member.id || member.userId?.toString())
      .filter(Boolean)
  );
}

function parseExpensePayload(body, trip) {
  const title = typeof body?.title === 'string' ? body.title.replace(/\s+/g, ' ').trim() : '';
  if (!title || title.length > 140) {
    return { error: 'Enter an expense description between 1 and 140 characters.' };
  }

  const rawAmount = Number(body?.amount);
  if (!Number.isFinite(rawAmount) || rawAmount <= 0 || rawAmount > MAX_EXPENSE_AMOUNT) {
    return { error: 'Enter an expense amount greater than 0.' };
  }
  const amount = Math.round(rawAmount * 100) / 100;

  const category = typeof body?.category === 'string' && body.category.trim()
    ? body.category.trim()
    : 'Other';
  if (!EXPENSE_CATEGORIES.includes(category)) {
    return { error: 'Choose a valid expense category.' };
  }

  const memberIds = validMemberIds(trip);
  const paidById = typeof body?.paidById === 'string' ? body.paidById.trim() : '';
  if (!paidById || !memberIds.has(paidById)) {
    return { error: 'Select a valid trip member who paid for this expense.' };
  }

  let splitAmongIds = Array.isArray(body?.splitAmongIds)
    ? Array.from(new Set(body.splitAmongIds.map((id) => String(id || '').trim()).filter((id) => memberIds.has(id))))
    : [];
  if (splitAmongIds.length === 0) {
    splitAmongIds = Array.from(memberIds);
  }
  if (splitAmongIds.length === 0) {
    return { error: 'Select at least one trip member to split this expense with.' };
  }

  const rawDate = typeof body?.date === 'string' ? body.date.trim() : '';
  if (rawDate && !ISO_DATE_REGEX.test(rawDate)) {
    return { error: 'Expense date must be in YYYY-MM-DD format.' };
  }
  const date = rawDate || utcTodayIsoDate();

  return {
    data: {
      title,
      category,
      amount,
      paidById,
      splitAmongIds,
      date,
    },
  };
}

function calculateExpenseSummary(members = [], expenses = []) {
  const balanceMap = new Map();
  const paidMap = new Map();
  const shareMap = new Map();

  for (const member of members) {
    const id = member.id || member.userId?.toString();
    if (!id) continue;
    balanceMap.set(id, 0);
    paidMap.set(id, 0);
    shareMap.set(id, 0);
  }

  let totalSpent = 0;
  const allIds = Array.from(balanceMap.keys());

  for (const expense of expenses) {
    const amount = Number(expense.amount) || 0;
    if (amount <= 0) continue;
    totalSpent += amount;

    const participants = Array.isArray(expense.splitAmongIds) && expense.splitAmongIds.length > 0
      ? expense.splitAmongIds.filter((id) => balanceMap.has(id))
      : allIds;
    if (participants.length === 0) continue;

    const share = amount / participants.length;
    if (balanceMap.has(expense.paidById)) {
      paidMap.set(expense.paidById, paidMap.get(expense.paidById) + amount);
      balanceMap.set(expense.paidById, balanceMap.get(expense.paidById) + amount);
    }
    for (const pid of participants) {
      shareMap.set(pid, shareMap.get(pid) + share);
      balanceMap.set(pid, balanceMap.get(pid) - share);
    }
  }

  const memberBalances = members.map((member) => {
    const id = member.id || member.userId?.toString();
    return {
      id,
      name: member.name,
      paid: Math.round((paidMap.get(id) || 0) * 100) / 100,
      fairShare: Math.round((shareMap.get(id) || 0) * 100) / 100,
      netBalance: Math.round((balanceMap.get(id) || 0) * 100) / 100,
    };
  });

  const debtors = memberBalances
    .filter((m) => m.netBalance < -0.01)
    .map((m) => ({ ...m, remaining: Math.abs(m.netBalance) }))
    .sort((a, b) => b.remaining - a.remaining);
  const creditors = memberBalances
    .filter((m) => m.netBalance > 0.01)
    .map((m) => ({ ...m, remaining: m.netBalance }))
    .sort((a, b) => b.remaining - a.remaining);

  const settlements = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];
    const transfer = Math.min(debtor.remaining, creditor.remaining);
    if (transfer > 0.01) {
      settlements.push({
        id: `${debtor.id}-${creditor.id}`,
        fromId: debtor.id,
        fromName: debtor.name,
        toId: creditor.id,
        toName: creditor.name,
        amount: Math.round(transfer * 100) / 100,
      });
    }
    debtor.remaining -= transfer;
    creditor.remaining -= transfer;
    if (debtor.remaining <= 0.01) i += 1;
    if (creditor.remaining <= 0.01) j += 1;
  }

  return {
    totalSpent: Math.round(totalSpent * 100) / 100,
    memberBalances,
    settlements,
  };
}

async function listExpenses(req, res, next) {
  try {
    const { tripId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(tripId)) {
      return res.status(400).json({ message: 'Invalid trip ID.' });
    }
    if (!ensureDbConnected(res)) return undefined;

    const trip = await Trip.findById(tripId);
    if (!trip) return res.status(404).json({ message: 'Trip not found.' });
    if (!isTripMember(trip, req.user._id)) {
      return res.status(403).json({ message: 'Only trip members can view expenses.' });
    }

    const expenses = trip.expenses || [];
    const summary = calculateExpenseSummary(trip.members || [], expenses);
    return res.status(200).json({ expenses, summary });
  } catch (error) {
    return next(error);
  }
}

async function addExpense(req, res, next) {
  try {
    const { tripId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(tripId)) {
      return res.status(400).json({ message: 'Invalid trip ID.' });
    }
    if (!ensureDbConnected(res)) return undefined;

    const trip = await Trip.findById(tripId);
    if (!trip) return res.status(404).json({ message: 'Trip not found.' });
    if (!isTripMember(trip, req.user._id)) {
      return res.status(403).json({ message: 'Only trip members can add expenses.' });
    }
    if (!ensureTripNotCompleted(trip, res)) return undefined;

    const parsed = parseExpensePayload(req.body, trip);
    if (parsed.error) return res.status(400).json({ message: parsed.error });

    const newExpense = {
      id: `exp-${crypto.randomUUID()}`,
      ...parsed.data,
      addedBy: req.user._id,
      updatedAt: new Date(),
    };

    const updated = await Trip.findOneAndUpdate(
      { _id: tripId, status: { $ne: 'Completed' }, archivedManually: { $ne: true }, ...memberMatchFilter(req.user._id) },
      { $push: { expenses: { $each: [newExpense], $position: 0 } } },
      { returnDocument: 'after', runValidators: true }
    );
    if (!updated) {
      return res.status(403).json({ message: 'Completed trips are read-only and cannot be modified.' });
    }
    return res.status(201).json({
      trip: serializeTrip(updated, req.user._id),
      expense: newExpense,
    });
  } catch (error) {
    return next(error);
  }
}

async function updateExpense(req, res, next) {
  try {
    const { tripId, expenseId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(tripId)) {
      return res.status(400).json({ message: 'Invalid trip ID.' });
    }
    if (!expenseId) {
      return res.status(400).json({ message: 'Invalid expense ID.' });
    }
    if (!ensureDbConnected(res)) return undefined;

    const trip = await Trip.findById(tripId);
    if (!trip) return res.status(404).json({ message: 'Trip not found.' });
    if (!isTripMember(trip, req.user._id)) {
      return res.status(403).json({ message: 'Only trip members can edit expenses.' });
    }
    if (!ensureTripNotCompleted(trip, res)) return undefined;

    const existing = (trip.expenses || []).find((item) => item.id === expenseId);
    if (!existing) {
      return res.status(404).json({ message: 'Expense not found.' });
    }

    const parsed = parseExpensePayload(req.body, trip);
    if (parsed.error) return res.status(400).json({ message: parsed.error });

    const updated = await Trip.findOneAndUpdate(
      {
        _id: tripId,
        status: { $ne: 'Completed' },
        archivedManually: { $ne: true },
        ...memberMatchFilter(req.user._id),
        'expenses.id': expenseId,
      },
      {
        $set: {
          'expenses.$.title': parsed.data.title,
          'expenses.$.category': parsed.data.category,
          'expenses.$.amount': parsed.data.amount,
          'expenses.$.paidById': parsed.data.paidById,
          'expenses.$.splitAmongIds': parsed.data.splitAmongIds,
          'expenses.$.date': parsed.data.date,
          'expenses.$.updatedAt': new Date(),
        },
      },
      { returnDocument: 'after', runValidators: true }
    );
    if (!updated) {
      return res.status(404).json({ message: 'Expense not found or trip is read-only.' });
    }
    const savedExpense = (updated.expenses || []).find((item) => item.id === expenseId) || null;
    return res.status(200).json({
      trip: serializeTrip(updated, req.user._id),
      expense: savedExpense,
    });
  } catch (error) {
    return next(error);
  }
}

async function deleteExpense(req, res, next) {
  try {
    const { tripId, expenseId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(tripId)) {
      return res.status(400).json({ message: 'Invalid trip ID.' });
    }
    if (!expenseId) {
      return res.status(400).json({ message: 'Invalid expense ID.' });
    }
    if (!ensureDbConnected(res)) return undefined;

    const trip = await Trip.findById(tripId);
    if (!trip) return res.status(404).json({ message: 'Trip not found.' });
    if (!isTripMember(trip, req.user._id)) {
      return res.status(403).json({ message: 'Only trip members can delete expenses.' });
    }
    if (!ensureTripNotCompleted(trip, res)) return undefined;

    if (!(trip.expenses || []).some((item) => item.id === expenseId)) {
      return res.status(404).json({ message: 'Expense not found.' });
    }

    const updated = await Trip.findOneAndUpdate(
      { _id: tripId, status: { $ne: 'Completed' }, archivedManually: { $ne: true }, ...memberMatchFilter(req.user._id) },
      { $pull: { expenses: { id: expenseId } } },
      { returnDocument: 'after' }
    );
    if (!updated) {
      return res.status(403).json({ message: 'Completed trips are read-only and cannot be modified.' });
    }
    return res.status(200).json({ trip: serializeTrip(updated, req.user._id) });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  EXPENSE_CATEGORIES,
  calculateExpenseSummary,
  listExpenses,
  addExpense,
  updateExpense,
  deleteExpense,
};

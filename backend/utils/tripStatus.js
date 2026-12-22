function utcTodayIsoDate(now = new Date()) {
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-${String(now.getUTCDate()).padStart(2, '0')}`;
}

function isStuckFinalizedDraft(trip) {
  return trip?.status === 'Draft' && !trip.draftExpiresAt && (trip.itinerary?.length || 0) > 0;
}

function isTripCompleted(trip, today = utcTodayIsoDate()) {
  if (!trip) return false;
  if (trip.status === 'Draft' && !isStuckFinalizedDraft(trip)) return false;
  if (trip.archivedManually) return true;
  if (trip.status === 'Completed') return true;
  return Boolean(trip.endDate && trip.endDate < today);
}

function ensureTripNotCompleted(trip, res) {
  if (isTripCompleted(trip)) {
    res.status(403).json({
      message: 'Completed trips are read-only and cannot be modified.',
      code: 'TRIP_COMPLETED_READ_ONLY',
    });
    return false;
  }
  return true;
}

function isTripMember(trip, userId) {
  if (!trip || !userId) return false;
  const userIdStr = userId.toString();
  if (trip.createdBy?.toString() === userIdStr) return true;
  return (trip.members || []).some(
    (member) => member.userId?.toString() === userIdStr || member.id === userIdStr
  );
}

module.exports = {
  utcTodayIsoDate,
  isStuckFinalizedDraft,
  isTripCompleted,
  ensureTripNotCompleted,
  isTripMember,
};

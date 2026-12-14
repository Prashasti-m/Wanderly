export function getGroupPreferences(trip) {
  if (trip?.groupPreferences) return trip.groupPreferences;
  const members = trip?.members || [];
  const submittedMembers = members.filter((member) => member.preferencesSubmitted === true);
  return {
    members: members.map((member) => ({
      userId: member.userId || member.id,
      name: member.name,
      avatarColor: member.avatarColor,
      budget: member.preferencesSubmitted ? member.budget : null,
      travelVibe: member.preferencesSubmitted ? member.vibe : null,
      interests: member.preferencesSubmitted ? member.interests || [] : [],
      foodPreferences: member.preferencesSubmitted ? member.foodPreferences || [] : [],
      accommodationPreferences: member.preferencesSubmitted ? member.accommodationPreferences || [] : [],
      activityPreferences: member.preferencesSubmitted ? member.activityPreferences || [] : [],
      submitted: member.preferencesSubmitted === true,
      submittedAt: member.preferencesSubmitted ? member.preferencesSubmittedAt || null : null,
    })),
    submittedCount: submittedMembers.length,
    pendingCount: members.length - submittedMembers.length,
    totalGroupBudget: submittedMembers.reduce((total, member) => total + (Number(member.budget) || 0), 0),
  };
}

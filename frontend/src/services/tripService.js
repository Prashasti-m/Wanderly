import { request } from './apiClient';

const ACTIVITIES_KEY = 'wanderly_activities_v1';

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, data) {
  localStorage.setItem(key, JSON.stringify(data));
}

export const tripService = {
  async getTrips() {
    const data = await request('/trips');
    return data.trips || [];
  },

  async getTripById(tripId) {
    const data = await request(`/trips/${tripId}`);
    return { ...data.trip, invitations: data.invitations || [] };
  },

  async getTripPreferences(tripId) {
    const data = await request(`/trips/${tripId}/preferences`);
    return data.preferences;
  },

  async saveTripPreferences(tripId, preferences) {
    const data = await request(`/trips/${tripId}/preferences`, {
      method: 'PUT',
      body: JSON.stringify(preferences),
    });
    return { ...data.trip, preferences: data.preferences };
  },

  async generateItinerary(tripId, options = {}) {
    const data = await request(`/trips/${tripId}/itinerary/generate`, {
      method: 'POST',
      body: JSON.stringify(options),
    });
    return data.trip;
  },

  async approveItinerary(tripId) {
    const data = await request(`/trips/${tripId}/itinerary/approve`, { method: 'POST' });
    return data.trip;
  },

  async addItineraryActivity(tripId, activity) {
    const data = await request(`/trips/${tripId}/itinerary/activities`, {
      method: 'POST',
      body: JSON.stringify(activity),
    });
    return data.trip;
  },

  async analyzeWeatherImpact(tripId, { signal } = {}) {
    return request(`/trips/${tripId}/itinerary/weather-impact`, {
      method: 'POST',
      body: JSON.stringify({}),
      signal,
    });
  },

  async replanItinerary(tripId, { signal } = {}) {
    return request(`/trips/${tripId}/itinerary/replan`, {
      method: 'POST',
      body: JSON.stringify({}),
      signal,
    });
  },

  async applyItineraryReplan(tripId, acceptedChanges) {
    const data = await request(`/trips/${tripId}/itinerary/replan/apply`, {
      method: 'POST',
      body: JSON.stringify({ acceptedChanges }),
    });
    return data;
  },

  async searchTransportation(tripId, { refresh = false } = {}) {
    const data = await request(`/trips/${tripId}/transportation/search`, {
      method: 'POST',
      body: JSON.stringify({ refresh }),
    });
    return { transportationPlan: data.transportationPlan, trip: data.trip };
  },

  async selectTransportationOption(tripId, direction, optionId) {
    const data = await request(`/trips/${tripId}/transportation/selection`, {
      method: 'PUT',
      body: JSON.stringify({ direction, optionId }),
    });
    return { transportationPlan: data.transportationPlan, trip: data.trip };
  },

  async updateTransportationVehicleSettings(tripId, vehicleConfig) {
    const data = await request(`/trips/${tripId}/transportation/vehicle-settings`, {
      method: 'PUT',
      body: JSON.stringify(vehicleConfig),
    });
    return { transportationPlan: data.transportationPlan, trip: data.trip };
  },

  async findFuelStationsAlongRoute(tripId, direction = 'outbound', { signal } = {}) {
    return request(`/trips/${tripId}/transportation/fuel-stations`, {
      method: 'POST',
      body: JSON.stringify({ direction }),
      signal,
    });
  },

  async voteOnPlace(tripId, placeId, vote) {
    const data = await request(`/trips/${tripId}/voting-places/${encodeURIComponent(placeId)}/vote`, {
      method: 'POST',
      body: JSON.stringify({ vote }),
    });
    return data.trip;
  },

  async addVotingPlace(tripId, place) {
    const data = await request(`/trips/${tripId}/voting-places`, {
      method: 'POST',
      body: JSON.stringify(place),
    });
    return data.trip;
  },

  async createTrip(formData, { signal } = {}) {
    if (formData.draftId) {
      const data = await request(`/trips/${formData.draftId}/finalize`, {
        method: 'POST',
        body: JSON.stringify(formData),
        signal,
      });
      return {
        ...data.trip,
        invitations: data.invitations || [],
        invitationWarnings: [],
        itineraryWarning: data.itineraryWarning || '',
      };
    }
    const data = await request('/trips', {
      method: 'POST',
      body: JSON.stringify(formData),
      signal,
    });
    return {
      ...data.trip,
      invitations: data.invitations || [],
      invitationWarnings: data.invitationWarnings || [],
      itineraryWarning: data.itineraryWarning || '',
    };
  },

  async retryTripGeneration(tripId) {
    const data = await request(`/trips/${tripId}/generation/retry`, { method: 'POST' });
    return data.trip;
  },

  async createTripDraft(formData) {
    const data = await request('/trips/drafts', {
      method: 'POST',
      body: JSON.stringify({ ...formData, invitedEmails: [] }),
    });
    return data.trip;
  },

  async updateTripDetails(tripId, payload) {
    const data = await request(`/trips/${tripId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return {
      trip: { ...data.trip, invitations: data.invitations || [] },
      itineraryAffectingChanged: Boolean(data.itineraryAffectingChanged),
      regenerated: Boolean(data.regenerated),
      itineraryWarning: data.itineraryWarning || '',
    };
  },

  async reopenItinerary(tripId) {
    const data = await request(`/trips/${tripId}/itinerary/reopen`, { method: 'POST' });
    return data.trip;
  },

  async markTripNotificationsRead(tripId, notificationId = '') {
    const data = await request(`/trips/${tripId}/notifications/read`, {
      method: 'POST',
      body: JSON.stringify(notificationId ? { notificationId } : {}),
    });
    return data.trip;
  },

  async updateTripDraft(tripId, formData) {
    const data = await request(`/trips/${tripId}/draft`, {
      method: 'PATCH',
      body: JSON.stringify(formData),
    });
    return { trip: data.trip, invitations: data.invitations || [] };
  },

  async deleteTripDraft(tripId) {
    return request(`/trips/${tripId}/draft`, { method: 'DELETE' });
  },

  async deleteTrip(tripId) {
    return request(`/trips/${tripId}`, { method: 'DELETE' });
  },

  async archiveTrip(tripId) {
    const data = await request(`/trips/${tripId}/archive`, { method: 'POST' });
    return data.trip;
  },

  async duplicateTrip(tripId, payload = {}) {
    const data = await request(`/trips/${tripId}/duplicate`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return data.trip;
  },

  async getExpenses(tripId) {
    return request(`/trips/${tripId}/expenses`);
  },

  async addExpense(tripId, payload) {
    const data = await request(`/trips/${tripId}/expenses`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return { trip: data.trip, expense: data.expense };
  },

  async updateExpense(tripId, expenseId, payload) {
    const data = await request(`/trips/${tripId}/expenses/${encodeURIComponent(expenseId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return { trip: data.trip, expense: data.expense };
  },

  async deleteExpense(tripId, expenseId) {
    const data = await request(`/trips/${tripId}/expenses/${encodeURIComponent(expenseId)}`, {
      method: 'DELETE',
    });
    return data.trip;
  },

  async addPackingItem(tripId, payload) {
    const data = await request(`/trips/${tripId}/packing`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return data.trip;
  },

  async togglePackingItem(tripId, itemId, packed) {
    const data = await request(`/trips/${tripId}/packing/${encodeURIComponent(itemId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ packed }),
    });
    return data.trip;
  },

  async removePackingItem(tripId, itemId) {
    const data = await request(`/trips/${tripId}/packing/${encodeURIComponent(itemId)}`, {
      method: 'DELETE',
    });
    return data.trip;
  },

  async addExpense(tripId, expensePayload) {
    const data = await request(`/trips/${tripId}/expenses`, {
      method: 'POST',
      body: JSON.stringify(expensePayload),
    });
    return data.trip;
  },

  async updateExpense(tripId, expenseId, expensePayload) {
    const data = await request(`/trips/${tripId}/expenses/${encodeURIComponent(expenseId)}`, {
      method: 'PATCH',
      body: JSON.stringify(expensePayload),
    });
    return data.trip;
  },

  async deleteExpense(tripId, expenseId) {
    const data = await request(`/trips/${tripId}/expenses/${encodeURIComponent(expenseId)}`, {
      method: 'DELETE',
    });
    return data.trip;
  },

  async refreshPackingList(tripId, options = { enrich: true }) {
    const data = await request(`/trips/${tripId}/packing/refresh`, {
      method: 'POST',
      body: JSON.stringify(options),
    });
    return data.trip;
  },

  async inviteMemberToTrip(tripId, email) {
    const data = await request(`/trips/${tripId}/invitations`, {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
    return data.invitation;
  },

  async removeTripInvitation(tripId, invitationId) {
    return request(`/trips/${tripId}/invitations/${invitationId}`, { method: 'DELETE' });
  },

  async resendTripInvitation(tripId, invitationId) {
    const data = await request(`/trips/${tripId}/invitations/${invitationId}/resend`, {
      method: 'POST',
    });
    return data.invitation;
  },

  async getMyInvitations() {
    const data = await request('/invitations');
    return data.invitations || [];
  },

  async getInvitation(token) {
    return request(`/invitations/${encodeURIComponent(token)}`);
  },

  async acceptInvitation(token) {
    return request(`/invitations/${encodeURIComponent(token)}/accept`, { method: 'POST' });
  },

  async acceptMyInvitation(invitationId) {
    return request(`/invitations/me/${encodeURIComponent(invitationId)}/accept`, { method: 'POST' });
  },

  async declineMyInvitation(invitationId) {
    return request(`/invitations/me/${encodeURIComponent(invitationId)}/decline`, { method: 'POST' });
  },

  getInvitations() { return []; },
  saveInvitations(invites) { return invites; },

  getActivities(userId) {
    if (!userId) return [];
    return readJson(`${ACTIVITIES_KEY}_${userId}`, []);
  },

  saveActivities(activities, userId) {
    if (!userId) return activities;
    writeJson(`${ACTIVITIES_KEY}_${userId}`, activities);
    return activities;
  },
};
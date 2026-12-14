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

  async createTrip(formData) {
    if (formData.draftId) {
      const data = await request(`/trips/${formData.draftId}/finalize`, {
        method: 'POST',
        body: JSON.stringify(formData),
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
    });
    return {
      ...data.trip,
      invitations: data.invitations || [],
      invitationWarnings: data.invitationWarnings || [],
      itineraryWarning: data.itineraryWarning || '',
    };
  },

  async createTripDraft(formData) {
    const data = await request('/trips/drafts', {
      method: 'POST',
      body: JSON.stringify({ ...formData, invitedEmails: [] }),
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

  async getInvitation(token) {
    return request(`/invitations/${encodeURIComponent(token)}`);
  },

  async acceptInvitation(token) {
    return request(`/invitations/${encodeURIComponent(token)}/accept`, { method: 'POST' });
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

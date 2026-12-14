import { getTripDurationDays } from '../utils/formatters';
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

export function buildGeneratedItinerary(trip) {
  const days = Math.min(5, Math.max(2, getTripDurationDays(trip.startDate, trip.endDate)));
  const baseCoords = trip.centerCoords || [35.0116, 135.7681];
  const destLabel = trip.destination.split(',')[0].trim();
  const perDayBudget = Math.round((Number(trip.budgetPerPerson) || 1200) / days);

  const slotTemplates = [
    {
      slot: 'Morning',
      titles: [
        `${destLabel} Old Quarter Guided Walk & Café`,
        `Scenic Viewpoint & Local Heritage Trail`,
        `Artisan Market & Sunrise Photo Spot`,
        `Botanical Gardens & Museum Morning`,
        `Coastal / Mountain Panorama Excursion`,
      ],
      img: 'https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=600&q=80',
    },
    {
      slot: 'Afternoon',
      titles: [
        `Street Food Crawl & Regional Tasting`,
        `Interactive Workshop & Neighborhood Hopping`,
        `Waterfront Promenade & Hidden Gems`,
        `Group Choice Activity (${trip.vibe || 'Adventure'})`,
        `Local Craft Shopping & Rooftop Tea`,
      ],
      img: 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=600&q=80',
    },
    {
      slot: 'Evening',
      titles: [
        `Welcome Group Dinner & Night Market`,
        `Sunset Overlook & Live Music Lounge`,
        `Chef-Recommended Regional Feast`,
        `Twilight Riverfront Stroll & Dessert`,
        `Farewell Celebration & Trip Recap`,
      ],
      img: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=600&q=80',
    },
  ];

  const start = trip.startDate ? new Date(`${trip.startDate}T00:00:00`) : new Date();

  return Array.from({ length: days }, (_, idx) => {
    const dayDate = new Date(start);
    dayDate.setDate(start.getDate() + idx);
    const isoDate = !Number.isNaN(dayDate.getTime())
      ? dayDate.toISOString().slice(0, 10)
      : `Day ${idx + 1}`;

    return {
      day: idx + 1,
      date: isoDate,
      title: `Day ${idx + 1}: ${destLabel} ${
        ['Highlights', 'Culture & Flavors', 'Scenic Discovery', 'Group Favorites', 'Hidden Gems'][
          idx % 5
        ]
      }`,
      aiNote: `AI Agent optimized route to match ${trip.vibe || 'group'} vibe within ~$${perDayBudget}/day target.`,
      activities: slotTemplates.map((tpl, sIdx) => ({
        id: `gen-${Date.now()}-${idx}-${sIdx}`,
        slot: tpl.slot,
        title: tpl.titles[(idx + sIdx) % tpl.titles.length],
        location: `${destLabel} District ${idx + 1}`,
        cost: Math.max(15, Math.round(perDayBudget * [0.22, 0.3, 0.35][sIdx])),
        duration: ['2.5 hrs', '3 hrs', '2.5 hrs'][sIdx],
        aiRecommended: true,
        image: tpl.img,
        coords: [
          baseCoords[0] + (idx - 1) * 0.012 + sIdx * 0.006,
          baseCoords[1] + (idx - 1) * 0.014 - sIdx * 0.005,
        ],
      })),
    };
  });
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

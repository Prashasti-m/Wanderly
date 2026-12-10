import {
  AVATAR_COLORS,
  INITIAL_ACTIVITIES,
  INITIAL_INVITATIONS,
  INITIAL_TRIPS,
  POPULAR_DESTINATIONS,
} from '../data/mockData';
import { getTripDurationDays } from '../utils/formatters';

const TRIPS_KEY = 'wanderly_trips_v1';
const INVITES_KEY = 'wanderly_invites_v1';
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

function findDestinationPreset(destinationQuery = '') {
  const lower = destinationQuery.toLowerCase();
  return (
    POPULAR_DESTINATIONS.find(
      (d) =>
        lower.includes(d.name.toLowerCase().split(' ')[0]) ||
        lower.includes(d.country.toLowerCase())
    ) || null
  );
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
  getTrips() {
    return readJson(TRIPS_KEY, INITIAL_TRIPS);
  },

  saveTrips(trips) {
    writeJson(TRIPS_KEY, trips);
    return trips;
  },

  getInvitations() {
    return readJson(INVITES_KEY, INITIAL_INVITATIONS);
  },

  saveInvitations(invites) {
    writeJson(INVITES_KEY, invites);
    return invites;
  },

  getActivities() {
    return readJson(ACTIVITIES_KEY, INITIAL_ACTIVITIES);
  },

  saveActivities(activities) {
    writeJson(ACTIVITIES_KEY, activities);
    return activities;
  },

  createTripPayload(formData, currentUser) {
    const preset = findDestinationPreset(formData.destination);
    const organizer = {
      id: currentUser?.id || 'user-alex',
      name: currentUser?.name || 'Alex Morgan',
      email: currentUser?.email || 'alex@wanderly.app',
      role: 'Organizer',
      avatarColor: currentUser?.avatarColor || '#087E83',
      budget: Number(formData.budgetPerPerson) || 1200,
      vibe: formData.vibe,
      interests: formData.interests || [],
    };

    const invitedMembers = (formData.invitedEmails || []).map((email, idx) => {
      const nameGuess = email
        .split('@')[0]
        .replace(/[._-]/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase());
      return {
        id: `mem-${Date.now()}-${idx}`,
        name: nameGuess || `Friend ${idx + 1}`,
        email,
        role: 'Invited',
        avatarColor: AVATAR_COLORS[(idx + 1) % AVATAR_COLORS.length],
        budget: Number(formData.budgetPerPerson) || 1200,
        vibe: formData.vibe,
        interests: (formData.interests || []).slice(0, 3),
      };
    });

    const members = [organizer, ...invitedMembers];
    const centerCoords = preset?.coords || [48.8566, 2.3522];
    const destShort = formData.destination.split(',')[0].trim();

    const baseTrip = {
      id: `trip-${Date.now()}`,
      name: formData.name.trim(),
      destination: formData.destination.trim(),
      startDate: formData.startDate,
      endDate: formData.endDate,
      expectedMembers: Number(formData.memberCount) || members.length,
      status: 'Planning',
      coverImage:
        formData.coverImage ||
        preset?.image ||
        'https://images.unsplash.com/photo-1476514525535-07fb3b4ae5f1?auto=format&fit=crop&w=1400&q=80',
      budgetPerPerson: Number(formData.budgetPerPerson) || 1200,
      vibe: formData.vibe || 'Adventure',
      interests: formData.interests || [],
      weatherSummary: 'Pleasant seasonal weather · 18°C – 24°C · Pack layers',
      centerCoords,
      members,
      votingPlaces: [
        {
          id: `v-${Date.now()}-1`,
          name: `${destShort} Historic Walking & Food Tour`,
          category: 'Food & Culture',
          description: `Curated small-group tasting walk through ${destShort}'s iconic culinary quarters.`,
          estimatedCost: 48,
          image: 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=700&q=80',
          likes: 2,
          dislikes: 0,
          userVote: null,
          coords: [centerCoords[0] + 0.01, centerCoords[1] + 0.012],
        },
        {
          id: `v-${Date.now()}-2`,
          name: `${destShort} Panoramic Sunset Overlook`,
          category: 'Nature & Views',
          description: 'Golden-hour viewpoint popular for group photos and relaxed evening drinks.',
          estimatedCost: 20,
          image: 'https://images.unsplash.com/photo-1501785888041-af3ef285b470?auto=format&fit=crop&w=700&q=80',
          likes: 1,
          dislikes: 0,
          userVote: null,
          coords: [centerCoords[0] - 0.012, centerCoords[1] + 0.015],
        },
      ],
      expenses: [],
      packingList: [
        { id: `p-${Date.now()}-1`, name: 'Comfortable walking shoes', category: 'Clothing', packed: false },
        { id: `p-${Date.now()}-2`, name: 'Weather-ready outer jacket', category: 'Clothing', packed: false },
        { id: `p-${Date.now()}-3`, name: 'Universal travel adapter & powerbank', category: 'Electronics', packed: false },
        { id: `p-${Date.now()}-4`, name: 'Reusable water bottle & daypack', category: 'Travel Essentials', packed: false },
        { id: `p-${Date.now()}-5`, name: 'Sunscreen & personal medications', category: 'Personal Care', packed: false },
        { id: `p-${Date.now()}-6`, name: 'Passport / ID & booking confirmations', category: 'Documents', packed: false },
      ],
    };

    baseTrip.itinerary = buildGeneratedItinerary(baseTrip);
    return baseTrip;
  },
};

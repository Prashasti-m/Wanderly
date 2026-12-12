const mongoose = require('mongoose');
const Trip = require('../models/Trip');

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const AVATAR_COLORS = ['#087E83', '#49A2BD', '#F08E35', '#3B5998', '#6D597A', '#2A9D8F'];
const DEFAULT_COVER_IMAGE =
  'https://images.unsplash.com/photo-1476514525535-07fb3b4ae5f1?auto=format&fit=crop&w=1400&q=80';
const MAX_TEXT_LENGTH = 120;
const MAX_BUDGET = 1000000;
const MAX_INVITED_EMAILS = 30;
const MAX_INTERESTS = 20;
const MAX_COVER_IMAGE_LENGTH = 2048;

const DESTINATION_PRESETS = [
  {
    name: 'Kyoto & Osaka',
    country: 'Japan',
    image:
      'https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=900&q=80',
    coords: [35.0116, 135.7681],
  },
  {
    name: 'Amalfi Coast',
    country: 'Italy',
    image:
      'https://images.unsplash.com/photo-1533105079780-92b9be482077?auto=format&fit=crop&w=900&q=80',
    coords: [40.6333, 14.6029],
  },
  {
    name: 'Banff & Lake Louise',
    country: 'Canada',
    image:
      'https://images.unsplash.com/photo-1503614472-8c93d56e92ce?auto=format&fit=crop&w=900&q=80',
    coords: [51.1784, -115.5708],
  },
  {
    name: 'Bali Island',
    country: 'Indonesia',
    image:
      'https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=900&q=80',
    coords: [-8.4095, 115.1889],
  },
  {
    name: 'Lisbon & Sintra',
    country: 'Portugal',
    image:
      'https://images.unsplash.com/photo-1555881400-74d7acaacd8b?auto=format&fit=crop&w=900&q=80',
    coords: [38.7223, -9.1393],
  },
  {
    name: 'Queenstown',
    country: 'New Zealand',
    image:
      'https://images.unsplash.com/photo-1507699622108-4be3abd695ad?auto=format&fit=crop&w=900&q=80',
    coords: [-45.0312, 168.6626],
  },
];

function isValidIsoDate(dateStr) {
  if (!DATE_REGEX.test(dateStr)) return false;
  const [year, month, day] = dateStr.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

function getDurationDays(startDate, endDate) {
  const start = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDate}T00:00:00Z`);
  const diff = Math.round((end - start) / (1000 * 60 * 60 * 24)) + 1;
  return Math.max(1, diff);
}

function findDestinationPreset(destination) {
  const lower = destination.toLowerCase();
  return (
    DESTINATION_PRESETS.find(
      (d) =>
        lower.includes(d.name.toLowerCase().split(' ')[0]) ||
        lower.includes(d.country.toLowerCase())
    ) || null
  );
}

function buildStarterItinerary({ destination, startDate, endDate, budgetPerPerson, vibe, centerCoords }) {
  const days = Math.min(5, Math.max(2, getDurationDays(startDate, endDate)));
  const destLabel = destination.split(',')[0].trim();
  const perDayBudget = Math.round(budgetPerPerson / days);
  const nowSeed = Date.now();

  const slotTemplates = [
    {
      slot: 'Morning',
      titles: [
        `${destLabel} Old Quarter Guided Walk & Café`,
        'Scenic Viewpoint & Local Heritage Trail',
        'Artisan Market & Sunrise Photo Spot',
        'Botanical Gardens & Museum Morning',
        'Coastal / Mountain Panorama Excursion',
      ],
      img: 'https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=600&q=80',
    },
    {
      slot: 'Afternoon',
      titles: [
        'Street Food Crawl & Regional Tasting',
        'Interactive Workshop & Neighborhood Hopping',
        'Waterfront Promenade & Hidden Gems',
        `Group Choice Activity (${vibe})`,
        'Local Craft Shopping & Rooftop Tea',
      ],
      img: 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=600&q=80',
    },
    {
      slot: 'Evening',
      titles: [
        'Welcome Group Dinner & Night Market',
        'Sunset Overlook & Live Music Lounge',
        'Chef-Recommended Regional Feast',
        'Twilight Riverfront Stroll & Dessert',
        'Farewell Celebration & Trip Recap',
      ],
      img: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=600&q=80',
    },
  ];

  const [year, month, day] = startDate.split('-').map(Number);

  return Array.from({ length: days }, (_, idx) => {
    const dayDate = new Date(Date.UTC(year, month - 1, day + idx));
    const isoDate = dayDate.toISOString().slice(0, 10);

    return {
      day: idx + 1,
      date: isoDate,
      title: `Day ${idx + 1}: ${destLabel} ${
        ['Highlights', 'Culture & Flavors', 'Scenic Discovery', 'Group Favorites', 'Hidden Gems'][
          idx % 5
        ]
      }`,
      aiNote: `AI Agent optimized route to match ${vibe} vibe within ~$${perDayBudget}/day target.`,
      activities: slotTemplates.map((tpl, sIdx) => ({
        id: `gen-${nowSeed}-${idx}-${sIdx}`,
        slot: tpl.slot,
        title: tpl.titles[(idx + sIdx) % tpl.titles.length],
        location: `${destLabel} District ${idx + 1}`,
        cost: Math.max(15, Math.round(perDayBudget * [0.22, 0.3, 0.35][sIdx])),
        duration: ['2.5 hrs', '3 hrs', '2.5 hrs'][sIdx],
        aiRecommended: true,
        image: tpl.img,
        coords: [
          centerCoords[0] + (idx - 1) * 0.012 + sIdx * 0.006,
          centerCoords[1] + (idx - 1) * 0.014 - sIdx * 0.005,
        ],
      })),
    };
  });
}

function sanitizeCoverImageUrl(rawUrl, fallbackUrl) {
  if (typeof rawUrl !== 'string') return fallbackUrl;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > MAX_COVER_IMAGE_LENGTH) {
    return fallbackUrl;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return fallbackUrl;
    }
    return trimmed;
  } catch {
    return fallbackUrl;
  }
}

function ensureDbConnected(res) {
  if (mongoose.connection.readyState !== 1) {
    res.status(503).json({ message: 'Database is unavailable. Please try again.' });
    return false;
  }
  return true;
}

/**
 * POST /api/v1/trips
 * Creates a new trip owned by req.user.
 */
async function createTrip(req, res, next) {
  try {
    const {
      name,
      destination,
      startDate,
      endDate,
      memberCount,
      expectedMembers,
      invitedEmails,
      budgetPerPerson,
      vibe,
      interests,
      coverImage,
    } = req.body || {};

    const trimmedName = typeof name === 'string' ? name.trim() : '';
    const trimmedDestination = typeof destination === 'string' ? destination.trim() : '';
    const trimmedStartDate = typeof startDate === 'string' ? startDate.trim() : '';
    const trimmedEndDate = typeof endDate === 'string' ? endDate.trim() : '';

    if (!trimmedName) {
      return res.status(400).json({ message: 'Please enter a trip name.' });
    }
    if (trimmedName.length > MAX_TEXT_LENGTH) {
      return res.status(400).json({ message: `Trip name cannot exceed ${MAX_TEXT_LENGTH} characters.` });
    }
    if (!trimmedDestination) {
      return res.status(400).json({ message: 'Please choose or type a destination.' });
    }
    if (trimmedDestination.length > MAX_TEXT_LENGTH) {
      return res
        .status(400)
        .json({ message: `Destination cannot exceed ${MAX_TEXT_LENGTH} characters.` });
    }
    if (!isValidIsoDate(trimmedStartDate) || !isValidIsoDate(trimmedEndDate)) {
      return res.status(400).json({ message: 'Please provide valid start and end dates (YYYY-MM-DD).' });
    }
    if (trimmedEndDate < trimmedStartDate) {
      return res.status(400).json({ message: 'Ending date cannot be earlier than starting date.' });
    }

    const rawMemberCount = memberCount !== undefined ? memberCount : expectedMembers;
    const parsedMembers = rawMemberCount !== undefined ? Number(rawMemberCount) : 1;
    if (!Number.isInteger(parsedMembers) || parsedMembers < 1 || parsedMembers > 30) {
      return res.status(400).json({ message: 'Number of members must be between 1 and 30.' });
    }

    const parsedBudget = budgetPerPerson !== undefined ? Number(budgetPerPerson) : 1500;
    if (!Number.isFinite(parsedBudget) || parsedBudget < 50 || parsedBudget > MAX_BUDGET) {
      return res
        .status(400)
        .json({ message: 'Budget per person must be between $50 and $1,000,000.' });
    }

    let normalizedEmails = [];
    if (invitedEmails !== undefined) {
      if (!Array.isArray(invitedEmails)) {
        return res.status(400).json({ message: 'Invited emails must be a list.' });
      }
      if (invitedEmails.length > MAX_INVITED_EMAILS) {
        return res
          .status(400)
          .json({ message: `You can invite at most ${MAX_INVITED_EMAILS} friends.` });
      }
      const seen = new Set();
      for (const rawEmail of invitedEmails) {
        const cleanEmail = typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : '';
        if (!cleanEmail || !EMAIL_REGEX.test(cleanEmail)) {
          return res.status(400).json({ message: 'All invited friend emails must be valid.' });
        }
        if (!seen.has(cleanEmail)) {
          seen.add(cleanEmail);
          normalizedEmails.push(cleanEmail);
        }
      }
    }

    const normalizedVibe =
      typeof vibe === 'string' && vibe.trim() ? vibe.trim() : 'Food and Culture';
    if (interests !== undefined && !Array.isArray(interests)) {
      return res.status(400).json({ message: 'Interests must be a list.' });
    }
    const normalizedInterests = Array.isArray(interests)
      ? interests
          .filter((item) => typeof item === 'string' && item.trim())
          .map((item) => item.trim())
      : [];
    if (normalizedInterests.length > MAX_INTERESTS) {
      return res
        .status(400)
        .json({ message: `You can select at most ${MAX_INTERESTS} interests.` });
    }

    if (!ensureDbConnected(res)) return undefined;

    const preset = findDestinationPreset(trimmedDestination);
    const centerCoords = preset?.coords || [48.8566, 2.3522];
    const destShort = trimmedDestination.split(',')[0].trim();
    const nowSeed = Date.now();

    const organizer = {
      id: req.user._id.toString(),
      userId: req.user._id,
      name: req.user.name,
      email: req.user.email,
      role: 'Organizer',
      avatarColor: req.user.avatarColor || '#087E83',
      budget: parsedBudget,
      vibe: normalizedVibe,
      interests: normalizedInterests,
    };

    const invitedMembers = normalizedEmails
      .filter((email) => email !== req.user.email)
      .map((email, idx) => {
        const nameGuess = email
          .split('@')[0]
          .replace(/[._-]/g, ' ')
          .replace(/\b\w/g, (c) => c.toUpperCase());
        return {
          id: `mem-${nowSeed}-${idx}`,
          name: nameGuess || `Friend ${idx + 1}`,
          email,
          role: 'Invited',
          avatarColor: AVATAR_COLORS[(idx + 1) % AVATAR_COLORS.length],
          budget: parsedBudget,
          vibe: normalizedVibe,
          interests: normalizedInterests.slice(0, 3),
        };
      });

    const trip = await Trip.create({
      createdBy: req.user._id,
      name: trimmedName,
      destination: trimmedDestination,
      startDate: trimmedStartDate,
      endDate: trimmedEndDate,
      expectedMembers: parsedMembers,
      invitedEmails: normalizedEmails,
      status: 'Planning',
      budgetPerPerson: parsedBudget,
      vibe: normalizedVibe,
      interests: normalizedInterests,
      coverImage: sanitizeCoverImageUrl(coverImage, preset?.image || DEFAULT_COVER_IMAGE),
      weatherSummary: 'Pleasant seasonal weather · 18°C – 24°C · Pack layers',
      centerCoords,
      members: [organizer, ...invitedMembers],
      votingPlaces: [
        {
          id: `v-${nowSeed}-1`,
          name: `${destShort} Historic Walking & Food Tour`,
          category: 'Food & Culture',
          description: `Curated small-group tasting walk through ${destShort}'s iconic culinary quarters.`,
          estimatedCost: 48,
          image:
            'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=700&q=80',
          likes: 2,
          dislikes: 0,
          userVote: null,
          coords: [centerCoords[0] + 0.01, centerCoords[1] + 0.012],
        },
        {
          id: `v-${nowSeed}-2`,
          name: `${destShort} Panoramic Sunset Overlook`,
          category: 'Nature & Views',
          description: 'Golden-hour viewpoint popular for group photos and relaxed evening drinks.',
          estimatedCost: 20,
          image:
            'https://images.unsplash.com/photo-1501785888041-af3ef285b470?auto=format&fit=crop&w=700&q=80',
          likes: 1,
          dislikes: 0,
          userVote: null,
          coords: [centerCoords[0] - 0.012, centerCoords[1] + 0.015],
        },
      ],
      expenses: [],
      packingList: [
        {
          id: `p-${nowSeed}-1`,
          name: 'Comfortable walking shoes',
          category: 'Clothing',
          packed: false,
        },
        {
          id: `p-${nowSeed}-2`,
          name: 'Weather-ready outer jacket',
          category: 'Clothing',
          packed: false,
        },
        {
          id: `p-${nowSeed}-3`,
          name: 'Universal travel adapter & powerbank',
          category: 'Electronics',
          packed: false,
        },
        {
          id: `p-${nowSeed}-4`,
          name: 'Reusable water bottle & daypack',
          category: 'Travel Essentials',
          packed: false,
        },
        {
          id: `p-${nowSeed}-5`,
          name: 'Sunscreen & personal medications',
          category: 'Personal Care',
          packed: false,
        },
        {
          id: `p-${nowSeed}-6`,
          name: 'Passport / ID & booking confirmations',
          category: 'Documents',
          packed: false,
        },
      ],
      itinerary: buildStarterItinerary({
        destination: trimmedDestination,
        startDate: trimmedStartDate,
        endDate: trimmedEndDate,
        budgetPerPerson: parsedBudget,
        vibe: normalizedVibe,
        centerCoords,
      }),
    });

    return res.status(201).json({ trip });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/v1/trips
 * Lists trips owned by req.user, newest first.
 */
async function getTrips(req, res, next) {
  try {
    if (!ensureDbConnected(res)) return undefined;

    const trips = await Trip.find({ createdBy: req.user._id }).sort({ createdAt: -1 });
    return res.status(200).json({ trips });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/v1/trips/:id
 * Fetches a single trip owned by req.user.
 */
async function getTripById(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid trip ID.' });
    }

    if (!ensureDbConnected(res)) return undefined;

    const trip = await Trip.findById(id);
    if (!trip) {
      return res.status(404).json({ message: 'Trip not found.' });
    }

    if (trip.createdBy.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'You do not have permission to access this trip.' });
    }

    return res.status(200).json({ trip });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  createTrip,
  getTrips,
  getTripById,
};

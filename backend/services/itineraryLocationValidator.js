const { haversineKm, isValidCoordinates, normalizeCountryName } = require('./googleMapsService');
const { isOpenOnDate, parseOpeningHours } = require('../utils/openingHours');

const PREFERENCE_STOPWORDS = new Set([
  'and', 'the', 'for', 'with', 'from', 'into', 'trip', 'best', 'top',
  'all', 'local', 'places', 'spots', 'things', 'time', 'fun', 'day',
]);

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function resolveDestinationBoundary(destinationPoint) {
  if (!destinationPoint || !isValidCoordinates(destinationPoint.lat, destinationPoint.lon)) {
    return { maxRadiusKm: 40, countryCode: '', countryName: '' };
  }
  const baseRadius = Number(destinationPoint.recommendedRadiusKm) || 25;
  const maxRadiusKm = destinationPoint.isRegionWide ? 240 : Math.max(38, baseRadius + 15);
  return {
    maxRadiusKm,
    countryCode: String(destinationPoint.countryCode || '').toLowerCase(),
    countryName: normalizeCountryName(destinationPoint.countryName),
  };
}

function isPlaceWithinDestination(place, destinationPoint, maxRadiusKmOverride = null) {
  if (!place || !isValidCoordinates(place.lat, place.lon)) {
    return { ok: false, reason: 'invalid_coordinates' };
  }
  if (!destinationPoint || !isValidCoordinates(destinationPoint.lat, destinationPoint.lon)) {
    return { ok: true, distanceKm: 0 };
  }

  const boundary = resolveDestinationBoundary(destinationPoint);
  const maxKm = Number.isFinite(maxRadiusKmOverride) && maxRadiusKmOverride > 0
    ? maxRadiusKmOverride
    : boundary.maxRadiusKm;

  if (boundary.countryCode && place.countryCode && place.countryCode.toLowerCase() !== boundary.countryCode) {
    return { ok: false, reason: 'country_code_mismatch' };
  }
  if (boundary.countryName && place.countryName && normalizeCountryName(place.countryName) !== boundary.countryName) {
    return { ok: false, reason: 'country_name_mismatch' };
  }

  const distance = haversineKm(destinationPoint, place);
  if (distance > maxKm) {
    return { ok: false, reason: 'outside_destination_radius' };
  }

  return { ok: true, distanceKm: Number(distance.toFixed(2)) };
}

/**
 * Scores a Google Places candidate based on rating, review volume, opening-hours availability,
 * proximity, and real preference relevance (vibe, interests, food & activity preferences).
 */
function scorePlaceForGroup(place, memberProfiles = []) {
  const haystack = [
    place.name,
    place.city,
    place.category,
    ...(place.types || []),
    place.description,
    place.priceLevelLabel,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  let score = 0;

  // Rating and review credibility from Google Places
  const rating = Number(place.rating);
  const reviewCount = Number(place.userRatingCount) || 0;
  if (Number.isFinite(rating) && rating > 0) {
    score += rating * 4; // up to +20
  }
  if (reviewCount >= 5000) score += 10;
  else if (reviewCount >= 1000) score += 7;
  else if (reviewCount >= 200) score += 4;
  else if (reviewCount >= 20) score += 2;

  if (place.openingHoursVerified) score += 2;

  // Slight proximity advantage within city trips without hiding iconic spots
  if (Number.isFinite(place.distanceFromDestinationKm) && place.distanceFromDestinationKm <= 15) {
    score += 2;
  }

  for (const member of memberProfiles) {
    const tokens = [
      ...new Set(
        [
          member.travelVibe,
          ...(member.interests || []),
          ...(member.foodPreferences || []),
          ...(member.activityPreferences || []),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .split(/[\s,/&]+/)
          .filter((t) => t.length >= 3 && !PREFERENCE_STOPWORDS.has(t))
      ),
    ];

    let tokenBonus = 0;
    for (const token of tokens) {
      if (new RegExp(`\\b${escapeRegex(token)}\\b`).test(haystack)) {
        tokenBonus += 3;
        if (tokenBonus >= 6) break;
      }
    }
    score += tokenBonus;

    const combined = [
      String(member.travelVibe || '').toLowerCase(),
      ...(member.interests || []),
      ...(member.activityPreferences || []),
      ...(member.foodPreferences || []),
    ]
      .join(' ')
      .toLowerCase();

    if (
      /\b(nature|hill|mountain|scenic|eco|waterfall|valley|backwater|park)\b/.test(combined) &&
      /\b(park|garden|waterfall|peak|valley|nature|viewpoint|hill|lake|scenic|national park)\b/.test(haystack)
    ) {
      score += 8;
    }
    if (
      /\b(cultur\w*|food|heritage|histor\w*|museum|art|architect\w*)\b/.test(combined) &&
      /\b(museum|monument|fort|palace|heritage|gallery|historical|landmark|temple|restaurant|cafe|culture)\b/.test(haystack)
    ) {
      score += 8;
    }
    if (
      /\b(adventure|trek\w*|hike|hiking|raft\w*|camp\w*|thrill)\b/.test(combined) &&
      /\b(hiking|trail|waterfall|park|cliff|fort|adventure|trek\w*|amusement)\b/.test(haystack)
    ) {
      score += 8;
    }
    if (
      /\b(wildlife|safari|animal|bird|jungle|zoo|aquarium)\b/.test(combined) &&
      /\b(wildlife|zoo|aquarium|national park|sanctuary|bird|safari)\b/.test(haystack)
    ) {
      score += 8;
    }
    if (
      /\b(beach\w*|coast\w*|sea|island\w*|ocean)\b/.test(combined) &&
      /\b(beach\w*|coast\w*|island\w*|marina|bay)\b/.test(haystack)
    ) {
      score += 8;
    }
    if (
      /\b(shop\w*|market\w*|bazaar\w*|craft\w*)\b/.test(combined) &&
      /\b(market\w*|shopping|bazaar|mall|craft)\b/.test(haystack)
    ) {
      score += 8;
    }
    if (
      /\b(relax\w*|wellness|yoga|spa|calm)\b/.test(combined) &&
      /\b(park|garden|beach\w*|lake|spa|wellness|scenic)\b/.test(haystack)
    ) {
      score += 8;
    }
  }

  return score;
}

/**
 * Selects up to `limit` diverse candidates across sub-cities/areas when planning region-wide trips.
 */
function selectDiverseCandidates(scoredPlaces, limit = 50, isRegionWide = false) {
  if (!isRegionWide || scoredPlaces.length <= limit) {
    return scoredPlaces.slice(0, limit);
  }
  const byArea = new Map();
  for (const place of scoredPlaces) {
    const areaKey = String(place.city || place.location || 'area').toLowerCase();
    if (!byArea.has(areaKey)) byArea.set(areaKey, []);
    byArea.get(areaKey).push(place);
  }
  const picked = [];
  const usedIds = new Set();
  let round = 0;
  while (picked.length < limit && round < 10) {
    let added = false;
    for (const group of byArea.values()) {
      if (group[round] && !usedIds.has(group[round].id)) {
        picked.push(group[round]);
        usedIds.add(group[round].id);
        added = true;
        if (picked.length >= limit) break;
      }
    }
    if (!added) break;
    round += 1;
  }
  for (const place of scoredPlaces) {
    if (picked.length >= limit) break;
    if (!usedIds.has(place.id)) {
      picked.push(place);
      usedIds.add(place.id);
    }
  }
  return picked;
}

/**
 * Finds the best verified open replacement attraction when an itinerary stop is closed or invalid.
 */
function findVerifiedReplacement(candidates, usedIds, isoDate, nearPoint = null) {
  const pool = (candidates || []).filter((candidate) => {
    if (!candidate || usedIds.has(candidate.id)) return false;
    const hours = candidate.parsedOpeningHours || parseOpeningHours(candidate.openingHoursRaw || candidate.openingHours);
    if (hours?.verified && !isOpenOnDate(hours, isoDate)) return false;
    return true;
  });
  if (!pool.length) return null;
  if (!nearPoint || !isValidCoordinates(nearPoint.lat, nearPoint.lon)) return pool[0];
  return [...pool].sort((a, b) => haversineKm(nearPoint, a) - haversineKm(nearPoint, b))[0];
}

module.exports = {
  resolveDestinationBoundary,
  isPlaceWithinDestination,
  scorePlaceForGroup,
  selectDiverseCandidates,
  findVerifiedReplacement,
};

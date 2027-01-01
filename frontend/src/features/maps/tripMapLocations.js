// Wide enough for a trip with a second base a few hours away, tight enough to drop a wrong geocode.
const MAX_TRIP_MARKER_DISTANCE_KM = 150;
const MAX_STATE_MARKER_DISTANCE_KM = 900;
const MAX_CLUSTER_MARKER_DISTANCE_KM = 60;

export function isValidCoordinatePair(coords) {
  return Array.isArray(coords) && coords.length === 2 &&
    coords.every((value) => (typeof value === 'number' || (typeof value === 'string' && value.trim() !== '')) && Number.isFinite(Number(value))) &&
    Number(coords[0]) >= -90 && Number(coords[0]) <= 90 &&
    Number(coords[1]) >= -180 && Number(coords[1]) <= 180;
}

export function distanceKm(from, to) {
  const radians = (degrees) => degrees * Math.PI / 180;
  const dLat = radians(to[0] - from[0]);
  const dLon = radians(to[1] - from[1]);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(radians(from[0])) * Math.cos(radians(to[0])) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function collectItineraryMarkers(trip) {
  const seen = new Set();
  return (trip.itinerary || []).flatMap((day) =>
    (day.activities || []).filter((activity) => isValidCoordinatePair(activity.coords)).flatMap((activity, index) => {
      const id = activity.id || activity.sourceId || `day-${day.day}-activity-${index}`;
      if (seen.has(id)) return [];
      seen.add(id);
      return [{
        id,
        name: activity.title || activity.name || 'Itinerary stop',
        subtitle: `Day ${day.day} · ${activity.slot || 'Activity'}`,
        type: 'itinerary',
        day: day.day,
        date: day.date,
        time: activity.startTime || activity.slot || '',
        image: activity.image || '',
        cost: activity.cost,
        coords: [Number(activity.coords[0]), Number(activity.coords[1])],
      }];
    })
  );
}

function getVerifiedCenter(trip) {
  return trip.centerDestination === trip.destination && isValidCoordinatePair(trip.centerCoords)
    ? [Number(trip.centerCoords[0]), Number(trip.centerCoords[1])]
    : null;
}

function dominantLocalCluster(locations) {
  if (!locations.length) return { center: null, members: [] };
  let bestMembers = [];
  for (const seed of locations) {
    const members = locations.filter((location) => distanceKm(seed.coords, location.coords) <= MAX_CLUSTER_MARKER_DISTANCE_KM);
    if (members.length > bestMembers.length) bestMembers = members;
  }
  const center = [
    bestMembers.reduce((sum, location) => sum + location.coords[0], 0) / bestMembers.length,
    bestMembers.reduce((sum, location) => sum + location.coords[1], 0) / bestMembers.length,
  ];
  return { center, members: bestMembers };
}

export function getTripMapLocations(trip) {
  const itineraryMarkers = collectItineraryMarkers(trip);
  const savedCenter = getVerifiedCenter(trip);
  let center = savedCenter;
  let localItinerary = itineraryMarkers;
  let fallbackMode = null;

  const hasCuratedStops = (trip.itinerary || []).some((day) =>
    (day.activities || []).some((activity) => String(activity.sourceId || '').startsWith('curated/'))
  );
  const markerRadiusKm = hasCuratedStops ? MAX_STATE_MARKER_DISTANCE_KM : MAX_TRIP_MARKER_DISTANCE_KM;

  if (savedCenter) {
    localItinerary = itineraryMarkers.filter((location) => distanceKm(savedCenter, location.coords) <= markerRadiusKm);
    if (localItinerary.length === 0 && itineraryMarkers.length > 0) {
      const cluster = dominantLocalCluster(itineraryMarkers);
      center = cluster.center;
      localItinerary = cluster.members;
      fallbackMode = trip?.itineraryMeta?.needsRegeneration ? 'stale_itinerary_cluster' : 'cluster_fallback';
    }
  } else {
    const cluster = dominantLocalCluster(itineraryMarkers);
    center = cluster.center;
    localItinerary = cluster.members;
    if (localItinerary.length > 0) {
      fallbackMode = trip?.itineraryMeta?.needsRegeneration ? 'stale_itinerary_cluster' : 'cluster_fallback';
    }
  }

  // Voting suggestions have no geocoded source yet. Only show legacy entries when
  // they can be checked against the trip's currently verified destination center.
  const votingMarkers = savedCenter ? (trip.votingPlaces || [])
    .filter((place) => isValidCoordinatePair(place.coords) && distanceKm(savedCenter, place.coords) <= markerRadiusKm)
    .map((place) => ({
      id: place.id,
      name: place.name,
      subtitle: `Voting · ${place.category}`,
      type: 'voting',
      image: place.image || '',
      cost: place.estimatedCost,
      coords: [Number(place.coords[0]), Number(place.coords[1])],
    })) : [];

  return {
    locations: [...localItinerary, ...votingMarkers],
    center: center || [20, 0],
    zoom: center ? (hasCuratedStops ? 7 : savedCenter && !fallbackMode ? 11 : 10) : 2,
    fallbackMode,
  };
}


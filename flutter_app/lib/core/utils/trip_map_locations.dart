import 'dart:math' as math;
import '../../models/trip_model.dart';

/// Direct Dart port of `frontend/src/features/maps/tripMapLocations.js`.
class TripMapLocation {
  final String id;
  final String name;
  final String subtitle;
  final String type; // 'itinerary' | 'voting'
  final num cost;
  final double lat;
  final double lng;

  const TripMapLocation({
    required this.id,
    required this.name,
    required this.subtitle,
    required this.type,
    required this.cost,
    required this.lat,
    required this.lng,
  });
}

class TripMapData {
  final List<TripMapLocation> locations;
  final double centerLat;
  final double centerLng;
  final double zoom;
  final String? fallbackMode; // 'stale_itinerary_cluster' | 'cluster_fallback' | null

  const TripMapData({
    required this.locations,
    required this.centerLat,
    required this.centerLng,
    required this.zoom,
    this.fallbackMode,
  });
}

class TripMapLocationsHelper {
  TripMapLocationsHelper._();

  static const double maxTripMarkerDistanceKm = 35;
  static const double maxStateMarkerDistanceKm = 900;
  static const double maxClusterMarkerDistanceKm = 60;

  static bool isValidCoordinatePair(List<double> coords) {
    if (coords.length != 2) return false;
    final lat = coords[0];
    final lng = coords[1];
    return lat.isFinite &&
        lng.isFinite &&
        lat >= -90 &&
        lat <= 90 &&
        lng >= -180 &&
        lng <= 180;
  }

  static double distanceKm(
    double fromLat,
    double fromLng,
    double toLat,
    double toLng,
  ) {
    double toRad(double deg) => deg * math.pi / 180.0;
    final dLat = toRad(toLat - fromLat);
    final dLon = toRad(toLng - fromLng);
    final a = math.pow(math.sin(dLat / 2), 2) +
        math.cos(toRad(fromLat)) *
            math.cos(toRad(toLat)) *
            math.pow(math.sin(dLon / 2), 2);
    return 6371.0 * 2.0 * math.atan2(math.sqrt(a), math.sqrt(1 - a));
  }

  static List<TripMapLocation> _collectItineraryMarkers(TripModel trip) {
    final seen = <String>{};
    final result = <TripMapLocation>[];
    for (final day in trip.itinerary) {
      for (var i = 0; i < day.activities.length; i++) {
        final act = day.activities[i];
        if (!isValidCoordinatePair(act.coords)) continue;
        final id = act.id.isNotEmpty
            ? act.id
            : (act.sourceId.isNotEmpty
                ? act.sourceId
                : 'day-${day.day}-activity-$i');
        if (!seen.add(id)) continue;
        result.add(
          TripMapLocation(
            id: id,
            name: act.title.isNotEmpty ? act.title : 'Itinerary stop',
            subtitle: 'Day ${day.day} · ${act.slot.isNotEmpty ? act.slot : 'Activity'}',
            type: 'itinerary',
            cost: act.cost,
            lat: act.coords[0],
            lng: act.coords[1],
          ),
        );
      }
    }
    return result;
  }

  static List<double>? _getVerifiedCenter(TripModel trip) {
    if (trip.centerDestination == trip.destination &&
        isValidCoordinatePair(trip.centerCoords)) {
      return [trip.centerCoords[0], trip.centerCoords[1]];
    }
    return null;
  }

  static ({List<double>? center, List<TripMapLocation> members})
      _dominantLocalCluster(List<TripMapLocation> locations) {
    if (locations.isEmpty) {
      return (center: null, members: const []);
    }
    var bestMembers = <TripMapLocation>[];
    for (final seed in locations) {
      final members = locations
          .where(
            (loc) =>
                distanceKm(seed.lat, seed.lng, loc.lat, loc.lng) <=
                maxClusterMarkerDistanceKm,
          )
          .toList();
      if (members.length > bestMembers.length) {
        bestMembers = members;
      }
    }
    final avgLat = bestMembers.fold<double>(0, (s, l) => s + l.lat) /
        bestMembers.length;
    final avgLng = bestMembers.fold<double>(0, (s, l) => s + l.lng) /
        bestMembers.length;
    return (center: [avgLat, avgLng], members: bestMembers);
  }

  static TripMapData getTripMapLocations(TripModel trip) {
    final itineraryMarkers = _collectItineraryMarkers(trip);
    final savedCenter = _getVerifiedCenter(trip);
    var center = savedCenter;
    var localItinerary = itineraryMarkers;
    String? fallbackMode;

    final hasCuratedStops = trip.itinerary.any(
      (day) => day.activities.any((a) => a.sourceId.startsWith('curated/')),
    );
    final markerRadiusKm =
        hasCuratedStops ? maxStateMarkerDistanceKm : maxTripMarkerDistanceKm;

    if (savedCenter != null) {
      localItinerary = itineraryMarkers
          .where(
            (loc) =>
                distanceKm(savedCenter[0], savedCenter[1], loc.lat, loc.lng) <=
                markerRadiusKm,
          )
          .toList();
      if (localItinerary.isEmpty && itineraryMarkers.isNotEmpty) {
        final cluster = _dominantLocalCluster(itineraryMarkers);
        center = cluster.center;
        localItinerary = cluster.members;
        fallbackMode = trip.itineraryMeta.needsRegeneration
            ? 'stale_itinerary_cluster'
            : 'cluster_fallback';
      }
    } else {
      final cluster = _dominantLocalCluster(itineraryMarkers);
      center = cluster.center;
      localItinerary = cluster.members;
      if (localItinerary.isNotEmpty) {
        fallbackMode = trip.itineraryMeta.needsRegeneration
            ? 'stale_itinerary_cluster'
            : 'cluster_fallback';
      }
    }

    final votingMarkers = savedCenter != null
        ? trip.votingPlaces
            .where(
              (place) =>
                  isValidCoordinatePair(place.coords) &&
                  distanceKm(
                        savedCenter[0],
                        savedCenter[1],
                        place.coords[0],
                        place.coords[1],
                      ) <=
                      markerRadiusKm,
            )
            .map(
              (place) => TripMapLocation(
                id: place.id,
                name: place.name,
                subtitle: 'Voting · ${place.category}',
                type: 'voting',
                cost: place.estimatedCost,
                lat: place.coords[0],
                lng: place.coords[1],
              ),
            )
            .toList()
        : const <TripMapLocation>[];

    final resolvedCenter = center ?? const [20.0, 0.0];
    final double zoom = center != null
        ? (hasCuratedStops
            ? 7.0
            : (savedCenter != null && fallbackMode == null ? 11.0 : 10.0))
        : 2.0;

    return TripMapData(
      locations: [...localItinerary, ...votingMarkers],
      centerLat: resolvedCenter[0],
      centerLng: resolvedCenter[1],
      zoom: zoom,
      fallbackMode: fallbackMode,
    );
  }
}

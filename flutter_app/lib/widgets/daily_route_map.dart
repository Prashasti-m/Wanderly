import 'package:google_maps_flutter/google_maps_flutter.dart' show BitmapDescriptor;
import 'package:material_ui/material_ui.dart';
import '../core/constants/app_colors.dart';
import '../core/utils/trip_map_locations.dart';
import '../models/itinerary_model.dart';
import '../services/maps_config_service.dart';
import 'wanderly_map_view.dart';

class _DayStop {
  final String id;
  final int order;
  final String title;
  final String slot;
  final String timeWindow;
  final double lat;
  final double lng;

  const _DayStop({
    required this.id,
    required this.order,
    required this.title,
    required this.slot,
    required this.timeWindow,
    required this.lat,
    required this.lng,
  });
}

/// Mobile equivalent of `frontend/src/features/itinerary/DailyRouteMap.jsx`,
/// upgraded to use [WanderlyMapView] (native Google Maps when configured,
/// OpenStreetMap fallback otherwise) with directions for selected stops.
class DailyRouteMap extends StatefulWidget {
  final ItineraryDayModel day;

  const DailyRouteMap({super.key, required this.day});

  @override
  State<DailyRouteMap> createState() => _DailyRouteMapState();
}

class _DailyRouteMapState extends State<DailyRouteMap> {
  bool _expanded = true;
  String? _selectedStopId;

  List<_DayStop> _buildStops() {
    final stops = <_DayStop>[];
    for (var i = 0; i < widget.day.activities.length; i++) {
      final act = widget.day.activities[i];
      if (!TripMapLocationsHelper.isValidCoordinatePair(act.coords)) continue;
      stops.add(
        _DayStop(
          id: act.id.isNotEmpty ? act.id : '${widget.day.day}-$i',
          order: stops.length + 1,
          title: act.title.isNotEmpty ? act.title : 'Itinerary stop',
          slot: act.slot.isNotEmpty ? act.slot : 'Activity',
          timeWindow: act.displayTimeRange,
          lat: act.coords[0],
          lng: act.coords[1],
        ),
      );
    }
    return stops;
  }

  @override
  Widget build(BuildContext context) {
    final stops = _buildStops();
    if (stops.isEmpty) return const SizedBox.shrink();

    final totalDayDistanceKm = widget.day.activities.fold<double>(
      0,
      (sum, a) => sum + a.travelDistanceKm,
    );

    _DayStop? selectedStop;
    if (_selectedStopId != null) {
      for (final s in stops) {
        if (s.id == _selectedStopId) {
          selectedStop = s;
          break;
        }
      }
    }

    return Container(
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.line),
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
            child: Row(
              children: [
                Container(
                  width: 32,
                  height: 32,
                  decoration: BoxDecoration(
                    color: AppColors.tealConfirmed.withValues(alpha: 0.1),
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: const Icon(
                    Icons.route_rounded,
                    size: 17,
                    color: AppColors.tealConfirmed,
                  ),
                ),
                const SizedBox(width: 9),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Day ${widget.day.day} Route Map (${stops.length} ${stops.length == 1 ? 'stop' : 'stops'})',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w800,
                          color: AppColors.ink,
                        ),
                      ),
                      if (totalDayDistanceKm > 0)
                        Text(
                          'Approx. ${totalDayDistanceKm.toStringAsFixed(1)} km route distance',
                          style: const TextStyle(
                            fontSize: 10.5,
                            color: AppColors.muted,
                          ),
                        ),
                    ],
                  ),
                ),
                const SizedBox(width: 6),
                InkWell(
                  borderRadius: BorderRadius.circular(10),
                  onTap: () => setState(() => _expanded = !_expanded),
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 9,
                      vertical: 5,
                    ),
                    decoration: BoxDecoration(
                      color: AppColors.surface,
                      borderRadius: BorderRadius.circular(10),
                      border: Border.all(color: AppColors.line),
                    ),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          _expanded ? 'Hide Map' : 'Show Map',
                          style: const TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w700,
                            color: AppColors.ink,
                          ),
                        ),
                        Icon(
                          _expanded
                              ? Icons.keyboard_arrow_up_rounded
                              : Icons.keyboard_arrow_down_rounded,
                          size: 16,
                          color: AppColors.ink,
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
          if (_expanded) ...[
            Stack(
              children: [
                WanderlyMapView(
                  height: 215,
                  centerLat: stops.first.lat,
                  centerLng: stops.first.lng,
                  zoom: 12.5,
                  selectedPinId: _selectedStopId,
                  polylineColor: AppColors.tealConfirmed,
                  polylinePoints: [
                    for (final s in stops) WanderlyMapCoordinate(s.lat, s.lng),
                  ],
                  onPinSelected: (id) => setState(() => _selectedStopId = id),
                  pins: [
                    for (final s in stops)
                      WanderlyMapPin(
                        id: s.id,
                        lat: s.lat,
                        lng: s.lng,
                        label: '${s.order}',
                        title: s.title,
                        subtitle: 'Stop ${s.order} · ${s.slot}',
                        color: AppColors.tealConfirmed,
                        googleHue: BitmapDescriptor.hueGreen,
                      ),
                  ],
                ),
                if (selectedStop != null)
                  Positioned(
                    left: 10,
                    right: 10,
                    bottom: 10,
                    child: Container(
                      padding: const EdgeInsets.fromLTRB(12, 8, 6, 8),
                      decoration: BoxDecoration(
                        color: AppColors.white,
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: AppColors.line),
                        boxShadow: [
                          BoxShadow(
                            color: AppColors.ink.withValues(alpha: 0.14),
                            blurRadius: 10,
                            offset: const Offset(0, 4),
                          ),
                        ],
                      ),
                      child: Row(
                        children: [
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Text(
                                  'STOP ${selectedStop.order} · ${selectedStop.slot.toUpperCase()}',
                                  style: const TextStyle(
                                    fontSize: 9.5,
                                    fontWeight: FontWeight.w800,
                                    color: AppColors.tealConfirmed,
                                  ),
                                ),
                                Text(
                                  selectedStop.title,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(
                                    fontSize: 12.5,
                                    fontWeight: FontWeight.w700,
                                    color: AppColors.ink,
                                  ),
                                ),
                                if (selectedStop.timeWindow.isNotEmpty)
                                  Text(
                                    selectedStop.timeWindow,
                                    style: const TextStyle(
                                      fontSize: 10.5,
                                      color: AppColors.muted,
                                    ),
                                  ),
                              ],
                            ),
                          ),
                          IconButton(
                            visualDensity: VisualDensity.compact,
                            tooltip: 'Directions',
                            onPressed: () => MapsConfigService.openDirections(
                              lat: selectedStop!.lat,
                              lng: selectedStop.lng,
                            ),
                            icon: const Icon(
                              Icons.directions_rounded,
                              size: 18,
                              color: AppColors.primaryBlue,
                            ),
                          ),
                          IconButton(
                            visualDensity: VisualDensity.compact,
                            onPressed: () => setState(() => _selectedStopId = null),
                            icon: const Icon(Icons.close_rounded, size: 16),
                          ),
                        ],
                      ),
                    ),
                  ),
              ],
            ),
            Container(
              color: AppColors.surface,
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
              child: Wrap(
                spacing: 10,
                runSpacing: 6,
                children: [
                  for (final stop in stops)
                    GestureDetector(
                      onTap: () => setState(() => _selectedStopId = stop.id),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Container(
                            width: 18,
                            height: 18,
                            decoration: BoxDecoration(
                              color: _selectedStopId == stop.id
                                  ? AppColors.amberAccent
                                  : AppColors.tealConfirmed,
                              shape: BoxShape.circle,
                            ),
                            alignment: Alignment.center,
                            child: Text(
                              '${stop.order}',
                              style: const TextStyle(
                                fontSize: 10,
                                fontWeight: FontWeight.w800,
                                color: AppColors.white,
                              ),
                            ),
                          ),
                          const SizedBox(width: 5),
                          Text(
                            stop.title,
                            style: const TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w600,
                              color: AppColors.ink,
                            ),
                          ),
                        ],
                      ),
                    ),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }
}

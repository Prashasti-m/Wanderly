import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';
import '../../../core/constants/app_colors.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/utils/trip_map_locations.dart';
import '../../../models/trip_model.dart';
import '../../../providers/trip_details_provider.dart';
import '../../../widgets/wanderly_card.dart';

/// Mobile equivalent of `frontend/src/features/maps/TripMapTab.jsx`.
class TripMapTab extends StatefulWidget {
  final TripModel trip;

  const TripMapTab({super.key, required this.trip});

  @override
  State<TripMapTab> createState() => _TripMapTabState();
}

class _TripMapTabState extends State<TripMapTab> {
  final MapController _mapController = MapController();
  String _filterType = 'all'; // 'all' | 'itinerary' | 'voting'
  String? _selectedId;
  bool _tileError = false;

  @override
  void dispose() {
    _mapController.dispose();
    super.dispose();
  }

  void _focusLocation(TripMapLocation loc) {
    setState(() => _selectedId = loc.id);
    _mapController.move(LatLng(loc.lat, loc.lng), 14.0);
  }

  @override
  Widget build(BuildContext context) {
    final details = context.watch<TripDetailsProvider>();
    final mapData = TripMapLocationsHelper.getTripMapLocations(widget.trip);
    final filtered = _filterType == 'all'
        ? mapData.locations
        : mapData.locations.where((l) => l.type == _filterType).toList();

    final itineraryPoints = filtered
        .where((l) => l.type == 'itinerary')
        .map((l) => LatLng(l.lat, l.lng))
        .toList();

    TripMapLocation? selectedLoc;
    if (_selectedId != null) {
      for (final loc in filtered) {
        if (loc.id == _selectedId) {
          selectedLoc = loc;
          break;
        }
      }
    }

    final allPoints = filtered.map((l) => LatLng(l.lat, l.lng)).toList();
    final mapOptions = allPoints.length > 1
        ? MapOptions(
            initialCameraFit: CameraFit.bounds(
              bounds: LatLngBounds.fromPoints(allPoints),
              padding: const EdgeInsets.all(42),
              maxZoom: 13.5,
            ),
          )
        : MapOptions(
            initialCenter: allPoints.isNotEmpty
                ? allPoints.first
                : LatLng(mapData.centerLat, mapData.centerLng),
            initialZoom: allPoints.isNotEmpty ? 13.0 : mapData.zoom,
          );

    return RefreshIndicator(
      color: AppColors.primaryBlue,
      onRefresh: () => details.loadTrip(widget.trip.id, refresh: true),
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
        children: [
          // Header Card + Filter Pills
          WanderlyCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Container(
                      width: 38,
                      height: 38,
                      decoration: BoxDecoration(
                        color: AppColors.primaryBlue.withValues(alpha: 0.1),
                        borderRadius: BorderRadius.circular(11),
                      ),
                      child: const Icon(
                        Icons.explore_outlined,
                        size: 20,
                        color: AppColors.primaryBlue,
                      ),
                    ),
                    const SizedBox(width: 10),
                    const Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Interactive Destination Map',
                            style: TextStyle(
                              fontSize: 16,
                              fontWeight: FontWeight.w800,
                              color: AppColors.ink,
                            ),
                          ),
                          Text(
                            'Powered by OpenStreetMap · Tap any stop to inspect it',
                            style: TextStyle(
                              fontSize: 11.5,
                              color: AppColors.muted,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    _FilterChipBtn(
                      label: 'All Pins (${mapData.locations.length})',
                      selected: _filterType == 'all',
                      onTap: () => setState(() {
                        _filterType = 'all';
                        _selectedId = null;
                      }),
                    ),
                    _FilterChipBtn(
                      label: 'Itinerary',
                      selected: _filterType == 'itinerary',
                      onTap: () => setState(() {
                        _filterType = 'itinerary';
                        _selectedId = null;
                      }),
                    ),
                    _FilterChipBtn(
                      label: 'Voting Ideas',
                      selected: _filterType == 'voting',
                      onTap: () => setState(() {
                        _filterType = 'voting';
                        _selectedId = null;
                      }),
                    ),
                  ],
                ),
              ],
            ),
          ),

          if (mapData.fallbackMode != null && filtered.isNotEmpty) ...[
            const SizedBox(height: 12),
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: const Color(0xFFFFFBEB),
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: const Color(0xFFFDE68A)),
              ),
              child: Text(
                mapData.fallbackMode == 'stale_itinerary_cluster'
                    ? 'Showing pins from your currently saved itinerary stops (${widget.trip.itineraryMeta.staleReason.isNotEmpty ? widget.trip.itineraryMeta.staleReason : 'trip details updated'}). Regenerate the itinerary to update stops and routes for ${widget.trip.destination}.'
                    : 'Showing pins centered on the saved itinerary cluster for ${widget.trip.destination}.',
                style: const TextStyle(
                  fontSize: 12,
                  color: Color(0xFF92400E),
                  height: 1.35,
                ),
              ),
            ),
          ],

          const SizedBox(height: 14),

          // Interactive OpenStreetMap Canvas
          Container(
            decoration: BoxDecoration(
              color: AppColors.white,
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: AppColors.line),
            ),
            clipBehavior: Clip.antiAlias,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                if (_tileError)
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 12,
                      vertical: 8,
                    ),
                    color: const Color(0xFFFFFBEB),
                    child: const Text(
                      'Map background tiles could not be loaded cleanly. Verified stop pins and routes remain shown below.',
                      style: TextStyle(fontSize: 11.5, color: Color(0xFF92400E)),
                    ),
                  ),
                SizedBox(
                  height: 300,
                  child: Stack(
                    children: [
                      FlutterMap(
                        key: ValueKey('trip-map-$_filterType-${filtered.length}'),
                        mapController: _mapController,
                        options: mapOptions,
                        children: [
                          TileLayer(
                            urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                            userAgentPackageName: 'com.wanderly.mobile',
                            errorTileCallback: (_, _, _) {
                              if (!_tileError && mounted) {
                                setState(() => _tileError = true);
                              }
                            },
                          ),
                          if (itineraryPoints.length >= 2)
                            PolylineLayer(
                              polylines: [
                                Polyline(
                                  points: itineraryPoints,
                                  color: AppColors.primaryBlue.withValues(alpha: 0.78),
                                  strokeWidth: 3.2,
                                  pattern: StrokePattern.dashed(
                                    segments: const [6, 8],
                                  ),
                                ),
                              ],
                            ),
                          MarkerLayer(
                            markers: [
                              for (var i = 0; i < filtered.length; i++)
                                Marker(
                                  point: LatLng(filtered[i].lat, filtered[i].lng),
                                  width: 32,
                                  height: 32,
                                  child: GestureDetector(
                                    onTap: () =>
                                        setState(() => _selectedId = filtered[i].id),
                                    child: Container(
                                      decoration: BoxDecoration(
                                        color: filtered[i].type == 'itinerary'
                                            ? AppColors.primaryBlue
                                            : AppColors.skyBlue,
                                        shape: BoxShape.circle,
                                        border: Border.all(
                                          color: AppColors.white,
                                          width: 2.5,
                                        ),
                                        boxShadow: [
                                          BoxShadow(
                                            color: AppColors.ink.withValues(alpha: 0.28),
                                            blurRadius: 10,
                                            offset: const Offset(0, 3),
                                          ),
                                        ],
                                      ),
                                      alignment: Alignment.center,
                                      child: Text(
                                        '${i + 1}',
                                        style: TextStyle(
                                          fontSize: 12,
                                          fontWeight: FontWeight.w800,
                                          color: filtered[i].type == 'itinerary'
                                              ? AppColors.white
                                              : AppColors.ink,
                                        ),
                                      ),
                                    ),
                                  ),
                                ),
                            ],
                          ),
                        ],
                      ),
                      if (selectedLoc != null)
                        Positioned(
                          left: 12,
                          right: 12,
                          bottom: 12,
                          child: Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 14,
                              vertical: 10,
                            ),
                            decoration: BoxDecoration(
                              color: AppColors.white,
                              borderRadius: BorderRadius.circular(14),
                              border: Border.all(color: AppColors.line),
                              boxShadow: [
                                BoxShadow(
                                  color: AppColors.ink.withValues(alpha: 0.16),
                                  blurRadius: 14,
                                  offset: const Offset(0, 5),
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
                                        selectedLoc.subtitle.toUpperCase(),
                                        style: const TextStyle(
                                          fontSize: 10,
                                          fontWeight: FontWeight.w800,
                                          color: AppColors.primaryBlue,
                                        ),
                                      ),
                                      Text(
                                        selectedLoc.name,
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: const TextStyle(
                                          fontSize: 13.5,
                                          fontWeight: FontWeight.w800,
                                          color: AppColors.ink,
                                        ),
                                      ),
                                      Text(
                                        'Est. ${AppFormatters.formatCurrency(selectedLoc.cost)} / person',
                                        style: const TextStyle(
                                          fontSize: 11.5,
                                          color: AppColors.muted,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                                IconButton(
                                  visualDensity: VisualDensity.compact,
                                  onPressed: () =>
                                      setState(() => _selectedId = null),
                                  icon: const Icon(Icons.close_rounded, size: 18),
                                ),
                              ],
                            ),
                          ),
                        ),
                    ],
                  ),
                ),
              ],
            ),
          ),

          const SizedBox(height: 16),

          // Stop Focus List
          if (filtered.isEmpty)
            WanderlyCard(
              color: AppColors.surface,
              child: const Column(
                children: [
                  Icon(Icons.place_outlined, size: 30, color: AppColors.subtle),
                  SizedBox(height: 6),
                  Text(
                    'No verified pins match this filter yet.',
                    style: TextStyle(fontSize: 12.5, color: AppColors.muted),
                  ),
                ],
              ),
            )
          else
            for (var i = 0; i < filtered.length; i++) ...[
              InkWell(
                borderRadius: BorderRadius.circular(16),
                onTap: () => _focusLocation(filtered[i]),
                child: Container(
                  padding: const EdgeInsets.all(13),
                  decoration: BoxDecoration(
                    color: _selectedId == filtered[i].id
                        ? AppColors.softBlue
                        : AppColors.white,
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(
                      color: _selectedId == filtered[i].id
                          ? AppColors.primaryBlue
                          : AppColors.line,
                    ),
                  ),
                  child: Row(
                    children: [
                      Container(
                        width: 28,
                        height: 28,
                        decoration: BoxDecoration(
                          color: filtered[i].type == 'itinerary'
                              ? AppColors.primaryBlue
                              : AppColors.skyBlue,
                          shape: BoxShape.circle,
                        ),
                        alignment: Alignment.center,
                        child: Text(
                          '${i + 1}',
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w800,
                            color: filtered[i].type == 'itinerary'
                                ? AppColors.white
                                : AppColors.ink,
                          ),
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              filtered[i].subtitle.toUpperCase(),
                              style: const TextStyle(
                                fontSize: 10,
                                fontWeight: FontWeight.w700,
                                color: AppColors.primaryBlue,
                              ),
                            ),
                            Text(
                              filtered[i].name,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontSize: 13.5,
                                fontWeight: FontWeight.w800,
                                color: AppColors.ink,
                              ),
                            ),
                            Text(
                              'Est. ${AppFormatters.formatCurrency(filtered[i].cost)}',
                              style: const TextStyle(
                                fontSize: 11.5,
                                color: AppColors.muted,
                              ),
                            ),
                          ],
                        ),
                      ),
                      const Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(
                            Icons.navigation_outlined,
                            size: 14,
                            color: AppColors.primaryBlue,
                          ),
                          SizedBox(width: 3),
                          Text(
                            'Focus',
                            style: TextStyle(
                              fontSize: 11.5,
                              fontWeight: FontWeight.w700,
                              color: AppColors.primaryBlue,
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 9),
            ],
        ],
      ),
    );
  }
}

class _FilterChipBtn extends StatelessWidget {
  final String label;
  final bool selected;
  final VoidCallback onTap;

  const _FilterChipBtn({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 13, vertical: 8),
        decoration: BoxDecoration(
          color: selected ? AppColors.primaryBlue : AppColors.surface,
          borderRadius: BorderRadius.circular(11),
          border: Border.all(
            color: selected ? AppColors.primaryBlue : AppColors.line,
          ),
        ),
        child: Text(
          label,
          style: TextStyle(
            fontSize: 12,
            fontWeight: FontWeight.w700,
            color: selected ? AppColors.white : AppColors.muted,
          ),
        ),
      ),
    );
  }
}

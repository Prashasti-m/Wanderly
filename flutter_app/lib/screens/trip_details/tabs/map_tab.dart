import 'package:geolocator/geolocator.dart';
import 'package:google_maps_flutter/google_maps_flutter.dart' show BitmapDescriptor;
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';
import '../../../core/constants/app_colors.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/utils/trip_map_locations.dart';
import '../../../models/trip_model.dart';
import '../../../providers/trip_details_provider.dart';
import '../../../services/maps_config_service.dart';
import '../../../widgets/wanderly_card.dart';
import '../../../widgets/wanderly_map_view.dart';

/// Mobile equivalent of `frontend/src/features/maps/TripMapTab.jsx`, enhanced
/// with native Google Maps integration, optional current location, and
/// turn-by-turn directions for any selected pin.
class TripMapTab extends StatefulWidget {
  final TripModel trip;

  const TripMapTab({super.key, required this.trip});

  @override
  State<TripMapTab> createState() => _TripMapTabState();
}

class _TripMapTabState extends State<TripMapTab> {
  String _filterType = 'all'; // 'all' | 'itinerary' | 'voting'
  String? _selectedId;
  WanderlyMapCoordinate? _userLocation;
  bool _isLocating = false;

  void _focusLocation(TripMapLocation loc) {
    setState(() => _selectedId = loc.id);
  }

  Future<void> _locateMe() async {
    if (_isLocating) return;
    setState(() => _isLocating = true);
    try {
      final enabled = await Geolocator.isLocationServiceEnabled();
      if (!enabled) {
        _showSnack('Enable GPS / Location Services to show your location on the map.');
        return;
      }
      var perm = await Geolocator.checkPermission();
      if (perm == LocationPermission.denied) {
        perm = await Geolocator.requestPermission();
      }
      if (perm == LocationPermission.denied ||
          perm == LocationPermission.deniedForever) {
        _showSnack('Location permission is needed to display your position.');
        return;
      }
      final pos = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.medium,
          timeLimit: Duration(seconds: 12),
        ),
      );
      if (!mounted) return;
      setState(() {
        _userLocation = WanderlyMapCoordinate(pos.latitude, pos.longitude);
      });
    } catch (_) {
      _showSnack('Unable to get your current location right now.');
    } finally {
      if (mounted) setState(() => _isLocating = false);
    }
  }

  Future<void> _openDirections(TripMapLocation loc) async {
    final opened = await MapsConfigService.openDirections(
      lat: loc.lat,
      lng: loc.lng,
      originLat: _userLocation?.lat,
      originLng: _userLocation?.lng,
    );
    if (!opened) {
      _showSnack('Could not open directions in Google Maps.');
    }
  }

  void _showSnack(String msg) {
    if (!mounted) return;
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(content: Text(msg)));
  }

  @override
  Widget build(BuildContext context) {
    final details = context.watch<TripDetailsProvider>();
    final mapData = TripMapLocationsHelper.getTripMapLocations(widget.trip);
    final filtered = _filterType == 'all'
        ? mapData.locations
        : mapData.locations.where((l) => l.type == _filterType).toList();

    final itineraryCoords = filtered
        .where((l) => l.type == 'itinerary')
        .map((l) => WanderlyMapCoordinate(l.lat, l.lng))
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
                            'Tap any stop to inspect it or launch directions',
                            style: TextStyle(
                              fontSize: 11.5,
                              color: AppColors.muted,
                            ),
                          ),
                        ],
                      ),
                    ),
                    IconButton(
                      tooltip: 'Show my location',
                      onPressed: _isLocating ? null : _locateMe,
                      icon: _isLocating
                          ? const SizedBox(
                              width: 18,
                              height: 18,
                              child: CircularProgressIndicator(strokeWidth: 2),
                            )
                          : Icon(
                              _userLocation != null
                                  ? Icons.my_location_rounded
                                  : Icons.location_searching_rounded,
                              color: AppColors.primaryBlue,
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

          // Interactive Map (Google Maps when key configured, OSM fallback otherwise)
          Container(
            decoration: BoxDecoration(
              color: AppColors.white,
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: AppColors.line),
            ),
            clipBehavior: Clip.antiAlias,
            child: Stack(
              children: [
                WanderlyMapView(
                  height: 310,
                  centerLat: mapData.centerLat,
                  centerLng: mapData.centerLng,
                  zoom: mapData.zoom,
                  userLocation: _userLocation,
                  showMyLocationButton: _userLocation != null,
                  selectedPinId: _selectedId,
                  showFallbackNotice: true,
                  polylinePoints: itineraryCoords,
                  polylineColor: AppColors.primaryBlue,
                  onPinSelected: (id) => setState(() => _selectedId = id),
                  pins: [
                    for (var i = 0; i < filtered.length; i++)
                      WanderlyMapPin(
                        id: filtered[i].id,
                        lat: filtered[i].lat,
                        lng: filtered[i].lng,
                        label: '${i + 1}',
                        title: filtered[i].name,
                        subtitle: filtered[i].subtitle,
                        color: filtered[i].type == 'itinerary'
                            ? AppColors.primaryBlue
                            : AppColors.skyBlue,
                        textColor: filtered[i].type == 'itinerary'
                            ? AppColors.white
                            : AppColors.ink,
                        googleHue: filtered[i].type == 'itinerary'
                            ? BitmapDescriptor.hueAzure
                            : BitmapDescriptor.hueCyan,
                      ),
                  ],
                ),
                if (selectedLoc != null)
                  Positioned(
                    left: 12,
                    right: 12,
                    bottom: 12,
                    child: Container(
                      padding: const EdgeInsets.fromLTRB(14, 10, 8, 10),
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
                          const SizedBox(width: 6),
                          IconButton.filled(
                            onPressed: () => _openDirections(selectedLoc!),
                            tooltip: 'Directions',
                            style: IconButton.styleFrom(
                              backgroundColor: AppColors.primaryBlue,
                              foregroundColor: AppColors.white,
                              minimumSize: const Size(38, 38),
                            ),
                            icon: const Icon(Icons.directions_rounded, size: 18),
                          ),
                          IconButton(
                            visualDensity: VisualDensity.compact,
                            onPressed: () => setState(() => _selectedId = null),
                            icon: const Icon(Icons.close_rounded, size: 18),
                          ),
                        ],
                      ),
                    ),
                  ),
              ],
            ),
          ),

          const SizedBox(height: 16),

          // Stop Focus List
          if (filtered.isEmpty)
            const WanderlyCard(
              color: AppColors.surface,
              child: Column(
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
                      IconButton(
                        tooltip: 'Open directions',
                        visualDensity: VisualDensity.compact,
                        onPressed: () => _openDirections(filtered[i]),
                        icon: const Icon(
                          Icons.directions_outlined,
                          size: 19,
                          color: AppColors.primaryBlue,
                        ),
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

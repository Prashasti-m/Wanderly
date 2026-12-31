import 'package:geolocator/geolocator.dart';
import 'package:google_maps_flutter/google_maps_flutter.dart' show BitmapDescriptor;
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';
import '../../core/constants/app_colors.dart';
import '../../models/station_model.dart';
import '../../services/api_client.dart';
import '../../services/maps_config_service.dart';
import '../../services/station_service.dart';
import '../../widgets/empty_state_view.dart';
import '../../widgets/loading_indicator.dart';
import '../../widgets/status_banner.dart';
import '../../widgets/wanderly_button.dart';
import '../../widgets/wanderly_card.dart';
import '../../widgets/wanderly_map_view.dart';

enum _LocationState {
  checking,
  ready,
  serviceDisabled,
  permissionDenied,
  permissionDeniedForever,
  error,
}

class StationFinderScreen extends StatefulWidget {
  final StationType initialType;
  final StationService? stationServiceOverride;
  final Future<Position> Function()? positionFetcherOverride;

  const StationFinderScreen({
    super.key,
    this.initialType = StationType.fuel,
    this.stationServiceOverride,
    this.positionFetcherOverride,
  });

  @override
  State<StationFinderScreen> createState() => _StationFinderScreenState();
}

class _StationFinderScreenState extends State<StationFinderScreen> {
  static const List<int> _radiusOptions = [3000, 5000, 10000, 20000];

  late StationType _selectedType;
  int _radiusMeters = 5000;
  _LocationState _locationState = _LocationState.checking;
  String _locationMessage = '';
  Position? _position;

  bool _isLoadingStations = false;
  String _stationsError = '';
  String _providerName = '';
  List<StationModel> _stations = const [];
  String? _selectedStationId;

  StationService get _stationService =>
      widget.stationServiceOverride ?? context.read<StationService>();

  @override
  void initState() {
    super.initState();
    _selectedType = widget.initialType;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) _resolveLocationAndFetch();
    });
  }

  Future<void> _resolveLocationAndFetch() async {
    setState(() {
      _locationState = _LocationState.checking;
      _locationMessage = '';
      _stationsError = '';
    });

    if (widget.positionFetcherOverride != null) {
      try {
        final pos = await widget.positionFetcherOverride!();
        if (!mounted) return;
        setState(() {
          _position = pos;
          _locationState = _LocationState.ready;
        });
        await _fetchStations();
      } catch (e) {
        if (!mounted) return;
        setState(() {
          _locationState = _LocationState.error;
          _locationMessage = 'Unable to get your current location. Please try again.';
        });
      }
      return;
    }

    try {
      final serviceEnabled = await Geolocator.isLocationServiceEnabled();
      if (!serviceEnabled) {
        if (!mounted) return;
        setState(() {
          _locationState = _LocationState.serviceDisabled;
          _locationMessage =
              'Location services (GPS) are turned off. Enable them to find nearby stations.';
        });
        return;
      }

      var permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
      }

      if (permission == LocationPermission.denied) {
        if (!mounted) return;
        setState(() {
          _locationState = _LocationState.permissionDenied;
          _locationMessage =
              'Location permission is required to discover nearby fuel pumps and EV chargers.';
        });
        return;
      }

      if (permission == LocationPermission.deniedForever) {
        if (!mounted) return;
        setState(() {
          _locationState = _LocationState.permissionDeniedForever;
          _locationMessage =
              'Location permission is permanently denied. Enable it in App Settings to use the Station Finder.';
        });
        return;
      }

      final pos = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.high,
          timeLimit: Duration(seconds: 15),
        ),
      );
      if (!mounted) return;
      setState(() {
        _position = pos;
        _locationState = _LocationState.ready;
      });
      await _fetchStations();
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _locationState = _LocationState.error;
        _locationMessage =
            'Could not determine your GPS location. Ensure GPS signal is available and retry.';
      });
    }
  }

  Future<void> _fetchStations() async {
    final pos = _position;
    if (pos == null) return;

    setState(() {
      _isLoadingStations = true;
      _stationsError = '';
    });

    try {
      final result = await _stationService.findNearbyStations(
        lat: pos.latitude,
        lng: pos.longitude,
        type: _selectedType,
        radiusMeters: _radiusMeters,
      );
      if (!mounted) return;
      setState(() {
        _stations = result.stations;
        _providerName = result.provider;
        _selectedStationId =
            result.stations.isNotEmpty ? result.stations.first.id : null;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _stationsError = e.message;
        _stations = const [];
        _selectedStationId = null;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _stationsError = 'Could not load nearby stations. Check your connection and try again.';
        _stations = const [];
        _selectedStationId = null;
      });
    } finally {
      if (mounted) setState(() => _isLoadingStations = false);
    }
  }

  void _onTypeChanged(StationType nextType) {
    if (_selectedType == nextType) return;
    setState(() {
      _selectedType = nextType;
      _selectedStationId = null;
    });
    if (_position != null) {
      _fetchStations();
    }
  }

  void _onRadiusChanged(int nextRadius) {
    if (_radiusMeters == nextRadius) return;
    setState(() {
      _radiusMeters = nextRadius;
      _selectedStationId = null;
    });
    if (_position != null) {
      _fetchStations();
    }
  }

  Future<void> _openDirections(StationModel station) async {
    final opened = await MapsConfigService.openDirections(
      lat: station.lat,
      lng: station.lng,
      originLat: _position?.latitude,
      originLng: _position?.longitude,
      fallbackMapsUri: station.mapsUri,
    );
    if (!opened && mounted) {
      ScaffoldMessenger.of(context)
        ..hideCurrentSnackBar()
        ..showSnackBar(
          const SnackBar(
            content: Text('Unable to open Google Maps navigation on this device.'),
            backgroundColor: AppColors.error,
          ),
        );
    }
  }

  @override
  Widget build(BuildContext context) {
    final pos = _position;
    StationModel? selectedStation;
    if (_selectedStationId != null) {
      for (final s in _stations) {
        if (s.id == _selectedStationId) {
          selectedStation = s;
          break;
        }
      }
    }

    return Scaffold(
      backgroundColor: AppColors.surface,
      appBar: AppBar(
        title: const Text('Smart Fuel & EV Finder'),
        actions: [
          IconButton(
            tooltip: 'Refresh location & stations',
            onPressed: _isLoadingStations ? null : _resolveLocationAndFetch,
            icon: const Icon(Icons.my_location_rounded),
          ),
        ],
      ),
      body: RefreshIndicator(
        color: AppColors.primaryBlue,
        onRefresh: () async {
          if (_position != null) {
            await _fetchStations();
          } else {
            await _resolveLocationAndFetch();
          }
        },
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 32),
          children: [
            // Station Type Selector (Fuel vs EV)
            Container(
              padding: const EdgeInsets.all(4),
              decoration: BoxDecoration(
                color: AppColors.white,
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: AppColors.line),
              ),
              child: Row(
                children: [
                  Expanded(
                    child: _TypeSegmentButton(
                      icon: Icons.local_gas_station_rounded,
                      label: 'Fuel Stations',
                      selected: _selectedType == StationType.fuel,
                      activeColor: AppColors.amberAccent,
                      onTap: () => _onTypeChanged(StationType.fuel),
                    ),
                  ),
                  const SizedBox(width: 4),
                  Expanded(
                    child: _TypeSegmentButton(
                      icon: Icons.ev_station_rounded,
                      label: 'EV Charging',
                      selected: _selectedType == StationType.ev,
                      activeColor: AppColors.tealConfirmed,
                      onTap: () => _onTypeChanged(StationType.ev),
                    ),
                  ),
                ],
              ),
            ),

            const SizedBox(height: 10),

            // Search Radius Pills
            SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: Row(
                children: [
                  const Text(
                    'Radius:',
                    style: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w700,
                      color: AppColors.muted,
                    ),
                  ),
                  const SizedBox(width: 8),
                  for (final r in _radiusOptions) ...[
                    ChoiceChip(
                      label: Text('${r ~/ 1000} km'),
                      selected: _radiusMeters == r,
                      onSelected: (_) => _onRadiusChanged(r),
                      selectedColor: AppColors.lightBlue,
                      backgroundColor: AppColors.white,
                      side: BorderSide(
                        color: _radiusMeters == r
                            ? AppColors.primaryBlue
                            : AppColors.line,
                      ),
                      labelStyle: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                        color: _radiusMeters == r
                            ? AppColors.navy
                            : AppColors.muted,
                      ),
                    ),
                    const SizedBox(width: 6),
                  ],
                ],
              ),
            ),

            const SizedBox(height: 12),

            if (_locationState == _LocationState.checking)
              const WanderlyCard(
                child: Padding(
                  padding: EdgeInsets.symmetric(vertical: 28),
                  child: WanderlyLoadingIndicator(
                    label: 'Getting your current location...',
                  ),
                ),
              )
            else if (_locationState != _LocationState.ready)
              _LocationPermissionCard(
                state: _locationState,
                message: _locationMessage,
                onRetry: _resolveLocationAndFetch,
                onOpenLocationSettings: Geolocator.openLocationSettings,
                onOpenAppSettings: Geolocator.openAppSettings,
              )
            else ...[
              // Interactive Map with user location + station pins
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
                      height: 300,
                      centerLat: pos!.latitude,
                      centerLng: pos.longitude,
                      zoom: 13.0,
                      userLocation: WanderlyMapCoordinate(pos.latitude, pos.longitude),
                      showMyLocationButton: true,
                      showFallbackNotice: true,
                      selectedPinId: _selectedStationId,
                      onPinSelected: (id) => setState(() => _selectedStationId = id),
                      pins: [
                        for (var i = 0; i < _stations.length; i++)
                          WanderlyMapPin(
                            id: _stations[i].id,
                            lat: _stations[i].lat,
                            lng: _stations[i].lng,
                            label: '${i + 1}',
                            title: _stations[i].name,
                            subtitle: _stations[i].formattedDistance,
                            color: _selectedType == StationType.ev
                                ? AppColors.tealConfirmed
                                : AppColors.amberAccent,
                            googleHue: _selectedType == StationType.ev
                                ? BitmapDescriptor.hueGreen
                                : BitmapDescriptor.hueRed,
                          ),
                      ],
                    ),
                    if (selectedStation != null)
                      Positioned(
                        left: 10,
                        right: 10,
                        bottom: 10,
                        child: _SelectedStationOverlay(
                          station: selectedStation,
                          onNavigate: () => _openDirections(selectedStation!),
                          onClose: () => setState(() => _selectedStationId = null),
                        ),
                      ),
                  ],
                ),
              ),

              const SizedBox(height: 14),

              // Summary header
              Row(
                children: [
                  Expanded(
                    child: Text(
                      'Nearby ${_selectedType.label} (${_stations.length})',
                      style: const TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.w800,
                        color: AppColors.ink,
                      ),
                    ),
                  ),
                  if (_providerName.isNotEmpty && !_isLoadingStations)
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                      decoration: BoxDecoration(
                        color: AppColors.softBlue,
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(color: AppColors.line),
                      ),
                      child: Text(
                        _providerName,
                        style: const TextStyle(
                          fontSize: 10.5,
                          fontWeight: FontWeight.w700,
                          color: AppColors.navy,
                        ),
                      ),
                    ),
                ],
              ),

              const SizedBox(height: 10),

              if (_stationsError.isNotEmpty) ...[
                StatusBanner(
                  message: _stationsError,
                  tone: BannerTone.error,
                  actionLabel: 'Retry',
                  onAction: _fetchStations,
                ),
                const SizedBox(height: 12),
              ],

              if (_isLoadingStations)
                const WanderlyCard(
                  child: Padding(
                    padding: EdgeInsets.symmetric(vertical: 28),
                    child: WanderlyLoadingIndicator(
                      label: 'Searching nearby stations...',
                    ),
                  ),
                )
              else if (_stations.isEmpty && _stationsError.isEmpty)
                EmptyStateView(
                  icon: _selectedType == StationType.ev
                      ? Icons.ev_station_outlined
                      : Icons.local_gas_station_outlined,
                  title: 'No ${_selectedType.label.toLowerCase()} found nearby',
                  description:
                      'Try expanding your search radius above to look farther from your current location.',
                  actionLabel: _radiusMeters < 20000 ? 'Expand to 20 km' : 'Retry Search',
                  onAction: () {
                    if (_radiusMeters < 20000) {
                      _onRadiusChanged(20000);
                    } else {
                      _fetchStations();
                    }
                  },
                )
              else
                for (var i = 0; i < _stations.length; i++) ...[
                  _StationCard(
                    index: i + 1,
                    station: _stations[i],
                    selected: _selectedStationId == _stations[i].id,
                    onTap: () => setState(() => _selectedStationId = _stations[i].id),
                    onNavigate: () => _openDirections(_stations[i]),
                  ),
                  const SizedBox(height: 10),
                ],
            ],
          ],
        ),
      ),
    );
  }
}

class _TypeSegmentButton extends StatelessWidget {
  final IconData icon;
  final String label;
  final bool selected;
  final Color activeColor;
  final VoidCallback onTap;

  const _TypeSegmentButton({
    required this.icon,
    required this.label,
    required this.selected,
    required this.activeColor,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Material(
      color: selected ? activeColor : Colors.transparent,
      borderRadius: BorderRadius.circular(10),
      child: InkWell(
        borderRadius: BorderRadius.circular(10),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 8),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(
                icon,
                size: 17,
                color: selected ? AppColors.white : AppColors.muted,
              ),
              const SizedBox(width: 6),
              Flexible(
                child: Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w700,
                    color: selected ? AppColors.white : AppColors.ink,
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _LocationPermissionCard extends StatelessWidget {
  final _LocationState state;
  final String message;
  final VoidCallback onRetry;
  final Future<bool> Function() onOpenLocationSettings;
  final Future<bool> Function() onOpenAppSettings;

  const _LocationPermissionCard({
    required this.state,
    required this.message,
    required this.onRetry,
    required this.onOpenLocationSettings,
    required this.onOpenAppSettings,
  });

  @override
  Widget build(BuildContext context) {
    final isPermanent = state == _LocationState.permissionDeniedForever;
    final isDisabled = state == _LocationState.serviceDisabled;

    return WanderlyCard(
      child: Column(
        children: [
          Container(
            width: 56,
            height: 56,
            decoration: BoxDecoration(
              color: AppColors.softBlue,
              borderRadius: BorderRadius.circular(18),
            ),
            child: Icon(
              isDisabled
                  ? Icons.gps_off_rounded
                  : Icons.location_disabled_rounded,
              color: AppColors.primaryBlue,
              size: 28,
            ),
          ),
          const SizedBox(height: 14),
          Text(
            isDisabled
                ? 'Turn On Location Services'
                : isPermanent
                    ? 'Location Permission Blocked'
                    : 'Location Access Needed',
            textAlign: TextAlign.center,
            style: const TextStyle(
              fontSize: 17,
              fontWeight: FontWeight.w800,
              color: AppColors.ink,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            message,
            textAlign: TextAlign.center,
            style: const TextStyle(
              fontSize: 13,
              color: AppColors.muted,
              height: 1.4,
            ),
          ),
          const SizedBox(height: 18),
          if (isDisabled) ...[
            WanderlyButton(
              label: 'Open Location Settings',
              iconLeft: Icons.settings_outlined,
              height: 44,
              onPressed: () async {
                await onOpenLocationSettings();
              },
            ),
            const SizedBox(height: 10),
            WanderlyButton(
              label: 'Retry',
              variant: WanderlyButtonVariant.outline,
              height: 42,
              onPressed: onRetry,
            ),
          ] else if (isPermanent) ...[
            WanderlyButton(
              label: 'Open App Settings',
              iconLeft: Icons.settings_outlined,
              height: 44,
              onPressed: () async {
                await onOpenAppSettings();
              },
            ),
            const SizedBox(height: 10),
            WanderlyButton(
              label: 'Check Again',
              variant: WanderlyButtonVariant.outline,
              height: 42,
              onPressed: onRetry,
            ),
          ] else
            WanderlyButton(
              label: 'Grant Location Permission',
              iconLeft: Icons.my_location_rounded,
              height: 44,
              onPressed: onRetry,
            ),
        ],
      ),
    );
  }
}

class _SelectedStationOverlay extends StatelessWidget {
  final StationModel station;
  final VoidCallback onNavigate;
  final VoidCallback onClose;

  const _SelectedStationOverlay({
    required this.station,
    required this.onNavigate,
    required this.onClose,
  });

  @override
  Widget build(BuildContext context) {
    final isEv = station.type == StationType.ev;
    return Container(
      padding: const EdgeInsets.fromLTRB(12, 10, 8, 10),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppColors.line),
        boxShadow: [
          BoxShadow(
            color: AppColors.ink.withValues(alpha: 0.16),
            blurRadius: 14,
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
                  '${isEv ? 'EV CHARGER' : 'FUEL STATION'} · ${station.formattedDistance}',
                  style: TextStyle(
                    fontSize: 10,
                    fontWeight: FontWeight.w800,
                    color: isEv ? AppColors.tealConfirmed : AppColors.amberText,
                  ),
                ),
                Text(
                  station.name,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 13.5,
                    fontWeight: FontWeight.w800,
                    color: AppColors.ink,
                  ),
                ),
                if (station.address.isNotEmpty)
                  Text(
                    station.address,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(fontSize: 11, color: AppColors.muted),
                  ),
              ],
            ),
          ),
          const SizedBox(width: 6),
          IconButton.filled(
            onPressed: onNavigate,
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
            onPressed: onClose,
            icon: const Icon(Icons.close_rounded, size: 18),
          ),
        ],
      ),
    );
  }
}

class _StationCard extends StatelessWidget {
  final int index;
  final StationModel station;
  final bool selected;
  final VoidCallback onTap;
  final VoidCallback onNavigate;

  const _StationCard({
    required this.index,
    required this.station,
    required this.selected,
    required this.onTap,
    required this.onNavigate,
  });

  @override
  Widget build(BuildContext context) {
    final isEv = station.type == StationType.ev;
    final accent = isEv ? AppColors.tealConfirmed : AppColors.amberAccent;

    return InkWell(
      borderRadius: BorderRadius.circular(18),
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: selected ? AppColors.softBlue : AppColors.white,
          borderRadius: BorderRadius.circular(18),
          border: Border.all(
            color: selected ? AppColors.primaryBlue : AppColors.line,
            width: selected ? 1.5 : 1,
          ),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  width: 30,
                  height: 30,
                  decoration: BoxDecoration(
                    color: accent,
                    shape: BoxShape.circle,
                  ),
                  alignment: Alignment.center,
                  child: Text(
                    '$index',
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w800,
                      color: AppColors.white,
                    ),
                  ),
                ),
                const SizedBox(width: 11),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        station.name,
                        style: const TextStyle(
                          fontSize: 14.5,
                          fontWeight: FontWeight.w800,
                          color: AppColors.ink,
                        ),
                      ),
                      if (station.operator.isNotEmpty &&
                          station.operator.toLowerCase() !=
                              station.name.toLowerCase()) ...[
                        const SizedBox(height: 1),
                        Text(
                          station.operator,
                          style: const TextStyle(
                            fontSize: 11.5,
                            fontWeight: FontWeight.w600,
                            color: AppColors.muted,
                          ),
                        ),
                      ],
                      const SizedBox(height: 4),
                      Wrap(
                        spacing: 8,
                        runSpacing: 4,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: [
                          Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              const Icon(
                                Icons.near_me_outlined,
                                size: 13,
                                color: AppColors.primaryBlue,
                              ),
                              const SizedBox(width: 3),
                              Text(
                                station.formattedDistance,
                                style: const TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w700,
                                  color: AppColors.navy,
                                ),
                              ),
                            ],
                          ),
                          if (station.openNow != null)
                            Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 7,
                                vertical: 2,
                              ),
                              decoration: BoxDecoration(
                                color: station.openNow!
                                    ? AppColors.successBg
                                    : AppColors.errorBg,
                                borderRadius: BorderRadius.circular(999),
                              ),
                              child: Text(
                                station.openNow! ? 'Open now' : 'Closed',
                                style: TextStyle(
                                  fontSize: 10.5,
                                  fontWeight: FontWeight.w700,
                                  color: station.openNow!
                                      ? AppColors.success
                                      : AppColors.error,
                                ),
                              ),
                            ),
                        ],
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 8),
                OutlinedButton.icon(
                  onPressed: onNavigate,
                  style: OutlinedButton.styleFrom(
                    foregroundColor: AppColors.primaryBlue,
                    side: const BorderSide(color: AppColors.line),
                    padding: const EdgeInsets.symmetric(
                      horizontal: 10,
                      vertical: 6,
                    ),
                    minimumSize: Size.zero,
                    tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(10),
                    ),
                  ),
                  icon: const Icon(Icons.directions_rounded, size: 15),
                  label: const Text(
                    'Go',
                    style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700),
                  ),
                ),
              ],
            ),
            if (station.address.isNotEmpty) ...[
              const SizedBox(height: 8),
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Icon(
                    Icons.place_outlined,
                    size: 14,
                    color: AppColors.subtle,
                  ),
                  const SizedBox(width: 5),
                  Expanded(
                    child: Text(
                      station.address,
                      style: const TextStyle(
                        fontSize: 12,
                        color: AppColors.muted,
                        height: 1.35,
                      ),
                    ),
                  ),
                ],
              ),
            ],
            if (station.openingHours.isNotEmpty) ...[
              const SizedBox(height: 5),
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Icon(
                    Icons.schedule_rounded,
                    size: 14,
                    color: AppColors.subtle,
                  ),
                  const SizedBox(width: 5),
                  Expanded(
                    child: Text(
                      station.openingHours,
                      style: const TextStyle(
                        fontSize: 11.5,
                        color: AppColors.muted,
                      ),
                    ),
                  ),
                ],
              ),
            ],
            if (!isEv &&
                (station.fuelTypes.isNotEmpty ||
                    station.fuelPrices.isNotEmpty)) ...[
              const SizedBox(height: 8),
              Wrap(
                spacing: 6,
                runSpacing: 6,
                children: [
                  if (station.fuelPrices.isNotEmpty)
                    for (final fp in station.fuelPrices)
                      _DetailChip(
                        label: '${fp.type}: ${fp.currency} ${fp.price.toStringAsFixed(2)}',
                        bgColor: const Color(0xFFFFFBEB),
                        fgColor: const Color(0xFF92400E),
                      )
                  else
                    for (final ft in station.fuelTypes)
                      _DetailChip(
                        label: ft,
                        bgColor: const Color(0xFFFFFBEB),
                        fgColor: const Color(0xFF92400E),
                      ),
                ],
              ),
            ],
            if (isEv &&
                (station.connectors.isNotEmpty ||
                    station.connectorCount != null ||
                    station.availableConnectors != null)) ...[
              const SizedBox(height: 8),
              Wrap(
                spacing: 6,
                runSpacing: 6,
                children: [
                  if (station.availableConnectors != null &&
                      station.connectorCount != null)
                    _DetailChip(
                      label:
                          '${station.availableConnectors}/${station.connectorCount} available',
                      bgColor: AppColors.successBg,
                      fgColor: AppColors.success,
                    )
                  else if (station.connectorCount != null)
                    _DetailChip(
                      label: '${station.connectorCount} charging points',
                      bgColor: AppColors.tealSoft,
                      fgColor: AppColors.tealConfirmed,
                    ),
                  for (final conn in station.connectors)
                    _DetailChip(
                      label: conn,
                      bgColor: AppColors.tealSoft,
                      fgColor: AppColors.tealConfirmed,
                    ),
                ],
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _DetailChip extends StatelessWidget {
  final String label;
  final Color bgColor;
  final Color fgColor;

  const _DetailChip({
    required this.label,
    required this.bgColor,
    required this.fgColor,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3.5),
      decoration: BoxDecoration(
        color: bgColor,
        borderRadius: BorderRadius.circular(8),
      ),
      child: Text(
        label,
        style: TextStyle(
          fontSize: 11,
          fontWeight: FontWeight.w700,
          color: fgColor,
        ),
      ),
    );
  }
}

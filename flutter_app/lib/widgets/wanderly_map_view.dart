import 'dart:math' as math;
import 'package:flutter_map/flutter_map.dart' as fm;
import 'package:google_maps_flutter/google_maps_flutter.dart' as gm;
import 'package:latlong2/latlong.dart' as ll;
import 'package:material_ui/material_ui.dart';
import '../core/constants/app_colors.dart';
import '../services/maps_config_service.dart';

class WanderlyMapPin {
  final String id;
  final double lat;
  final double lng;
  final String label;
  final String title;
  final String subtitle;
  final Color color;
  final Color textColor;
  final double googleHue;

  const WanderlyMapPin({
    required this.id,
    required this.lat,
    required this.lng,
    this.label = '',
    required this.title,
    this.subtitle = '',
    this.color = AppColors.primaryBlue,
    this.textColor = AppColors.white,
    this.googleHue = gm.BitmapDescriptor.hueAzure,
  });
}

class WanderlyMapCoordinate {
  final double lat;
  final double lng;

  const WanderlyMapCoordinate(this.lat, this.lng);
}

/// Reusable interactive map widget that renders native **Google Maps** when a
/// valid Android/iOS API key is configured, and gracefully falls back to
/// OpenStreetMap tiles (`flutter_map`) when the Maps SDK key is unconfigured
/// or in headless widget tests — never showing a blank canvas or exposing keys.
class WanderlyMapView extends StatefulWidget {
  final List<WanderlyMapPin> pins;
  final List<WanderlyMapCoordinate> polylinePoints;
  final Color polylineColor;
  final double centerLat;
  final double centerLng;
  final double zoom;
  final WanderlyMapCoordinate? userLocation;
  final bool showMyLocationButton;
  final String? selectedPinId;
  final ValueChanged<String>? onPinSelected;
  final double height;
  final bool showFallbackNotice;

  const WanderlyMapView({
    super.key,
    required this.pins,
    this.polylinePoints = const [],
    this.polylineColor = AppColors.primaryBlue,
    required this.centerLat,
    required this.centerLng,
    this.zoom = 12.0,
    this.userLocation,
    this.showMyLocationButton = false,
    this.selectedPinId,
    this.onPinSelected,
    this.height = 300,
    this.showFallbackNotice = false,
  });

  @override
  State<WanderlyMapView> createState() => _WanderlyMapViewState();
}

class _WanderlyMapViewState extends State<WanderlyMapView> {
  final fm.MapController _osmController = fm.MapController();
  gm.GoogleMapController? _googleController;
  bool _useGoogleMaps = false;
  bool _checkedMapsAvailability = false;
  bool _tileError = false;

  @override
  void initState() {
    super.initState();
    _checkAvailability();
  }

  Future<void> _checkAvailability() async {
    final available = await MapsConfigService.isGoogleMapsAvailable();
    if (!mounted) return;
    setState(() {
      _useGoogleMaps = available;
      _checkedMapsAvailability = true;
    });
  }

  @override
  void didUpdateWidget(covariant WanderlyMapView oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.selectedPinId != null &&
        widget.selectedPinId != oldWidget.selectedPinId) {
      WanderlyMapPin? target;
      for (final p in widget.pins) {
        if (p.id == widget.selectedPinId) {
          target = p;
          break;
        }
      }
      if (target != null) {
        _animateTo(target.lat, target.lng, math.max(widget.zoom, 14.5));
      }
    } else if (widget.pins.length != oldWidget.pins.length ||
        widget.centerLat != oldWidget.centerLat ||
        widget.centerLng != oldWidget.centerLng) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) _fitBoundsIfPossible();
      });
    }
  }

  void _animateTo(double lat, double lng, double zoom) {
    if (_useGoogleMaps && _googleController != null) {
      _googleController!.animateCamera(
        gm.CameraUpdate.newCameraPosition(
          gm.CameraPosition(target: gm.LatLng(lat, lng), zoom: zoom),
        ),
      );
    } else {
      try {
        _osmController.move(ll.LatLng(lat, lng), zoom);
      } catch (_) {}
    }
  }

  void _fitBoundsIfPossible() {
    final coords = <WanderlyMapCoordinate>[
      for (final p in widget.pins) WanderlyMapCoordinate(p.lat, p.lng),
      if (widget.userLocation != null) widget.userLocation!,
    ];
    if (coords.length <= 1) {
      final target = coords.isNotEmpty
          ? coords.first
          : WanderlyMapCoordinate(widget.centerLat, widget.centerLng);
      _animateTo(target.lat, target.lng, widget.zoom);
      return;
    }

    var minLat = coords.first.lat;
    var maxLat = coords.first.lat;
    var minLng = coords.first.lng;
    var maxLng = coords.first.lng;
    for (final c in coords) {
      if (c.lat < minLat) minLat = c.lat;
      if (c.lat > maxLat) maxLat = c.lat;
      if (c.lng < minLng) minLng = c.lng;
      if (c.lng > maxLng) maxLng = c.lng;
    }

    if ((maxLat - minLat).abs() < 0.0005 && (maxLng - minLng).abs() < 0.0005) {
      _animateTo(minLat, minLng, 14.5);
      return;
    }

    if (_useGoogleMaps && _googleController != null) {
      _googleController!.animateCamera(
        gm.CameraUpdate.newLatLngBounds(
          gm.LatLngBounds(
            southwest: gm.LatLng(minLat, minLng),
            northeast: gm.LatLng(maxLat, maxLng),
          ),
          48,
        ),
      );
    } else {
      try {
        _osmController.fitCamera(
          fm.CameraFit.bounds(
            bounds: fm.LatLngBounds(
              ll.LatLng(minLat, minLng),
              ll.LatLng(maxLat, maxLng),
            ),
            padding: const EdgeInsets.all(42),
            maxZoom: 14.5,
          ),
        );
      } catch (_) {}
    }
  }

  @override
  void dispose() {
    _googleController?.dispose();
    _osmController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (!_checkedMapsAvailability) {
      return SizedBox(
        height: widget.height,
        child: const Center(
          child: CircularProgressIndicator(
            strokeWidth: 2.5,
            color: AppColors.primaryBlue,
          ),
        ),
      );
    }

    if (_useGoogleMaps) {
      return _buildGoogleMap();
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: [
        if (widget.showFallbackNotice)
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
            color: AppColors.softBlue,
            child: const Row(
              children: [
                Icon(Icons.info_outline_rounded, size: 14, color: AppColors.primaryBlue),
                SizedBox(width: 6),
                Expanded(
                  child: Text(
                    'Showing OpenStreetMap preview. Add MAPS_API_KEY in android/local.properties to enable Google Maps SDK.',
                    style: TextStyle(fontSize: 10.8, color: AppColors.navy),
                  ),
                ),
              ],
            ),
          ),
        if (_tileError)
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
            color: const Color(0xFFFFFBEB),
            child: const Text(
              'Map background tiles could not be loaded cleanly. Pins and routes remain plotted.',
              style: TextStyle(fontSize: 11, color: Color(0xFF92400E)),
            ),
          ),
        _buildOsmFallbackMap(),
      ],
    );
  }

  Widget _buildGoogleMap() {
    final markers = <gm.Marker>{
      for (final pin in widget.pins)
        gm.Marker(
          markerId: gm.MarkerId(pin.id),
          position: gm.LatLng(pin.lat, pin.lng),
          icon: gm.BitmapDescriptor.defaultMarkerWithHue(
            pin.id == widget.selectedPinId
                ? gm.BitmapDescriptor.hueOrange
                : pin.googleHue,
          ),
          infoWindow: gm.InfoWindow(
            title: pin.title,
            snippet: pin.subtitle.isNotEmpty ? pin.subtitle : null,
            onTap: widget.onPinSelected != null
                ? () => widget.onPinSelected!(pin.id)
                : null,
          ),
          onTap: widget.onPinSelected != null
              ? () => widget.onPinSelected!(pin.id)
              : null,
        ),
    };

    final polylines = <gm.Polyline>{
      if (widget.polylinePoints.length >= 2)
        gm.Polyline(
          polylineId: const gm.PolylineId('wanderly-route'),
          points: [
            for (final pt in widget.polylinePoints) gm.LatLng(pt.lat, pt.lng),
          ],
          color: widget.polylineColor,
          width: 4,
          patterns: [gm.PatternItem.dash(18), gm.PatternItem.gap(12)],
        ),
    };

    return SizedBox(
      height: widget.height,
      child: gm.GoogleMap(
        initialCameraPosition: gm.CameraPosition(
          target: gm.LatLng(widget.centerLat, widget.centerLng),
          zoom: widget.zoom,
        ),
        markers: markers,
        polylines: polylines,
        myLocationEnabled: widget.userLocation != null || widget.showMyLocationButton,
        myLocationButtonEnabled: widget.showMyLocationButton,
        zoomControlsEnabled: true,
        mapToolbarEnabled: true,
        compassEnabled: true,
        onMapCreated: (controller) {
          _googleController = controller;
          WidgetsBinding.instance.addPostFrameCallback((_) {
            if (mounted) _fitBoundsIfPossible();
          });
        },
      ),
    );
  }

  Widget _buildOsmFallbackMap() {
    final allPoints = <ll.LatLng>[
      for (final p in widget.pins) ll.LatLng(p.lat, p.lng),
      if (widget.userLocation != null)
        ll.LatLng(widget.userLocation!.lat, widget.userLocation!.lng),
    ];

    final mapOptions = allPoints.length > 1
        ? fm.MapOptions(
            initialCameraFit: fm.CameraFit.bounds(
              bounds: fm.LatLngBounds.fromPoints(allPoints),
              padding: const EdgeInsets.all(42),
              maxZoom: 14.0,
            ),
          )
        : fm.MapOptions(
            initialCenter: allPoints.isNotEmpty
                ? allPoints.first
                : ll.LatLng(widget.centerLat, widget.centerLng),
            initialZoom: allPoints.isNotEmpty ? math.max(widget.zoom, 13.0) : widget.zoom,
          );

    return SizedBox(
      height: widget.height,
      child: fm.FlutterMap(
        mapController: _osmController,
        options: mapOptions,
        children: [
          fm.TileLayer(
            urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
            userAgentPackageName: 'com.wanderly.wanderly_mobile',
            errorTileCallback: (_, _, _) {
              if (!_tileError && mounted) {
                setState(() => _tileError = true);
              }
            },
          ),
          if (widget.polylinePoints.length >= 2)
            fm.PolylineLayer(
              polylines: [
                fm.Polyline(
                  points: [
                    for (final pt in widget.polylinePoints)
                      ll.LatLng(pt.lat, pt.lng),
                  ],
                  color: widget.polylineColor.withValues(alpha: 0.82),
                  strokeWidth: 3.2,
                  pattern: fm.StrokePattern.dashed(segments: const [6, 8]),
                ),
              ],
            ),
          fm.MarkerLayer(
            markers: [
              if (widget.userLocation != null)
                fm.Marker(
                  point: ll.LatLng(
                    widget.userLocation!.lat,
                    widget.userLocation!.lng,
                  ),
                  width: 24,
                  height: 24,
                  child: Container(
                    decoration: BoxDecoration(
                      color: const Color(0xFF2563EB),
                      shape: BoxShape.circle,
                      border: Border.all(color: AppColors.white, width: 3),
                      boxShadow: [
                        BoxShadow(
                          color: const Color(0xFF2563EB).withValues(alpha: 0.35),
                          blurRadius: 10,
                          spreadRadius: 3,
                        ),
                      ],
                    ),
                  ),
                ),
              for (final pin in widget.pins)
                fm.Marker(
                  point: ll.LatLng(pin.lat, pin.lng),
                  width: pin.id == widget.selectedPinId ? 38 : 32,
                  height: pin.id == widget.selectedPinId ? 38 : 32,
                  child: GestureDetector(
                    onTap: widget.onPinSelected != null
                        ? () => widget.onPinSelected!(pin.id)
                        : null,
                    child: Container(
                      decoration: BoxDecoration(
                        color: pin.id == widget.selectedPinId
                            ? AppColors.amberAccent
                            : pin.color,
                        shape: BoxShape.circle,
                        border: Border.all(
                          color: AppColors.white,
                          width: pin.id == widget.selectedPinId ? 3 : 2.5,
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
                      child: pin.label.isNotEmpty
                          ? Text(
                              pin.label,
                              style: TextStyle(
                                fontSize: 11.5,
                                fontWeight: FontWeight.w800,
                                color: pin.id == widget.selectedPinId
                                    ? AppColors.white
                                    : pin.textColor,
                              ),
                            )
                          : Icon(
                              Icons.place_rounded,
                              size: 16,
                              color: pin.id == widget.selectedPinId
                                  ? AppColors.white
                                  : pin.textColor,
                            ),
                    ),
                  ),
                ),
            ],
          ),
        ],
      ),
    );
  }
}
